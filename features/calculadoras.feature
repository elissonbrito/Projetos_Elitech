# language: pt
Funcionalidade: Calculadoras técnicas
  Como técnico no levantamento
  Quero dimensionar CFTV, PoE, cabos, energia, Wi-Fi e rack com as mesmas regras das ferramentas de referência
  Para gerar a lista de itens do orçamento sem fazer conta à mão

  # Casos de referência calculados pelas fórmulas (docs/REA-ferramentas.md, seção 3).
  # Pendente: conferir com os prints das calculadoras Intelbras/Hikvision/Dahua (casos reais do usuário).

  Cenário: Armazenamento de 8 câmeras de 2 Mbps por 30 dias
    Quando calculo o CFTV com 8 câmeras de 2 Mbps, 24 h por dia, 30 dias, 100% de gravação e margem de 0%
    Então o resultado "Armazenamento" deve ser "5.184 GB"
    E o resultado "HDs sugeridos" deve ser "1 × 6 TB"
    E o resultado "No gravador aparece como" deve ser "4,71 TB"
    E o resultado "Cada HD de 6 TB aparece como" deve ser "5,46 TB"

  Cenário: Margem de segurança e gravador com 2 baias
    Quando calculo o CFTV com 16 câmeras de 4 Mbps, 24 h por dia, 30 dias, 100% de gravação e margem de 10% num gravador de 16 canais, 160 Mbps e 2 baias
    Então o resultado "Com margem de 10%" deve ser "22,81 TB"
    E o resultado "HDs sugeridos" deve ser "2 × 12 TB"
    E deve sugerir o item "HD para CFTV 12 TB" com quantidade 2

  Cenário: Gravação só por movimento reduz o espaço
    Quando calculo o CFTV com 8 câmeras de 2 Mbps, 24 h por dia, 30 dias, 40% de gravação e margem de 0%
    Então o resultado "Armazenamento" deve ser "2.073,6 GB"

  Cenário: Mais câmeras que canais e banda acima do gravador
    Quando calculo o CFTV com 10 câmeras de 8 Mbps, 24 h por dia, 15 dias, 100% de gravação e margem de 0% num gravador de 8 canais, 64 Mbps e 1 baias
    Então deve haver o alerta "10 câmeras para um gravador de 8 canais"
    E deve haver o alerta "passa da entrada do gravador"

  Cenário: Taxa estimada pela resolução e codec
    Então a taxa estimada de uma câmera de 2 MP em "H.265", 15 fps, cena "media" deve ser 2 Mbps
    E a taxa estimada de uma câmera de 4 MP em "H.264", 30 fps, cena "alta" deve ser 19,2 Mbps

  Cenário: PoE dentro do limite
    Quando calculo o PoE de 8 câmeras de 6 W num switch "at" de 65 W com margem de 80%
    Então o resultado "Consumo total" deve ser "48 W"
    E não deve haver alertas

  Cenário: PoE acima do orçamento e aparelho que pede classe maior
    Quando calculo o PoE de 10 câmeras de 6 W e 1 "Câmera PTZ" de 30 W num switch "at" de 65 W com margem de 80%
    Então deve haver o alerta "passa de 80% do orçamento"
    E deve haver o alerta "Câmera PTZ: 30 W precisa de PoE bt3"

  Cenário: Cabeamento com trecho acima de 90 m
    Quando calculo o cabeamento com os trechos 35, 50 e 95 m, folga de 10% e 0 m de sobra por ponta
    Então o resultado "Total com folga de 10%" deve ser "198 m"
    E o resultado "Caixas de 305 m" deve ser "1"
    E o resultado "Conectores RJ45 (+10%)" deve ser "7"
    E deve haver o alerta "95 m passa de 90 m"

  Cenário: Densidade de pixels (DORI)
    Quando calculo o DORI de uma câmera de 1920 px, ângulo de 100° a 10 m
    Então o resultado "Densidade" deve ser "80,6 px/m"
    E o resultado "Nível" deve ser "Observação"

  Cenário: Nobreak, autonomia e fonte 12 V
    Quando calculo a energia de 300 W com fator 0,7, margem de 25%, 1 bateria de 7 Ah 12 V, eficiência de 80% e 8 câmeras de 0,5 A em 12 V
    Então o resultado "Nobreak sugerido" deve ser "600 VA"
    E o resultado "Autonomia estimada" deve ser "13 min"
    E o resultado "Fonte 12 V sugerida" deve ser "5 A"
    E deve haver o alerta "entre 60% e 70% da calculada"

  Cenário: Wi-Fi pela área e pelos clientes (sempre estimativa)
    Quando calculo o Wi-Fi de 400 m² com paredes "alvenaria" e 60 clientes, 30 por AP
    Então o resultado "Access points" deve ser "5"
    E deve haver o alerta "site survey"
    E deve haver o alerta "homologados pela Anatel"

  Cenário: Rack com 20% livre
    Quando calculo o rack com switch 1 U, gravador 1 U, patch panel 1 U e nobreak 2 U, 2 organizadores, 1 U de ventilação e 20% de folga
    Então o resultado "Rack sugerido" deve ser "10 U"

  Cenário: Entrada inválida
    Quando calculo o cabeamento com os trechos 0 m, folga de 10% e 0 m de sobra por ponta
    Então devo ver o erro "CALCULO_ENTRADA"

  Cenário: Aplicar ao projeto gera itens sem apagar os de outras calculadoras
    Dado que existe o cliente "Restaurante Sabor" com base legal "execucao_contrato"
    E que o cliente tem o local "Salão" do tipo "restaurante"
    E um projeto "CFTV do salão" com os serviços "cftv, rede"
    Quando aplico ao projeto o cálculo de CFTV com 8 câmeras de 2 Mbps por 30 dias
    E aplico ao projeto o cálculo de cabeamento com os trechos 35, 50 e 95 m
    E aplico ao projeto o cálculo de CFTV com 8 câmeras de 2 Mbps por 60 dias
    Então o projeto deve ter o item "HD para CFTV 12 TB" com quantidade 1
    E o projeto deve ter o item "Cabo de rede UTP (caixa 305 m)" com quantidade 1
    E o projeto não deve ter o item "HD para CFTV 6 TB"
    E o projeto deve guardar a última entrada do cálculo "cftv"

  Cenário: Item calculado ajustado à mão não é sobrescrito
    Dado que existe o cliente "Restaurante Sabor" com base legal "execucao_contrato"
    E que o cliente tem o local "Salão" do tipo "restaurante"
    E um projeto "CFTV do salão" com os serviços "cftv"
    Quando aplico ao projeto o cálculo de CFTV com 8 câmeras de 2 Mbps por 30 dias
    E ajusto à mão a quantidade do item "HD para CFTV 6 TB" para 2
    E aplico ao projeto o cálculo de CFTV com 8 câmeras de 2 Mbps por 60 dias
    Então o projeto deve ter o item "HD para CFTV 6 TB" com quantidade 2
    E o projeto não deve ter o item "HD para CFTV 12 TB"
