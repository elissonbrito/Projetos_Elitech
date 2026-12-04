import type { ModeloEtapa, ModeloServico } from "../domain/modeloEtapas";

const obrigatorios = (...textos: string[]) => textos.map((texto) => ({ texto, obrigatorio: true }));
const opcionais = (...textos: string[]) => textos.map((texto) => ({ texto, obrigatorio: false }));

const etapa = (
  chave: string,
  nome: string,
  fase: ModeloEtapa["fase"],
  exigeFoto: boolean,
  checklist: ModeloEtapa["checklist"],
): ModeloEtapa => ({ chave, nome, fase, exigeFoto, checklist });

const entregaPadrao = (extra: string[] = []) =>
  etapa("entrega", "Entrega", "execucao", true, [
    ...obrigatorios("Demonstrar o funcionamento ao responsável", "Registrar aceite do cliente", ...extra),
    ...opcionais("Entregar contatos de suporte e garantia"),
  ]);

export const MODELOS_PADRAO: ModeloServico[] = [
  {
    id: "cftv",
    frente: "CFTV",
    descricao: "Câmeras, gravador (NVR/DVR), armazenamento e acesso remoto",
    etapas: [
      etapa("visita", "Visita técnica", "levantamento", true, [
        ...obrigatorios(
          "Entender com o responsável o que precisa ser monitorado",
          "Medir distâncias e caminhos do cabo",
          "Verificar pontos de energia e local do gravador",
          "Fotografar os locais das câmeras e do gravador",
        ),
        ...opcionais("Verificar internet disponível para acesso remoto"),
      ]),
      etapa("planta", "Planta e projeto", "levantamento", false, [
        ...obrigatorios("Marcar posição e ângulo de cada câmera", "Definir dias de gravação"),
        ...opcionais("Conferir nitidez necessária (detectar, reconhecer, identificar)"),
      ]),
      etapa("instalacao", "Instalação", "execucao", true, [
        ...obrigatorios("Passar e identificar os cabos", "Fixar câmeras e gravador", "Conectar e alimentar os equipamentos"),
        ...opcionais("Organizar o rack/caixa do gravador"),
      ]),
      etapa("configuracao", "Configuração", "execucao", false, [
        ...obrigatorios("Trocar senhas padrão (guardar no cofre)", "Atualizar firmware", "Configurar gravação e data/hora"),
        ...opcionais("Configurar acesso pelo celular do cliente"),
      ]),
      etapa("testes", "Testes", "execucao", true, [
        ...obrigatorios("Conferir imagem de dia e de noite", "Conferir gravação e reprodução"),
        ...opcionais("Testar acesso remoto fora da rede local"),
      ]),
      etapa("treinamento", "Treinamento", "execucao", false, [
        ...obrigatorios("Ensinar a ver ao vivo e a buscar gravações"),
        ...opcionais("Ensinar a exportar um trecho de vídeo"),
      ]),
      entregaPadrao(["Orientar sobre a placa de aviso de área monitorada (LGPD)"]),
    ],
  },
  {
    id: "rede",
    frente: "Rede estruturada",
    descricao: "Cabeamento, rack, switches, roteador e Wi-Fi",
    etapas: [
      etapa("levantamento", "Levantamento", "levantamento", true, [
        ...obrigatorios("Mapear pontos de rede e de Wi-Fi necessários", "Medir caminhos do cabo", "Fotografar o local do rack"),
        ...opcionais("Registrar provedor e plano de internet"),
      ]),
      etapa("projeto-logico", "Projeto lógico", "levantamento", false, [
        ...obrigatorios("Definir faixas de IP e VLANs", "Definir posição dos pontos de acesso Wi-Fi"),
      ]),
      etapa("cabeamento", "Cabeamento", "execucao", true, [
        ...obrigatorios("Passar e identificar os cabos", "Crimpar/conectorizar e organizar o rack"),
      ]),
      etapa("certificacao", "Certificação e testes", "execucao", false, [
        ...obrigatorios("Testar continuidade de todos os pontos", "Medir velocidade nos pontos principais"),
        ...opcionais("Anexar resultado do iperf3"),
      ]),
      etapa("configuracao", "Configuração", "execucao", false, [
        ...obrigatorios("Trocar senhas padrão (guardar no cofre)", "Configurar Wi-Fi e rede de visitantes"),
      ]),
      etapa("documentacao", "Documentação", "execucao", false, [
        ...obrigatorios("Atualizar diagrama e lista de pontos"),
      ]),
      entregaPadrao(),
    ],
  },
  {
    id: "portao-alarme",
    frente: "Portão e alarme",
    descricao: "Motores de portão, central de alarme, sensores e controle de acesso",
    etapas: [
      etapa("visita", "Visita técnica", "levantamento", true, obrigatorios("Medir portão e verificar estrutura", "Mapear áreas de sensores")),
      etapa("instalacao", "Instalação", "execucao", true, obrigatorios("Fixar e alimentar os equipamentos", "Ajustar fins de curso/sensores")),
      etapa("programacao", "Programação", "execucao", false, obrigatorios("Cadastrar controles/usuários", "Trocar senhas padrão (guardar no cofre)")),
      etapa("testes", "Testes", "execucao", true, obrigatorios("Testar abertura, fechamento e antiesmagamento", "Testar disparo e comunicação")),
      entregaPadrao(),
    ],
  },
  {
    id: "automacao",
    frente: "Automação",
    descricao: "Iluminação, tomadas, cenas e assistentes de voz",
    etapas: [
      etapa("visita", "Visita técnica", "levantamento", true, obrigatorios("Mapear circuitos e pontos a automatizar", "Verificar neutro e espaço nas caixas")),
      etapa("instalacao", "Instalação", "execucao", true, obrigatorios("Instalar módulos e interruptores")),
      etapa("configuracao", "Configuração de cenas", "execucao", false, obrigatorios("Criar cenas e rotinas combinadas")),
      entregaPadrao(),
    ],
  },
  {
    id: "computadores",
    frente: "Computadores e servidor",
    descricao: "Montagem, formatação, backup e servidores",
    etapas: [
      etapa("diagnostico", "Diagnóstico", "levantamento", false, obrigatorios("Registrar defeito ou necessidade", "Verificar backup existente")),
      etapa("execucao", "Execução", "execucao", false, obrigatorios("Executar o serviço combinado", "Configurar backup")),
      etapa("testes", "Testes", "execucao", false, obrigatorios("Testar funcionamento com o usuário")),
      entregaPadrao(),
    ],
  },
  {
    id: "software",
    frente: "Software e sites",
    descricao: "Sistemas sob medida, sites e aplicativos",
    etapas: [
      etapa("requisitos", "Requisitos", "levantamento", false, obrigatorios("Registrar objetivos e funcionalidades")),
      etapa("desenvolvimento", "Desenvolvimento", "execucao", false, obrigatorios("Entregar versão para validação")),
      etapa("homologacao", "Homologação", "execucao", false, obrigatorios("Registrar aprovação do cliente")),
      entregaPadrao(),
    ],
  },
  {
    id: "dados",
    frente: "Dados e dashboards",
    descricao: "BI, integrações e painéis",
    etapas: [
      etapa("requisitos", "Requisitos", "levantamento", false, obrigatorios("Mapear fontes de dados e indicadores")),
      etapa("modelagem", "Modelagem e painéis", "execucao", false, obrigatorios("Publicar painel para validação")),
      entregaPadrao(),
    ],
  },
  {
    id: "manutencao",
    frente: "Manutenção",
    descricao: "Visita preventiva de plano mensal",
    etapas: [
      etapa("preventiva", "Visita preventiva", "execucao", true, obrigatorios("Verificar equipamentos e gravação", "Limpar câmeras e organizar cabos", "Registrar o que foi feito")),
    ],
  },
];
