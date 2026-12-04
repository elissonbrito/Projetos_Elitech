# REA — Análise de engenharia reversa funcional das ferramentas de referência
**Plataforma Elitech de Projetos de TI** · versão 1 · 03/12/2026 · documento local (não publicado)

> **Método.** A análise usou só fontes legítimas: documentação pública, formatos de arquivo abertos ou
> documentados, APIs, código-fonte aberto e o comportamento visível das ferramentas.
> **Não** descompilamos nem contornamos proteções de softwares proprietários (Packet Tracer, SketchUp,
> Visio, JVSG, Fing…), porque os termos de uso proíbem. O objetivo é entender *o que* cada ferramenta resolve,
> *com quais regras e dados*, e decidir como a plataforma reaproveita isso, **integrada num só sistema**.
>
> **Independência.** A plataforma não depende do sistema de orçamento da Elitech. Ela só **exporta** a
> "Lista para orçamento" (CSV/JSON, formato aberto e versionado) e a "Proposta técnica" (PDF).
> Quem decide o que fazer com esses arquivos é você.

---

## 1. Visão integrada

As 27 ferramentas fazem, na prática, 7 trabalhos. A plataforma faz os 7 em cima de **um modelo de dados único**,
inspirado no NetBox (o mais maduro e aberto dos analisados):

```
Organização ─ Cliente ─ Local ─┬─ Planta (imagem/PDF/DXF) ── Pontos marcados (câmera, AP, tomada, rack)
                               │
                               ├─ Projeto ─ Etapas ─ Checklist / Fotos / Medições
                               │     ├─ Cálculos (CFTV, PoE, cabo, energia, Wi-Fi, rack)  ← regras dos fabricantes
                               │     ├─ Diagrama (nós + ligações)  ⇄ .drawio
                               │     └─ Itens necessários → Proposta técnica (PDF) + Lista para orçamento (CSV/JSON)
                               │
                               ├─ Ativos (equipamento, tipo, nº série, IP/MAC, VLAN, garantia, QR, acesso remoto)
                               │     ├─ Interfaces ─ Cabos ─ Endereços IP ─ VLANs      ← NetBox (DCIM/IPAM)
                               │     ├─ Anexos de diagnóstico (Nmap, iperf3, Wireshark, Fing) ← importação
                               │     └─ Monitor (ping/HTTP/porta) ⇄ Uptime Kuma
                               │
                               └─ Chamados / Visitas / Planos de manutenção           ← GLPI / Snipe-IT
Cofre (AES-GCM no navegador): senhas de NVR, Wi-Fi, roteador, acesso remoto — fora de tudo acima.
```

| Trabalho | Ferramentas de referência | Módulo da plataforma |
|---|---|---|
| Desenhar topologia | draw.io, Visio, Lucidchart | 3 · Diagrama |
| Planta do local | LibreCAD, SketchUp | 4 · Planta |
| Projetar rede e Wi-Fi | Packet Tracer, GNS3, EVE-NG, UniFi Design Center, Omada Design Hub, NetSpot | 2 · Calculadoras + 3 · Diagrama |
| Projetar CFTV | JVSG, calculadoras Intelbras/Hikvision/Dahua | 2 · Calculadoras |
| Diagnosticar em campo | Wireshark, Nmap, iperf3, Fing | 5 · Ativos + 7 · Chamados |
| Inventariar, monitorar, atender | NetBox, Snipe-IT, GLPI, Zabbix, LibreNMS, Uptime Kuma | 5 · Ativos, 7 · Chamados, 8 · Monitoramento |
| Acesso remoto | Tailscale, WireGuard, RustDesk | 5 · Ativos (campo "como acessar") |
| Gerir o projeto | Trello, Notion, GanttProject | 1 · Projetos e etapas |

Legenda das decisões: **INTEGRAR** (troca arquivos/API) · **REIMPLEMENTAR** (regras/fórmulas viram código
nosso, testado) · **INSPIRAR** (UX e modelo de dados) · **IGNORAR**.

---

## 2. Fichas por ferramenta

Versões e licenças conferidas em 03/12/2026 (GitHub e sites oficiais). Preço de software pago é **indicativo**:
confirme no site antes de comprar.

### 2.1 Diagramas e planta

