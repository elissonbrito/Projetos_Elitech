# language: pt
Funcionalidade: Ciclo de vida do projeto
  Como técnico da Elitech
  Quero levantar o projeto antes do orçamento e acompanhar até a entrega
  Para que o orçamento final saia de um levantamento técnico e nada seja redigitado

  Contexto:
    Dado que existe o cliente "Restaurante Sabor da Praia" com base legal "execucao_contrato"
    E que o cliente tem o local "Salão principal" do tipo "restaurante"

  Cenário: Projeto nasce em levantamento com as etapas do modelo escolhido
    Quando crio o projeto "CFTV do salão" com os serviços "cftv"
    Então o projeto deve ter o número "PRJ-2026-0001"
    E o status do projeto deve ser "levantamento"
    E o projeto deve ter as etapas "Visita técnica, Planta e projeto, Instalação, Configuração, Testes, Treinamento, Entrega"

  Cenário: Projeto com dois tipos de serviço recebe as etapas dos dois modelos
    Quando crio o projeto "CFTV e rede" com os serviços "cftv,rede"
    Então o projeto deve ter 14 etapas
    E as etapas devem estar agrupadas nas frentes "CFTV, Rede estruturada"

  Cenário: Projeto exige ao menos um tipo de serviço
    Quando crio o projeto "Sem serviço" com os serviços ""
    Então devo ver o erro "PROJETO_SEM_SERVICO"

  Cenário: Local precisa ser do mesmo cliente
    Dado que existe o cliente "Padaria Pão Quente" com base legal "execucao_contrato"
    E que o cliente tem o local "Loja" do tipo "comercio"
    Quando crio um projeto do cliente "Restaurante Sabor da Praia" no local "Loja"
    Então devo ver o erro "LOCAL_DE_OUTRO_CLIENTE"

  Cenário: Previsão de entrega não pode ser antes do início
    Dado um projeto "CFTV do salão" com os serviços "cftv"
    Quando defino a previsão do projeto de "2026-12-20" a "2026-12-10"
    Então devo ver o erro "PREVISAO_INVALIDA"

  Cenário: Documento para orçamento exige escopo e itens
    Dado um projeto "CFTV do salão" com os serviços "cftv"
    Quando emito o documento para orçamento
    Então devo ver o erro "DOCUMENTO_SEM_ESCOPO"
    Quando defino o escopo "8 câmeras no salão, cozinha e caixa, gravação de 30 dias"
    E emito o documento para orçamento
    Então devo ver o erro "DOCUMENTO_SEM_ITENS"

  Cenário: Emitir o documento congela uma versão e aguarda aprovação
    Dado um projeto "CFTV do salão" pronto para orçamento com 8 "Câmera IP bullet 2MP"
    Quando emito o documento para orçamento
    Então o projeto deve ter o documento na versão 1
    E o status do projeto deve ser "aguardando_aprovacao"
    E o documento versão 1 deve ter um código de integridade

  Cenário: Mudar os itens depois de emitir gera nova versão e preserva a anterior
    Dado um projeto "CFTV do salão" pronto para orçamento com 8 "Câmera IP bullet 2MP"
    E que emiti o documento para orçamento
    Quando defino a quantidade de "Câmera IP bullet 2MP" para 10
    E emito o documento para orçamento
    Então o projeto deve ter o documento na versão 2
    E o documento versão 1 deve continuar com 8 "Câmera IP bullet 2MP"

  Cenário: Responsável técnico fica gravado na versão emitida
    Dado um projeto "CFTV do salão" pronto para orçamento com 8 "Câmera IP bullet 2MP"
    Quando defino o responsável técnico "Fulano de Tal · CFT 12345"
    E emito o documento para orçamento
    E defino o responsável técnico "Outra Pessoa · CREA 999"
    E emito o documento para orçamento
    Então o documento versão 1 deve ter o responsável técnico "Fulano de Tal · CFT 12345"
    E o documento versão 2 deve ter o responsável técnico "Outra Pessoa · CREA 999"

  Cenário: A versão emitida guarda o dimensionamento e o diagrama do momento
    Dado um projeto "CFTV do salão" pronto para orçamento com 8 "Câmera IP bullet 2MP"
    E aplico ao projeto o cálculo de CFTV com 8 câmeras de 2 Mbps por 30 dias
    E que o diagrama tem "Switch PoE" ligado por UTP de 35 m à "Câmera IP" e por fibra de 120 m ao "Roteador"
    Quando emito o documento para orçamento
    E aplico ao projeto o cálculo de CFTV com 8 câmeras de 4 Mbps por 30 dias
    E emito o documento para orçamento
    Então o documento versão 1 deve ter no dimensionamento "Banda total" igual a "16 Mbps"
    E o documento versão 2 deve ter no dimensionamento "Banda total" igual a "32 Mbps"
    E o documento versão 1 deve ter o diagrama com 3 aparelhos

  Cenário: Normas de referência pelas frentes do projeto, sem repetir
    Então as normas de "CFTV" e "Rede estruturada" devem incluir "IEC 62676-4 (nitidez DORI)" e "ANSI/TIA-606 (identificação)"
    E a norma "ABNT NBR 5410 (instalação elétrica)" deve aparecer uma vez só

  Cenário: Aprovação registra o orçamento externo e a versão usada
    Dado um projeto "CFTV do salão" pronto para orçamento com 8 "Câmera IP bullet 2MP"
    E que emiti o documento para orçamento
    Quando registro a aprovação com o orçamento "ORC-2026-0042" baseado na versão 1
    Então o status do projeto deve ser "aprovado"
    E a aprovação deve citar o orçamento "ORC-2026-0042" e a versão 1

  Cenário: Aprovação de versão que não existe é recusada
    Dado um projeto "CFTV do salão" pronto para orçamento com 8 "Câmera IP bullet 2MP"
    E que emiti o documento para orçamento
    Quando registro a aprovação com o orçamento "ORC-2026-0042" baseado na versão 3
    Então devo ver o erro "VERSAO_INEXISTENTE"

  Cenário: Aprovação exige a referência do orçamento
    Dado um projeto "CFTV do salão" pronto para orçamento com 8 "Câmera IP bullet 2MP"
    E que emiti o documento para orçamento
    Quando registro a aprovação com o orçamento "" baseado na versão 1
    Então devo ver o erro "APROVACAO_SEM_ORCAMENTO"

  Cenário: Itens ficam travados depois da aprovação
    Dado um projeto aprovado "CFTV do salão" com 8 "Câmera IP bullet 2MP"
    Quando defino a quantidade de "Câmera IP bullet 2MP" para 10
    Então devo ver o erro "ITENS_BLOQUEADOS"

  Cenário: Cliente recusa e o projeto volta para revisão
    Dado um projeto "CFTV do salão" pronto para orçamento com 8 "Câmera IP bullet 2MP"
    E que emiti o documento para orçamento
    Quando registro a recusa com o motivo "achou caro"
    Então o status do projeto deve ser "recusado"
    Quando reabro o projeto
    Então o status do projeto deve ser "levantamento"

  Cenário: Execução só começa depois da aprovação
    Dado um projeto "CFTV do salão" pronto para orçamento com 8 "Câmera IP bullet 2MP"
    Quando inicio a execução do projeto
    Então devo ver o erro "TRANSICAO_INVALIDA"

  Cenário: Projeto só conclui com todas as etapas concluídas ou que não se aplicam
    Dado um projeto em execução "CFTV do salão"
    Quando concluo o projeto
    Então devo ver o erro "PROJETO_COM_ETAPAS_PENDENTES"
    Quando concluo todas as etapas do projeto
    E concluo o projeto
    Então o status do projeto deve ser "concluido"

  Cenário: Projeto concluído fica somente leitura até ser reaberto
    Dado um projeto concluído "CFTV do salão"
    Quando marco o item 1 do checklist da etapa "Entrega"
    Então devo ver o erro "PROJETO_SOMENTE_LEITURA"
    Quando reabro o projeto
    Então o status do projeto deve ser "em_execucao"

  Cenário: Cancelar exige motivo
    Dado um projeto "CFTV do salão" com os serviços "cftv"
    Quando cancelo o projeto com o motivo ""
    Então devo ver o erro "CANCELAMENTO_SEM_MOTIVO"
    Quando cancelo o projeto com o motivo "cliente desistiu"
    Então o status do projeto deve ser "cancelado"

  Cenário: Numeração segue por ano
    Dado um projeto "CFTV do salão" com os serviços "cftv"
    Quando crio o projeto "Rede da cozinha" com os serviços "rede"
    Então o projeto deve ter o número "PRJ-2026-0002"
