# language: pt
Funcionalidade: Itens necessários do projeto
  Como técnico que levanta o projeto
  Quero listar equipamentos, materiais e serviços com quantidades (sem preço)
  Para que o orçamento final seja montado a partir do levantamento

  Contexto:
    Dado que existe o cliente "Restaurante Sabor da Praia" com base legal "execucao_contrato"
    E que o cliente tem o local "Salão principal" do tipo "restaurante"
    E um projeto "CFTV do salão" com os serviços "cftv"

  Cenário: Incluir itens de cada tipo
    Quando incluo o item "equipamento" "Câmera IP bullet 2MP" com 8 "un"
    E incluo o item "material" "Cabo UTP Cat6" com 180 "m"
    E incluo o item "servico" "Instalação de câmera" com 8 "un"
    Então o projeto deve ter 3 itens
    E o projeto deve ter 1 item do tipo "material"

  Cenário: Item exige descrição e quantidade positiva
    Quando incluo o item "equipamento" "" com 1 "un"
    Então devo ver o erro "ITEM_SEM_DESCRICAO"
    Quando incluo o item "equipamento" "Câmera" com 0 "un"
    Então devo ver o erro "QUANTIDADE_INVALIDA"

  Cenário: Item guarda fabricante e código do fabricante
    Quando incluo o equipamento "Câmera IP bullet 2MP" do fabricante "Intelbras" código "VIP 1230 B G4" com 8 "un"
    Então o item "Câmera IP bullet 2MP" deve ter o fabricante "Intelbras" e o código "VIP 1230 B G4"

  Cenário: Remover item
    Dado que incluí o item "equipamento" "Câmera IP bullet 2MP" com 8 "un"
    Quando removo o item "Câmera IP bullet 2MP"
    Então o projeto deve ter 0 itens

  Cenário: Itens calculados são atualizados e os manuais são preservados
    Dado que incluí o item "material" "Fita isolante" com 2 "un"
    E que uma calculadora gerou o item "material" "Cabo UTP Cat6" com 180 "m"
    Quando a calculadora recalcula o item "material" "Cabo UTP Cat6" com 210 "m"
    Então o projeto deve ter 2 itens
    E o item "Cabo UTP Cat6" deve ter quantidade 210
    E o item "Fita isolante" deve ter quantidade 2

  Cenário: Item calculado que o técnico ajustou à mão vira manual
    Dado que uma calculadora gerou o item "material" "Cabo UTP Cat6" com 180 "m"
    Quando defino a quantidade de "Cabo UTP Cat6" para 200
    E a calculadora recalcula o item "material" "Cabo UTP Cat6" com 210 "m"
    Então o item "Cabo UTP Cat6" deve ter quantidade 200
    E o item "Cabo UTP Cat6" deve ter a origem "manual"