**draw.io (diagrams.net)** — núcleo Apache-2.0, app desktop GPL-3.0, v32.7.4 (17/11/2026). Gratuito. Roda no Ubuntu (deb/AppImage/snap).
- *O que extraímos:* o formato `.drawio` é XML `mxGraphModel` (células `mxCell` com `vertex`/`edge`, `style`, `mxGeometry`), às vezes compactado (deflate + base64). Bibliotecas de formas de rede/CFTV já existem.
- *Integração:* **INTEGRAR.** Exportar nosso diagrama para `.drawio` (nós → vértices com estilo do ícone; ligações → arestas com rótulo "Cat6 · 35 m") e importar `.drawio` simples de volta. Opcional depois: modo "embed" do draw.io num iframe (comunicação por postMessage) para quem quiser editar lá.
- *Por quê:* é o formato aberto que o cliente consegue abrir de graça; o próprio draw.io converte para Visio.

**Microsoft Visio** — proprietário; Visio Plan 1 ≈ US$ 5/usuário/mês (só web). `.vsdx` = pacote ZIP com XML (especificação MS-VSDX pública).
- **INTEGRAR só via draw.io.** Não geramos `.vsdx` nativo; orientamos: abrir o `.drawio` no draw.io → Exportar → VSDX.

**Lucidchart** — SaaS; plano grátis com 3 documentos e 60 objetos. Importa `.vsdx` e `.drawio`.
- **IGNORAR** como integração: o cliente que exigir Lucidchart importa o `.drawio`/`.vsdx`.

**LibreCAD** — GPL-2.0, v2.2.1.6 (17/10/2026). Gratuito, Ubuntu. Formato nativo DXF (texto, documentado pela Autodesk).
- **INTEGRAR (entrada).** A planta aceita PDF/PNG/JPG e, numa segunda etapa, **DXF** (convertido para SVG no navegador, com escala real — permite medir cabo direto na planta). Biblioteca de leitura de DXF: avaliar licença na fase do módulo 4.

**SketchUp** — proprietário (Trimble); Go ≈ US$ 129/ano, Pro ≈ US$ 399/ano. `.skp` fechado.
- **IGNORAR** o formato; aceitar a **imagem/PDF exportado** como planta.

### 2.2 Simulação e projeto de rede

**Cisco Packet Tracer** — 9.0, gratuito para quem tem conta Cisco Networking Academy; tem pacote Ubuntu. `.pkt` é criptografado.
- **INSPIRAR.** Extraímos as **regras de validação** que ele ensina: VLAN de 1 a 4094, sub-rede sem sobreposição, gateway dentro da sub-rede, IP duplicado, trunk × access. Viram validações do plano de endereçamento (IPAM simples) do módulo 3.

**GNS3** — GPL-3.0, servidor v2.2.61. Gratuito, Ubuntu. Projeto `.gns3` é **JSON** e há API REST.
- **INSPIRAR**; exportar topologia para `.gns3` fica como opção futura, de baixa prioridade (clientes pequenos não precisam simular).

**EVE-NG** — Community grátis (63 nós, em fim de suporte em 2026), Pro ≈ € 150; v7 baseada em Ubuntu 24.04; laboratórios `.unl` (XML).
- **IGNORAR** para o nosso público; só referência.

**UniFi Design Center** (Ubiquiti) — grátis, web. Importa planta, sugere posição dos APs, plano de canais e simula cobertura.
**Omada Design Hub** (TP-Link, antigo "Omada Planner") — grátis, web; rede **e CFTV**.
**NetSpot** — freemium; Windows/macOS/Android, Linux não confirmado.
- **INSPIRAR.** Extraímos o fluxo: *planta → escala → paredes/material → APs → mapa de cobertura*. Na plataforma, versão simplificada e honesta: **estimativa** de APs por área e por número de usuários (módulo 2) e marcação dos APs na planta (módulo 4). Mapa de calor e site survey real ficam nessas ferramentas; o resultado (print/PDF) entra como anexo.

### 2.3 CFTV

**JVSG IP Video System Design Tool** — proprietário, Windows; perpétuo ≈ € 319 / € 799 / € 1.599 (versão 2026).
- **REIMPLEMENTAR** as regras públicas: campo de visão, densidade de pixels (DORI), banda e armazenamento. Usar o JVSG (versão de avaliação ou de quem tiver licença) **só para conferir** os resultados nos testes.

