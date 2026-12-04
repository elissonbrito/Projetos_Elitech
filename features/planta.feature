# language: pt
Funcionalidade: Planta do local com pontos marcados
  Como técnico no levantamento
  Quero marcar câmeras, APs e outros pontos na planta do local, com escala
  Para medir distâncias, levar os pontos para o diagrama e documentar a instalação

  Contexto:
    Dado que existe o cliente "Restaurante Sabor" com base legal "execucao_contrato"
    E que o cliente tem o local "Salão" do tipo "restaurante"
    E um projeto "CFTV do salão" com os serviços "cftv, rede"

  Cenário: Adicionar a planta
    Quando adiciono a planta "Térreo" com 1000 × 800 px
    Então o projeto deve ter a planta "Térreo" guardada no aparelho com código de integridade

  Cenário: Arquivo que não é imagem
    Quando tento adicionar a planta "Térreo" do tipo "application/pdf"
    Então devo ver o erro "PLANTA_INVALIDA"

  Cenário: Escala por dois pontos e distância entre pontos
    Dado que adicionei a planta "Térreo" com 1000 × 800 px
    E que calibrei a escala com os pontos (0,1; 0,5) e (0,6; 0,5) medindo 10 m
    E que marquei a câmera "Entrada" em (0,1; 0,1)
    E que marquei o switch PoE "Rack" em (0,4; 0,5)
    Então a distância entre "Entrada" e "Rack" deve ser 8,8 m

  Cenário: Medir sem escala
    Dado que adicionei a planta "Térreo" com 1000 × 800 px
    E que marquei a câmera "Entrada" em (0,1; 0,1)
    E que marquei o switch PoE "Rack" em (0,4; 0,5)
    Quando tento medir a distância entre "Entrada" e "Rack"
    Então devo ver o erro "ESCALA_AUSENTE"

  Cenário: Ponto fora da planta
    Dado que adicionei a planta "Térreo" com 1000 × 800 px
    Quando tento marcar a câmera "Rua" em (1,2; 0,5)
    Então devo ver o erro "PONTO_FORA_DA_PLANTA"

  Cenário: Levar os pontos para o diagrama sem duplicar
    Dado que adicionei a planta "Térreo" com 1000 × 800 px
    E que marquei a câmera "Entrada" em (0,1; 0,1)
    E que marquei a câmera "Caixa" em (0,8; 0,2)
    E que marquei o switch PoE "Rack" em (0,4; 0,5)
    Quando levo os pontos da planta para o diagrama
    E renomeio o ponto "Caixa" para "Caixa 1"
    E levo os pontos da planta para o diagrama
    Então o diagrama deve ter 3 aparelhos
    E o diagrama deve ter o aparelho "Caixa 1"

  Cenário: Planta adicionada sem internet sobe depois
    Dado que a sincronização com a nuvem está ligada
    E que estou sem internet
    E que adicionei a planta "Térreo" com 1000 × 800 px
    Quando a internet volta e sincronizo
    Então a planta "Térreo" deve estar na nuvem e marcada como enviada

  Cenário: Eliminação dos dados do titular apaga as plantas
    Dado que adicionei a planta "Térreo" com 1000 × 800 px
    Quando anonimizo o cliente "Restaurante Sabor"
    Então o projeto não deve ter plantas nem arquivos de planta

  Cenário: Projeto cancelado não aceita planta nova
    Dado que o projeto foi cancelado
    Quando tento adicionar a planta "Térreo" do tipo "image/png"
    Então devo ver o erro "PROJETO_SOMENTE_LEITURA"

  Cenário: Toques rápidos sem nome numeram em sequência
    Dado que adicionei a planta "Térreo" com 1000 × 800 px
    Quando marco 3 câmeras sem nome ao mesmo tempo
    Então a planta deve ter os pontos "Câmera IP 1, Câmera IP 2, Câmera IP 3"

  Cenário: Metragem do cabo estimada pela planta
    Dado que adicionei a planta "Térreo" com 1000 × 800 px
    E que calibrei a escala com os pontos (0,1; 0,5) e (0,6; 0,5) medindo 10 m
    E que marquei a câmera "Entrada" em (0,1; 0,1)
    E que marquei o switch PoE "Rack" em (0,4; 0,1)
    Quando levo os pontos da planta para o diagrama
    Então o cabo estimado entre "Entrada" e "Rack" deve ser 11 m
