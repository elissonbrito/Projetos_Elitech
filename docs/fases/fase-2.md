# Fase 2 · Calculadoras técnicas (03/12/2026)

As fórmulas seguem a seção 3 de `docs/REA-ferramentas.md` e estão todas em `src/domain/calculos.ts`, como funções puras. Os parâmetros (taxas, margens, coberturas, tamanhos comerciais) ficam visíveis na entrada e podem ser editados.

## Calculadoras
| Calculadora | Resultado | Itens que gera no projeto |
|---|---|---|
| Armazenamento CFTV (+ estimativa da taxa pela câmera) | banda, GB, TB com margem, HDs; avisa sobre canais e banda do gravador | HD para CFTV N TB |
| PoE do switch | consumo, % do orçamento; avisa sobre a classe (af/at/bt) de cada aparelho | — (é só conferência) |
| Cabeamento | soma, total com folga, caixas de 305 m, RJ45 +10%; avisa sobre trechos acima de 90 m | caixas de cabo, conectores |
| DORI | largura da cena, px/m, nível e alcance de cada nível | — |
| Nobreak e fonte 12 V | VA com margem, nobreak comercial, autonomia, fonte (+25%) | nobreak, fonte |
| Wi-Fi | APs pela área e pelos clientes (sempre "estimativa") | access points |
| Rack | U ocupados, rack com X% livre | rack, organizadores |

- **Uso avulso** pelo menu "Cálculos", ou **pelo projeto** (aba Itens → Calculadoras → "Aplicar ao projeto").
- Ao aplicar, o projeto guarda a última entrada de cada calculadora. Cada calculadora só substitui os **próprios** itens. Um item ajustado à mão não é sobrescrito. Depois da aprovação do cliente, os itens ficam travados e o botão "Aplicar" some.

## Verificação
| Verificação | Resultado |
|---|---|
| BDD | **95 cenários / 559 passos** (15 novos em `calculadoras.feature`) |
| Interface (Playwright) | **4/4** (novo: calcular, aplicar e ver o item do HD no projeto) |
| Banco / build / typecheck | 25/25 · ok · ok |

Defeito encontrado pelos cenários e corrigido: 180 m × 1,1 dava **199 m** em vez de 198 m, por erro de ponto flutuante no arredondamento para cima.

## Depende de você
1. **Conferir com as calculadoras dos fabricantes.** Os casos de referência atuais foram calculados à mão pelas fórmulas. Mande 3 a 5 casos reais com os prints (Intelbras, Hikvision ou Dahua) que eu transformo em cenários e ajusto a tabela de **taxa estimada** (`TAXA_BASE_MBPS`, `FATOR_CODEC`, `FATOR_CENA`). Essa tabela é a parte mais "chutada": os fabricantes divergem entre si.
2. Revisar os **padrões de campo**: cobertura por AP por tipo de parede, fator de potência 0,7, folga de cabo 10%, sobra de 0,5 m por ponta.
3. Lista dos **modelos Intelbras** que você usa, para depois os itens saírem com fabricante e código.
