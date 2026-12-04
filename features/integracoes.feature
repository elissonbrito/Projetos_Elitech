# language: pt
Funcionalidade: Troca de arquivos com outras ferramentas (fase 10)
  Como técnico que usa Fing, NetBox, GLPI, draw.io e CAD
  Quero levar e trazer dados dessas ferramentas por arquivo
  Para não digitar de novo o que já está nelas

  Contexto:
    Dado que existe o cliente "Restaurante Sabor" com base legal "execucao_contrato"
    E que o cliente tem o local "Salão" do tipo "restaurante"
    E um projeto "CFTV do salão" com os serviços "cftv, rede"

  Cenário: Varredura do Fing em CSV sem o nome dos aparelhos
    Quando importo a varredura:
      """
      Name;IP Address;MAC Address;Vendor
      iPhone-da-Maria;192.168.0.50;aa:bb:cc:00:00:01;Apple
      NVR;192.168.0.20;AA-BB-CC-00-00-02;Hikvision
      """
    Então a varredura deve ser reconhecida como "Fing" com 2 novos
    E nenhum ativo deve conter "iPhone-da-Maria", "Maria" nem "Name"
    E o ativo com MAC "AA:BB:CC:00:00:02" deve ter o IP "192.168.0.20"

  Cenário: Varredura do Fing em JSON atualiza o que já existe
    Dado que importei a varredura:
      """
      Name;IP Address;MAC Address;Vendor
      NVR;192.168.0.20;AA-BB-CC-00-00-02;Hikvision
      """
    Quando importo a varredura:
      """
      {"devices": [{"name": "NVR", "ipAddress": "192.168.0.21", "macAddress": "AA:BB:CC:00:00:02", "vendor": "Hikvision"}]}
      """
    Então a varredura deve ser reconhecida como "Fing" com 0 novos
    E o ativo com MAC "AA:BB:CC:00:00:02" deve ter o IP "192.168.0.21"

  Cenário: Arquivo sem coluna de IP
    Quando tento importar a varredura:
      """
      Nome;Fabricante
      X;Y
      """
    Então devo ver o erro "FING_INVALIDO"

  Cenário: Exportação para o NetBox com prefixo do plano
    Dado que salvei as redes:
      | nome    | vlan | faixa           | gateway      |
      | Câmeras | 20   | 192.168.20.0/24 | 192.168.20.1 |
    E que cadastrei no projeto o ativo "Gravador" do tipo "nvr" com IP "192.168.20.30" e VLAN 20
    Quando exporto para o NetBox
    Então o CSV de aparelhos do NetBox deve conter a linha que começa com "Gravador,Gravador (NVR),Genérico,Gravador (NVR),Salão,active"
    E o CSV de IPs do NetBox deve conter "192.168.20.30/24,active"

  Cenário: Modelo da biblioteca do NetBox entra no catálogo
    Quando importo o tipo de aparelho do NetBox na categoria "Rede":
      """
      manufacturer: Intelbras
      model: SG 1002 MR L2+
      slug: intelbras-sg-1002-mr
      part_number: "4760063"
      u_height: 1
      interfaces:
        - name: "1"
          type: 1000base-t
          poe_mode: pse
        - name: "2"
          type: 1000base-t
          poe_mode: pse
        - name: SFP1
          type: 1000base-x-sfp
      power-ports:
        - name: PSU
          maximum_draw: 120
      """
    Então o catálogo importado deve ter "Intelbras SG 1002 MR L2+" com código "4760063" e "3 porta(s) de rede; 2 com PoE; 1 U; consumo máx. 120 W"
    Quando importo de novo o mesmo modelo
    Então o catálogo importado deve ter 1 modelo

  Cenário: Chamados no formato do GLPI sem quem pediu
    Dado que abri o chamado "Câmera sem imagem" pedido por "Dona Maria" com a nota "ligou às 10h"
    Quando exporto os chamados para o GLPI
    Então o JSON do GLPI deve ter 1 chamado com tipo 1, status 1 e prioridade 3
    E o JSON do GLPI não deve conter "Dona Maria"

  Cenário: Diagrama vai para o draw.io e volta igual
    Dado que o diagrama tem "Switch PoE" ligado por UTP de 35 m à "Câmera IP" e por fibra de 120 m ao "Roteador"
    Quando exporto o diagrama para .drawio e importo o arquivo num projeto novo
    Então o diagrama importado deve ter 3 aparelhos e 2 ligações
    E a ligação até "Câmera IP" deve ser "utp" com 35 m
    E a ligação até "Roteador" deve ser "fibra" com 120 m

  Cenário: Arquivo feito no próprio draw.io (compactado, rótulo em HTML, texto solto)
    Quando importo um .drawio compactado feito no draw.io
    Então o diagrama importado deve ter 2 aparelhos e 1 ligações
    E o aparelho "NVR Hikvision" deve ser do tipo "nvr"
    E o aparelho "Cam portaria" deve ser do tipo "camera"
    E a ligação até "Cam portaria" deve ser "utp" com 40 m
    E a importação deve ignorar 2 elementos

  Cenário: Planta em DXF entra com escala real
    Quando leio um DXF em milímetros com uma parede de 10 m e uma porta em bloco girado
    Então o desenho deve estar em metros por unidade 0,001
    E a porta do bloco deve ir de (2000, 0) a (2000, 1800)
    E a parede de 10 m deve medir 10 m na planta gerada

  Cenário: DXF binário é recusado
    Quando tento ler um DXF binário
    Então devo ver o erro "DXF_BINARIO"

  Cenário: draw.io com DVR, câmera analógica e coaxial
    Quando importo do draw.io o "DVR MHDX 1108" ligado à "Câmera HDCVI portão" por "Coaxial 25 m"
    Então o aparelho "DVR MHDX 1108" deve ser do tipo "dvr"
    E o aparelho "Câmera HDCVI portão" deve ser do tipo "camera_analogica"
    E a ligação até "Câmera HDCVI portão" deve ser "coaxial" com 25 m
