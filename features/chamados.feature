# language: pt
Funcionalidade: Chamados de manutenção e preventivas
  Como técnico que atende clientes depois da instalação
  Quero registrar cada problema com prioridade, prazo e solução
  Para atender o mais urgente primeiro, cumprir o combinado e manter o histórico dos equipamentos

  Contexto:
    Dado que existe o cliente "Restaurante Sabor" com base legal "execucao_contrato"
    E que o cliente tem o local "Salão" do tipo "restaurante"

  Esquema do Cenário: Prioridade por urgência × impacto e prazos
    Quando abro o chamado "Câmera sem imagem" do tipo "incidente" com urgência <u> e impacto <i>
    Então o chamado deve ter a prioridade "<prioridade>", resposta em <resp> h e solução em <sol> h

    Exemplos:
      | u | i | prioridade | resp | sol |
      | 3 | 3 | critica    | 1    | 4   |
      | 3 | 2 | alta       | 2    | 8   |
      | 2 | 2 | media      | 4    | 24  |
      | 1 | 2 | baixa      | 8    | 72  |

  Cenário: Numeração em sequência, mesmo com aberturas simultâneas
    Quando abro 3 chamados ao mesmo tempo
    Então os chamados devem ser "CHM-2026-0001, CHM-2026-0002, CHM-2026-0003"

  Cenário: Prazo de resposta estourado
    Dado que abri o chamado "Gravador apitando" com urgência 3 e impacto 3
    Quando passam 90 minutos
    E inicio o atendimento
    Então a 1ª resposta deve constar como estourada

  Cenário: Esperar o cliente pausa o prazo de solução
    Dado que abri o chamado "Gravador apitando" com urgência 3 e impacto 3
    E inicio o atendimento
    Quando coloco o chamado aguardando o cliente por "liberar acesso ao rack"
    E passam 5 horas
    Então o prazo de solução deve estar pausado e não estourado
    Quando retomo o atendimento
    E passam 2 horas
    Então o prazo de solução não deve estar estourado
    Quando passam 3 horas
    Então o prazo de solução deve estar estourado

  Cenário: Fila de atendimento pelo prazo
    Dado que abri o chamado "Trocar senha do Wi-Fi" com urgência 1 e impacto 1
    E que abri o chamado "Sem internet na loja" com urgência 3 e impacto 3
    E que abri o chamado "Câmera desfocada" com urgência 2 e impacto 2
    Então a fila deve ser "Sem internet na loja, Câmera desfocada, Trocar senha do Wi-Fi"

  Cenário: Resolver exige solução e vai para o histórico do equipamento
    Dado que cadastrei o ativo "Câmera entrada" do tipo "camera"
    E que abri o chamado "Câmera entrada sem imagem" ligado ao ativo "Câmera entrada"
    Quando tento resolver o chamado com a solução ""
    Então devo ver o erro "CHAMADO_SEM_SOLUCAO"
    Quando resolvo o chamado com a solução "Conector RJ45 refeito"
    Então o histórico do ativo "Câmera entrada" deve ter "Chamado CHM-2026-0001: Conector RJ45 refeito" e "Cadastrado"

  Cenário: Reabrir, fechar e não mexer mais
    Dado que abri o chamado "Sem internet" com urgência 2 e impacto 2
    E resolvo o chamado com a solução "Roteador reiniciado"
    Quando reabro o chamado por "caiu de novo"
    E resolvo o chamado com a solução "Fonte do roteador trocada"
    E fecho o chamado
    E tento acrescentar o acompanhamento "mais uma coisa"
    Então devo ver o erro "CHAMADO_FECHADO"
    E tento reabrir o chamado por "voltou"
    Então devo ver o erro "CHAMADO_FECHADO"

  Cenário: Teste de banda do iperf3
    Dado que abri o chamado "Internet lenta" com urgência 2 e impacto 2
    Quando anexo o resultado do iperf3 com 941234567 bits/s em 10 s no trecho "rack–sala"
    Então o último acompanhamento deve ser "Teste de banda (rack–sala): 941,2 Mbps · TCP · 10 s"
    Quando anexo o texto "abc" como resultado do iperf3
    Então devo ver o erro "IPERF_INVALIDO"

  Cenário: Preventiva periódica gera chamado sem duplicar
    Dado que criei o plano "Limpeza das câmeras" a cada 6 meses a partir de "2026-12-01"
    Quando gero as preventivas vencidas
    E gero as preventivas vencidas
    Então deve haver 1 chamado preventivo "Limpeza das câmeras"
    E a próxima data do plano deve ser "2027-06-01"

  Cenário: Preventiva anterior ainda aberta não gera outra
    Dado que criei o plano "Limpeza das câmeras" a cada 1 meses a partir de "2026-12-01"
    E gero as preventivas vencidas
    Quando passam 1000 horas
    E gero as preventivas vencidas
    Então deve haver 1 chamado preventivo "Limpeza das câmeras"

  Cenário: Mês mais curto na periodicidade
    Então "2027-01-31" mais 1 mês deve dar "2027-02-28"

  Cenário: Eliminar os dados do cliente limpa quem pediu e as notas
    Dado que abri o chamado "Sem internet" pedido por "Dona Maria" com a nota "falar com Maria no 99999-0000"
    E resolvo o chamado com a solução "Roteador reiniciado"
    Quando anonimizo o cliente "Restaurante Sabor"
    Então o chamado não deve conter "Maria" nem "99999"
    E o chamado deve manter a solução "Roteador reiniciado"

  Cenário: Outra empresa não vê os chamados
    Dado que abri o chamado "Sem internet" com urgência 2 e impacto 2
    Quando entro na organização "Outra Empresa"
    Então não devo ver chamados
