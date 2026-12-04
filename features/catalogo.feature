# language: pt
Funcionalidade: Catálogo sugerido de equipamentos
  Como técnico sem lista própria de modelos
  Quero buscar modelos de qualidade já conferidos
  Para preencher o item sem digitar e sem inventar código

  Cenário: todo item do catálogo tem fonte e nenhum se repete
    Então todo item do catálogo sugerido tem fonte https, especificação e quando usar
    E nenhum item do catálogo se repete

  Cenário: buscar ignora acento e maiúsculas e exige todos os termos
    Quando busco "CAMERA dome" no catálogo
    Então o catálogo sugere "VIP 1230 D G4"
    E o catálogo sugere "VIP 3230 D SL G3"
    E o catálogo não sugere "VIP 1230 B G4"

  Cenário: filtrar pelo tipo de aparelho do diagrama
    Quando busco "intelbras" no catálogo só do tipo "switch_poe"
    Então o catálogo sugere "SG 1002 PoE L2+"
    E o catálogo sugere "SF 900 Hi-PoE"
    E o catálogo não sugere "SG 1002 MR L2+"

  Cenário: item vindo do catálogo entra no projeto com fabricante e código
    Dado que existe o cliente "Restaurante Sabor" com base legal "execucao_contrato"
    E que o cliente tem o local "Salão" do tipo "restaurante"
    E um projeto "CFTV do salão" com os serviços "cftv"
    Quando incluo no projeto 4 unidades de "SF 900 Hi-PoE" do catálogo
    Então o projeto deve ter 1 itens
    E o item "SF 900 Hi-PoE · Switch não gerenciável 9 portas Fast Ethernet, 8 PoE+ (802.3af/at)" deve ter o fabricante "Intelbras" e o código "4760040"
