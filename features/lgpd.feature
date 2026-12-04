# language: pt
Funcionalidade: Proteção de dados (LGPD)
  Como operadora/controladora dos dados dos clientes
  Quero registrar a base legal, guardar só o necessário e atender os titulares
  Para cumprir a Lei Geral de Proteção de Dados

  Cenário: Cadastro exige base legal
    Quando tento cadastrar o cliente "Maria Souza" sem base legal
    Então devo ver o erro "CLIENTE_BASE_LEGAL"

  Cenário: Cadastro registra finalidade, canal e data
    Quando cadastro o cliente "Maria Souza" com base legal "consentimento"
    Então o cliente "Maria Souza" deve ter a base legal "consentimento" com finalidade, canal e data

  Cenário: Titular pede cópia dos dados
    Dado que existe o cliente "Maria Souza" com base legal "execucao_contrato"
    E que o cliente tem o local "Casa" do tipo "residencia"
    E um projeto "Câmeras da casa" com os serviços "cftv"
    Quando exporto os dados do cliente "Maria Souza"
    Então a exportação deve conter o cadastro, 1 local e 1 projeto

  Cenário: Titular pede eliminação
    Dado que existe o cliente "Maria Souza" com base legal "execucao_contrato"
    E que o cliente tem o local "Casa" do tipo "residencia"
    E um projeto "Câmeras da casa" com os serviços "cftv"
    E que anexei uma foto "Portão da garagem da Maria" à etapa "Visita técnica"
    Quando anonimizo o cliente "Maria Souza"
    Então o cliente não deve ter mais nome, telefone nem e-mail
    E o local não deve ter mais endereço
    E as legendas das fotos devem ter sido apagadas

  Cenário: Eliminação espera o fim de projeto em execução
    Dado que existe o cliente "Maria Souza" com base legal "execucao_contrato"
    E que o cliente tem o local "Casa" do tipo "residencia"
    E um projeto em execução "Câmeras da casa"
    Quando anonimizo o cliente "Maria Souza"
    Então devo ver o erro "ANONIMIZACAO_PROJETO_ATIVO"

  Cenário: Auditoria nunca guarda dados pessoais
    Dado que existe o cliente "Maria Souza" com telefone "(21) 99999-0000" e base legal "execucao_contrato"
    E que o cliente tem o local "Casa" do tipo "residencia"
    E um projeto "Câmeras da casa" com os serviços "cftv"
    Então a auditoria não deve conter "Maria Souza", "(21) 99999-0000" nem o endereço do local
    E a auditoria deve registrar "projeto.criado"
