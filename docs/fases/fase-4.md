# Fase 4 · Planta do local (03/12/2026)

- **Planta por foto, imagem ou PDF.** Do PDF entra a 1ª página, convertida em imagem **no aparelho** pelo pdf.js (Apache-2.0, que só carrega quando é preciso e também funciona offline). A imagem é regravada em JPEG de até 2400 px, sem localização. Cabem até 10 plantas por projeto. A imagem sobe para a nuvem pela mesma fila das fotos.
- **Escala por dois pontos**: você toca nas duas pontas de uma medida conhecida e informa os metros.
- **Pontos marcados com os 14 tipos do diagrama.** Eles podem ser movidos, renomeados e removidos, e a legenda mostra a contagem por tipo. Com a escala definida, o app mede a **distância em linha reta** entre dois pontos. A tela avisa que o caminho real do cabo costuma ser mais longo.
- **Levar pontos para o diagrama**: os pontos ainda sem aparelho criam o aparelho no diagrama; os já vinculados só atualizam o nome. Nada é duplicado nem apagado.
- **Baixar imagem com os pontos** (PNG) para mandar ao cliente.
- **Offline e nuvem:** plantas criadas em dois aparelhos são unidas; a marca "enviada" nunca regride. Ajustei o `schema.sql`: projeto concluído aceita a marca de envio da planta, mas recusa qualquer outra mudança.
- **LGPD:** eliminar os dados do titular apaga as plantas, imagem e pontos.

## Verificação
| Verificação | Resultado |
|---|---|
| BDD | **112 cenários / 681 passos** (9 novos em `planta.feature`) |
| Banco (PGlite) | **27/27** (2 novos: marca de envio da planta e trava de projeto concluído) |
| Interface | **7/7** (2 novos: escala, pontos, medida de 10 m, levar ao diagrama, PNG; **PDF real** convertido sem erro de CSP) |
| Build | ok; o worker do PDF entra no cache offline |

Encontrado e corrigido:
- o worker do PDF ficava fora do cache offline, então importar PDF sem internet falharia;
- a imagem da planta piscava a cada ponto marcado;
- no diagrama, um toque logo depois de adicionar um aparelho podia se perder, por causa da animação de reenquadramento.

Os dois últimos apareceram como falha intermitente nos testes. Depois da correção, a bateria de interface rodou 4 vezes seguidas (28/28) sem falhar.

## Limitações
- DXF (AutoCAD) ainda não é lido. Exporte do CAD em PDF.
- A medida é em linha reta. Trajeto com curvas e paredes fica para quando você pedir.
- A planta ainda não entra na Proposta técnica (PDF). Pode entrar no as-built (fase 6).
