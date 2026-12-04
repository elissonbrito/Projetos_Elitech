# language: pt
Funcionalidade: Dados separados por organização
  Como plataforma preparada para mais de uma empresa
  Quero que cada organização só enxergue os próprios dados
  Para que clientes e projetos nunca se misturem

  Cenário: Projeto de uma organização não aparece para outra
    Dado que estou na organização "Elitech"
    E que existe o cliente "Restaurante Sabor da Praia" com base legal "execucao_contrato"
    E que o cliente tem o local "Salão principal" do tipo "restaurante"
    E um projeto "CFTV do salão" com os serviços "cftv"
    Quando entro na organização "Outra Empresa"
    Então devo ver 0 projetos
    E devo ver 0 clientes

  Cenário: Numeração é independente por organização
    Dado que estou na organização "Elitech"
    E que existe o cliente "Restaurante Sabor da Praia" com base legal "execucao_contrato"
    E que o cliente tem o local "Salão principal" do tipo "restaurante"
    E um projeto "CFTV do salão" com os serviços "cftv"
    Quando entro na organização "Outra Empresa"
    E que existe o cliente "Loja X" com base legal "execucao_contrato"
    E que o cliente tem o local "Loja" do tipo "comercio"
    E crio o projeto "Rede da loja" com os serviços "rede"
    Então o projeto deve ter o número "PRJ-2026-0001"

  Cenário: Registros guardam a organização
    Dado que estou na organização "Elitech"
    E que existe o cliente "Restaurante Sabor da Praia" com base legal "execucao_contrato"
    E que o cliente tem o local "Salão principal" do tipo "restaurante"
    E um projeto "CFTV do salão" com os serviços "cftv"
    Então o projeto e o cliente devem pertencer à organização "Elitech"
