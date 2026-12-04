# language: pt
Funcionalidade: Portal do cliente (lado da Elitech)
  Como técnico
  Quero receber os pedidos do portal como chamados e controlar quem tem acesso
  Para atender sem retrabalho e sem expor dados de um cliente a outro

  Contexto:
    Dado que existe o cliente "Restaurante Sabor" com base legal "execucao_contrato"
    E que o cliente tem o local "Salão" do tipo "restaurante"

  Cenário: Pedido do portal vira chamado na fila
    Dado que cadastrei o ativo "Câmera entrada" do tipo "camera"
    E o cliente pediu pelo portal "Câmera apagada" com urgência 3 no ativo "Câmera entrada"
    Quando converto os pedidos do portal
    Então deve haver 1 chamado "Câmera apagada" com prioridade "alta" ligado ao ativo "Câmera entrada"
    E o chamado "Câmera apagada" deve ter o solicitante "Portal do cliente"
    E não deve sobrar pedido pendente no portal

  Cenário: A rede cai ao marcar o pedido: não duplica o chamado
    Dado o cliente pediu pelo portal "Sem internet" com urgência 2 no ativo ""
    E a nuvem falha ao marcar o pedido como convertido
    Quando tento converter os pedidos do portal
    E a nuvem volta
    E converto os pedidos do portal
    Então deve haver 1 chamados "Sem internet"
    E não deve sobrar pedido pendente no portal

  Cenário: Pedido com local de outro cliente fica para a equipe olhar
    Dado que existe o cliente "Padaria" com base legal "execucao_contrato"
    E que o cliente tem o local "Loja" do tipo "comercio"
    E um pedido do portal do cliente "Restaurante Sabor" no local "Loja"
    Quando converto os pedidos do portal
    Então deve haver 0 chamados "Pedido estranho"

  Cenário: Convite ao portal
    Quando tento convidar "email-ruim" para o portal
    Então devo ver o erro "EMAIL_INVALIDO"
    Quando convido " Dona@Restaurante.com " para o portal
    Então o cliente deve ter o acesso "dona@restaurante.com"
    E a auditoria não deve conter "dona@restaurante.com"

  Cenário: Eliminar os dados do cliente tira o acesso ao portal
    Dado convido "dona@restaurante.com" para o portal
    Quando anonimizo o cliente "Restaurante Sabor"
    Então o cliente não deve ter acesso ao portal

  Esquema do Cenário: Qual versão o cliente pode aceitar
    Dado um projeto no portal com status "<status>", versões "<versoes>" e aceites "<aceites>"
    Então a versão para aceite deve ser "<versao>"

    Exemplos:
      | status               | versoes | aceites | versao  |
      | aguardando_aprovacao | 1,2     |         | 2       |
      | aguardando_aprovacao | 1,2     | 2       | nenhuma |
      | aguardando_aprovacao | 1,2     | 1       | 2       |
      | aprovado             | 1       |         | nenhuma |
      | levantamento         |         |         | nenhuma |