**Calculadoras de HD**: Intelbras "Cálculo de HD" (web/software, grátis), Hikvision "Storage and Network Calculator" (grátis), Dahua "Disk Calculator" (grátis, Windows).
- **REIMPLEMENTAR + VALIDAR.** Cada cenário "golden" (ex.: 8 câmeras 2 MP H.265 15 fps, 30 dias, 24 h) é calculado na calculadora do fabricante, com print guardado em `docs/validacao/`, e vira um cenário Gherkin com tolerância declarada (ex.: ±5%), porque cada fabricante usa tabelas de taxa de bits próprias.

### 2.4 Diagnóstico em campo

**Nmap** — v7.99x; licença própria (NPSL, baseada na GPL-2.0, com restrição para redistribuir embutido). Gratuito, Ubuntu.
- **INTEGRAR (importação).** O técnico roda `nmap -sn -oX resultado.xml 192.168.1.0/24` (ou `-sV` com autorização do cliente) e **anexa o XML**. A plataforma lê hosts, IP, MAC, fabricante e portas e **sugere ativos** para confirmar. **Não** embutimos o Nmap (licença); o técnico usa o dele.

**iperf3** — BSD-3, v3.22.1 (20/11/2026). Gratuito, Ubuntu.
- **INTEGRAR (importação).** `iperf3 -c servidor -J > teste.json` → a plataforma extrai a taxa média e o máximo/mínimo e guarda como **medição** do ativo/etapa (ex.: "Teste de banda do enlace rack–sala: 941 Mbps").

**Wireshark** — GPL-2.0, série 4.x. Gratuito, Ubuntu.
- **ANEXO.** Arquivo `.pcapng` e print anexados ao chamado. Capturas podem conter dados pessoais e senhas → ficam **criptografadas**, com retenção curta e aviso na tela. Sem análise automática.

**Fing** — freemium e proprietário. Desktop só Windows/macOS; **Fing Agent** roda em Linux/Docker; exportação CSV/JSON/XML pelo app ou web.
- **INTEGRAR (importação CSV/JSON)**, igual ao Nmap. Confirmar se a exportação exige plano pago antes de depender dela.

### 2.5 Monitoramento e documentação

**NetBox** — Apache-2.0, v4.7.6 (24/11/2026). Gratuito, Ubuntu. API REST e GraphQL.
- **INSPIRAR (modelo de dados) + INTEGRAR (catálogo e exportação).** Copiamos a *estrutura*: Site/Local → Rack → Dispositivo → Interface → Cabo; Prefixo → Endereço IP; VLAN; Tipo de dispositivo. Usamos a **NetBox Device Type Library** (CC0) como **catálogo técnico aberto**: portas, PoE, altura em U e consumo. Ela tem Dahua 1000 modelos, Hikvision 299, Ubiquiti 210, MikroTik 118, TP-Link 98 e Intelbras 8. Exportamos ativos em CSV compatível com o importador do NetBox.

**Snipe-IT** — AGPL-3.0, v8.8.5 (02/12/2026). Gratuito, Ubuntu.
- **INSPIRAR + exportar CSV.** Ciclo de vida do ativo: entrada → instalado → em manutenção → baixado; garantia em meses a partir da data de compra; etiqueta com QR. CSV de exportação compatível com o importador dele.

**GLPI** — GPL-3.0, v12.0.3 (02/12/2026). Gratuito, Ubuntu. API REST.
- **INSPIRAR.** Modelo de chamado (ITIL simplificado): tipo (incidente/requisição), urgência × impacto → prioridade, SLA de primeira resposta e de solução, ativo vinculado, acompanhamento e solução. Exportação JSON.

**Uptime Kuma** — MIT, v2.5.13 (01/12/2026). Gratuito, Ubuntu/Docker.
- **INTEGRAR (preferencial).** Não tem API REST oficial completa (a interface usa Socket.IO). O que é estável: monitores **Push** (`/api/push/<token>`), métricas Prometheus (`/metrics`) e páginas de status. Desenho: o Kuma roda **no cliente ou numa VM da Elitech** e faz ping/HTTP/porta; um agente leve lê `/metrics` e envia ao Supabase só o *estado* (up/down, latência) de cada monitor ligado a um ativo. Alertas: os do próprio Kuma (e-mail, WhatsApp via provedor) ou os da plataforma.

