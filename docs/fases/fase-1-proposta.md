# Elitech · Plataforma de projetos — Fase 1 (proposta, aguardando aprovação)

**Sistema independente.** Não usa, não copia e não altera o `elitech-orcamentos`; ele serviu só de
referência de estilo (domínio puro, casos de uso, repositórios trocáveis, BDD em pt-BR).

## Decisões já tomadas (02/12/2026)
- Plataforma **independente** nesta pasta (`Elitech_projetos`), com código, banco e repositório próprios. Nada é feito no `elitech-orcamentos`.
- **Multiempresa já na Fase 1**: `organizacoes`, `membros`, `organizacao_id` em todas as tabelas.
- **PWA + fila offline na Fase 1**; etapas em **ordem livre** (aviso quando fora de ordem, sem bloquear).
- **O projeto vem antes do orçamento.** A plataforma não faz orçamento: o projeto gera um **documento de
  levantamento técnico** (escopo + lista de equipamentos, materiais e serviços com quantidades) que serve
  de base para o orçamento final, feito fora da plataforma.

## Fluxo
Visita/levantamento → projeto técnico (etapas, calculadoras, diagrama, planta) → **documento para orçamento** →
orçamento final (fora) → cliente aprova (registro na plataforma) → execução por etapas → as-built → manutenção.

## 1. Modelo de dados do módulo 1 (projetos e etapas)

### Domínio (`src/domain/`)

```ts
// local.ts — um cliente pode ter vários locais (casa, loja, filial)
type TipoLocal = "residencia" | "restaurante" | "comercio" | "escritorio" | "condominio" | "outro";
interface Local { id; clienteId; nome; endereco; tipo: TipoLocal; observacoes; criadoEm; anonimizadoEm? }

// modeloEtapas.ts — "receita" de etapas por tipo de serviço (dado, editável na UI)
interface ModeloEtapas { id; categoriaId; nome /* "CFTV", "Rede estruturada" */; versao; etapas: ModeloEtapa[] }
interface ModeloEtapa { chave; nome; ordem; checklist: { texto; obrigatorio }[]; exigeFoto: boolean }

// projeto.ts
type StatusProjeto =
  | "levantamento"        // visita, medições, fotos, desenho
  | "aguardando_aprovacao" // documento gerado e orçamento enviado (fora da plataforma)
  | "aprovado" | "em_execucao" | "pausado" | "concluido" | "recusado" | "cancelado";
type StatusEtapa   = "pendente" | "em_andamento" | "bloqueada" | "concluida" | "nao_se_aplica";

interface Projeto {
  id; numero /* PRJ-2026-0001 */; clienteId; localId; titulo;
  tiposServico: string[] /* "cftv", "rede"… */; escopo /* texto do que o cliente pediu */;
  status: StatusProjeto; responsavelId?;
  necessidades: ItemNecessario[];          // vira a lista do documento para orçamento
  documentos: DocumentoGerado[];           // versões emitidas (imutáveis)
  aprovacao?: { em; referenciaOrcamento /* nº do orçamento externo */; observacao };
  previsaoInicio?; previsaoEntrega?; iniciadoEm?; concluidoEm?;
  etapas: Etapa[]; criadoEm; atualizadoEm;
}
interface Etapa {
  id; frente /* "CFTV" */; modeloChave; nome; ordem; status: StatusEtapa;
  responsavelId?; previstaPara?; iniciadaEm?; concluidaEm?; motivoBloqueio?;
  checklist: ItemChecklist[]; fotos: FotoEtapa[]; observacoes; atualizadaEm;
}
interface ItemChecklist { id; texto; obrigatorio; feito; feitoEm? }
interface FotoEtapa { id; caminho /* Storage */; legenda; tiradaEm; bytes; sha256; pendenteEnvio }

// o que o projeto precisa — sem preço (preço é do orçamento)
type TipoNecessidade = "equipamento" | "material" | "servico";
interface ItemNecessario {
  id; tipo: TipoNecessidade; itemCatalogoId?; descricao; unidade /* un, m, h, vb */; quantidade;
  origem: "manual" | "calculadora" | "diagrama"; observacao;
}
// cada emissão do documento é uma versão congelada (v1, v2…) com hash, para saber em qual o orçamento se baseou
interface DocumentoGerado { id; versao; emitidoEm; hashConteudo; itens: ItemNecessario[]; escopo }
```


