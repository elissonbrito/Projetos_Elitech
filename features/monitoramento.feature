# language: pt
Funcionalidade: Monitoramento dos equipamentos (Uptime Kuma)
  Como técnico responsável pelos equipamentos instalados
  Quero saber quando algo cai e ter o chamado aberto sozinho
  Para agir antes do cliente reclamar e mostrar o tempo no ar

  Contexto:
    Dado que existe o cliente "Restaurante Sabor" com base legal "execucao_contrato"
    E que o cliente tem o local "Salão" do tipo "restaurante"

  Cenário: Ler o /metrics do Kuma e sugerir o equipamento pelo IP
    Dado cadastro o ativo "Gravador" do tipo "nvr" com MAC "" e IP "192.168.0.10"
    Quando leio as métricas do Kuma:
      """
      # HELP monitor_status Monitor Status (1 = UP, 0= DOWN, 2= PENDING, 3= MAINTENANCE)
      monitor_status{monitor_name="NVR Salão",monitor_type="ping",monitor_url="https://",monitor_hostname="192.168.0.10",monitor_port="null"} 1
      monitor_response_time{monitor_name="NVR Salão",monitor_type="ping",monitor_url="https://",monitor_hostname="192.168.0.10",monitor_port="null"} 12.4
      monitor_status{monitor_name="Site \"novo\"",monitor_type="http",monitor_url="https://exemplo.com",monitor_hostname="null",monitor_port="null"} 2
      """
    Então devo descobrir o monitor "NVR Salão" no estado "up" com 12 ms sugerindo o ativo "Gravador"
    E devo descobrir o monitor "Site \"novo\"" sem estado

  Cenário: Texto que não é do Kuma
    Quando tento ler as métricas do Kuma "ok 200"
    Então devo ver o erro "METRICAS_INVALIDAS"

  Cenário: Monitor repetido
    Dado que cadastrei o monitor "NVR Salão"
    Quando tento cadastrar o monitor "NVR Salão"
    Então devo ver o erro "MONITOR_DUPLICADO"

  Cenário: Queda abre chamado; volta registra no chamado; não duplica
    Dado que cadastrei o ativo "Gravador" do tipo "nvr"
    E que cadastrei o monitor "NVR Salão" ligado ao ativo "Gravador"
    Quando o agente manda "NVR Salão" "up" às "2026-12-02T12:00:00Z"
    E o agente manda "NVR Salão" "down" às "2026-12-02T12:10:00Z"
    E o agente manda "NVR Salão" "down" às "2026-12-02T12:25:00Z"
    E busco as leituras na nuvem
    E busco as leituras na nuvem
    Então deve haver 1 chamado "Fora do ar: NVR Salão" com prioridade "alta" ligado ao ativo "Gravador"
    E o monitor "NVR Salão" deve estar "down"
    Quando o agente manda "NVR Salão" "up" às "2026-12-02T12:40:00Z"
    E busco as leituras na nuvem
    Então o chamado do monitor deve ter o acompanhamento "Monitoramento: voltou a responder às 09:40, após 30 min fora."
    Quando o agente manda "NVR Salão" "down" às "2026-12-02T13:00:00Z"
    E busco as leituras na nuvem
    Então deve haver 1 chamado "Fora do ar: NVR Salão" com prioridade "alta" ligado ao ativo "Gravador"
    E o chamado do monitor deve ter o acompanhamento "Monitoramento: caiu de novo às 10:00."

  Cenário: Depois de resolvido, nova queda abre outro chamado
    Dado que cadastrei o monitor "NVR Salão"
    E o agente manda "NVR Salão" "down" às "2026-12-02T12:10:00Z"
    E busco as leituras na nuvem
    E resolvo o chamado do monitor com a solução "Fonte trocada"
    Quando o agente manda "NVR Salão" "up" às "2026-12-02T12:20:00Z"
    E o agente manda "NVR Salão" "down" às "2026-12-02T12:30:00Z"
    E busco as leituras na nuvem
    Então deve haver 2 chamados "Fora do ar: NVR Salão"

  Cenário: Manutenção programada não abre chamado
    Dado que cadastrei o monitor "NVR Salão"
    Quando o agente manda "NVR Salão" "manutencao" às "2026-12-02T12:10:00Z"
    E busco as leituras na nuvem
    Então deve haver 0 chamados "Fora do ar: NVR Salão"
    E o monitor "NVR Salão" deve estar "manutencao"

  Cenário: Leitura atrasada (mais velha que a última vista) não muda nada
    Dado que cadastrei o monitor "NVR Salão"
    E o agente manda "NVR Salão" "up" às "2026-12-02T12:00:00Z"
    E busco as leituras na nuvem
    Quando chega atrasada a leitura "NVR Salão" "down" de "2026-12-02T11:50:00Z"
    Então o monitor "NVR Salão" deve estar "up"
    E nenhum chamado deve ter sido aberto

  Cenário: Monitor não cadastrado é ignorado
    Quando o agente manda "Desconhecido" "down" às "2026-12-02T12:10:00Z"
    E busco as leituras na nuvem
    Então nenhum chamado deve ter sido aberto

  Cenário: Tempo no ar (manutenção não conta)
    Dado que cadastrei o monitor "NVR Salão"
    E o agente manda "NVR Salão" "up" às "2026-12-01T12:00:00Z"
    E o agente manda "NVR Salão" "down" às "2026-12-01T18:00:00Z"
    E o agente manda "NVR Salão" "manutencao" às "2026-12-01T19:00:00Z"
    E o agente manda "NVR Salão" "up" às "2026-12-01T23:00:00Z"
    E busco as leituras na nuvem
    Então o tempo no ar de "NVR Salão" nas últimas 24 h deve ser 95%

  Cenário: Importar o /metrics à mão (sem nuvem)
    Dado que cadastrei o monitor "NVR Salão"
    Quando importo as métricas do Kuma com "NVR Salão" valendo 0
    Então o monitor "NVR Salão" deve estar "down"
    E deve haver 1 chamado "Fora do ar: NVR Salão" com prioridade "alta" ligado ao ativo ""

  Esquema do Cenário: Agente só envia mudança ou pulso de 15 min
    Dado que o agente já enviou "NVR" "<antes>" às "2026-12-02T12:00:00Z"
    Quando o Kuma mostra "NVR" "<agora>" às "<quando>"
    Então o agente deve enviar <n> leitura(s)

    Exemplos:
      | antes | agora | quando               | n |
      | up    | up    | 2026-12-02T12:01:00Z | 0 |
      | up    | down  | 2026-12-02T12:01:00Z | 1 |
      | up    | up    | 2026-12-02T12:15:00Z | 1 |