**Zabbix** — AGPL-3.0, 8.0. **LibreNMS** — GPL-3.0, 26.11.0. Gratuitos, Ubuntu.
- **INSPIRAR.** Pesados para residência/restaurante. Ficam como alternativa para cliente maior: a integração seria a mesma ideia (o agente lê a API deles e manda o estado).

### 2.6 Acesso remoto

**Tailscale** — cliente BSD-3, v1.106.3; plano Personal **grátis só para uso não comercial** (6 usuários). Uso pela Elitech exige plano pago **ou** o servidor livre **Headscale** (BSD-3, v0.29.8).
**WireGuard** — GPL-2.0, gratuito, já vem no kernel do Ubuntu.
**RustDesk** — AGPL-3.0, v1.5.3; servidor próprio v1.1.16 (grátis) ou Pro (pago).
- **REGISTRO NO ATIVO.** Campo "Como acessar": tipo (Tailscale/WireGuard/RustDesk/outro), identificador não secreto (nome do nó, ID RustDesk) e observação. **Senhas e chaves privadas só no cofre.** Recomendação para a Elitech: WireGuard ou Headscale (sem custo e sem restrição comercial) e RustDesk com servidor próprio.

### 2.7 Gestão do projeto

**Trello** (SaaS freemium; exporta JSON), **Notion** (SaaS freemium; exporta Markdown/CSV).
- **INSPIRAR.** Quadro por status (Levantamento → Aguardando aprovação → Execução → Concluído), cartão com checklist e anexos. Sem integração.

**GanttProject** — GPL-3.0, 3.4 (17/11/2026). Gratuito, Ubuntu. Formato `.gan` (XML) e importação de CSV.
- **INTEGRAR (exportação).** Cronograma do projeto em CSV importável e `.ics` para a agenda do celular.

---

## 3. Regras e fórmulas extraídas (base do módulo 2)

Todas viram **funções puras** em `src/domain/calculos/`, com cenários Gherkin e casos-limite.
Os parâmetros (taxas de bits, margens) ficam **editáveis**, nunca fixos no código.

| # | Cálculo | Regra | Fonte |
|---|---|---|---|
| 1 | Armazenamento CFTV | GB = Σ câmeras [taxa (Mbps) × 3600 × horas/dia × dias × % gravação ÷ 8 ÷ 1000] × (1 + margem). Resultado em TB decimal e em "TB real do HD" (binário) | Calculadoras Intelbras/Hikvision/Dahua, JVSG |
| 2 | Taxa de bits estimada | Tabela por resolução × codec × fps × tipo de cena; a taxa configurada na câmera tem prioridade | Fichas dos fabricantes |
| 3 | NVR | Σ taxas ≤ banda de entrada do NVR; nº de câmeras ≤ canais; nº de HDs × capacidade ≥ armazenamento | Fichas dos NVRs |
| 4 | PoE | Σ consumo dos dispositivos ≤ orçamento PoE do switch × margem (padrão 80%); cada porta ≤ classe: af 15,4 W na fonte / 12,95 W no aparelho; at 30 / 25,5 W; bt tipo 3 60 / 51 W; tipo 4 90 / 71,3 W | IEEE 802.3af/at/bt; NetBox device types |
| 5 | Limite de cabo | Canal ≤ 100 m = enlace permanente ≤ 90 m + cordões ≤ 10 m; acima disso: alerta (switch intermediário, PoE extender ou fibra) | ANSI/TIA-568 (ABNT NBR 14565) |
| 6 | Metragem total | Σ trechos × (1 + folga, padrão 10%) + sobras nas pontas; arredondar para caixa (305 m) | Prática de instalação |
| 7 | Densidade de pixels (DORI) | Largura da cena L = 2·d·tan(HFOV/2); px/m = resolução horizontal ÷ L. Detecção 25, Observação 62,5, Reconhecimento 125, Identificação 250 px/m | IEC 62676-4 / JVSG |
| 8 | Nobreak / fonte | VA = W ÷ fator de potência; autonomia ≈ (Ah × V × nº baterias × eficiência) ÷ W; fonte 12 V: Σ corrente × 1,25 | Fichas de nobreak/fonte |
| 9 | APs Wi-Fi (estimativa) | APs = máx(⌈área ÷ cobertura por AP⌉, ⌈clientes ÷ clientes por AP⌉), com cobertura ajustada pelo tipo de parede; sempre marcado como "estimativa — confirmar com site survey" | UniFi Design Center, Omada Design Hub |
| 10 | Rack | U ocupados = Σ altura em U (1U = 44,45 mm) + organizadores + ventilação; sugerir rack com ≥ 20% livre | EIA-310; NetBox device types |

