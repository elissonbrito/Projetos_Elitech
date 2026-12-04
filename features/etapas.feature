# language: pt
Funcionalidade: Etapas, checklists e fotos em campo
  Como técnico no cliente, pelo celular
  Quero marcar o checklist e tirar fotos de cada etapa
  Para provar o que foi feito e saber o quanto falta

  Contexto:
    Dado que existe o cliente "Restaurante Sabor da Praia" com base legal "execucao_contrato"
    E que o cliente tem o local "Salão principal" do tipo "restaurante"

  Cenário: Etapa de levantamento pode ser feita antes da aprovação
    Dado um projeto "CFTV do salão" com os serviços "cftv"
    Quando inicio a etapa "Visita técnica"
    Então a etapa "Visita técnica" deve estar "em_andamento"

  Cenário: Etapa de execução espera a aprovação
    Dado um projeto "CFTV do salão" com os serviços "cftv"
    Quando inicio a etapa "Instalação"
    Então devo ver o erro "ETAPA_AGUARDA_APROVACAO"

  Cenário: Etapas podem ser feitas fora de ordem, com aviso
    Dado um projeto em execução "CFTV do salão"
    Quando inicio a etapa "Testes"
    Então a etapa "Testes" deve estar "em_andamento"
    E devo ser avisado de que "Instalação" ainda não foi concluída

  Cenário: Etapa não conclui com checklist obrigatório pendente
    Dado um projeto "CFTV do salão" com os serviços "cftv"
    E que iniciei a etapa "Visita técnica"
    Quando concluo a etapa "Visita técnica"
    Então devo ver o erro "CHECKLIST_INCOMPLETO"

  Cenário: Etapa que exige foto não conclui sem foto
    Dado um projeto "CFTV do salão" com os serviços "cftv"
    E que iniciei a etapa "Visita técnica"
    E que marquei todo o checklist obrigatório da etapa "Visita técnica"
    Quando concluo a etapa "Visita técnica"
    Então devo ver o erro "ETAPA_SEM_FOTO"
    Quando anexo uma foto "Fachada e entrada" à etapa "Visita técnica"
    E concluo a etapa "Visita técnica"
    Então a etapa "Visita técnica" deve estar "concluida"
    E a foto "Fachada e entrada" deve ter código de integridade SHA-256

  Cenário: Item do checklist registra quando foi feito
    Dado um projeto "CFTV do salão" com os serviços "cftv"
    Quando marco o item 1 do checklist da etapa "Visita técnica"
    Então o item 1 do checklist da etapa "Visita técnica" deve estar feito com data
    Quando desmarco o item 1 do checklist da etapa "Visita técnica"
    Então o item 1 do checklist da etapa "Visita técnica" deve estar pendente

  Cenário: Técnico acrescenta item ao checklist
    Dado um projeto "CFTV do salão" com os serviços "cftv"
    Quando acrescento o item "Conferir aterramento do rack" ao checklist da etapa "Instalação"
    Então o checklist da etapa "Instalação" deve conter "Conferir aterramento do rack"

  Cenário: Foto vazia é recusada
    Dado um projeto "CFTV do salão" com os serviços "cftv"
    Quando anexo uma foto vazia à etapa "Visita técnica"
    Então devo ver o erro "FOTO_INVALIDA"

  Cenário: Bloquear etapa exige motivo
    Dado um projeto em execução "CFTV do salão"
    Quando bloqueio a etapa "Instalação" com o motivo ""
    Então devo ver o erro "BLOQUEIO_SEM_MOTIVO"
    Quando bloqueio a etapa "Instalação" com o motivo "aguardando eletricista"
    Então a etapa "Instalação" deve estar "bloqueada"

  Cenário: Etapa que não se aplica exige justificativa e sai do progresso
    Dado um projeto em execução "CFTV do salão"
    Quando marco a etapa "Treinamento" como não se aplica com a justificativa ""
    Então devo ver o erro "NAO_SE_APLICA_SEM_JUSTIFICATIVA"
    Quando marco a etapa "Treinamento" como não se aplica com a justificativa "cliente já opera o app"
    E concluo as etapas "Visita técnica, Planta e projeto, Instalação"
    Então o progresso do projeto deve ser 50%

  Cenário: Progresso de projeto sem etapas concluídas é zero
    Dado um projeto "CFTV do salão" com os serviços "cftv"
    Então o progresso do projeto deve ser 0%

  Cenário: Etapa atrasada
    Dado um projeto em execução "CFTV do salão"
    E que a etapa "Instalação" estava prevista de "2026-11-20" a "2026-11-25"
    Então a etapa "Instalação" deve aparecer como atrasada
    E o projeto deve ter 1 etapa atrasada

  Cenário: Etapa concluída não conta como atrasada
    Dado um projeto em execução "CFTV do salão"
    E que a etapa "Instalação" estava prevista de "2026-11-20" a "2026-11-25"
    Quando concluo as etapas "Instalação"
    Então o projeto deve ter 0 etapa atrasada

  Cenário: Etapa concluída pode ser reaberta
    Dado um projeto em execução "CFTV do salão"
    E concluo as etapas "Instalação"
    Quando reabro a etapa "Instalação"
    Então a etapa "Instalação" deve estar "em_andamento"