### Regras (cada uma vira cenário Gherkin antes do código)
1. Projeto nasce de um cliente + local + tipos de serviço; recebe as etapas dos modelos escolhidos (status `levantamento`).
2. O documento para orçamento só é emitido com escopo preenchido e ao menos 1 item com quantidade > 0; cada emissão gera uma versão nova congelada (v1, v2…), a anterior não muda.
2a. Itens vindos de calculadora/diagrama são atualizados quando a origem muda; itens manuais nunca são sobrescritos.
2b. Aprovação registra data e a referência do orçamento externo e qual versão do documento foi usada; só então a execução começa.
3. Etapa só conclui com checklist obrigatório completo e, se `exigeFoto`, ao menos 1 foto.
4. Etapa bloqueada exige motivo; "não se aplica" exige justificativa e sai do cálculo de progresso.
5. Progresso = concluídas ÷ (total − não se aplica). Atraso = hoje > `previstaPara` e etapa não concluída.
6. Projeto só conclui com todas as etapas concluídas/N.A.; concluído/cancelado fica somente leitura (reabrir registra auditoria).
7. `previsaoEntrega ≥ previsaoInicio`.
8. Fotos: EXIF/GPS removidos no celular antes do envio (minimização LGPD); compressão para ~1600 px.
9. Auditoria: `projeto.criado`, `etapa.concluida` etc. só com ids e números, nunca nome/endereço.
10. LGPD: exportação do titular inclui locais e projetos; anonimização limpa `Local.endereco` e legendas.

Modelos padrão (seed): **CFTV** (visita, planta, instalação, configuração, testes, treinamento, entrega),
**Rede** (levantamento, projeto lógico, cabeamento, certificação/testes, configuração, documentação, entrega),
**Portão/alarme**, **Automação**, **Computadores/servidor**, **Software**, **Dados**, **Manutenção recorrente**.

### Casos de uso (`application/servicos.ts` → `projetos`, `locais`, `modelosEtapas`)
`criar`, `definirNecessidade`, `emitirDocumento` (PDF timbrado + CSV/JSON), `registrarAprovacao`, `registrarRecusa`,
`iniciar/pausar/concluir/cancelar/reabrir`,
`etapa.iniciar/concluir/bloquear/naoSeAplica`, `marcarItem`, `anexarFoto`, `removerFoto`,
`exportarCronogramaCsv` (GanttProject), `exportarChecklistMarkdown`, `exportarIcs` (agenda).
Alterações do mesmo projeto passam por uma fila (`projeto:{id}`) para não se sobrescreverem.

### Banco (`supabase/schema.sql`)
- Tabelas: `clientes`, `locais`, `catalogo_itens` (sem preço), `modelos_etapas`, `projetos` (etapas dentro do jsonb: um documento = sincronização offline simples; com 1 técnico o risco de conflito é baixo; mesclagem por `etapa.atualizadaEm`).
- Colunas geradas: `projetos.status`, `cliente_id`, `local_id`, `previsao_entrega`.
- **Multiempresa**: `organizacoes`, `membros(organizacao_id, usuario_id, papel)` e `organizacao_id` em **todas** as tabelas; RLS passa a ser "sou membro da organização" + `owner_id` como autor. Seed cria a organização "Elitech".
- Trigger: projeto `concluido`/`cancelado` não aceita update exceto reabertura; etapa concluída sem checklist obrigatório é recusada também no banco.
- Storage: bucket **privado** `projetos-fotos`, caminho `{organizacao_id}/{projeto_id}/{etapa_id}/{foto_id}.jpg`, RLS por organização, URLs assinadas de curta duração.

### UI (mobile first)
Lista de projetos (cartões com status, progresso e atraso) → Projeto (abas: Etapas · Itens · Documentos · Dados) →
Etapa (checklist com toque grande, botão "Tirar foto" com `capture="environment"`). Botão "Gerar documento para orçamento".
Playwright: novo projeto → levantamento com foto → itens → emitir documento → registrar aprovação → concluir etapas.

## 2. Ferramentas de referência — decisão

