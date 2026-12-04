# language: pt
Funcionalidade: Clientes em comum com o sistema de orçamentos
  Como dono da Elitech
  Quero que o mesmo cliente seja reconhecido nos projetos e nos orçamentos
  Sem que um sistema dependa do outro (troca por arquivo, ligada pelo CNPJ)

  Contexto:
    Dado um backup do sistema de orçamentos com os clientes:
      | id   | tipo | nome               | documento          | telefone        | email               | endereco                        | baseLegal          | anonimizado |
      | o-1  | PJ   | Padaria Pão Quente | 11.222.333/0001-81 | (21) 3333-4444  | contato@padaria.com | Rua A, 10, Centro, Maricá/RJ    | execucao_contrato  | não         |
      | o-2  | PF   | Maria Souza        | 529.982.247-25     | (21) 99999-0000 |                     | Rua B, 20, Itaipuaçu, Maricá/RJ | consentimento      | não         |
      | o-3  | PF   | Titular anonimizado|                    |                 |                     |                                 | execucao_contrato  | sim         |

  Cenário: Importar clientes do orçamento
    Quando importo os clientes do backup do orçamento
    Então devem ser importados 2 clientes novos, 0 vinculados e 1 ignorado
    E o cliente "Padaria Pão Quente" deve ser empresa com CNPJ "11222333000181"
    E o cliente "Padaria Pão Quente" deve estar vinculado ao cliente "o-1" do orçamento
    E o cliente "Padaria Pão Quente" deve ter o local "Endereço do orçamento" com o endereço "Rua A, 10, Centro, Maricá/RJ"
    E o cliente "Maria Souza" deve ter a base legal "consentimento" registrada como vinda do orçamento

  Cenário: CPF do orçamento não entra nos projetos (minimização)
    Quando importo os clientes do backup do orçamento
    Então o cliente "Maria Souza" não deve ter CNPJ nem CPF
    E nenhum dado dos clientes importados deve conter o CPF "529.982.247-25"

  Cenário: Empresa já cadastrada nos projetos é reconhecida pelo CNPJ
    Dado que cadastrei a empresa "Padaria (cadastro do técnico)" com CNPJ "11222333000181" e base legal "execucao_contrato"
    Quando importo os clientes do backup do orçamento
    Então devem ser importados 1 cliente novo, 1 vinculado e 1 ignorado
    E o cliente "Padaria (cadastro do técnico)" deve estar vinculado ao cliente "o-1" do orçamento
    E o cliente "Padaria (cadastro do técnico)" deve ter o telefone "(21) 3333-4444"

  Cenário: Importar de novo não duplica nada
    Quando importo os clientes do backup do orçamento
    E importo os clientes do backup do orçamento
    Então devem ser importados 0 clientes novos, 2 vinculados e 1 ignorado
    E devem existir 2 clientes

  Cenário: Dado editado nos projetos não é sobrescrito pela importação
    Quando importo os clientes do backup do orçamento
    E edito o telefone do cliente "Padaria Pão Quente" para "(21) 97777-1111"
    E importo os clientes do backup do orçamento
    Então o cliente "Padaria Pão Quente" deve ter o telefone "(21) 97777-1111"

  Cenário: Arquivo que não é backup do orçamento
    Quando importo o arquivo "{\"qualquer\": 1}" como backup do orçamento
    Então devo ver o erro "BACKUP_ORCAMENTO_INVALIDO"

  Cenário: Enviar ao orçamento só os clientes que ele ainda não tem
    Dado que existe o cliente "Restaurante Sabor" com base legal "execucao_contrato"
    E que o cliente tem o local "Salão" do tipo "restaurante"
    Quando importo os clientes do backup do orçamento
    E gero o arquivo de clientes para o orçamento
    Então o arquivo deve estar no formato de backup do orçamento com 1 cliente
    E o cliente "Restaurante Sabor" do arquivo deve ter o endereço do local e a base legal "execucao_contrato"
    E o cliente "Restaurante Sabor" deve estar vinculado a si mesmo no orçamento
    Quando gero o arquivo de clientes para o orçamento
    Então o arquivo deve estar no formato de backup do orçamento com 0 clientes

  Cenário: Lista para orçamento identifica a empresa
    Dado que cadastrei a empresa "Padaria Pão Quente" com CNPJ "11.222.333/0001-81" e base legal "execucao_contrato"
    E que o cliente tem o local "Loja" do tipo "comercio"
    E um projeto "CFTV da loja" pronto para orçamento com 4 "Câmera IP bullet 2MP"
    E que emiti o documento para orçamento
    Quando exporto a lista para orçamento em JSON da versão 1
    Então a lista deve identificar o cliente com CNPJ "11222333000181" e razão social "Padaria Pão Quente"
    E a lista não deve conter telefone, e-mail nem endereço do cliente
