# language: pt
Funcionalidade: Captura de rede (Wireshark) no chamado, cifrada e com prazo
  Como técnico que diagnostica a rede do cliente
  Quero anexar a captura ao chamado
  Sem deixar senhas e dados pessoais da captura legíveis no celular ou na nuvem

  Contexto:
    Dado que existe o cliente "Restaurante Sabor" com base legal "execucao_contrato"
    E que o cliente tem o local "Salão" do tipo "restaurante"
    E que criei o cofre com a senha mestra "frase longa do cofre"
    E que abri o chamado "Rede lenta" com urgência 2 e impacto 2

  Cenário: A captura é guardada cifrada e volta igual
    Quando anexo a captura "lenta.pcapng" ao chamado
    Então o chamado deve ter 1 captura que apaga em 30 dias
    E o arquivo guardado não deve conter o conteúdo original
    Quando baixo a captura "lenta.pcapng"
    Então recebo exatamente o arquivo original
    E a auditoria deve registrar "chamado.captura_baixada"

  Cenário: Cofre trancado não anexa nem abre
    Dado que anexei a captura "lenta.pcapng" ao chamado
    Quando tranco o cofre
    E tento baixar a captura "lenta.pcapng"
    Então devo ver o erro "COFRE_TRANCADO"

  Cenário: Só aceita captura do Wireshark
    Quando tento anexar o arquivo "foto.jpg" que não é captura ao chamado
    Então devo ver o erro "CAPTURA_INVALIDA"

  Cenário: Prazo vencido apaga a captura sozinha
    Dado que anexei a captura "lenta.pcapng" ao chamado
    Quando passam 31 dias
    E abro a tela de chamados
    Então o chamado deve ter 0 captura
    E nenhum arquivo de captura deve ficar guardado
    E o histórico do chamado deve dizer "prazo de guarda vencido"

  Cenário: Eliminação dos dados do titular apaga as capturas
    Dado que anexei a captura "lenta.pcapng" ao chamado
    Quando anonimizo o cliente "Restaurante Sabor"
    Então nenhum arquivo de captura deve ficar guardado
