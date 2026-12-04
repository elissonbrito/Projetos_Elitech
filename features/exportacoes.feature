# language: pt
Funcionalidade: Exportações do projeto
  Como técnico da Elitech
  Quero exportar o levantamento e o cronograma em formatos abertos
  Para montar o orçamento em qualquer sistema e organizar a agenda

  Contexto:
    Dado que existe o cliente "Restaurante Sabor da Praia" com base legal "execucao_contrato"
    E que o cliente tem o local "Salão principal" do tipo "restaurante"

  Cenário: Lista para orçamento em JSON, com formato e versão
    Dado um projeto "CFTV do salão" pronto para orçamento com 8 "Câmera IP bullet 2MP"
    E que emiti o documento para orçamento
    Quando exporto a lista para orçamento em JSON da versão 1
    Então o JSON deve ter o formato "elitech.lista-orcamento" na versão 1
    E o JSON deve ter 1 item com quantidade 8
    E o JSON deve citar o projeto "PRJ-2026-0001" e o documento versão 1

  Cenário: Lista para orçamento em CSV abre no Excel brasileiro
    Dado um projeto "CFTV do salão" pronto para orçamento com 8 "Câmera IP bullet 2MP"
    E que incluí o item "material" "Cabo UTP Cat6; azul" com 180,5 "m"
    E que emiti o documento para orçamento
    Quando exporto a lista para orçamento em CSV da versão 1
    Então o CSV deve começar com a marca de UTF-8
    E o CSV deve ter o cabeçalho "tipo;fabricante;codigo;descricao;unidade;quantidade;origem;observacao"
    E o CSV deve conter a linha "material;;;\"Cabo UTP Cat6; azul\";m;180,5;manual;"

  Cenário: Lista para orçamento não leva dados de contato do cliente
    Dado um projeto "CFTV do salão" pronto para orçamento com 8 "Câmera IP bullet 2MP"
    E que emiti o documento para orçamento
    Quando exporto a lista para orçamento em JSON da versão 1
    Então o JSON não deve conter o telefone nem o e-mail do cliente

  Cenário: Cronograma para o GanttProject
    Dado um projeto em execução "CFTV do salão"
    E que a etapa "Instalação" estava prevista de "2026-12-10" a "2026-12-12"
    Quando exporto o cronograma em CSV
    Então o cronograma deve ter o cabeçalho "ID,Name,Begin date,End date,Duration,Completion,Notes"
    E o cronograma deve ter a linha da etapa "CFTV · Instalação" de "2026-12-10" a "2026-12-12" com 3 dias

  Cenário: Agenda do celular (.ics)
    Dado um projeto em execução "CFTV do salão"
    E que a etapa "Instalação" estava prevista de "2026-12-10" a "2026-12-12"
    Quando exporto a agenda do projeto
    Então a agenda deve ter 1 evento
    E o evento deve começar em "20261210" e terminar em "20261213"

  Cenário: Checklist em texto para levar ou compartilhar
    Dado um projeto "CFTV do salão" com os serviços "cftv"
    E que marquei o item 1 do checklist da etapa "Visita técnica"
    Quando exporto o checklist em Markdown
    Então o Markdown deve ter o título "PRJ-2026-0001 · CFTV do salão"
    E o Markdown deve ter um item marcado e itens por marcar

  Cenário: Proposta técnica em PDF para o cliente aprovar
    Dado um projeto "CFTV do salão" pronto para orçamento com 8 "Câmera IP bullet 2MP"
    E que emiti o documento para orçamento
    Quando gero a proposta técnica em PDF da versão 1
    Então o arquivo deve ser um PDF
    E o PDF deve trazer o número "PRJ-2026-0001" e o código de integridade da versão 1
    E o PDF não deve trazer o telefone do cliente

  Cenário: Texto que parece fórmula não vira fórmula na planilha
    Dado um projeto "CFTV do salão" pronto para orçamento com 8 "Câmera IP bullet 2MP"
    E que incluí o item "material" "=HYPERLINK(\"http://x\")" com 1 "un"
    E que emiti o documento para orçamento
    Quando exporto a lista para orçamento em CSV da versão 1
    Então o CSV deve conter a linha "material;;;\"'=HYPERLINK(\"\"http://x\"\")\";un;1;manual;"
