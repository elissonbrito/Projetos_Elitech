# Fase 10 · O que faltava do REA (04/12/2026)

Itens previstos em `docs/REA-ferramentas.md` que ainda não estavam na plataforma.

## O que entrou
- **Planta em DXF** (LibreCAD, AutoCAD, QCAD). Leitor próprio, sem biblioteca de terceiros, então não há licença a avaliar.
  - Lê linhas, polilinhas, círculos, arcos, elipses, splines, textos e blocos (INSERT, com escala e rotação).
  - Se o arquivo tem unidade (mm, cm ou m), **a escala já entra pronta**; sem unidade, calibre como antes.
  - DXF binário é recusado com instrução. Desenho acima de 300 mil segmentos é recusado para não travar o celular.
- **Plano de endereçamento (IP e VLAN)**, na tela do Diagrama.
  - **Impede salvar:** VLAN fora de 1 a 4094, faixa que não começa no endereço de rede (ex.: `192.168.20.5/24`), gateway fora da faixa ou igual a rede/broadcast, faixas sobrepostas, VLAN repetida.
  - **Avisa:** IP repetido entre equipamentos, IP fora de todas as redes, equipamento com o IP do gateway, VLAN do equipamento diferente da VLAN da rede do IP dele.
- **Ativo com VLAN e "Como acessar"** (Tailscale, Headscale, WireGuard, RustDesk ou outro). Guarda só o identificador: algo com cara de chave do WireGuard ou com "senha" é recusado e o aviso manda para o cofre.
- **Abrir arquivo do draw.io** no Diagrama, inclusive o formato compactado que o draw.io grava por padrão.
  - O tipo do aparelho vem do texto ou da forma (Câmera, NVR, Switch PoE…); a metragem vem do texto da linha ("Cat6 35 m"); linha tracejada vira Wi-Fi.
  - Entra abaixo do desenho atual, sem apagar nada. Textos soltos e linhas sem as duas pontas ficam de fora e são contados no aviso.
- **Varredura do Fing** (CSV ou JSON) no mesmo botão do Nmap; o tipo é reconhecido pelo conteúdo. O nome dos aparelhos é descartado, como no Nmap.
- **NetBox:**
  - exportação em dois CSVs (aparelhos e IPs), com o prefixo do IP tirado do plano de endereçamento;
  - importação de modelos da NetBox Device Type Library (`.yaml`, CC0) em **Ajustes → Catálogo do NetBox**. O modelo entra na busca de itens do projeto com fabricante, código, portas, PoE, altura em U e consumo.
- **Chamados para o GLPI** (JSON no formato da API: `{"input": [...]}`), sem o nome de quem pediu.
- **Captura do Wireshark no chamado** (`.pcapng`/`.pcap`, até 8 MB):
  - cifrada **no aparelho** com a chave do cofre (AES-GCM) antes de gravar; a nuvem só guarda bytes cifrados;
  - **apaga sozinha em 30 dias** (ao abrir a tela de Chamados) e sai junto na eliminação dos dados do cliente;
  - baixar exige o cofre aberto e fica na auditoria.
- **CFTV: "TB real do HD".** A calculadora mostra também como o armazenamento e o HD aparecem no gravador (ex.: HD de 6 TB = 5,46 TB na tela do NVR).

## Falhas antigas encontradas e corrigidas
- **Foto ou planta feita em outro aparelho não abria.** A leitura só olhava o próprio aparelho. Agora, com internet, busca na nuvem e guarda no aparelho.
- **Apagar foto, planta (inclusive na eliminação LGPD) não apagava a cópia da nuvem.** Agora a remoção vira pendência e sai da nuvem na sincronização.

## Verificação
| Verificação | Resultado |
|---|---|
| BDD | **209 cenários / 1349 passos** (28 novos: `enderecamento.feature`, `capturas.feature`, `integracoes.feature`, 3 em `sincronizacao.feature`, TB real em `calculadoras.feature`) |
| Teste de mutação | tirar o envio da remoção de arquivo faz o cenário "Foto apagada no aparelho também sai da nuvem" falhar |
| Banco (PGlite) | **50/50** (tabela `catalogo` incluída na conferência "cliente não lê nenhuma tabela") |
| Agente | ok |
| Interface | **15/15**. Novos: planta DXF com escala automática; abrir `.drawio` e salvar plano de IP com erro e acerto |
| Build / typecheck / `npm audit` (produção) | ok / ok / 0 vulnerabilidades |