---

## 4. Formatos que a plataforma vai ler e gravar

| Formato | Direção | Para quê |
|---|---|---|
| `.drawio` (XML mxGraph) | grava / lê | Diagrama para o cliente e para Visio (via draw.io) |
| PNG / PDF timbrado | grava | Diagrama, planta, proposta técnica e relatório "as-built" |
| PDF / PNG / JPG / DXF | lê | Planta do local |
| Nmap XML, Fing CSV/JSON | lê | Descoberta de ativos |
| iperf3 JSON | lê | Medições de banda |
| `.pcapng` | anexa (criptografado) | Evidência de diagnóstico |
| NetBox device-type YAML | lê | Catálogo técnico |
| CSV NetBox / Snipe-IT, JSON GLPI | grava | Levar o inventário para essas ferramentas |
| Uptime Kuma `/metrics` + push | lê | Estado dos monitores |
| CSV GanttProject, `.ics` | grava | Cronograma e agenda |
| **Lista para orçamento** CSV/JSON (versionada) | grava | Única ponte com qualquer sistema de orçamento |

---

## 5. Riscos e cuidados

1. **Licenças:** Nmap (NPSL) e o grupo AGPL (Zabbix, Snipe-IT, RustDesk) são usados como programas separados ou só como referência, nunca embutidos no nosso código. Assim, a plataforma não herda as obrigações dessas licenças.
2. **Tailscale grátis não serve para uso comercial** → WireGuard/Headscale ou plano pago.
3. **Calculadoras dos fabricantes divergem entre si** (tabelas de taxa de bits diferentes) → a validação usa tolerância declarada e registra de qual fabricante veio cada caso.
4. **Catálogo Intelbras fraco na base aberta** (8 modelos) → completar à mão a partir das fichas técnicas, ou com planilha do distribuidor; não copiar o site com robô.
5. **Dados pessoais em diagnósticos** (pcap, nomes de dispositivos do Fing/Nmap como "iPhone-da-Maria") → minimização: nome do dispositivo é opcional, anexos criptografados e com retenção definida.
6. **Wi-Fi:** a estimativa nunca substitui um site survey; o PDF diz isso.

---

## 6. O que depende de você

- Aprovar as decisões da seção 2 (INTEGRAR / REIMPLEMENTAR / INSPIRAR / IGNORAR).
- Escolher 3 a 5 cenários reais de CFTV, de preferência de obras suas, para conferirmos nas calculadoras Intelbras, Hikvision e Dahua; você roda essas calculadoras e guarda os prints.
- Informar os modelos Intelbras que você mais usa (câmeras, NVR, switch, alarme, portão), para o catálogo inicial.
- Autorizar `git init` **local** nesta pasta (sem enviar a lugar nenhum) e, quando quiser, criar o projeto Supabase você mesmo.

### Fontes consultadas (03/12/2026)
GitHub (licença e última versão): jgraph/drawio, LibreCAD, GNS3, Wireshark, Nmap, iperf, Zabbix, LibreNMS, Uptime Kuma,
GLPI, Snipe-IT, NetBox, netbox-community/devicetype-library, Tailscale, Headscale, RustDesk, GanttProject.
Sites: jvsg.com/order · intelbras.com (software Cálculo de HD) · supportusa.hikvision.com (Storage and Network Calculator) ·
dahuawiki.com (Disk Calculator) · tailscale.com/pricing · help.fing.com · github.com/louislam/uptime-kuma/wiki/Internal-API ·
eve-ng.net (edições) · netacad.com (Packet Tracer) · sketchup.com (preços) · help.lucid.co · microsoft.com (Visio Plan 1) ·
blog.ui.com (UniFi Design Center) · omadanetworks.com (Omada Design Hub).
