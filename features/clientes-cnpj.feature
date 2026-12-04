# language: pt
Funcionalidade: Cliente empresa com dados abertos do CNPJ
  Como técnico que cadastra clientes em campo
  Quero digitar o CNPJ e trazer razão social, endereço e contato da Receita
  Para não digitar tudo à mão e não cadastrar a mesma empresa duas vezes

  Cenário: Dados da Receita chegam formatados
    Dado que a Receita responde para o CNPJ "33.000.167/0001-01" com a empresa "PETROLEO BRASILEIRO S A PETROBRAS"
    Quando consulto o CNPJ "33.000.167/0001-01"
    Então a razão social deve ser "PETROLEO BRASILEIRO S A PETROBRAS"
    E o nome fantasia deve ser "Petrobras"
    E o endereço deve ser "Avenida Republica do Chile, 65, Centro, Rio de Janeiro/RJ, CEP 20031-170"
    E o telefone deve ser "(21) 2166-0000"
    E a empresa deve constar como ativa

  Cenário: CNPJ inválido não é enviado para a internet
    Quando consulto o CNPJ "11.111.111/1111-11"
    Então devo ver o erro "CNPJ_INVALIDO"
    E nenhuma consulta deve ter sido feita na internet

  Cenário: CNPJ com letras (novo formato da Receita) é aceito
    Então o CNPJ "12.ABC.345/01DE-35" deve ser válido
    E o CNPJ "12.ABC.345/01DE-36" deve ser inválido

  Cenário: CNPJ que não existe na Receita
    Dado que a Receita não conhece o CNPJ "11.222.333/0001-81"
    Quando consulto o CNPJ "11.222.333/0001-81"
    Então devo ver o erro "CNPJ_NAO_ENCONTRADO"

  Cenário: Sem internet ou serviço fora do ar
    Dado que o serviço de CNPJ está fora do ar
    Quando consulto o CNPJ "11.222.333/0001-81"
    Então devo ver o erro "CNPJ_INDISPONIVEL"

  Cenário: Cadastrar empresa com os dados da consulta
    Dado que a Receita responde para o CNPJ "33.000.167/0001-01" com a empresa "PETROLEO BRASILEIRO S A PETROBRAS"
    Quando consulto o CNPJ "33.000.167/0001-01"
    E cadastro o cliente com os dados consultados e base legal "execucao_contrato"
    Então o cliente "Petrobras" deve ser empresa com CNPJ "33000167000101"
    E o cliente "Petrobras" deve ter o local "Sede (endereço da Receita)" com o endereço consultado

  Cenário: Empresa cadastrada à mão, sem consulta (sem internet)
    Quando cadastro a empresa "Padaria Pão Quente" com CNPJ "11.222.333/0001-81" e base legal "execucao_contrato"
    Então o cliente "Padaria Pão Quente" deve ser empresa com CNPJ "11222333000181"

  Cenário: CNPJ inválido no cadastro
    Quando cadastro a empresa "Padaria Pão Quente" com CNPJ "11.222.333/0001-80" e base legal "execucao_contrato"
    Então devo ver o erro "CLIENTE_CNPJ"

  Cenário: Mesma empresa não é cadastrada duas vezes
    Dado que cadastrei a empresa "Padaria Pão Quente" com CNPJ "11.222.333/0001-81" e base legal "execucao_contrato"
    Quando cadastro a empresa "Padaria do Centro" com CNPJ "11222333000181" e base legal "execucao_contrato"
    Então devo ver o erro "CLIENTE_CNPJ_DUPLICADO"

  Cenário: Pessoa física continua sem CPF
    Quando cadastro o cliente "Maria Souza" com base legal "consentimento"
    Então o cliente "Maria Souza" não deve ter CNPJ nem CPF

  Cenário: Eliminação apaga também os dados da empresa
    Dado que cadastrei a empresa "Ana Lima MEI" com CNPJ "11.222.333/0001-81" e base legal "execucao_contrato"
    Quando anonimizo o cliente "Ana Lima MEI"
    Então o cliente não deve ter mais CNPJ nem razão social
