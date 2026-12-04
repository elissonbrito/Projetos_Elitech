# language: pt
Funcionalidade: Inventário de ativos com etiqueta QR
  Como técnico que instala e mantém equipamentos
  Quero cada equipamento com etiqueta, dados técnicos e histórico
  Para achar tudo pelo QR colado nele e cuidar da garantia e da manutenção

  Contexto:
    Dado que existe o cliente "Restaurante Sabor" com base legal "execucao_contrato"
    E que o cliente tem o local "Salão" do tipo "restaurante"
    E um projeto "CFTV do salão" com os serviços "cftv, rede"

  Cenário: Etiquetas em sequência e MAC padronizado
    Quando cadastro o ativo "Gravador" do tipo "nvr" com MAC "aa-bb-cc-dd-ee-01" e IP "192.168.0.20"
    E cadastro o ativo "Switch do rack" do tipo "switch_poe"
    Então o ativo "Gravador" deve ter a etiqueta "AT-0001" e o MAC "AA:BB:CC:DD:EE:01"
    E o ativo "Switch do rack" deve ter a etiqueta "AT-0002"

  Cenário: Dados técnicos inválidos
    Quando tento cadastrar o ativo "Gravador" do tipo "nvr" com MAC "AA:BB" e IP "192.168.0.20"
    Então devo ver o erro "ATIVO_MAC"
    Quando tento cadastrar o ativo "Gravador" do tipo "nvr" com MAC "" e IP "192.168.0.300"
    Então devo ver o erro "ATIVO_IP"

  Cenário: Local de outro cliente
    Dado que existe o cliente "Padaria" com base legal "execucao_contrato"
    E que o cliente tem o local "Loja" do tipo "comercio"
    Quando tento cadastrar um ativo do cliente "Restaurante Sabor" no local "Loja"
    Então devo ver o erro "LOCAL_DE_OUTRO_CLIENTE"

  Cenário: Achar pelo QR (etiqueta)
    Dado que cadastrei o ativo "Gravador" do tipo "nvr"
    E que cadastrei o ativo "Switch do rack" do tipo "switch_poe"
    Quando procuro a etiqueta "at-0002"
    Então devo encontrar o ativo "Switch do rack"
    Quando procuro a etiqueta "AT-0099"
    Então devo ver o erro "ATIVO_NAO_ENCONTRADO"

  Cenário: Troca de equipamento fica no histórico
    Dado que cadastrei o ativo "Câmera entrada" do tipo "camera"
    Quando tento marcar o ativo "Câmera entrada" como "substituido" sem motivo
    Então devo ver o erro "ATIVO_SEM_MOTIVO"
    Quando marco o ativo "Câmera entrada" como "substituido" com o motivo "queimou na chuva"
    E registro no ativo "Câmera entrada" o evento "Limpeza da lente"
    Então o histórico do ativo "Câmera entrada" deve ter "Substituído: queimou na chuva" e "Limpeza da lente"

  Cenário: Ativos a partir do diagrama, sem duplicar
    Dado que o diagrama do projeto tem internet, 1 switch PoE e 2 câmeras
    Quando crio os ativos a partir do diagrama
    E crio os ativos a partir do diagrama
    Então o projeto deve ter 3 ativos

  Cenário: Importar varredura do Nmap sem nomes de aparelhos (LGPD)
    Quando importo a varredura do Nmap com:
      | ip            | mac               | fabricante | hostname        | estado |
      | 192.168.0.10  | AA:BB:CC:00:00:01 | Intelbras  | NVR-SALAO       | up     |
      | 192.168.0.23  | AA:BB:CC:00:00:02 | Apple      | iPhone-da-Maria | up     |
      | 192.168.0.30  |                   |            |                 | up     |
      | 192.168.0.99  | AA:BB:CC:00:00:09 | Dell       | PC-JOAO         | down   |
    Então devem entrar 3 ativos novos e 0 atualizados
    E nenhum ativo deve conter "iPhone-da-Maria", "NVR-SALAO" nem "PC-JOAO"
    Quando importo a varredura do Nmap com:
      | ip            | mac               | fabricante | hostname | estado |
      | 192.168.0.11  | AA:BB:CC:00:00:01 | Intelbras  |          | up     |
    Então devem entrar 0 ativos novos e 1 atualizados
    E o ativo com MAC "AA:BB:CC:00:00:01" deve ter o IP "192.168.0.11"

  Cenário: Arquivo que não é do Nmap
    Quando importo o texto "ip;mac" como varredura do Nmap
    Então devo ver o erro "NMAP_INVALIDO"

  Cenário: Exportar para o Snipe-IT
    Dado que cadastrei o ativo "=Gravador" do tipo "nvr"
    Quando exporto o inventário em CSV
    Então o CSV deve começar com "Asset Tag,Item Name,Category,Manufacturer,Model Name,Serial Number,Location,Status"
    E o CSV deve conter a linha que começa com "AT-0001,'=Gravador,Gravador (NVR)"

  Cenário: Garantia vencendo
    Dado que cadastrei o ativo "Gravador" do tipo "nvr" com garantia até "2026-12-20"
    E que cadastrei o ativo "Switch do rack" do tipo "switch_poe" com garantia até "2027-06-01"
    Então a lista de garantias vencendo em 30 dias deve ter só "Gravador"

  Cenário: Outra empresa não vê os ativos
    Dado que cadastrei o ativo "Gravador" do tipo "nvr"
    Quando entro na organização "Outra Empresa"
    Então não devo ver ativos