## O que você precisa fazer
1. **Rodar o `supabase/schema.sql` de novo** no SQL Editor (por cima, sem perder nada). Ele cria a tabela `catalogo` e libera o tipo de arquivo das capturas cifradas no armazenamento.
2. Fazer o commit e o push.

## Limitações
- DXF: hachuras, cotas e imagens embutidas não aparecem; arcos dentro de polilinhas (bulge) viram reta; spline é aproximada pelos pontos.
- draw.io: só a 1ª página; o tipo do aparelho é um palpite pelo texto — confira depois de abrir.
- Fing: as colunas são reconhecidas pelo nome (IP, MAC, Vendor/Fabricante). Se a sua versão exportar com outros nomes, me mande um arquivo de exemplo (sem dados de cliente).
- NetBox: o CSV não cria fabricantes, modelos, funções e sites; eles precisam existir lá antes.
- Captura: até 8 MB (limite do armazenamento). Para mais, filtre no Wireshark.

## Complemento (04/12/2026): pendência do plano original
A proposta da Fase 1 (seção 3, decidido em 03/12) previa que a **proposta técnica** levasse os resultados das calculadoras e o diagrama. Isso não tinha sido feito.
- Ao **emitir uma versão**, o projeto guarda junto o resultado de cada calculadora aplicada e uma cópia do diagrama. Mudar a calculadora ou o desenho depois **não altera** versões já emitidas (cenário de teste). Isso fica fora do código de integridade, que continua cobrindo escopo e itens.
- O PDF ganhou as seções **Dimensionamento** e **Diagrama da instalação**, desenhado direto no PDF.
- **No portal do cliente, a proposta continua sem o diagrama.** O banco não entrega o desenho ao cliente, como decidido na Fase 9.
- Versões emitidas antes desta mudança saem sem as duas seções. Para tê-las, emita uma versão nova.
- Verificação: 210 cenários (1 novo), banco 50/50, interface 15/15.

## Ajustes pelo uso (04/12/2026)
- **Planta:** apagar ficou mais fácil. No modo "Marcar ponto" há **Desfazer último ponto**. Em "Pontos", a opção **Ver e apagar pontos** lista cada ponto com o botão de apagar. Pedido do usuário: **sem trava** contra toque duplo; apagar resolve.
- **CFTV analógico:** novos aparelhos **Câmera analógica (HD)** (HDCVI/AHD/TVI) e **Gravador (DVR)**, e a ligação **Cabo coaxial**.
  - Ligar uma câmera analógica no diagrama já cria a ligação como coaxial.
  - **Itens gerados:** coaxial bipolar 4 mm (rolos de 100 m), BNC, balun (câmera analógica por UTP), P4 e fonte 12 V.
  - **Avisos:** câmera analógica fora do DVR; coaxial ligado a aparelho de rede.
  - O draw.io também reconhece DVR, XVR, MHDX, HDCVI, AHD e TVI, e coaxial, RG59 e BNC.
- Verificação: 213 cenários (3 novos), interface 16/16 (1 novo: desfazer e apagar pontos).
- **Tecla Delete:** no computador, apaga o ponto selecionado na planta e o aparelho ou a ligação selecionados no diagrama. Dentro de campos de texto, continua apagando letras.
- **Metragens do diagrama:** a lista **Ligações e metragens** fica abaixo do desenho, com tipo e metros editáveis, sem precisar acertar o toque na linha.
  - **Ligação nova** entre aparelhos vindos de uma planta com escala já nasce com a metragem estimada: linha reta × 1,3 + 3 m de subida, descida e sobra.
  - **"Estimar metragens pela planta"** recalcula as ligações que já existem. Sem planta, o padrão continua 10 m.
- Verificação: 214 cenários, interface 16/16.
