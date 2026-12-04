import { anonimizarCliente, criarCliente, editarCliente, vincularAoOrcamento, type Cliente, type DadosCliente, type DadosEdicaoCliente } from "../domain/cliente";
import { normalizarCnpj, validarCnpj } from "../domain/cnpj";
import {
  backupDeClientesParaOrcamento,
  baseLegalValida,
  clienteParaOrcamento,
  cnpjDoOrcamento,
  lerBackupOrcamento,
} from "../domain/integracaoOrcamento";
import { calcular, type TipoCalculo } from "../domain/calculos";
import { TIPOS_LIGACAO, TIPOS_NO, acrescentarAoDiagrama, diagramaVazio, itensDoDiagrama, lerDrawio, paraDrawio, validarEstrutura, type Diagrama } from "../domain/diagrama";
import * as RD from "../domain/redes";
import { itemDoDeviceType, type CategoriaCatalogo, type ItemCatalogoImportado } from "../domain/catalogo";
import type { TipoNo } from "../domain/diagrama";
import type { TipoItem } from "../domain/projeto";
import { ErroDeDominio } from "../domain/erros";
import * as PL from "../domain/planta";
import * as AT from "../domain/ativo";
import * as CF from "../domain/cofre";
import * as CH from "../domain/chamado";
import * as CA from "../domain/captura";
import * as MO from "../domain/monitoramento";
import { emailValido } from "../domain/portal";
import { agendaIcs, checklistMarkdown, cronogramaCsv, listaParaOrcamento, listaParaOrcamentoCsv } from "../domain/exportacoes";
import { sha256Hex } from "../domain/integridade";
import { anonimizarLocal, criarLocal, editarLocal, TIPOS_LOCAL, type DadosLocal, type Local } from "../domain/local";
import * as RK from "../domain/rack";
import * as P from "../domain/projeto";
import type { EntidadeAuditada, EventoAuditoria } from "../domain/auditoria";
import type { DadosCnpj, Dependencias } from "./portas";
import { criarFila } from "./fila";

const ATIVOS: P.StatusProjeto[] = ["aprovado", "em_execucao", "pausado"];

