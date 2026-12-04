# language: pt
Funcionalidade: Montagem de rack
  Como técnico que monta o rack do cliente
  Quero que o sistema proponha a melhor disposição a partir do diagrama
  Para mostrar ao cliente como vai ficar e levar a folha de montagem para o serviço

  Contexto:
    Dado que existe o cliente "Restaurante Sabor" com base legal "execucao_contrato"
    E que o cliente tem o local "Salão" do tipo "restaurante"
    E um projeto "CFTV do salão" com os serviços "cftv, rede"
    E salvo o diagrama com os aparelhos:
      | id | tipo       | rotulo     |
      | i  | internet   | Internet   |
      | r  | roteador   | Roteador   |
      | s  | switch_poe | Switch PoE |
      | n  | nvr        | Gravador   |
      | u  | nobreak    | Nobreak    |
      | c1 | camera     | Entrada    |
      | c2 | camera     | Caixa      |
      | c3 | camera     | Cozinha    |
    E as ligações:
      | origem | destino | tipo  | metros |
      | i      | r       | fibra | 80     |
      | r      | s       | utp   | 1      |
      | s      | n       | utp   | 1      |
      | s      | c1      | utp   | 30     |
      | s      | c2      | utp   | 25     |
      | s      | c3      | utp   | 40     |

  Cenário: Montar pelo diagrama na ordem certa
    Dado que criei o "Rack principal" de parede com 12U
    Quando monto o "Rack principal" pelo diagrama
    Então o "Rack principal" deve ter de cima para baixo:
      | posicao | item                  |
      | U12     | DIO (fibra)           |
      | U11     | Roteador              |
      | U10     | Patch panel 24 portas |
      | U9      | Organizador de cabos  |
      | U8      | Switch PoE            |
      | U7      | livre                 |
      | U5-U6   | Gravador              |
      | U4      | livre                 |
      | U3      | Régua de tomadas      |
      | U1-U2   | Nobreak               |
    E o "Rack principal" deve ter 3 cabos no patch panel

  Cenário: Rack pequeno demais troca para o tamanho que cabe com folga
    Dado que criei o "Rack principal" de parede com 6U
    Quando monto o "Rack principal" pelo diagrama
    Então o "Rack principal" deve ter passado de 6U para 16U
    E o "Rack principal" não deve ter o alerta "Pouca folga"

  Cenário: Rack de piso usa os tamanhos de piso
    Dado que criei o "Rack do CPD" de piso com 24U
    Quando monto o "Rack do CPD" pelo diagrama
    Então o "Rack do CPD" deve ter 24U

  Cenário: Subir e descer troca de lugar com o vizinho
    Dado que criei o "Rack principal" de parede com 12U
    E monto o "Rack principal" pelo diagrama
    Quando subo o "Gravador" no "Rack principal"
    Então o "Gravador" deve ocupar "U6-U7"
    Quando subo o "Gravador" no "Rack principal"
    Então o "Gravador" deve ocupar "U7-U8"
    E o "Switch PoE" deve ocupar "U6"
    E o "Rack principal" não deve ter o alerta "ventilar"
    Quando subo o "Gravador" no "Rack principal"
    Então o "Rack principal" deve ter o alerta "Gravador: deixe 1U livre acima para ventilar (está encostado em Patch panel 24 portas)"

  Cenário: Conferências de energia e peso
    Dado que criei o "Rack principal" de parede com 12U
    E monto o "Rack principal" pelo diagrama
    Então o "Rack principal" deve ter o alerta "Informe a potência do nobreak em W"
    Quando informo 180 W de potência no "Nobreak"
    Então o "Rack principal" deve ter o alerta "Consumo estimado de 170 W passa de 80% do nobreak (180 W)"
    Quando informo 600 W de potência no "Nobreak"
    Então o "Rack principal" não deve ter o alerta "nobreak"

  Cenário: Dois itens na mesma posição não são aceitos
    Dado que criei o "Rack principal" de parede com 12U
    Quando tento salvar o "Rack principal" com dois itens na U5
    Então devo ver o erro "RACK_SOBREPOSTO"

  Cenário: Com dois racks, o aparelho fica só no primeiro que o recebeu
    Dado que criei o "Rack principal" de parede com 12U
    E que criei o "Rack do andar" de parede com 8U
    E monto o "Rack principal" pelo diagrama
    Quando monto o "Rack do andar" pelo diagrama
    Então o "Rack do andar" não deve ter o item "Switch PoE"
    E o "Rack principal" deve ter o item "Switch PoE"

  Cenário: Itens do rack vão para o orçamento sem duplicar os equipamentos do diagrama
    Dado que criei o "Rack principal" de parede com 12U
    E monto o "Rack principal" pelo diagrama
    Quando gero os itens a partir do diagrama
    E gero os itens do rack
    E gero os itens do rack
    Então o projeto deve ter o item "Rack de parede 12U, 450 mm de profundidade" com quantidade 1
    E o projeto deve ter o item "Patch panel 24 portas" com quantidade 1
    E o projeto deve ter o item "Organizador de cabos horizontal 1U" com quantidade 1
    E o projeto deve ter o item "Régua de tomadas para rack" com quantidade 1
    E o projeto deve ter o item "Bandeja para rack" com quantidade 1
    E o projeto deve ter o item "Porca gaiola com parafuso" com quantidade 36
    E o projeto deve ter o item "Patch cord curto (até 1 m)" com quantidade 3
    E o projeto deve ter o item "Switch PoE" com quantidade 1

  Cenário: A versão emitida guarda o rack do momento
    Dado que criei o "Rack principal" de parede com 12U
    E monto o "Rack principal" pelo diagrama
    E que o projeto tem itens e escopo para emitir
    Quando emito o documento para orçamento
    E subo o "Gravador" no "Rack principal"
    Então o documento versão 1 deve ter o "Gravador" em "U5-U6"

  Cenário: Projeto cancelado não muda o rack
    Dado que o projeto foi cancelado
    Quando tento criar o "Rack principal" de parede com 12U
    Então devo ver o erro "PROJETO_SOMENTE_LEITURA"