| Ferramenta | Decisão | Módulo | Como |
|---|---|---|---|
| draw.io (diagrams.net) | **Integrar (formato)** | 3, 4, 6 | Exportar/importar `.drawio` (XML mxGraph); o cliente abre/converte para Visio no próprio draw.io |
| Visio, Lucidchart | Só formato, via draw.io | 3 | Não gerar `.vsdx` nativo |
| LibreCAD | Inspiração / entrada | 4 | Planta entra como PDF/PNG/SVG exportado; sem ler DXF por ora |
| SketchUp | Ignorar | 4 | Pago; aceitar só a imagem exportada |
| Packet Tracer, GNS3, EVE-NG | Inspiração | 2, 3 | Regras de VLAN/endereçamento; nada embutido |
| UniFi Design Center, Omada Planner, NetSpot | Inspiração | 2 | Heurística de APs por área/usuários/paredes |
| JVSG, calculadoras Intelbras/Hikvision/Dahua | **Validação** | 2 | Casos "golden" conferidos e versionados nos `.feature` |
| Nmap | **Integrar (importação)** | 5 | Ler XML `-oX` → sugerir ativos (IP, MAC, fabricante) |
| Fing | Integrar se exportar CSV | 5 | Confirmar plano/licença atual antes |
| Wireshark, iperf3 | Anexo | 5, 7 | Texto/print/JSON (`iperf3 -J`) anexado ao chamado/ativo |
| Uptime Kuma | **Integrar (preferencial)** | 8 | Monitores "push" + `/metrics`; o agente leve fala com o Supabase |
| Zabbix, LibreNMS | Inspiração | 8 | Só se um cliente maior já usar |
| GLPI, Snipe-IT, NetBox | Inspiração + **exportação CSV/JSON** | 5, 7 | Campos de ativo/chamado/IPAM compatíveis com os importadores |
| Tailscale, WireGuard, RustDesk | Registro no ativo | 7 | Campo "acesso remoto": tipo + identificador; segredo só no cofre |
| Trello, Notion | Inspiração | 1 | Quadro por status, checklist por cartão |
| GanttProject | **Exportação** | 1 | CSV de tarefas importável + `.ics` para agenda |
| @xyflow/react 13.0.3 | Usar | 3 | MIT |
| @playwright/test 1.65.2 | Usar | todas | Apache-2.0 |
| vite-plugin-pwa 2.0.0 + Dexie 4.4.7 | Usar | transversal | MIT / Apache-2.0 — instalável + fila offline em IndexedDB |
| jsPDF (instalado 2.5.2; atual 4.2.1) | Atualizar | 6 | Versões antigas têm avisos de segurança; atualizar com testes dos PDFs |
| qrcode 1.5.4, @zxing/browser 0.2.1 | Usar | 5 | MIT — gerar e ler QR (ou `BarcodeDetector` nativo onde houver) |

Versões de npm conferidas em 02/12/2026. Ferramentas externas (Uptime Kuma, Fing, draw.io, fabricantes)
terão versão/licença/custo confirmados no início da fase que depender delas.

## 3. Exportações do projeto (decidido em 03/12/2026)
- **Proposta técnica para o cliente aprovar** (PDF no papel timbrado): escopo, itens, fotos, resultados das calculadoras e o diagrama, em linguagem simples.
- **Lista para o orçamento final** (CSV + JSON): itens com tipo, código do fabricante, unidade, quantidade e origem, num formato fixo e com versão.
- Os resultados das calculadoras e o diagrama entram no documento à medida que os módulos 2 a 4 ficarem prontos.

## 4. Catálogo técnico (pesquisa de 03/12/2026)
- **Base aberta escolhida:** NetBox Device Type Library (github.com/netbox-community/devicetype-library), licença **CC0** (domínio público), atualizada em 02/12/2026.
  Traz portas, PoE, altura em U, consumo e fonte de cada equipamento. Quantidade de modelos: Dahua 1000, Hikvision 299, Ubiquiti 210, MikroTik 118, TP-Link 98, Intelbras 8.
- **Lacunas:** a biblioteca não tem dados de CFTV (resolução, codec, taxa de bits) nem materiais (cabo, conector, eletroduto); esses campos e itens serão próprios da plataforma.
- **Intelbras:** não há API nem planilha pública; o catálogo será curado a partir das fichas técnicas e, se possível, de uma planilha do distribuidor. Não usar robô para copiar o site.
- **Open Icecat:** gratuito só para marcas patrocinadoras; não confirmei se Intelbras ou Hikvision estão lá. Fica como fonte secundária.
