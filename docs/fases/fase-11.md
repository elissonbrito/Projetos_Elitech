# Fase 11 · Montagem de rack (04/12/2026)

Aprovada em 04/12/2026: rack de parede e de piso, mais de um rack por projeto.

## Como usar
Projeto → aba **Itens** → **▥ Rack**.
1. **Crie o rack:** nome, **de parede** ou **de piso (em pé)**, altura e profundidade.
   - Parede: 4 a 20U; 350, 450 ou 570 mm.
   - Piso: 20 a 47U; 600, 800 ou 1000 mm.
   - Pode criar vários (ex.: rack principal e rack do andar), no máximo 10 por projeto.
2. **Montar automaticamente:**
   - **O que puxa do diagrama:** roteador, switches, gravador (NVR/DVR), servidor e nobreak que ainda não estão em nenhum rack. Com dois racks, cada aparelho fica só no primeiro que o recebeu.
   - **Patch panels:** conta os cabos UTP que saem do rack e coloca um patch panel de 24 portas a cada 24 cabos.
   - **DIO:** inclui um se chega fibra.
   - **Arrumação, de cima para baixo:**
     1. DIO e roteador;
     2. patch panel, organizador e switch alternados (patch cords curtos);
     3. gravador e servidor, com **1U livre acima** para ventilar;
     4. na base, nobreak (peso) e a régua de tomadas logo acima.
   - **Tamanho:** se não couber, troca pelo **menor tamanho padrão com 25% de folga**.
3. **Ajuste à mão:** toque num item para **subir/descer** (encostado em outro, troca de lugar), mudar nome, altura, consumo, potência do nobreak, "sobre bandeja" e observação. **Apagar** pelo botão ou pela **tecla Delete**. Para incluir itens, use **Adicionar ao rack**.
4. **Conferência:**
   - pouca folga;
   - equipamento quente sem U livre acima;
   - nobreak fora da base;
   - consumo acima de 80% do nobreak (informe a potência em **W**, não VA);
   - sem nobreak;
   - servidor em rack de parede;
   - mais cabos que portas de patch panel.
5. **Gerar itens para o orçamento:**
   - entram o rack (tipo, U e profundidade), patch panels, organizadores, régua, bandejas, DIO, porcas gaiola (4 por U fixado) e patch cords (um por cabo);
   - equipamentos que já vêm do diagrama **não entram de novo**;
   - os itens entram com a origem "diagrama" e a chave "rack:", então o formato da lista para o orçamento não mudou.
6. **Folha de montagem (PDF, uso interno):** desenho do rack, lista de cima para baixo com as observações e um checklist de montagem: fixação, **aterramento (NBR 5410 / TIA-607)**, porcas, ordem, organização, **identificação (TIA-606)**, ventilação e conferência do consumo.
7. **Para o cliente:** a proposta ganha **"Montagem do rack"** com o desenho visto de frente, congelado na versão emitida. O portal do cliente não mostra o rack, nem o atual nem o da versão (verificado no teste do banco).

## Valores estimados (ajuste pelo manual)
Consumo padrão: roteador 15 W, switch 15 W, switch PoE 130 W (8 portas carregadas), gravador 25 W, servidor 250 W. Gravador NVR/DVR entra como equipamento de mesa sobre bandeja (2U ao todo); desmarque se for de rack.

## Verificação
| Verificação | Resultado |
|---|---|
| BDD | **224 cenários / 1505 passos** (10 novos em `rack.feature`) |
| Teste de mutação | tirar o U de ventilação faz 3 cenários falharem |
| Banco (PGlite) | **50/50**; o teste do portal agora confere que rack e diagrama (do projeto e da versão) não vazam |
| Interface | **17/17**. Novo: criar rack, item que não cabe, montar com troca de 5U para 8U, descer, apagar com Delete, folha de montagem, segundo rack de piso |
| Build / typecheck | ok |

## Limitações
- O desenho é só a vista de frente; equipamentos montados atrás (ex.: PDU traseira) entram como item normal.
- Peso e profundidade de cada equipamento não são conferidos, só o servidor em rack de parede.
- Não precisa rodar o schema de novo: o rack fica dentro do projeto.
