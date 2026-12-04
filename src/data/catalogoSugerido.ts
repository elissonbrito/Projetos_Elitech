import type { ItemCatalogo } from "../domain/catalogo";

/**
 * Catálogo sugerido, conferido na web em 03/12/2026 (fontes em cada item).
 * Não há preço de propósito: ele muda toda semana. Revise e troque à vontade.
 */
export const CATALOGO_SUGERIDO: ItemCatalogo[] = [
  // ---------- CFTV ----------
  {
    id: "intelbras-vip-1230-b-g4", categoria: "CFTV", tipoItem: "equipamento", tipoNo: "camera", fabricante: "Intelbras", modelo: "VIP 1230 B G4", codigo: "", unidade: "un",
    especificacoes: "Câmera IP bullet 2 MP (1080p); PoE 802.3af; IR 30 m; IP67",
    quandoUsar: "Externa, uso geral (fachada, estacionamento, perímetro).", confianca: "ficha",
    fonte: "https://backend.intelbras.com/sites/default/files/2025-06/Datasheet%20UNIFICADO%20-%20VIP%201230%20BD%20G4_0.pdf",
  },
  {
    id: "intelbras-vip-1230-d-g4", categoria: "CFTV", tipoItem: "equipamento", tipoNo: "camera", fabricante: "Intelbras", modelo: "VIP 1230 D G4", codigo: "", unidade: "un",
    especificacoes: "Câmera IP dome 2 MP (1080p); PoE 802.3af; IR 30 m",
    quandoUsar: "Interna (salão, caixa, corredor), visual discreto.", confianca: "ficha",
    fonte: "https://backend.intelbras.com/sites/default/files/2025-06/Datasheet%20UNIFICADO%20-%20VIP%201230%20BD%20G4_0.pdf",
  },
  {
    id: "intelbras-vip-3230-d-sl-g3", categoria: "CFTV", tipoItem: "equipamento", tipoNo: "camera", fabricante: "Intelbras", modelo: "VIP 3230 D SL G3", codigo: "", unidade: "un",
    especificacoes: "Câmera IP dome 2 MP Starlight; IR 30 m; PoE 802.3af ou 12 Vdc",
    quandoUsar: "Pouca luz (imagem colorida com menos iluminação). Confira o sensor na ficha.", confianca: "loja",
    fonte: "https://www.kabum.com.br/produto/1079328/kit-2-cameras-ip-2-megapixels-full-hd-30m-starlight-vip-3230-d-sl-g3-intelbras",
  },
  {
    id: "intelbras-nvd-1408-p", categoria: "CFTV", tipoItem: "equipamento", tipoNo: "nvr", fabricante: "Intelbras", modelo: "NVD 1408 P", codigo: "", unidade: "un",
    especificacoes: "NVR 8 canais com 8 portas PoE; câmeras até 4K; H.265+",
    quandoUsar: "Até 8 câmeras IP sem switch PoE à parte (instalação mais simples).", confianca: "ficha",
    fonte: "https://backend.intelbras.com/pt-br/gravador-digital-de-video-nvr-nvd-1408-p",
  },
  {
    id: "intelbras-nvd-1416", categoria: "CFTV", tipoItem: "equipamento", tipoNo: "nvr", fabricante: "Intelbras", modelo: "NVD 1416", codigo: "", unidade: "un",
    especificacoes: "NVR 16 canais; câmeras até 4K; 1 HD SATA; sem PoE (use switch PoE)",
    quandoUsar: "9 a 16 câmeras IP, junto com um switch PoE.", confianca: "ficha",
    fonte: "https://backend.intelbras.com/sites/default/files/2025-12/Datasheet%20NVD%201416.pdf",
  },
  {
    id: "intelbras-mhdx-1108-c", categoria: "CFTV", tipoItem: "equipamento", fabricante: "Intelbras", modelo: "MHDX 1108-C", codigo: "", unidade: "un",
    especificacoes: "DVR multi HD 8 canais (HDCVI, AHD, HDTVI e IP); HDMI e VGA; detecção de pessoas e veículos",
    quandoUsar: "Reaproveitar cabo coaxial / câmeras analógicas existentes.", confianca: "ficha",
    fonte: "https://backend.intelbras.com/sites/default/files/2024-03/datasheet-mhdx-1108-c-pt.pdf",
  },
  {
    id: "intelbras-mhdx-1116-c", categoria: "CFTV", tipoItem: "equipamento", fabricante: "Intelbras", modelo: "MHDX 1116-C", codigo: "", unidade: "un",
    especificacoes: "DVR multi HD 16 canais; detecção de pessoas e veículos",
    quandoUsar: "Até 16 câmeras analógicas/HDCVI.", confianca: "ficha",
    fonte: "https://www.intelbras.com/en/16-channel-digital-video-recorder-mhdx-1116-c",
  },
  {
    id: "hd-vigilancia", categoria: "CFTV", tipoItem: "equipamento", fabricante: "WD ou Seagate", modelo: "WD Purple / Seagate SkyHawk", codigo: "", unidade: "un",
    especificacoes: "HD próprio para gravação 24 h (linha de vigilância); capacidade pela calculadora de CFTV",
    quandoUsar: "Sempre em NVR/DVR. Evite HD de desktop comum: não é feito para gravar 24 h.", confianca: "loja",
    fonte: "https://www.kabum.com.br/produto/881485/nvr-nvd-1408-p-4k-ultra-hd-intelbras-gravador-video-via-rede-ip-com-tecnologia-poe-hd-2tb-purple",
  },
  // ---------- Rede ----------
  {
    id: "intelbras-sg-1002-poe-l2", categoria: "Rede", tipoItem: "equipamento", tipoNo: "switch_poe", fabricante: "Intelbras", modelo: "SG 1002 PoE L2+", codigo: "", unidade: "un",
    especificacoes: "Switch gerenciável 8 portas Gigabit PoE+ (802.3af/at) + 2 SFP",
    quandoUsar: "Câmeras e APs com VLAN e gerência (empresa, condomínio).", confianca: "ficha",
    fonte: "https://www.intelbras.com/pt-br/switch-gerenciavel-8-portas-gigabit-e-2-portas-sfp-sg-1002-poe-l2",
  },
  {
    id: "intelbras-sf-900-hi-poe", categoria: "Rede", tipoItem: "equipamento", tipoNo: "switch_poe", fabricante: "Intelbras", modelo: "SF 900 Hi-PoE", codigo: "4760040", unidade: "un",
    especificacoes: "Switch não gerenciável 9 portas Fast Ethernet, 8 PoE+ (802.3af/at)",
    quandoUsar: "CFTV simples (câmeras 2 MP não precisam de Gigabit). Não serve para AP Wi-Fi 6 rápido.", confianca: "ficha",
    fonte: "https://www.intelbras.com/en/switch-9-ports-fast-ethernet-8-poe-ports-sf-900-hi-poe",
  },
  {
    id: "intelbras-sg-1002-mr-l2", categoria: "Rede", tipoItem: "equipamento", tipoNo: "switch", fabricante: "Intelbras", modelo: "SG 1002 MR L2+", codigo: "4760041", unidade: "un",
    especificacoes: "Switch gerenciável 8 portas Gigabit + 2 mini-GBIC; sem PoE",
    quandoUsar: "Rede de computadores com VLAN, sem alimentar aparelhos.", confianca: "ficha",
    fonte: "https://www.intelbras.com/pt-br/switch-gerenciavel-com-8-portas-giga-2-portas-mini-gbic-sg-1002-mr-l2",
  },
  {
    id: "tplink-er605", categoria: "Rede", tipoItem: "equipamento", tipoNo: "roteador", fabricante: "TP-Link", modelo: "Omada ER605 (V2)", codigo: "", unidade: "un",
    especificacoes: "Roteador VPN corporativo Omada (multi-WAN)",
    quandoUsar: "Duas internets, VPN para acesso remoto e gerência junto com APs Omada.", confianca: "ficha",
    fonte: "https://support.omadanetworks.com/br/product/er605",
  },
  // ---------- Wi-Fi ----------
  {
    id: "intelbras-ap-360", categoria: "Wi-Fi", tipoItem: "equipamento", tipoNo: "ap", fabricante: "Intelbras", modelo: "AP 360", codigo: "4750009", unidade: "un",
    especificacoes: "Access point Wi-Fi 4 (300 Mbps); até 630 mW; cobre até 400 m² (fabricante)",
    quandoUsar: "Cobertura ampla com pouca velocidade (área externa, depósito). Para muitos usuários, prefira Wi-Fi 6.", confianca: "ficha",
    fonte: "https://www.intelbras.com/pt-br/access-point-corporativo-com-gerenciamento-centralizado-ap-360",
  },
  {
    id: "intelbras-ap-1250-ac-max", categoria: "Wi-Fi", tipoItem: "equipamento", tipoNo: "ap", fabricante: "Intelbras", modelo: "AP 1250 AC Max", codigo: "4750042", unidade: "un",
    especificacoes: "Access point Wi-Fi 5 dual band, alta potência, com gerenciamento",
    quandoUsar: "Escritório e comércio com muitos aparelhos.", confianca: "loja",
    fonte: "https://www.casasbahia.com.br/access-point-corporativo-ap-1250-ac-max-dual-band-com-gerenciamento-4750042-intelbras/p/1570148160",
  },
  {
    id: "intelbras-ap-1800-ax", categoria: "Wi-Fi", tipoItem: "equipamento", tipoNo: "ap", fabricante: "Intelbras", modelo: "AP 1800 AX", codigo: "", unidade: "un",
    especificacoes: "Access point Wi-Fi 6",
    quandoUsar: "Alta densidade de usuários. Estava esgotado em loja na pesquisa: confirme estoque.", confianca: "loja",
    fonte: "https://www.kabum.com.br/produto/568593/access-point-ap-1800-ax",
  },
  {
    id: "tplink-eap610", categoria: "Wi-Fi", tipoItem: "equipamento", tipoNo: "ap", fabricante: "TP-Link", modelo: "Omada EAP610", codigo: "", unidade: "un",
    especificacoes: "Access point Wi-Fi 6 AX1800 de teto; gerência Omada",
    quandoUsar: "Alternativa Wi-Fi 6 com gerência em nuvem grátis. Confira a revisão (V4) e a homologação Anatel.", confianca: "loja",
    fonte: "https://kabum.com.br/produto/388006/access-point-tp-link-eap610-ax1800-1775mbps-omada-wi-fi-6-montavel-em-teto",
  },
  // ---------- Cabeamento ----------
  {
    id: "furukawa-gigalan-cat6", categoria: "Cabeamento", tipoItem: "material", fabricante: "Furukawa", modelo: "GigaLan U/UTP CAT6 24 AWG", codigo: "23400142", unidade: "cx",
    especificacoes: "Cabo de rede CAT6 U/UTP 4 pares, caixa de 305 m",
    quandoUsar: "Cabeamento profissional (empresa, câmeras IP, APs). Código varia com a cor.", confianca: "loja",
    fonte: "https://store.intcomex.com/en-xpe/Product/Detail/228793",
  },
  {
    id: "furukawa-sohoplus-cat6", categoria: "Cabeamento", tipoItem: "material", fabricante: "Furukawa", modelo: "Soho Plus CAT6", codigo: "23400187", unidade: "cx",
    especificacoes: "Cabo de rede CAT6 U/UTP 24 AWG cobre, caixa de 305 m (preto)",
    quandoUsar: "Residência e pequeno comércio (linha de entrada da Furukawa).", confianca: "loja",
    fonte: "https://kabum.com.br/produto/109966/cabo-de-rede-cat-6-furukawa-sohoplus-305-metros-preto-23400187",
  },
  {
    id: "furukawa-patch-panel-24", categoria: "Cabeamento", tipoItem: "material", fabricante: "Furukawa", modelo: "Patch panel Multilan CAT6 24 portas", codigo: "35030015", unidade: "un",
    especificacoes: "Patch panel CAT6 modular 24 portas (1U)",
    quandoUsar: "Organizar o rack: os cabos chegam no patch panel e vão ao switch por patch cord.", confianca: "loja",
    fonte: "https://www.magazineluiza.com.br/busca/patch+gigalan+cat+6/",
  },
  // ---------- Energia ----------
  {
    id: "intelbras-snb-1500", categoria: "Energia", tipoItem: "equipamento", tipoNo: "nobreak", fabricante: "Intelbras", modelo: "SNB 1500 VA", codigo: "", unidade: "un",
    especificacoes: "Nobreak senoidal bivolt 1500 VA",
    quandoUsar: "Rack com NVR, switch PoE e roteador. Dimensione pela calculadora de energia.", confianca: "ficha",
    fonte: "https://www.intelbras.com/pt-br/nobreak-senoidal-bivolt-snb-1500",
  },
  // ---------- Alarme (linha 8000 sem fio: só conversa entre si) ----------
  {
    id: "intelbras-amt-8000", categoria: "Alarme", tipoItem: "equipamento", tipoNo: "alarme", fabricante: "Intelbras", modelo: "AMT 8000", codigo: "", unidade: "un",
    especificacoes: "Central de alarme monitorada sem fio; 64 zonas; 16 partições; 915–928 MHz",
    quandoUsar: "Alarme sem quebrar parede. Sensores precisam ser da linha 8000.", confianca: "ficha",
    fonte: "https://backend.intelbras.com/sites/default/files/2021-05/datasheet-unificado-sistema-8000-slim-pt.pdf",
  },
  {
    id: "intelbras-ivp-8000-pet", categoria: "Alarme", tipoItem: "equipamento", tipoNo: "alarme", fabricante: "Intelbras", modelo: "IVP 8000 PET", codigo: "", unidade: "un",
    especificacoes: "Sensor infravermelho passivo sem fio, uso interno; 90°; imune a pet até 20 kg; instalar até 2,2 m",
    quandoUsar: "Ambientes internos com cachorro ou gato.", confianca: "ficha",
    fonte: "https://www.intelbras.com/pt-br/sensor-de-movimento-infravermelho-passivo-sem-fio-ivp-8000-pet",
  },
  {
    id: "intelbras-xas-8000", categoria: "Alarme", tipoItem: "equipamento", tipoNo: "alarme", fabricante: "Intelbras", modelo: "XAS 8000", codigo: "", unidade: "un",
    especificacoes: "Sensor magnético de abertura sem fio (portas e janelas)",
    quandoUsar: "Cada porta e janela de acesso.", confianca: "ficha",
    fonte: "https://backend.intelbras.com/sites/default/files/2021-05/datasheet-unificado-sistema-8000-slim-pt.pdf",
  },
  {
    id: "intelbras-xss-8000", categoria: "Alarme", tipoItem: "equipamento", tipoNo: "alarme", fabricante: "Intelbras", modelo: "XSS 8000", codigo: "", unidade: "un",
    especificacoes: "Sirene sem fio da linha 8000",
    quandoUsar: "Sirene longe da central, sem cabo.", confianca: "ficha",
    fonte: "https://www.intelbras.com/pt-br/ajuda-download/download/sensor-infravermelho-passivo-ivp-8000-pet",
  },
  {
    id: "intelbras-xac-8000", categoria: "Alarme", tipoItem: "equipamento", fabricante: "Intelbras", modelo: "XAC 8000", codigo: "", unidade: "un",
    especificacoes: "Controle remoto da linha 8000",
    quandoUsar: "Armar e desarmar sem teclado.", confianca: "ficha",
    fonte: "https://www.intelbras.com/pt-br/ajuda-download/download/sensor-infravermelho-passivo-ivp-8000-pet",
  },
  // ---------- Portão (deslizante) ----------
  {
    id: "ppa-dz-rio", categoria: "Portão", tipoItem: "equipamento", tipoNo: "portao", fabricante: "PPA", modelo: "DZ Rio 600 kg 1/3 HP", codigo: "", unidade: "kit",
    especificacoes: "Motor deslizante até 600 kg, 1/3 HP",
    quandoUsar: "Portão pesado ou de uso frequente. Confira tensão (127/220 V).", confianca: "ranking",
    fonte: "https://guiaomelhor.com.br/qual-o-melhor-motor-para-portao-deslizante",
  },
  {
    id: "garen-kdz-fit", categoria: "Portão", tipoItem: "equipamento", tipoNo: "portao", fabricante: "Garen", modelo: "KDZ Fit", codigo: "", unidade: "kit",
    especificacoes: "Motor deslizante (linha de entrada)",
    quandoUsar: "Residência com portão leve e uso moderado.", confianca: "ranking",
    fonte: "https://guiaomelhor.com.br/qual-o-melhor-motor-para-portao-deslizante",
  },
  {
    id: "rossi-dz-nano", categoria: "Portão", tipoItem: "equipamento", tipoNo: "portao", fabricante: "Rossi", modelo: "DZ Nano 600 kg 1/4", codigo: "", unidade: "kit",
    especificacoes: "Motor deslizante até 600 kg, 1/4 HP, com 3 m de cremalheira",
    quandoUsar: "Custo-benefício em residência; central mais simples.", confianca: "loja",
    fonte: "https://www.kabum.com.br/produto/414373/motor-para-portao-eletronico-rossi-deslizante-dz-nano-1-4-600kg-3-metros-de-cremalheira-127v",
  },
];