/** Casos de uso. A interface só fala com este objeto; ele orquestra domínio e repositórios. */
export function criarServicos(dep: Dependencias) {
  const { repos, arquivos, relogio, gerarId, contexto, modelos } = dep;
  const emFila = criarFila();
  const noProjeto = <T>(id: string, tarefa: () => Promise<T>) => emFila(`projeto:${id}`, tarefa);
  const ids = () => ({ id: gerarId(), organizacaoId: contexto.organizacaoId });

  const auditar = (acao: string, entidade: EntidadeAuditada, entidadeId: string, detalhe?: string) =>
    repos.auditoria.salvar({
      id: gerarId(),
      organizacaoId: contexto.organizacaoId,
      usuarioId: contexto.usuarioId,
      quando: relogio().toISOString(),
      acao,
      entidade,
      entidadeId,
      ...(detalhe ? { detalhe } : {}),
    });

  const achar = async <T>(promessa: Promise<T | undefined>, codigo: string, mensagem: string): Promise<T> => {
    const valor = await promessa;
    if (valor === undefined) throw new ErroDeDominio(codigo, mensagem);
    return valor;
  };

  const obterCliente = (id: string) => achar(repos.clientes.obter(id), "CLIENTE_NAO_ENCONTRADO", "Cliente não encontrado.");
  const obterLocal = (id: string) => achar(repos.locais.obter(id), "LOCAL_NAO_ENCONTRADO", "Local não encontrado.");
  const obterProjeto = (id: string) => achar(repos.projetos.obter(id), "PROJETO_NAO_ENCONTRADO", "Projeto não encontrado.");

  // ---------- clientes ----------
  const garantirCnpjUnico = async (cnpj: string | undefined, idAtual?: string) => {
    if (!cnpj) return;
    const outro = (await repos.clientes.listar()).find((c) => c.id !== idAtual && !c.anonimizadoEm && c.empresa?.cnpj === normalizarCnpj(cnpj));
    if (outro) throw new ErroDeDominio("CLIENTE_CNPJ_DUPLICADO", `Este CNPJ já está cadastrado (cliente “${outro.nome}”).`);
  };

  const criarLocalDoCadastro = async (clienteId: string, nome: string, endereco: string) => {
    if (!endereco.trim()) return;
    const l = criarLocal({ nome, tipo: "outro", endereco }, { ...ids(), clienteId }, relogio());
    await repos.locais.salvar(l);
    await auditar("local.criado", "local", l.id);
  };

  const clientes = {
    /** Consulta dados abertos da empresa. CNPJ inválido nunca sai do aparelho. */
    async consultarCnpj(cnpj: string): Promise<DadosCnpj> {
      if (!validarCnpj(cnpj)) throw new ErroDeDominio("CNPJ_INVALIDO", "CNPJ inválido. Confira os números.");
      if (!dep.consultaCnpj) throw new ErroDeDominio("CNPJ_INDISPONIVEL", "Consulta de CNPJ indisponível. Preencha à mão.");
      return dep.consultaCnpj.consultar(cnpj);
    },
    /** `enderecoSede`: cria junto o local com o endereço da Receita. */
    async cadastrar(dados: DadosCliente, opcoes: { enderecoSede?: string } = {}): Promise<Cliente> {
      const c = criarCliente(dados, ids(), relogio());
      await garantirCnpjUnico(c.empresa?.cnpj);
      await repos.clientes.salvar(c);
      await auditar("cliente.cadastrado", "cliente", c.id, `base_legal=${c.baseLegal.baseLegal}${c.empresa ? ";tipo=PJ" : ""}`);
      if (opcoes.enderecoSede) await criarLocalDoCadastro(c.id, "Sede (endereço da Receita)", opcoes.enderecoSede);
      return c;
    },
    async editar(id: string, dados: DadosEdicaoCliente): Promise<Cliente> {
      const c = editarCliente(await obterCliente(id), dados, relogio());
      await garantirCnpjUnico(c.empresa?.cnpj, id);
      await repos.clientes.salvar(c);
      await auditar("cliente.editado", "cliente", id);
      return c;
    },
    obter: obterCliente,
    async listar(): Promise<Cliente[]> {
      return (await repos.clientes.listar()).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    },
    /**
     * Lê o backup do sistema de orçamentos e traz os clientes.
     * Reconhece pelo vínculo ou pelo CNPJ; nunca sobrescreve o que já foi preenchido aqui; não traz CPF.
     */
    async importarDoOrcamento(json: string): Promise<{ novos: number; vinculados: number; ignorados: number }> {
      const deLa = lerBackupOrcamento(json);
      const resumo = { novos: 0, vinculados: 0, ignorados: 0 };
      for (const o of deLa) {
        if (o.anonimizadoEm || !o.nome.trim()) {
          resumo.ignorados++;
          continue;
        }
        const cnpj = cnpjDoOrcamento(o);
        const daqui = (await repos.clientes.listar()).filter((c) => !c.anonimizadoEm);
        const existente = daqui.find((c) => c.vinculoOrcamento?.clienteId === o.id) ?? (cnpj ? daqui.find((c) => c.empresa?.cnpj === cnpj) : undefined);
        const agora = relogio();
        if (existente) {
          let c: Cliente = {
            ...existente,
            telefone: existente.telefone || o.telefone.trim(),
            email: existente.email || o.email.trim(),
            ...(existente.empresa || !cnpj ? {} : { empresa: { cnpj, razaoSocial: o.nome.trim(), nomeFantasia: "", situacao: "", atividadePrincipal: "" } }),
          };
          if (!c.vinculoOrcamento) c = vincularAoOrcamento(c, o.id, "importado", agora);
          await repos.clientes.salvar({ ...c, atualizadoEm: agora.toISOString() });
          resumo.vinculados++;
          continue;
        }
        const novo = vincularAoOrcamento(
          criarCliente(
            {
              nome: o.nome,
              telefone: o.telefone,
              email: o.email,
              baseLegal: baseLegalValida(o.consentimento.baseLegal),
              canal: "importado do sistema de orçamentos",
              ...(cnpj ? { empresa: { cnpj, razaoSocial: o.nome } } : {}),
            },
            ids(),
            agora,
          ),
          o.id,
          "importado",
          agora,
        );
        await repos.clientes.salvar(novo);
        await criarLocalDoCadastro(novo.id, "Endereço do orçamento", o.endereco);
        resumo.novos++;
      }
      await auditar("clientes.importados_do_orcamento", "cliente", "*", `novos=${resumo.novos};vinculados=${resumo.vinculados};ignorados=${resumo.ignorados}`);
      return resumo;
    },
    /**
     * Arquivo para o "Restaurar backup" do orçamento, só com os clientes que ele ainda não tem.
     * Usa o id daqui (único), então reenviar é seguro; depois disso o cliente fica vinculado.
     */
    async arquivoParaOrcamento(): Promise<{ conteudo: string; quantidade: number }> {
      const agora = relogio();
      const pendentes = (await repos.clientes.listar()).filter((c) => !c.vinculoOrcamento && !c.anonimizadoEm);
      const todosLocais = await repos.locais.listar();
      const saida = pendentes.map((c) => {
        const local = todosLocais.filter((l) => l.clienteId === c.id && l.endereco).sort((a, b) => a.criadoEm.localeCompare(b.criadoEm))[0];
        return clienteParaOrcamento(c, local?.endereco ?? "");
      });
      for (const c of pendentes) await repos.clientes.salvar(vincularAoOrcamento(c, c.id, "enviado", agora));
      await auditar("clientes.enviados_ao_orcamento", "cliente", "*", `quantidade=${saida.length}`);
      return { conteudo: backupDeClientesParaOrcamento(saida, agora), quantidade: saida.length };
    },
    /** Direito de acesso e portabilidade (art. 18, II e V). */
    async exportarDados(id: string) {
      const cliente = await obterCliente(id);
      const locais = (await repos.locais.listar()).filter((l) => l.clienteId === id);
      const projetos = (await repos.projetos.listar()).filter((p) => p.clienteId === id);
      await auditar("cliente.dados_exportados", "cliente", id);
      return { geradoEm: relogio().toISOString(), cliente, locais, projetos };
    },
    /** Direito de eliminação (art. 18, VI). Espera o fim de projetos em andamento. */
    async anonimizar(id: string): Promise<void> {
      const agora = relogio();
      const cliente = await obterCliente(id);
      const projetos = (await repos.projetos.listar()).filter((p) => p.clienteId === id);
      if (projetos.some((p) => ATIVOS.includes(p.status)))
        throw new ErroDeDominio(
          "ANONIMIZACAO_PROJETO_ATIVO",
          "Há projeto aprovado ou em execução para este cliente. Conclua ou cancele antes de eliminar os dados.",
        );
      await repos.clientes.salvar(anonimizarCliente(cliente, agora));
      for (const l of (await repos.locais.listar()).filter((x) => x.clienteId === id)) await repos.locais.salvar(anonimizarLocal(l, agora));
      for (const p of projetos) {
        // Planta de residência/empresa mostra o interior do local: sai junto com os dados do titular.
        for (const pl of p.plantas ?? []) await arquivos.remover(P.caminhoDaPlanta(p, pl.id));
        await repos.projetos.salvar(semLegendas(p, agora));
      }
      // Chamados: some quem pediu e o texto livre (pode citar pessoas); fica o técnico (título, solução, medições).
      for (const c of (await repos.chamados.listar()).filter((x) => x.clienteId === id)) {
        // Capturas de rede podem ter qualquer coisa que passou na rede: saem inteiras.
        for (const cap of c.capturas ?? []) await arquivos.remover(CA.caminhoDaCaptura(c, cap.id));
        await repos.chamados.salvar({ ...c, ...(c.capturas ? { capturas: [] } : {}), solicitante: "", descricao: "", acompanhamentos: c.acompanhamentos.map((a) => (a.tipo === "nota" ? { ...a, texto: "(removido: eliminação de dados pessoais)" } : a)), atualizadoEm: agora.toISOString() });
      }
      // Portal: quem tinha acesso perde (convite e vínculo).
      if (dep.portal) for (const c of await dep.portal.convites(id)) await dep.portal.revogar(c.email);
      // Senhas do cliente saem junto (não precisa abrir o cofre: apaga o texto cifrado).
      for (const r of await repos.cofre.listar()) if (r.tipo === "segredo" && r.clienteId === id) await repos.cofre.remover(r.id);
      await auditar("cliente.anonimizado", "cliente", id);
    },
  };

  const semLegendas = (p: P.Projeto, agora: Date): P.Projeto => ({
    ...p,
    etapas: p.etapas.map((e) => ({ ...e, observacoes: "", fotos: e.fotos.map((f) => ({ ...f, legenda: "" })), atualizadaEm: agora.toISOString() })),
    ...(p.plantas ? { plantas: [] } : {}),
    atualizadoEm: agora.toISOString(),
  });

  // ---------- locais ----------
  const locais = {
    async criar(clienteId: string, dados: DadosLocal): Promise<Local> {
      await obterCliente(clienteId);
      const l = criarLocal(dados, { ...ids(), clienteId }, relogio());
      await repos.locais.salvar(l);
      await auditar("local.criado", "local", l.id);
      return l;
    },
    async editar(id: string, dados: DadosLocal): Promise<Local> {
      const l = editarLocal(await obterLocal(id), dados, relogio());
      await repos.locais.salvar(l);
      await auditar("local.editado", "local", id);
      return l;
    },
    obter: obterLocal,
    async doCliente(clienteId: string): Promise<Local[]> {
      return (await repos.locais.listar()).filter((l) => l.clienteId === clienteId).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    },
    tipos: TIPOS_LOCAL,
  };

  // ---------- projetos ----------
  const salvar = async (p: P.Projeto, acao: string, entidade: EntidadeAuditada = "projeto", entidadeId = p.id) => {
    await repos.projetos.salvar(p);
    await auditar(acao, entidade, entidadeId, `projeto=${p.numero}`);
    return p;
  };

  /** Lê, aplica uma regra pura e grava, em fila por projeto. */
  const alterar = (id: string, acao: string, regra: (p: P.Projeto, agora: Date) => P.Projeto | Promise<P.Projeto>, entidade?: EntidadeAuditada, entidadeId?: string) =>
    noProjeto(id, async () => salvar(await regra(await obterProjeto(id), relogio()), acao, entidade, entidadeId));

  const projetos = {
    modelos: () => modelos,

    async criar(d: { clienteId: string; localId: string; titulo: string; servicos: string[]; escopo?: string }): Promise<P.Projeto> {
      await obterCliente(d.clienteId);
      const local = await obterLocal(d.localId);
      if (local.clienteId !== d.clienteId)
        throw new ErroDeDominio("LOCAL_DE_OUTRO_CLIENTE", "Este local pertence a outro cliente.");
      const escolhidos = modelos.filter((m) => d.servicos.includes(m.id));
      const agora = relogio();
      const numeros = (await repos.projetos.listar()).map((p) => p.numero);
      const p = P.criarProjeto(
        { ...ids(), numero: P.proximoNumero(agora.getFullYear(), numeros), clienteId: d.clienteId, localId: d.localId, titulo: d.titulo, modelos: escolhidos, escopo: d.escopo, responsavelId: contexto.usuarioId },
        gerarId,
        agora,
      );
      return salvar(p, "projeto.criado");
    },
    obter: (id: string) => noProjeto(id, () => obterProjeto(id)),
    async listar(): Promise<P.Projeto[]> {
      return (await repos.projetos.listar()).sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm));
    },
    renomear: (id: string, titulo: string) => alterar(id, "projeto.editado", (p, t) => P.renomear(p, titulo, t)),
    definirPrevisao: (id: string, inicio?: string, entrega?: string) =>
      alterar(id, "projeto.previsao", (p, t) => P.definirPrevisao(p, inicio || undefined, entrega || undefined, t)),
    definirEscopo: (id: string, escopo: string) => alterar(id, "projeto.escopo", (p, t) => P.definirEscopo(p, escopo, t)),
    definirResponsavelTecnico: (id: string, texto: string) =>
      alterar(id, "projeto.responsavel_tecnico", (p, t) => P.definirResponsavelTecnico(p, texto, t)),

    incluirItem: (id: string, d: P.DadosItem) => alterar(id, "projeto.item", (p, t) => P.incluirItem(p, d, gerarId(), t)),
    editarItem: (id: string, itemId: string, d: Partial<P.DadosItem>) => alterar(id, "projeto.item", (p, t) => P.editarItem(p, itemId, d, t)),
    removerItem: (id: string, itemId: string) => alterar(id, "projeto.item", (p, t) => P.removerItem(p, itemId, t)),
    aplicarItensCalculados: (id: string, origem: "calculadora" | "diagrama", itens: P.ItemCalculado[]) =>
      alterar(id, `projeto.itens_${origem}`, (p, t) => P.aplicarItensCalculados(p, origem, itens, gerarId, t)),

    /** Calcula, guarda a entrada no projeto e aplica os itens sugeridos (só os desta calculadora). */
    aplicarCalculo: (id: string, tipo: TipoCalculo, entrada: unknown) =>
      alterar(id, `projeto.calculo_${tipo}`, (p, t) => {
        const r = calcular(tipo, entrada);
        return P.aplicarItensCalculados(P.registrarCalculo(p, tipo, entrada, t), "calculadora", r.itens, gerarId, t, `${tipo}:`);
      }),
    calcular: (tipo: TipoCalculo, entrada: unknown) => calcular(tipo, entrada),

    salvarDiagrama: (id: string, d: Diagrama) =>
      alterar(id, "projeto.diagrama_salvo", (p, t) => {
        validarEstrutura(d);
        return P.salvarDiagrama(p, d, t);
      }),
    /** Abre um .drawio e junta ao desenho (abaixo do que já existe; nada é apagado). */
    async importarDrawio(id: string, arquivo: string): Promise<{ aparelhos: number; ligacoes: number; ignorados: number }> {
      const r = await lerDrawio(arquivo, gerarId);
      await alterar(id, "projeto.drawio_importado", (p, t) => P.salvarDiagrama(p, acrescentarAoDiagrama(p.diagrama ?? diagramaVazio(), r.diagrama), t));
      return { aparelhos: r.diagrama.nos.length, ligacoes: r.diagrama.ligacoes.length, ignorados: r.ignorados };
    },
    /** Plano de endereçamento (IP e VLAN). */
    salvarRedes: (id: string, redes: RD.RedeIp[]) =>
      alterar(id, "projeto.redes_salvas", (p, t) => P.salvarRedes(p, redes.map((r) => ({ ...r, id: r.id || gerarId() })), t)),
    /** Confere IP e VLAN dos equipamentos do projeto contra o plano. */
    async conferirEnderecamento(id: string): Promise<string[]> {
      const p = await obterProjeto(id);
      return RD.conferirEnderecamento(p.redes ?? [], (await repos.ativos.listar()).filter((a) => a.projetoId === id && a.status !== "descartado"));
    },
    /** Gera os itens do orçamento a partir do diagrama salvo (só os itens "diagrama:"). */
    aplicarDiagrama: (id: string) =>
      alterar(id, "projeto.itens_diagrama", (p, t) => P.aplicarItensCalculados(p, "diagrama", itensDoDiagrama(p.diagrama ?? diagramaVazio()), gerarId, t, "diagrama:")),

    emitirDocumento: (id: string) =>
      alterar(id, "documento.emitido", async (p, t) => {
        P.validarParaEmissao(p);
        const hash = await sha256Hex(P.conteudoDoDocumento(p.numero, p.escopo, p.itens));
        return P.emitirDocumento(p, hash, t);
      }, "documento"),
    registrarAprovacao: (id: string, d: { referenciaOrcamento: string; versaoDocumento: number; observacao?: string }) =>
      alterar(id, "projeto.aprovado", (p, t) => P.registrarAprovacao(p, d, t)),
    registrarRecusa: (id: string, motivo: string) => alterar(id, "projeto.recusado", (p, t) => P.registrarRecusa(p, motivo, t)),
    iniciarExecucao: (id: string) => alterar(id, "projeto.execucao_iniciada", P.iniciarExecucao),
    pausar: (id: string, motivo: string) => alterar(id, "projeto.pausado", (p, t) => P.pausar(p, motivo, t)),
    retomar: (id: string) => alterar(id, "projeto.retomado", P.retomar),
    concluir: (id: string) => alterar(id, "projeto.concluido", P.concluirProjeto),
    cancelar: (id: string, motivo: string) => alterar(id, "projeto.cancelado", (p, t) => P.cancelar(p, motivo, t)),
    reabrir: (id: string) => alterar(id, "projeto.reaberto", P.reabrir),

    resumo(p: P.Projeto) {
      const agora = relogio();
      return { progresso: P.progresso(p), atrasadas: P.etapasAtrasadas(p, agora).length, atrasado: P.projetoAtrasado(p, agora) };
    },
  };

  // ---------- etapas ----------
  const naEtapa = (acao: string, regra: (p: P.Projeto, etapaId: string, agora: Date) => P.Projeto) =>
    (projetoId: string, etapaId: string) => alterar(projetoId, acao, (p, t) => regra(p, etapaId, t), "etapa", etapaId);

  const etapas = {
    /** Devolve também os avisos de ordem (etapas anteriores ainda pendentes); a ordem é livre. */
    async iniciar(projetoId: string, etapaId: string): Promise<{ projeto: P.Projeto; avisos: string[] }> {
      const projeto = await alterar(projetoId, "etapa.iniciada", (p, t) => P.iniciarEtapa(p, etapaId, t), "etapa", etapaId);
      const avisos = P.etapasAnterioresPendentes(projeto, etapaId).map((e) => `"${e.nome}" ainda não foi concluída.`);
      return { projeto, avisos };
    },
    concluir: naEtapa("etapa.concluida", P.concluirEtapa),
    reabrir: naEtapa("etapa.reaberta", P.reabrirEtapa),
    bloquear: (projetoId: string, etapaId: string, motivo: string) =>
      alterar(projetoId, "etapa.bloqueada", (p, t) => P.bloquearEtapa(p, etapaId, motivo, t), "etapa", etapaId),
    naoSeAplica: (projetoId: string, etapaId: string, justificativa: string) =>
      alterar(projetoId, "etapa.nao_se_aplica", (p, t) => P.marcarNaoSeAplica(p, etapaId, justificativa, t), "etapa", etapaId),
    definirPrevisao: (projetoId: string, etapaId: string, inicio?: string, fim?: string) =>
      alterar(projetoId, "etapa.previsao", (p, t) => P.definirPrevisaoEtapa(p, etapaId, inicio || undefined, fim || undefined, t), "etapa", etapaId),
    anotar: (projetoId: string, etapaId: string, texto: string) =>
      alterar(projetoId, "etapa.anotada", (p, t) => P.anotarEtapa(p, etapaId, texto, t), "etapa", etapaId),
    marcarItem: (projetoId: string, etapaId: string, itemId: string, feito: boolean) =>
      alterar(projetoId, feito ? "etapa.item_marcado" : "etapa.item_desmarcado", (p, t) => P.marcarItemChecklist(p, etapaId, itemId, feito, t), "etapa", etapaId),
    acrescentarItem: (projetoId: string, etapaId: string, texto: string) =>
      alterar(projetoId, "etapa.item_acrescentado", (p, t) => P.acrescentarItemChecklist(p, etapaId, texto, gerarId(), t), "etapa", etapaId),

    /** A foto deve chegar já sem EXIF/GPS (a interface recomprime a imagem antes). */
    async anexarFoto(projetoId: string, etapaId: string, foto: { conteudo: Uint8Array; tipoMime: string; legenda?: string }) {
      return alterar(projetoId, "etapa.foto_anexada", async (p, t) => {
        const fotoId = gerarId();
        const meta = { id: fotoId, legenda: foto.legenda ?? "", tiradaEm: t.toISOString(), bytes: foto.conteudo.byteLength, sha256: foto.conteudo.byteLength ? await sha256Hex(foto.conteudo) : "", tipoMime: foto.tipoMime };
        const atualizado = P.anexarFoto(p, etapaId, meta, t);
        await arquivos.gravar(P.caminhoDaFoto(p, etapaId, fotoId), foto.conteudo, foto.tipoMime);
        return atualizado;
      }, "etapa", etapaId);
    },
    async removerFoto(projetoId: string, etapaId: string, fotoId: string) {
      return alterar(projetoId, "etapa.foto_removida", async (p, t) => {
        const atualizado = P.removerFoto(p, etapaId, fotoId, t);
        await arquivos.remover(P.caminhoDaFoto(p, etapaId, fotoId));
        return atualizado;
      }, "etapa", etapaId);
    },
    lerFoto: (p: P.Projeto, etapaId: string, fotoId: string) => arquivos.ler(P.caminhoDaFoto(p, etapaId, fotoId)),
  };

  // ---------- exportações ----------
  const contextoLista = async (p: P.Projeto) => {
    const [cliente, local] = await Promise.all([obterCliente(p.clienteId), obterLocal(p.localId)]);
    return {
      nomeCliente: cliente.nome,
      nomeLocal: local.nome,
      tipoLocal: TIPOS_LOCAL[local.tipo],
      ...(cliente.empresa ? { cnpj: cliente.empresa.cnpj, razaoSocial: cliente.empresa.razaoSocial } : {}),
      ...(cliente.vinculoOrcamento ? { idNoOrcamento: cliente.vinculoOrcamento.clienteId } : {}),
    };
  };

  const exportacoes = {
    async drawio(id: string): Promise<string> {
      const p = await obterProjeto(id);
      return paraDrawio(p.diagrama ?? diagramaVazio(), `${p.numero} · ${p.titulo}`);
    },
    async listaJson(projetoId: string, versao: number): Promise<string> {
      const p = await obterProjeto(projetoId);
      const lista = listaParaOrcamento(p, versao, await contextoLista(p));
      await auditar("documento.exportado", "documento", p.id, `projeto=${p.numero};versao=${versao};formato=json`);
      return JSON.stringify(lista, null, 2);
    },
    async listaCsv(projetoId: string, versao: number): Promise<string> {
      const p = await obterProjeto(projetoId);
      const lista = listaParaOrcamento(p, versao, await contextoLista(p));
      await auditar("documento.exportado", "documento", p.id, `projeto=${p.numero};versao=${versao};formato=csv`);
      return listaParaOrcamentoCsv(lista);
    },
    cronogramaCsv: async (projetoId: string) => cronogramaCsv(await obterProjeto(projetoId)),
    agendaIcs: async (projetoId: string) => agendaIcs(await obterProjeto(projetoId), relogio()),
    checklistMarkdown: async (projetoId: string) => checklistMarkdown(await obterProjeto(projetoId)),
  };

  const auditoria = {
    async listar(): Promise<EventoAuditoria[]> {
      return (await repos.auditoria.listar()).sort((a, b) => b.quando.localeCompare(a.quando));
    },
  };

  // ---------- plantas (fase 4) ----------
  const plantaDe = async (projetoId: string, plantaId: string) => {
    const pl = (await obterProjeto(projetoId)).plantas?.find((x) => x.id === plantaId);
    if (!pl) throw new ErroDeDominio("PLANTA_INEXISTENTE", "Planta não encontrada.");
    return pl;
  };
  const naPlanta = (projetoId: string, plantaId: string, acao: string, regra: (pl: PL.Planta) => PL.Planta) =>
    alterar(projetoId, `planta.${acao}`, (p, t) => P.alterarPlanta(p, plantaId, regra, t));

  const plantas = {
    /** A imagem já chega pronta (JPEG/PNG, sem metadados); PDF é convertido na tela. */
    /** `metrosPorPixel`: escala que já vem do arquivo (DXF com unidade). */
    adicionar: (projetoId: string, d: { nome: string; conteudo: Uint8Array; tipoMime: string; largura: number; altura: number; metrosPorPixel?: number }) =>
      alterar(projetoId, "planta.adicionada", async (p, t) => {
        if (d.conteudo.byteLength === 0 || d.conteudo.byteLength > 8 * 1024 * 1024)
          throw new ErroDeDominio("PLANTA_INVALIDA", "A imagem da planta precisa ter até 8 MB.");
        const pl = PL.novaPlanta({ id: gerarId(), nome: d.nome, tipoMime: d.tipoMime, largura: d.largura, altura: d.altura, sha256: await sha256Hex(d.conteudo), ...(d.metrosPorPixel ? { metrosPorPixel: d.metrosPorPixel } : {}) }, p.plantas?.length ?? 0, t);
        const novo = P.incluirPlanta(p, pl, t);
        await arquivos.gravar(P.caminhoDaPlanta(p, pl.id), d.conteudo, d.tipoMime);
        return novo;
      }),
    remover: (projetoId: string, plantaId: string) =>
      alterar(projetoId, "planta.removida", async (p, t) => {
        const novo = P.excluirPlanta(p, plantaId, t);
        await arquivos.remover(P.caminhoDaPlanta(p, plantaId));
        return novo;
      }),
    ler: (p: P.Projeto, plantaId: string) => arquivos.ler(P.caminhoDaPlanta(p, plantaId)),
    renomear: (projetoId: string, plantaId: string, nome: string) => naPlanta(projetoId, plantaId, "renomeada", (pl) => ({ ...pl, nome: nome.trim() || pl.nome })),
    calibrar: (projetoId: string, plantaId: string, a: PL.Coordenada, b: PL.Coordenada, metros: number) =>
      naPlanta(projetoId, plantaId, "escala", (pl) => PL.calibrar(pl, a, b, metros)),
    marcarPonto: (projetoId: string, plantaId: string, d: Omit<PL.PontoPlanta, "id" | "noId">) =>
      naPlanta(projetoId, plantaId, "ponto_marcado", (pl) => PL.marcarPonto(pl, { ...d, id: gerarId() })),
    alterarPonto: (projetoId: string, plantaId: string, pontoId: string, d: Partial<Omit<PL.PontoPlanta, "id">>) =>
      naPlanta(projetoId, plantaId, "ponto_alterado", (pl) => PL.alterarPonto(pl, pontoId, d)),
    removerPonto: (projetoId: string, plantaId: string, pontoId: string) => naPlanta(projetoId, plantaId, "ponto_removido", (pl) => PL.removerPonto(pl, pontoId)),
    async distancia(projetoId: string, plantaId: string, aId: string, bId: string): Promise<number> {
      return PL.distancia(await plantaDe(projetoId, plantaId), aId, bId);
    },
    /** Cria no diagrama os aparelhos dos pontos ainda não ligados a um aparelho. */
    levarAoDiagrama: (projetoId: string, plantaId: string) =>
      alterar(projetoId, "planta.levada_ao_diagrama", (p, t) => {
        const pl = p.plantas?.find((x) => x.id === plantaId);
        if (!pl) throw new ErroDeDominio("PLANTA_INEXISTENTE", "Planta não encontrada.");
        const r = PL.levarAoDiagrama(pl, p.diagrama ?? diagramaVazio(), gerarId);
        return P.alterarPlanta(P.salvarDiagrama(p, r.diagrama, t), plantaId, () => r.planta, t);
      }),
  };

  // ---------- ativos (fase 5) ----------
  const obterAtivo = (id: string) => achar(repos.ativos.obter(id), "ATIVO_NAO_ENCONTRADO", "Ativo não encontrado.");
  const salvarAtivo = async (a: AT.Ativo, acao: string) => {
    await repos.ativos.salvar(a);
    await auditar(acao, "ativo", a.id, `ativo=${a.codigo}`);
    return a;
  };
  const conferirVinculos = async (d: { clienteId: string; localId: string; projetoId?: string }) => {
    await obterCliente(d.clienteId);
    if ((await obterLocal(d.localId)).clienteId !== d.clienteId) throw new ErroDeDominio("LOCAL_DE_OUTRO_CLIENTE", "Este local é de outro cliente.");
    if (d.projetoId && (await obterProjeto(d.projetoId)).clienteId !== d.clienteId)
      throw new ErroDeDominio("PROJETO_DE_OUTRO_CLIENTE", "Este projeto é de outro cliente.");
  };
  const novoAtivo = async (d: AT.DadosAtivo) => {
    const codigo = AT.proximoCodigo((await repos.ativos.listar()).map((a) => a.codigo));
    return AT.criarAtivo(d, { ...ids(), codigo }, relogio());
  };

  /** Reconhece pelo MAC (ou pelo IP, sem MAC) e só preenche IP/MAC/fabricante vazios. */
  const juntarHosts = async (hosts: AT.HostDescoberto[], destino: { clienteId: string; localId: string; projetoId?: string }) => {
    const resumo = { novos: 0, atualizados: 0 };
    for (const h of hosts) {
      const doCliente = await listarAtivos({ clienteId: destino.clienteId });
      const existente = doCliente.find((a) => (h.mac && a.mac === h.mac) || (!h.mac && !a.mac && a.ip === h.ip));
      if (existente) {
        await salvarAtivo(AT.editarAtivo(existente, { ip: h.ip, ...(existente.fabricante ? {} : { fabricante: h.fabricante }), ...(existente.mac ? {} : { mac: h.mac }) }, relogio()), "ativo.editado");
        resumo.atualizados++;
      } else {
        await salvarAtivo(await novoAtivo({ ...destino, tipo: "outro", nome: `${h.fabricante || "Dispositivo"} ${h.ip}`, ip: h.ip, mac: h.mac, fabricante: h.fabricante }), "ativo.cadastrado");
        resumo.novos++;
      }
    }
    return resumo;
  };
  const listarAtivos = (filtro: { clienteId?: string; projetoId?: string } = {}) => ativos.listar(filtro);
  const ativos = {
    async cadastrar(d: AT.DadosAtivo): Promise<AT.Ativo> {
      await conferirVinculos(d);
      return salvarAtivo(await novoAtivo(d), "ativo.cadastrado");
    },
    async editar(id: string, d: Partial<Omit<AT.DadosAtivo, "clienteId">>): Promise<AT.Ativo> {
      const a = await obterAtivo(id);
      if (d.localId) await conferirVinculos({ clienteId: a.clienteId, localId: d.localId });
      return salvarAtivo(AT.editarAtivo(a, d, relogio()), "ativo.editado");
    },
    async mudarStatus(id: string, status: AT.StatusAtivo, motivo = ""): Promise<AT.Ativo> {
      return salvarAtivo(AT.mudarStatus(await obterAtivo(id), status, motivo, relogio()), `ativo.${status}`);
    },
    async registrarEvento(id: string, evento: string): Promise<AT.Ativo> {
      return salvarAtivo(AT.registrarEvento(await obterAtivo(id), evento, relogio()), "ativo.evento");
    },
    obter: obterAtivo,
    async porCodigo(codigo: string): Promise<AT.Ativo> {
      const c = codigo.trim().toUpperCase();
      return achar(repos.ativos.listar().then((l) => l.find((a) => a.codigo === c)), "ATIVO_NAO_ENCONTRADO", `Nenhum ativo com a etiqueta ${c}.`);
    },
    async listar(filtro: { clienteId?: string; projetoId?: string } = {}): Promise<AT.Ativo[]> {
      return (await repos.ativos.listar())
        .filter((a) => (!filtro.clienteId || a.clienteId === filtro.clienteId) && (!filtro.projetoId || a.projetoId === filtro.projetoId))
        .sort((a, b) => a.codigo.localeCompare(b.codigo));
    },
    /** Cria ativos para os aparelhos do diagrama que ainda não têm ativo. */
    async doDiagrama(projetoId: string): Promise<number> {
      const p = await obterProjeto(projetoId);
      const candidatos = AT.candidatosDoDiagrama(p.diagrama ?? diagramaVazio(), await ativos.listar({ projetoId }));
      for (const c of candidatos) {
        await salvarAtivo(await novoAtivo({ clienteId: p.clienteId, localId: p.localId, projetoId, noId: c.noId, tipo: c.tipo, nome: c.nome }), "ativo.cadastrado");
      }
      return candidatos.length;
    },
    /** Varredura do Nmap: reconhece pelo MAC (ou pelo IP, sem MAC) e só atualiza IP/MAC/fabricante vazios. */
    async importarNmap(xml: string, destino: { clienteId: string; localId: string; projetoId?: string }) {
      await conferirVinculos(destino);
      return juntarHosts(AT.lerNmapXml(xml), destino);
    },
    /** Nmap (XML) ou Fing (CSV/JSON): o tipo é reconhecido pelo conteúdo. */
    async importarVarredura(texto: string, destino: { clienteId: string; localId: string; projetoId?: string }) {
      await conferirVinculos(destino);
      const { origem, hosts } = AT.lerVarredura(texto);
      return { origem, ...(await juntarHosts(hosts, destino)) };
    },
    /** Dois CSVs para o NetBox: aparelhos e endereços IP (prefixo pelo plano de endereçamento do projeto). */
    async netboxCsv(filtro: { clienteId?: string; projetoId?: string } = {}): Promise<{ dispositivos: string; ips: string }> {
      const lista = await ativos.listar(filtro);
      const locaisPorId = new Map((await repos.locais.listar()).map((l) => [l.id, l.nome]));
      const redesPorProjeto = new Map((await repos.projetos.listar()).map((p) => [p.id, p.redes ?? []]));
      const redeDoAtivo = new Map(lista.map((a) => [a.ip, a.projetoId ? redesPorProjeto.get(a.projetoId) ?? [] : []]));
      return {
        dispositivos: AT.netboxDispositivosCsv(lista, (id) => locaisPorId.get(id) ?? ""),
        ips: AT.netboxIpsCsv(lista, (ip) => RD.prefixoDoIp(redeDoAtivo.get(ip) ?? [], ip)),
      };
    },
    async inventarioCsv(filtro: { clienteId?: string; projetoId?: string } = {}): Promise<string> {
      const locaisPorId = new Map((await repos.locais.listar()).map((l) => [l.id, l.nome]));
      return AT.inventarioCsv(await ativos.listar(filtro), (id) => locaisPorId.get(id) ?? "");
    },
    async garantiaVencendo(dias = 30): Promise<AT.Ativo[]> {
      return AT.garantiaVencendo(await repos.ativos.listar(), relogio().toISOString().slice(0, 10), dias);
    },
  };

  // ---------- cofre (fase 6) ----------
  /** A chave só existe na memória enquanto o cofre está aberto; tranca sozinho após 5 min sem uso. */
  const TRANCA_APOS_MS = 5 * 60_000;
  let aberto: { chave: CryptoKey; ultimoUso: number } | undefined;
  const lerChave = () => repos.cofre.obter(CF.idDaChave(contexto.organizacaoId)) as Promise<CF.ChaveCofre | undefined>;
  const exigirChave = async () => achar(lerChave(), "COFRE_NAO_CRIADO", "O cofre ainda não foi criado.");
  const chaveAberta = (): CryptoKey => {
    const agora = relogio().getTime();
    if (aberto && agora - aberto.ultimoUso > TRANCA_APOS_MS) aberto = undefined;
    if (!aberto) throw new ErroDeDominio("COFRE_TRANCADO", "Abra o cofre com a senha mestra.");
    aberto.ultimoUso = agora;
    return aberto.chave;
  };
  const abrirCom = (chave: CryptoKey) => { aberto = { chave, ultimoUso: relogio().getTime() }; };
  const segredosCifrados = async () => (await repos.cofre.listar()).filter((r): r is CF.SegredoCifrado => r.tipo === "segredo");
  const obterSegredo = async (id: string) => {
    const r = await repos.cofre.obter(id);
    if (!r || r.tipo !== "segredo") throw new ErroDeDominio("SEGREDO_NAO_ENCONTRADO", "Acesso não encontrado no cofre.");
    return r;
  };

  const cofre = {
    async estado() {
      return { criado: !!(await lerChave()), aberto: !!aberto && relogio().getTime() - aberto.ultimoUso <= TRANCA_APOS_MS };
    },
    /** Devolve o código de recuperação: mostrar UMA vez e pedir para guardar fora do celular. */
    async criar(senha: string): Promise<string> {
      if (await lerChave()) throw new ErroDeDominio("COFRE_JA_CRIADO", "O cofre já existe. Use a senha mestra.");
      const { registro, codigo, chave } = await CF.criarChave(contexto.organizacaoId, senha, relogio());
      await repos.cofre.salvar(registro);
      abrirCom(chave);
      await auditar("cofre.criado", "cofre", registro.id);
      return codigo;
    },
    async abrir(senha: string): Promise<void> {
      const r = await exigirChave();
      try {
        abrirCom(await CF.abrirComSenha(r, senha));
      } catch (e) {
        await auditar("cofre.senha_errada", "cofre", r.id);
        throw e;
      }
    },
    trancar() { aberto = undefined; },
    async trocarSenha(atual: string, nova: string): Promise<void> {
      const r = await CF.trocarSenha(await exigirChave(), atual, nova, relogio());
      await repos.cofre.salvar(r);
      await auditar("cofre.senha_trocada", "cofre", r.id);
    },
    async recuperar(codigo: string, nova: string): Promise<string> {
      const atual = await exigirChave();
      const { registro, codigo: novo } = await CF.recuperar(atual, codigo, nova, relogio());
      await repos.cofre.salvar(registro);
      abrirCom(await CF.abrirComSenha(registro, nova));
      await auditar("cofre.recuperado", "cofre", registro.id);
      return novo;
    },
    async salvar(d: CF.ConteudoSegredo & { id?: string; clienteId: string; localId?: string; ativoId?: string }): Promise<string> {
      const chave = chaveAberta();
      const { id: idExistente, clienteId, localId, ativoId, ...conteudo } = d;
      CF.validarConteudo(conteudo);
      await obterCliente(clienteId);
      if (localId && (await obterLocal(localId)).clienteId !== clienteId) throw new ErroDeDominio("LOCAL_DE_OUTRO_CLIENTE", "Este local é de outro cliente.");
      if (ativoId && (await obterAtivo(ativoId)).clienteId !== clienteId) throw new ErroDeDominio("ATIVO_DE_OUTRO_CLIENTE", "Este ativo é de outro cliente.");
      const anterior = idExistente ? await obterSegredo(idExistente) : undefined;
      const ref = anterior ?? ids();
      const quando = relogio().toISOString();
      const limpo = { rotulo: conteudo.rotulo.trim(), usuario: conteudo.usuario.trim(), senha: conteudo.senha, endereco: conteudo.endereco.trim(), observacoes: conteudo.observacoes.trim() };
      const registro: CF.SegredoCifrado = {
        tipo: "segredo", id: ref.id, organizacaoId: ref.organizacaoId, clienteId,
        ...(localId ? { localId } : {}), ...(ativoId ? { ativoId } : {}),
        conteudo: await CF.cifrarSegredo(chave, ref, limpo),
        criadoEm: anterior?.criadoEm ?? quando, atualizadoEm: quando,
      };
      await repos.cofre.salvar(registro);
      await auditar(anterior ? "cofre.segredo_alterado" : "cofre.segredo_criado", "cofre", registro.id);
      return registro.id;
    },
    /** Lista sem as senhas (só nome do acesso, usuário e endereço). */
    async listar(filtro: { clienteId?: string; ativoId?: string } = {}) {
      const chave = chaveAberta();
      const lista = (await segredosCifrados()).filter((s) => (!filtro.clienteId || s.clienteId === filtro.clienteId) && (!filtro.ativoId || s.ativoId === filtro.ativoId));
      const saida = [];
      for (const s of lista) {
        const { senha: _omitida, ...visivel } = await CF.decifrarSegredo(chave, s);
        saida.push({ id: s.id, clienteId: s.clienteId, localId: s.localId, ativoId: s.ativoId, ...visivel, atualizadoEm: s.atualizadoEm });
      }
      return saida.sort((a, b) => a.rotulo.localeCompare(b.rotulo));
    },
    /** Mostra a senha. Fica registrado na auditoria quem viu e quando (sem a senha). */
    async revelar(id: string): Promise<CF.ConteudoSegredo> {
      const chave = chaveAberta();
      const c = await CF.decifrarSegredo(chave, await obterSegredo(id));
      await auditar("cofre.segredo_revelado", "cofre", id);
      return c;
    },
    async remover(id: string): Promise<void> {
      chaveAberta();
      await obterSegredo(id);
      await repos.cofre.remover(id);
      await auditar("cofre.segredo_removido", "cofre", id);
    },
  };

  // ---------- as-built (fase 6) ----------
  const asBuilt = {
    /**
     * Dados do documento "como construído" (sem as imagens, que a tela prepara).
     * Senhas só entram se pedido E com o cofre aberto; fica na auditoria.
     */
    async dados(projetoId: string, opcoes: { incluirSenhas?: boolean } = {}) {
      const p = await obterProjeto(projetoId);
      if (!["em_execucao", "concluido"].includes(p.status))
        throw new ErroDeDominio("ASBUILT_ANTES_DA_EXECUCAO", "O as-built documenta o que foi instalado: gere a partir da execução.");
      const [cliente, local, ativosDoProjeto] = [await obterCliente(p.clienteId), await obterLocal(p.localId), await ativos.listar({ projetoId })];
      const d = p.diagrama ?? diagramaVazio();
      const nomeNo = new Map(d.nos.map((n) => [n.id, n.rotulo || TIPOS_NO[n.tipo].nome]));
      const ligacoes = d.ligacoes.map((l) => ({ de: nomeNo.get(l.origem) ?? "?", para: nomeNo.get(l.destino) ?? "?", tipo: TIPOS_LIGACAO[l.tipo], metros: l.metros }));
      let acessos: { rotulo: string; usuario: string; senha: string; endereco: string; onde: string }[] | undefined;
      if (opcoes.incluirSenhas) {
        chaveAberta();
        const codigoDoAtivo = new Map(ativosDoProjeto.map((a) => [a.id, a.codigo]));
        acessos = [];
        for (const s of (await segredosCifrados()).filter((x) => x.clienteId === p.clienteId && (!x.localId || x.localId === p.localId))) {
          const c = await CF.decifrarSegredo(chaveAberta(), s);
          acessos.push({ rotulo: c.rotulo, usuario: c.usuario, senha: c.senha, endereco: c.endereco, onde: (s.ativoId && codigoDoAtivo.get(s.ativoId)) || "" });
        }
        await auditar("cofre.senhas_no_asbuilt", "projeto", p.id, `acessos=${acessos.length}`);
      }
      await auditar("projeto.asbuilt_gerado", "projeto", p.id);
      return {
        projeto: p, nomeCliente: cliente.nome, nomeLocal: local.nome, tipoLocal: TIPOS_LOCAL[local.tipo],
        geradoEm: relogio().toISOString(), ativos: ativosDoProjeto, ligacoes, ...(acessos ? { acessos } : {}),
      };
    },
  };

  // ---------- chamados e preventivas (fase 7) ----------
  const obterChamado = (id: string) => achar(repos.chamados.obter(id), "CHAMADO_NAO_ENCONTRADO", "Chamado não encontrado.");
  const filaChamados = new Map<string, Promise<unknown>>();
  /** Uma alteração por vez em cada chamado (dois toques rápidos não se atropelam). */
  const alterarChamado = (id: string, acao: string, regra: (c: CH.Chamado) => CH.Chamado | Promise<CH.Chamado>): Promise<CH.Chamado> => {
    const anterior = filaChamados.get(id) ?? Promise.resolve();
    const atual = anterior.catch(() => undefined).then(async () => {
      const c = await regra(await obterChamado(id));
      await repos.chamados.salvar(c);
      await auditar(`chamado.${acao}`, "chamado", id, `chamado=${c.numero}`);
      return c;
    });
    filaChamados.set(id, atual);
    return atual;
  };
  let filaNumeracao: Promise<unknown> = Promise.resolve();
  const abrirComNumero = (d: CH.DadosChamado): Promise<CH.Chamado> => {
    const r = filaNumeracao.catch(() => undefined).then(async () => {
      const agora = relogio();
      const numero = CH.proximoNumeroChamado(agora.getUTCFullYear(), (await repos.chamados.listar()).map((c) => c.numero));
      const c = CH.abrirChamado(d, { ...ids(), numero }, agora);
      await repos.chamados.salvar(c);
      await auditar("chamado.aberto", "chamado", c.id, `chamado=${c.numero}`);
      return c;
    });
    filaNumeracao = r;
    return r;
  };
  const conferirLocalEAtivos = async (clienteId: string, localId: string, ativoIds: string[] = []) => {
    await obterCliente(clienteId);
    if ((await obterLocal(localId)).clienteId !== clienteId) throw new ErroDeDominio("LOCAL_DE_OUTRO_CLIENTE", "Este local é de outro cliente.");
    for (const a of ativoIds) if ((await obterAtivo(a)).clienteId !== clienteId) throw new ErroDeDominio("ATIVO_DE_OUTRO_CLIENTE", "Este ativo é de outro cliente.");
  };

  const chamados = {
    async abrir(d: CH.DadosChamado): Promise<CH.Chamado> {
      await conferirLocalEAtivos(d.clienteId, d.localId, d.ativoIds);
      return abrirComNumero(d);
    },
    obter: obterChamado,
    async listar(filtro: { clienteId?: string; ativoId?: string; abertos?: boolean } = {}): Promise<CH.Chamado[]> {
      return (await repos.chamados.listar())
        .filter((c) => (!filtro.clienteId || c.clienteId === filtro.clienteId) && (!filtro.ativoId || c.ativoIds.includes(filtro.ativoId)) && (!filtro.abertos || !["resolvido", "fechado"].includes(c.status)))
        .sort((a, b) => b.numero.localeCompare(a.numero));
    },
    async fila(): Promise<CH.Chamado[]> {
      return CH.filaDeAtendimento(await repos.chamados.listar(), relogio());
    },
    sla: (c: CH.Chamado) => CH.situacaoSla(c, relogio()),
    iniciar: (id: string) => alterarChamado(id, "iniciado", (c) => CH.iniciarAtendimento(c, relogio())),
    acompanhar: (id: string, texto: string) => alterarChamado(id, "acompanhado", (c) => CH.acompanhar(c, texto, relogio())),
    aguardarCliente: (id: string, motivo: string) => alterarChamado(id, "aguardando_cliente", (c) => CH.aguardarCliente(c, motivo, relogio())),
    retomar: (id: string) => alterarChamado(id, "retomado", (c) => CH.retomar(c, relogio())),
    reabrir: (id: string, motivo: string) => alterarChamado(id, "reaberto", (c) => CH.reabrir(c, motivo, relogio())),
    fechar: (id: string) => alterarChamado(id, "fechado", (c) => CH.fechar(c, relogio())),
    /** Resolve e registra a solução no histórico de cada equipamento do chamado. */
    async resolver(id: string, solucao: string): Promise<CH.Chamado> {
      const c = await alterarChamado(id, "resolvido", (x) => CH.resolver(x, solucao, relogio()));
      for (const a of c.ativoIds) {
        const ativo = await repos.ativos.obter(a);
        if (ativo) await repos.ativos.salvar(AT.registrarEvento(ativo, `Chamado ${c.numero}: ${c.solucao}`, relogio()));
      }
      return c;
    },
    /** Teste de banda do iperf3 (JSON) vira acompanhamento do tipo medição. */
    async medicaoIperf3(id: string, json: string, trecho = ""): Promise<CH.Chamado> {
      const m = CH.lerIperf3(json);
      const texto = `Teste de banda${trecho.trim() ? ` (${trecho.trim()})` : ""}: ${String(m.mbps).replace(".", ",")} Mbps · ${m.protocolo} · ${m.segundos} s`;
      return alterarChamado(id, "medicao", (c) => CH.acompanhar(c, texto, relogio(), "medicao"));
    },
    /** Chamados no formato da API do GLPI ({"input": [...]}), sem dados de quem pediu. */
    async glpiJson(): Promise<string> {
      return CH.chamadosGlpiJson(await chamados.listar());
    },
    /** Captura do Wireshark: cifrada no aparelho com a chave do cofre (precisa estar aberto) e com prazo de guarda. */
    async anexarCaptura(id: string, nome: string, bytes: Uint8Array): Promise<CH.Chamado> {
      CA.validarArquivoCaptura(nome, bytes);
      const chave = chaveAberta();
      return alterarChamado(id, "captura_anexada", async (c) => {
        const capturaId = gerarId();
        const { iv, cifra } = await CA.cifrarCaptura(chave, { organizacaoId: c.organizacaoId, chamadoId: c.id, capturaId }, bytes);
        const novo = CA.anexarCaptura(c, { id: capturaId, nome, bytes: bytes.byteLength, sha256: await sha256Hex(bytes), iv }, relogio());
        await arquivos.gravar(CA.caminhoDaCaptura(c, capturaId), cifra, "application/octet-stream");
        return novo;
      });
    },
    /** Decifra para abrir no Wireshark. Fica na auditoria quem baixou. */
    async baixarCaptura(id: string, capturaId: string): Promise<{ nome: string; bytes: Uint8Array }> {
      const chave = chaveAberta();
      const c = await obterChamado(id);
      const cap = c.capturas?.find((x) => x.id === capturaId);
      if (!cap) throw new ErroDeDominio("CAPTURA_INEXISTENTE", "Captura não encontrada.");
      const cifra = await arquivos.ler(CA.caminhoDaCaptura(c, capturaId));
      if (!cifra) throw new ErroDeDominio("CAPTURA_INDISPONIVEL", "O arquivo não está neste aparelho. Conecte à internet e tente de novo.");
      const bytes = await CA.decifrarCaptura(chave, { organizacaoId: c.organizacaoId, chamadoId: c.id, capturaId, iv: cap.iv }, cifra);
      if ((await sha256Hex(bytes)) !== cap.sha256) throw new ErroDeDominio("CAPTURA_ADULTERADA", "A captura não confere com a original.");
      await auditar("chamado.captura_baixada", "chamado", id, `chamado=${c.numero}`);
      return { nome: cap.nome, bytes };
    },
    removerCaptura: (id: string, capturaId: string) =>
      alterarChamado(id, "captura_removida", async (c) => {
        const novo = CA.retirarCaptura(c, capturaId, "removida", relogio());
        await arquivos.remover(CA.caminhoDaCaptura(c, capturaId));
        return novo;
      }),
    /** Apaga as capturas com prazo vencido (roda ao abrir a tela de chamados). Não precisa do cofre. */
    async apagarCapturasVencidas(): Promise<number> {
      const agora = relogio();
      let n = 0;
      for (const c of await repos.chamados.listar()) {
        for (const cap of CA.capturasVencidas(c, agora)) {
          await alterarChamado(c.id, "captura_vencida", async (x) => {
            const novo = CA.retirarCaptura(x, cap.id, "vencida", agora);
            await arquivos.remover(CA.caminhoDaCaptura(x, cap.id));
            return novo;
          });
          n++;
        }
      }
      return n;
    },
    async csv(): Promise<string> {
      const nomeCliente = new Map((await repos.clientes.listar()).map((c) => [c.id, c.nome]));
      const cab = ["numero", "cliente", "tipo", "titulo", "prioridade", "status", "aberto_em", "respondido_em", "resolvido_em", "sla_solucao_estourado", "solucao"];
      const campo = (v: string) => { const x = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v; return /[";\r\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };
      const linhas = (await chamados.listar()).map((c) => [c.numero, nomeCliente.get(c.clienteId) ?? "", CH.NOMES_TIPO_CHAMADO[c.tipo], c.titulo, CH.NOMES_PRIORIDADE[c.prioridade], CH.NOMES_STATUS_CHAMADO[c.status], c.abertoEm, c.respondidoEm ?? "", c.resolvidoEm ?? "", CH.situacaoSla(c, relogio()).solucao.estourado ? "sim" : "não", c.solucao].map(campo).join(";"));
      return "\uFEFF" + [cab.join(";"), ...linhas].join("\r\n") + "\r\n";
    },
  };

  const planos = {
    async criar(d: CH.DadosPlano): Promise<CH.PlanoManutencao> {
      await conferirLocalEAtivos(d.clienteId, d.localId, d.ativoIds);
      const p = CH.criarPlano(d, ids(), relogio());
      await repos.planos.salvar(p);
      await auditar("plano.criado", "plano", p.id);
      return p;
    },
    async listar(clienteId?: string): Promise<CH.PlanoManutencao[]> {
      return (await repos.planos.listar()).filter((p) => !clienteId || p.clienteId === clienteId).sort((a, b) => a.proxima.localeCompare(b.proxima));
    },
    async ativar(id: string, ativo: boolean): Promise<void> {
      const p = await achar(repos.planos.obter(id), "PLANO_NAO_ENCONTRADO", "Plano não encontrado.");
      await repos.planos.salvar({ ...p, ativo, atualizadoEm: relogio().toISOString() });
      await auditar(ativo ? "plano.ativado" : "plano.pausado", "plano", id);
    },
    /**
     * Abre o chamado preventivo de cada plano vencido (data ≤ hoje) e agenda o próximo.
     * Idempotente: plano com preventiva ainda aberta não gera outra.
     */
    async gerarVencidos(): Promise<CH.Chamado[]> {
      const agora = relogio();
      const hoje = agora.toISOString().slice(0, 10);
      const abertos = (await chamados.listar({ abertos: true })).filter((c) => c.planoId);
      const criados: CH.Chamado[] = [];
      for (const p of (await repos.planos.listar()).filter((x) => x.ativo && x.proxima <= hoje)) {
        if (abertos.some((c) => c.planoId === p.id)) continue;
        criados.push(await abrirComNumero({ clienteId: p.clienteId, localId: p.localId, ativoIds: p.ativoIds, planoId: p.id, tipo: "preventiva", titulo: p.titulo, descricao: p.descricao, urgencia: 1, impacto: 2 }));
        await repos.planos.salvar(CH.avancarPlano(p, hoje, agora));
      }
      return criados;
    },
  };

  // ---------- monitoramento (fase 8) ----------
  const obterMonitor = (id: string) => achar(repos.monitores.obter(id), "MONITOR_NAO_ENCONTRADO", "Monitor não encontrado.");
  let filaProcessamento: Promise<unknown> = Promise.resolve();
  const DIA = 86_400_000;

  /** Aplica as leituras na ordem; queda abre chamado (sem duplicar), volta registra no chamado. */
  const processar = (leituras: MO.Leitura[]) => {
    const r = filaProcessamento.catch(() => undefined).then(async () => {
      const resumo = { leituras: leituras.length, ignoradas: 0, quedas: 0, chamadosAbertos: 0, voltas: 0 };
      const porChave = new Map((await repos.monitores.listar()).map((m) => [m.chave, m]));
      for (const l of [...leituras].sort((a, b) => a.quando.localeCompare(b.quando))) {
        const m = porChave.get(l.chave);
        if (!m) { resumo.ignoradas++; continue; }
        let { monitor, evento } = MO.aplicarLeitura(m, l);
        if (monitor === m) continue;
        const chamadoAberto = monitor.chamadoId ? await repos.chamados.obter(monitor.chamadoId) : undefined;
        const aindaAberto = chamadoAberto && !["resolvido", "fechado"].includes(chamadoAberto.status);
        const hora = new Date(l.quando).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
        if (evento.tipo === "caiu") {
          resumo.quedas++;
          if (aindaAberto) {
            await chamados.acompanhar(chamadoAberto.id, `Monitoramento: caiu de novo às ${hora}.`);
          } else {
            const c = await abrirComNumero({
              clienteId: monitor.clienteId, localId: monitor.localId, ativoIds: monitor.ativoId ? [monitor.ativoId] : [],
              tipo: "incidente", titulo: `Fora do ar: ${monitor.nome}`, descricao: `Aberto pelo monitoramento (Uptime Kuma) às ${hora}.`, urgencia: 3, impacto: 2,
            });
            monitor = { ...monitor, chamadoId: c.id };
            resumo.chamadosAbertos++;
          }
        } else if (evento.tipo === "voltou") {
          resumo.voltas++;
          if (aindaAberto) await chamados.acompanhar(chamadoAberto.id, `Monitoramento: voltou a responder às ${hora}, após ${evento.minutosFora} min fora.`);
        }
        porChave.set(monitor.chave, monitor);
        await repos.monitores.salvar(monitor);
      }
      if (resumo.quedas || resumo.voltas) await auditar("monitor.leituras", "monitor", "lote", `quedas=${resumo.quedas};voltas=${resumo.voltas}`);
      return resumo;
    });
    filaProcessamento = r;
    return r;
  };

  const monitoramento = {
    async cadastrar(d: MO.DadosMonitor): Promise<MO.Monitor> {
      await conferirLocalEAtivos(d.clienteId, d.localId, d.ativoId ? [d.ativoId] : []);
      if ((await repos.monitores.listar()).some((m) => m.chave === d.chave.trim()))
        throw new ErroDeDominio("MONITOR_DUPLICADO", "Este monitor do Kuma já está cadastrado.");
      const m = MO.criarMonitor(d, ids(), relogio());
      await repos.monitores.salvar(m);
      await auditar("monitor.cadastrado", "monitor", m.id);
      return m;
    },
    async vincular(id: string, ativoId: string | undefined): Promise<void> {
      const m = await obterMonitor(id);
      if (ativoId) await conferirLocalEAtivos(m.clienteId, m.localId, [ativoId]);
      const { ativoId: _a, ...resto } = m;
      await repos.monitores.salvar({ ...resto, ...(ativoId ? { ativoId } : {}), atualizadoEm: relogio().toISOString() });
      await auditar("monitor.vinculado", "monitor", id);
    },
    async remover(id: string): Promise<void> {
      await obterMonitor(id);
      await repos.monitores.remover(id);
      await auditar("monitor.removido", "monitor", id);
    },
    /** Monitores do /metrics ainda não cadastrados, com o equipamento sugerido pelo IP. */
    async descobrir(metricas: string) {
      const ja = new Set((await repos.monitores.listar()).map((m) => m.chave));
      const ativosPorIp = new Map((await repos.ativos.listar()).filter((a) => a.ip).map((a) => [a.ip, a]));
      return MO.lerMetricasKuma(metricas).filter((k) => !ja.has(k.chave)).map((k) => ({ ...k, ativoSugerido: ativosPorIp.get(k.hostname) }));
    },
    /** Sem nuvem: cola/importa o /metrics e o estado de agora entra como leitura. */
    importarMetricas: (metricas: string) => processar(MO.leiturasDe(MO.lerMetricasKuma(metricas), relogio().toISOString())),
    processar,
    /** Com nuvem: busca o que o agente mandou desde a leitura mais antiga ainda não vista (máx. 7 dias). */
    async buscarDaNuvem() {
      if (!dep.fonteLeituras) throw new ErroDeDominio("MONITORAMENTO_SEM_NUVEM", "Ligue a nuvem para receber as leituras do agente.");
      const monitores = await repos.monitores.listar();
      const limite = new Date(relogio().getTime() - 7 * DIA).toISOString();
      const desde = monitores.reduce((min, m) => (m.ultimaLeitura && m.ultimaLeitura < min ? m.ultimaLeitura : min), relogio().toISOString());
      return processar(await dep.fonteLeituras.desde(monitores.some((m) => !m.ultimaLeitura) || desde < limite ? limite : desde));
    },
    async painel(clienteId?: string) {
      const agora = relogio();
      const fim = agora.toISOString();
      return (await repos.monitores.listar())
        .filter((m) => !clienteId || m.clienteId === clienteId)
        .map((m) => ({
          ...m,
          noAr24h: MO.tempoNoAr(m, new Date(agora.getTime() - DIA).toISOString(), fim),
          noAr7d: MO.tempoNoAr(m, new Date(agora.getTime() - 7 * DIA).toISOString(), fim),
        }))
        .sort((a, b) => Number(b.estado === "down") - Number(a.estado === "down") || a.nome.localeCompare(b.nome, "pt-BR"));
    },
    agentes: {
      disponivel: () => !!dep.agentes,
      listar: () => (dep.agentes ? dep.agentes.listar() : Promise.resolve([])),
      async criar(nome: string) {
        if (!dep.agentes) throw new ErroDeDominio("MONITORAMENTO_SEM_NUVEM", "Agentes só existem com a nuvem ligada.");
        if (!nome.trim()) throw new ErroDeDominio("AGENTE_SEM_NOME", "Dê um nome ao agente (ex.: VM Elitech, Restaurante Sabor).");
        const r = await dep.agentes.criar(nome.trim());
        await auditar("agente.criado", "monitor", r.id);
        return r;
      },
      async revogar(id: string) {
        if (!dep.agentes) throw new ErroDeDominio("MONITORAMENTO_SEM_NUVEM", "Agentes só existem com a nuvem ligada.");
        await dep.agentes.revogar(id);
        await auditar("agente.revogado", "monitor", id);
      },
    },
  };

  // ---------- portal do cliente, lado da equipe (fase 9) ----------
  const exigirPortal = () => {
    if (!dep.portal) throw new ErroDeDominio("PORTAL_SEM_NUVEM", "O portal do cliente só existe com a nuvem ligada.");
    return dep.portal;
  };
  let filaConversao: Promise<unknown> = Promise.resolve();
  const portal = {
    disponivel: () => !!dep.portal,
    /**
     * Pedidos do portal viram chamados na fila. Idempotente: se o chamado já existe (caiu a rede antes de marcar),
     * só marca a solicitação, sem abrir outro.
     */
    converterSolicitacoes(): Promise<CH.Chamado[]> {
      const r = filaConversao.catch(() => undefined).then(async () => {
        if (!dep.portal) return [];
        const criados: CH.Chamado[] = [];
        for (const s of await dep.portal.solicitacoesPendentes()) {
          let c = (await repos.chamados.listar()).find((x) => x.solicitacaoId === s.id);
          if (!c) {
            const local = await repos.locais.obter(s.localId);
            if (!local || local.clienteId !== s.clienteId) continue; // pedido incoerente: deixa para a equipe olhar
            const ativo = s.ativoId ? await repos.ativos.obter(s.ativoId) : undefined;
            c = await abrirComNumero({
              clienteId: s.clienteId, localId: s.localId, ativoIds: ativo && ativo.clienteId === s.clienteId ? [ativo.id] : [],
              solicitacaoId: s.id, tipo: "incidente", titulo: s.titulo, descricao: s.descricao, solicitante: "Portal do cliente", urgencia: s.urgencia, impacto: 2,
            });
            criados.push(c);
          }
          await dep.portal.marcarConvertida(s.id, c.id);
        }
        return criados;
      });
      filaConversao = r;
      return r;
    },
    aceites: (projetoId: string) => (dep.portal ? dep.portal.aceites(projetoId) : Promise.resolve([])),
    convites: (clienteId: string) => (dep.portal ? dep.portal.convites(clienteId) : Promise.resolve([])),
    async convidar(clienteId: string, email: string): Promise<void> {
      const p = exigirPortal();
      if (!emailValido(email)) throw new ErroDeDominio("EMAIL_INVALIDO", "E-mail inválido.");
      const c = await obterCliente(clienteId);
      if (c.anonimizadoEm) throw new ErroDeDominio("CLIENTE_ANONIMIZADO", "Cliente com dados eliminados não tem portal.");
      await p.convidar(clienteId, email.trim().toLowerCase());
      await auditar("portal.convite", "cliente", clienteId); // sem o e-mail na auditoria
    },
    async revogar(clienteId: string, email: string): Promise<void> {
      await exigirPortal().revogar(email.trim().toLowerCase());
      await auditar("portal.acesso_revogado", "cliente", clienteId);
    },
  };

  // ---------- catálogo do NetBox (fase 10) ----------
  const catalogo = {
    /** `deviceType`: o YAML da NetBox Device Type Library já convertido em objeto (a tela converte). */
    async importarNetbox(deviceType: unknown, escolha: { categoria: CategoriaCatalogo; tipoNo?: TipoNo; tipoItem?: TipoItem }): Promise<ItemCatalogoImportado> {
      const novo = itemDoDeviceType(deviceType, escolha, ids(), relogio());
      const igual = (await repos.catalogo.listar()).find((i) => i.fabricante.toLowerCase() === novo.fabricante.toLowerCase() && i.modelo.toLowerCase() === novo.modelo.toLowerCase());
      const item = igual ? { ...novo, id: igual.id, criadoEm: igual.criadoEm } : novo;
      await repos.catalogo.salvar(item);
      await auditar(igual ? "catalogo.atualizado" : "catalogo.importado", "catalogo", item.id);
      return item;
    },
    async listar(): Promise<ItemCatalogoImportado[]> {
      return (await repos.catalogo.listar()).sort((a, b) => `${a.fabricante} ${a.modelo}`.localeCompare(`${b.fabricante} ${b.modelo}`, "pt-BR"));
    },
    async remover(id: string): Promise<void> {
      await achar(repos.catalogo.obter(id), "CATALOGO_NAO_ENCONTRADO", "Modelo não encontrado.");
      await repos.catalogo.remover(id);
      await auditar("catalogo.removido", "catalogo", id);
    },
  };

  /** Montagem de rack (fase 11). A tela altera o rack com as regras de domain/rack e grava o rack inteiro. */
  const naListaDeRacks = (projetoId: string, acao: string, mudar: (racks: RK.Rack[], p: P.Projeto) => RK.Rack[]) =>
    alterar(projetoId, acao, (p, t) => P.salvarRacks(p, mudar(p.racks ?? [], p), t));
  const rackDe = (p: P.Projeto, rackId: string) => {
    const r = p.racks?.find((x) => x.id === rackId);
    if (!r) throw new ErroDeDominio("RACK_INEXISTENTE", "Rack não encontrado.");
    return r;
  };
  const racks = {
    async listar(projetoId: string): Promise<RK.Rack[]> {
      return (await obterProjeto(projetoId)).racks ?? [];
    },
    async criar(projetoId: string, d: { nome: string; tipo: RK.TipoRack; alturaU?: number; profundidadeMm?: number }): Promise<RK.Rack> {
      const novo = RK.novoRack({ ...d, id: gerarId() }, (await obterProjeto(projetoId)).racks?.length ?? 0);
      await naListaDeRacks(projetoId, "rack.criado", (rs) => [...rs, novo]);
      return novo;
    },
    salvar: (projetoId: string, rack: RK.Rack) =>
      naListaDeRacks(projetoId, "rack.salvo", (rs, p) => { rackDe(p, rack.id); return rs.map((r) => (r.id === rack.id ? rack : r)); }),
    remover: (projetoId: string, rackId: string) => naListaDeRacks(projetoId, "rack.removido", (rs) => rs.filter((r) => r.id !== rackId)),
    /** Traz do diagrama o que falta e monta pelas regras. */
    async montar(projetoId: string, rackId: string, doDiagrama = true) {
      let resumo: { adicionados: number; cabos?: number; espacos: number; trocouAltura?: { de: number; para: number } } = { adicionados: 0, espacos: 0 };
      await naListaDeRacks(projetoId, "rack.montado", (rs, p) => {
        let r = rackDe(p, rackId);
        let adicionados = 0;
        let cabos: number | undefined;
        if (doDiagrama && p.diagrama) {
          const x = RK.puxarDoDiagrama(r, p.diagrama, rs.filter((o) => o.id !== rackId), gerarId);
          r = x.rack;
          adicionados = x.adicionados;
          cabos = x.cabos;
        }
        const m = RK.montarAutomatico(r, gerarId);
        resumo = { adicionados, ...(cabos !== undefined ? { cabos } : {}), espacos: m.espacos, ...(m.trocouAltura ? { trocouAltura: m.trocouAltura } : {}) };
        return rs.map((o) => (o.id === rackId ? m.rack : o));
      });
      return resumo;
    },
    aplicarItens: (projetoId: string) =>
      alterar(projetoId, "projeto.itens_rack", (p, t) => P.aplicarItensCalculados(p, "diagrama", RK.itensDosRacks(p.racks ?? []), gerarId, t, "rack:")),
  };

  return { contexto, clientes, locais, projetos, etapas, exportacoes, auditoria, plantas, ativos, cofre, asBuilt, chamados, planos, monitoramento, portal, catalogo, racks };
}

export type Servicos = ReturnType<typeof criarServicos>;
