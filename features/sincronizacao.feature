# language: pt
Funcionalidade: Trabalho offline em campo
  Como técnico em cliente sem sinal
  Quero continuar marcando checklist e tirando fotos
  Para que tudo vá para a nuvem sozinho quando a internet voltar, sem perder nada

  Contexto:
    Dado que a sincronização com a nuvem está ligada
    E que existe o cliente "Restaurante Sabor da Praia" com base legal "execucao_contrato"
    E que o cliente tem o local "Salão principal" do tipo "restaurante"
    E um projeto "CFTV do salão" com os serviços "cftv"
    E que sincronizei com a nuvem

  Cenário: Alterações offline ficam na fila e sobem quando volta a internet
    Dado que estou sem internet
    Quando marco o item 1 do checklist da etapa "Visita técnica"
    E anexo uma foto "Fachada" à etapa "Visita técnica"
    Então deve haver pendências de sincronização
    E a nuvem ainda não deve ter o item 1 da etapa "Visita técnica" marcado
    Quando a internet volta e sincronizo
    Então não deve haver pendências de sincronização
    E a nuvem deve ter o item 1 da etapa "Visita técnica" marcado
    E a foto "Fachada" deve ter sido enviada para a nuvem

  Cenário: Falha no envio mantém a pendência para tentar de novo
    Dado que a nuvem está recusando gravações
    Quando marco o item 1 do checklist da etapa "Visita técnica"
    E sincronizo
    Então deve haver pendências de sincronização
    E a pendência deve registrar 1 tentativa com erro

  Cenário: Alterações em etapas diferentes no aparelho e na nuvem são mescladas
    Dado que estou sem internet
    E que marco o item 1 do checklist da etapa "Visita técnica"
    E que na nuvem alguém marcou o item 1 do checklist da etapa "Planta e projeto"
    Quando a internet volta e sincronizo
    Então no aparelho o item 1 das etapas "Visita técnica" e "Planta e projeto" deve estar marcado
    E a nuvem deve ter o item 1 da etapa "Visita técnica" marcado

  Cenário: Na mesma etapa vale a alteração mais recente
    Dado que estou sem internet
    E que marco o item 1 do checklist da etapa "Visita técnica"
    E que depois, na nuvem, alguém marcou o item 2 do checklist da etapa "Visita técnica"
    Quando a internet volta e sincronizo
    Então no aparelho a etapa "Visita técnica" deve ter só o item 2 marcado

  Cenário: Versões do documento emitidas offline e na nuvem não se perdem
    Dado que o projeto tem 1 "Câmera IP bullet 2MP" e escopo definido
    E que sincronizei com a nuvem
    E que estou sem internet
    E que emiti o documento para orçamento
    Quando a internet volta e sincronizo
    Então a nuvem deve ter o documento na versão 1

  Cenário: Mesma versão emitida no aparelho e na nuvem: a da nuvem mantém o número
    Dado que o projeto tem 1 "Câmera IP bullet 2MP" e escopo definido
    E que sincronizei com a nuvem
    E que estou sem internet
    E que emiti o documento para orçamento
    E que na nuvem alguém emitiu a versão 1 do documento com outro escopo
    Quando a internet volta e sincronizo
    Então a nuvem deve ter 2 versões do documento
    E a versão 1 na nuvem deve ser a que foi emitida na nuvem

  Cenário: Foto apagada no aparelho também sai da nuvem
    Dado que anexei uma foto "Fachada" à etapa "Visita técnica"
    E que sincronizei com a nuvem
    Quando apago a foto "Fachada" da etapa "Visita técnica"
    E sincronizo
    Então a nuvem não deve guardar mais nenhum arquivo

  Cenário: Captura de chamado sobe cifrada sem mexer em projeto
    Dado que existe o chamado "Rede lenta" com uma captura anexada
    Quando sincronizo
    Então não deve haver pendências de sincronização
    E a nuvem deve guardar 1 arquivo de captura

  Cenário: Arquivo feito em outro aparelho é buscado na nuvem
    Então um arquivo que só está na nuvem é baixado e guardado no aparelho
