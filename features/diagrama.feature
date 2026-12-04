# language: pt
Funcionalidade: Diagrama de topologia
  Como técnico que projeta a rede e o CFTV
  Quero desenhar aparelhos e ligações com metragem
  Para conferir o projeto, gerar os itens do orçamento e entregar o desenho ao cliente

  Contexto:
    Dado que existe o cliente "Restaurante Sabor" com base legal "execucao_contrato"
    E que o cliente tem o local "Salão" do tipo "restaurante"
    E um projeto "CFTV do salão" com os serviços "cftv, rede"

  Cenário: Desenho válido gera os itens do orçamento
    Quando salvo o diagrama com os aparelhos:
      | id | tipo       | rotulo     |
      | r  | roteador   | Roteador   |
      | s  | switch_poe | Switch PoE |
      | n  | nvr        | Gravador   |
      | c1 | camera     | Entrada    |
      | c2 | camera     | Caixa      |
      | c3 | camera     | Cozinha    |
    E as ligações:
      | origem | destino | tipo | metros |
      | r      | s       | utp  | 5      |
      | s      | n       | utp  | 2      |
      | s      | c1      | utp  | 30     |
      | s      | c2      | utp  | 25     |
      | s      | c3      | utp  | 40     |
    E gero os itens a partir do diagrama
    Então o diagrama não deve ter alertas
    E o projeto deve ter o item "Câmera IP" com quantidade 3
    E o projeto deve ter o item "Switch PoE" com quantidade 1
    E o projeto deve ter o item "Gravador NVR" com quantidade 1
    E o projeto deve ter o item "Cabo de rede UTP (caixa 305 m)" com quantidade 1
    E o projeto deve ter o item "Conector RJ45" com quantidade 11

  Cenário: Conferências do desenho
    Quando salvo o diagrama com os aparelhos:
      | id | tipo     | rotulo  |
      | s  | switch   | Switch  |
      | c1 | camera   | Fundos  |
      | ap | ap       | Wi-Fi   |
      | x  | outro    | Sensor  |
    E as ligações:
      | origem | destino | tipo | metros |
      | s      | c1      | utp  | 95     |
      | s      | ap      | wifi | 0      |
    Então o diagrama deve ter o alerta "95 m de UTP passa de 90 m"
    E o diagrama deve ter o alerta "Fundos não está ligado por UTP a um switch PoE"
    E o diagrama deve ter o alerta "Sensor está sem ligação"

  Cenário: Switch com mais cabos que portas
    Quando salvo o diagrama com um switch de 2 portas ligado a 3 computadores
    Então o diagrama deve ter o alerta "3 cabos para 2 portas"

  Cenário: Itens do diagrama convivem com os das calculadoras e com os ajustes à mão
    Quando aplico ao projeto o cálculo de CFTV com 8 câmeras de 2 Mbps por 30 dias
    E salvo o diagrama com um switch de 8 portas ligado a 3 computadores
    E gero os itens a partir do diagrama
    E ajusto à mão a quantidade do item "Switch" para 2
    E gero os itens a partir do diagrama
    Então o projeto deve ter o item "HD para CFTV 6 TB" com quantidade 1
    E o projeto deve ter o item "Switch" com quantidade 2

  Cenário: Exportar para o draw.io
    Quando salvo o diagrama com um switch de 8 portas ligado a 3 computadores
    E exporto o diagrama para o draw.io
    Então o arquivo deve ter 4 aparelhos e 3 ligações no formato do draw.io

  Cenário: Texto do usuário não quebra o arquivo do draw.io
    Quando salvo o diagrama com os aparelhos:
      | id | tipo   | rotulo           |
      | a  | outro  | Sala <A> & "B"   |
    E exporto o diagrama para o draw.io
    Então o arquivo deve conter "Sala &lt;A&gt; &amp; &quot;B&quot;"

  Cenário: Ligação para aparelho que não existe
    Quando tento salvar um diagrama com ligação para um aparelho inexistente
    Então devo ver o erro "DIAGRAMA_INVALIDO"

  Cenário: Projeto cancelado não aceita mudança no diagrama
    Dado que o projeto foi cancelado
    Quando tento salvar um diagrama com um switch de 8 portas ligado a 3 computadores
    Então devo ver o erro "PROJETO_SOMENTE_LEITURA"
