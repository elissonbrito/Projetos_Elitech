# Fase 1.1 · Cliente pelo CNPJ e clientes em comum com o orçamento (03/12/2026)

## Decisão
Os dois sistemas continuam **independentes**: nenhum acessa o banco do outro nem chama o outro. O mesmo cliente é reconhecido:
1. pelo **CNPJ**, no caso de empresas;
2. pelo **vínculo** (o id do cliente no orçamento), criado na primeira troca, para qualquer cliente.

A troca é feita por **arquivo JSON no formato de backup que o orçamento já usa**. Para isso, o `elitech-orcamentos` foi **apenas lido** (`src/domain/cliente.ts`, `src/infra/consultaCnpjBrasilApi.ts`, `src/composition.ts`) e não foi alterado.

## O que ficou pronto
- **CNPJ numérico e alfanumérico**: o formato novo da Receita (com letras, a partir de julho/2026) é validado pelo exemplo oficial `12.ABC.345/01DE-35`.
- **Consulta à Receita pela BrasilAPI**, mapeada da mesma forma que o orçamento faz. Um CNPJ inválido nunca é enviado. Os erros dizem o que aconteceu: não encontrado, limite de consultas, sem internet.
- **Cadastro PF/PJ** em um só formulário, usado na tela de clientes e no "novo projeto". Ao buscar o CNPJ, o sistema preenche os dados, avisa se a empresa **não está ativa** e oferece criar o local "Sede" com o endereço da Receita.
- **Ficha do cliente**: mostra os dados da empresa, a data da consulta e o botão "Atualizar pela Receita". Um cliente PF pode passar a empresa informando o CNPJ. A ficha também indica o vínculo com o orçamento.
- **Sem duplicidade**: o mesmo CNPJ é recusado; a busca na lista aceita nome, razão social ou CNPJ.
- **Importar do orçamento**:
  - reconhece o cliente pelo vínculo ou pelo CNPJ;
  - só preenche campos vazios, sem sobrescrever o que foi editado aqui;
  - **não traz CPF nem observações**;
  - cria o local "Endereço do orçamento";
  - ignora clientes anonimizados;
  - pode ser repetida sem duplicar.
- **Enviar ao orçamento**: o arquivo leva só os clientes que o orçamento ainda não tem, usa o id daqui (único) e marca esses clientes como vinculados.
- **Lista para orçamento (JSON)**: identifica o cliente empresa por `cliente.cnpj`, `cliente.razaoSocial` e `cliente.idNoOrcamento`. Os campos novos são **opcionais**, por isso o formato continua na versão 1.

## Verificação
| Verificação | Resultado |
|---|---|
| BDD | **80 cenários / 502 passos** (19 cenários novos em `clientes-cnpj.feature` e `integracao-orcamento.feature`) |
| Banco (PGlite) | 25/25. O schema não mudou, porque os campos novos ficam no `dados jsonb` |
| Interface (Playwright) | **3/3**, incluindo empresa pelo CNPJ, recusa do duplicado, importação do backup e "nada a enviar". A BrasilAPI é **simulada**: os testes não acessam a internet |
| Teste de mutação | desligar a trava de duplicidade ou a regra "não sobrescrever" faz 2 cenários falharem |
| Build / typecheck | ok |

## Limitações conhecidas
- **O arquivo enviado marca os clientes como vinculados assim que é gerado.** Se o arquivo se perder antes de você restaurá-lo no orçamento, esses clientes não saem de novo automaticamente. Nesse caso, cadastre-os no orçamento ou peça um "reenviar".
- **Pessoa física é reconhecida só pelo vínculo**, nunca pelo nome, para não misturar homônimos.
- A BrasilAPI é um serviço comunitário e gratuito, sem garantia de funcionamento. Se ela sair do ar, o cadastro manual continua funcionando.
- Orçamentos e números de orçamento ainda não são lidos do backup. Isso entra numa próxima fase, se você quiser ver os orçamentos de cada cliente.
