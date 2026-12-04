# Normas que valem para o trabalho da Elitech

> Guia de consulta para o dia a dia: o que cada norma pede e onde ela aparece na plataforma.
> Revisado em 04/12/2026. As normas ABNT são pagas e mudam de edição. **Antes de citar uma norma em contrato ou proposta, confira a edição vigente no catálogo da ABNT (abntcatalogo.com.br).** Os itens com ⚠ são os que eu não consegui confirmar com certeza.
> Este guia não substitui o texto das normas nem um profissional habilitado (veja a seção 9).

---

## 1. Mapa rápido

| Serviço | Normas principais | Na plataforma |
|---|---|---|
| Rede estruturada | ABNT NBR 14565 (comercial), NBR 16264 (residencial), NBR 16415 (caminhos e espaços); ANSI/TIA-568, TIA-606, TIA-607; ISO/IEC 11801 | Calculadora de cabo (limite de 90 m), rack, checklist "Rede estruturada" |
| CFTV | IEC 62676-4 (DORI), LGPD | Calculadoras de armazenamento e DORI, checklist "CFTV", aviso de área monitorada |
| PoE | IEEE 802.3af / at / bt | Calculadora de PoE |
| Energia (nobreak, fonte, tomadas) | ABNT NBR 5410 (instalação elétrica), NBR 5419 (raios / SPDA), NBR 15014 e 15204 ⚠ (nobreak) | Calculadora de nobreak e fonte |
| Wi-Fi e rádio | IEEE 802.11; homologação Anatel (Resolução 715/2019) | Calculadora de Wi-Fi (estimativa) |
| Rack | EIA-310 / IEC 60297 (1U = 44,45 mm) | Calculadora de rack |
| Portão e alarme | IEC 60335-2-103 (motor de portão) ⚠ versão ABNT; IEC 62642 / EN 50131 (alarme, referência) | Checklist "Portão e alarme" |
| Segurança do técnico | NR-10 (eletricidade), NR-35 (altura), NR-6 (EPI) | Ainda não aparece (proposta na seção 10) |
| Dados e sistema | LGPD (Lei 13.709/2018), resoluções da ANPD, Marco Civil, ISO/IEC 27001/27002 | Cofre, portal, LGPD.md |
| Contrato e garantia | CDC (Lei 8.078/1990), ART/TRT | Proposta técnica, as-built, aceite |

---

## 2. Cabeamento estruturado

### ABNT NBR 14565: cabeamento para edifícios comerciais
É a norma brasileira principal, alinhada à ISO/IEC 11801. O que mais importa em campo:
- **Canal de no máximo 100 m:** até **90 m de cabo fixo** (link permanente, do patch panel até a tomada) e até **10 m de cordões** somando as duas pontas. A calculadora de cabo **avisa quando um trecho passa de 90 m**.
- **Topologia em estrela:** cada ponto tem cabo próprio até o rack. Não se faz emenda nem derivação no meio do cabo.
- **Categoria:** Cat 6 é o mínimo usado hoje. Cat 6A é para 10 Gbit/s até 100 m e para PoE alto (aquece menos em feixe). Cabo, conector, patch panel e cordão devem ser **todos da mesma categoria**: o canal vale pela peça mais fraca.
- **Raio de curvatura:** no mínimo 4 vezes o diâmetro do cabo UTP. Não esmagar com abraçadeira apertada (use velcro no rack). Destrancar no máximo 13 mm dos pares no conector.
- **Padrão de pinagem:** T568A ou T568B, **o mesmo nas duas pontas e na obra inteira**.

### ABNT NBR 16264: cabeamento residencial
Versão para casas e apartamentos. Prevê um **quadro de distribuição** central e pontos por cômodo. É a norma a seguir nos serviços residenciais da Elitech.

### ABNT NBR 16415: caminhos e espaços
Trata de eletrodutos, eletrocalhas, caixas e da sala/rack de telecom.
- **Separar dados de energia:** não passe cabo de rede no mesmo eletroduto da rede elétrica. Em eletrocalha compartilhada, use septo divisor. Cruzamentos devem ser em 90°.
- **Ocupação de eletroduto:** não lotar. A referência comum é até **40%** da seção ocupada, para dar para puxar e trocar cabo depois.

### ANSI/TIA-606: identificação
- **Etiquete as duas pontas** de cada cabo, a tomada, a porta do patch panel e o rack, sempre com o **mesmo código**.
- Mantenha a **lista de pontos** atualizada (a plataforma faz isso no diagrama, nos ativos e no as-built).

### ANSI/TIA-607 e NBR 5410: aterramento
- Rack metálico e patch panel blindado precisam de **aterramento**, ligado ao aterramento principal da edificação.
- Cabo blindado (F/UTP, S/FTP) **sem aterramento é pior que cabo comum**.

### Teste e certificação
- **Teste de continuidade** (o testador simples de LEDs) mostra o mapa de fios: inversão, par trocado e circuito aberto. **Não comprova a categoria.**
- **Certificação** é feita com um certificador (Fluke, por exemplo). Mede perda, diafonia (NEXT) e comprimento, e gera um laudo por ponto. Os limites seguem a NBR 14565 e a TIA-568; o método de medição vem da IEC 61935-1.
- A certificação só é obrigatória quando o contrato promete "rede certificada" ou quando o fabricante exige para dar garantia estendida. **Se a proposta disser "Cat 6 certificada", é preciso entregar o laudo.**

---

## 3. CFTV

### IEC 62676-4: distância da câmera (DORI)
Define a nitidez pela **densidade de pixels na cena** (pixels por metro). A calculadora DORI usa exatamente estes valores:

| Nível | px/m | O que dá para fazer |
|---|---|---|
| Detecção | 25 | Ver que tem alguém |
| Observação | 62,5 | Ver o que a pessoa está fazendo |
| Reconhecimento | 125 | Saber se é alguém conhecido |
| Identificação | 250 | Identificar uma pessoa desconhecida |
| Inspeção | 1000 | Ler placa, detalhe pequeno (não está na calculadora) |

Na prática: **combine com o cliente qual nível cada câmera precisa ter** (portaria: identificação; pátio: observação) e registre isso no levantamento. É a melhor defesa quando o cliente reclama que "não dá para ver o rosto".

### Armazenamento
Não há norma que fixe quantos dias guardar. O comum é de **15 a 30 dias**. Contratos, condomínios ou seguradoras podem exigir mais. A conta da plataforma é a mesma dos fabricantes: Mbps × segundos ÷ 8 = MB.
- **A taxa estimada é só ponto de partida.** Sem casos reais para calibrar, use sempre que puder a **taxa configurada na câmera** (o campo Mbps aceita valor direto) e mantenha a margem de 10 a 20%.

### LGPD em CFTV
- **Quem decide sobre as imagens é o cliente** (controlador). A Elitech, quando acessa ou mantém o sistema, é a **operadora**.
- **Placa de aviso** de área monitorada. O checklist de entrega já lembra disso.
- **Não apontar câmera para a área do vizinho, para banheiros ou vestiários** nem para áreas de descanso de funcionários.
- **Áudio** é mais sensível do que imagem: só grave se houver motivo e aviso claro.
- **Acesso remoto:** troque as senhas padrão, crie um usuário por pessoa e atualize o firmware. O checklist já cobre isso, com as senhas guardadas no cofre.

---

## 4. PoE (IEEE 802.3)

| Padrão | Sai do switch | Chega no aparelho |
|---|---|---|
| 802.3af (PoE) | 15,4 W | 12,95 W |
| 802.3at (PoE+) | 30 W | 25,5 W |
| 802.3bt tipo 3 | 60 W | 51 W |
| 802.3bt tipo 4 | 90 W | 71,3 W |

Os valores da calculadora conferem com a norma. Cuidados:
- **"PoE passivo" de 24 V não é padrão IEEE** e pode queimar um aparelho 802.3af. Confira antes de ligar.
- O **orçamento total de PoE do switch** costuma ser menor que portas × 30 W. A calculadora compara com o orçamento informado e deixa uma margem (padrão de 80%).
- Os 100 m do canal valem também para PoE. Em feixes grandes com PoE alto, prefira Cat 6A.

---

## 5. Energia

### ABNT NBR 5410: instalações elétricas de baixa tensão ⚠ confira se já saiu edição nova
- **Rack e gravador em circuito próprio**, com disjuntor e, de preferência, com **DPS** (protetor contra surtos).
- **Tomada no padrão brasileiro (NBR 14136)** e com **fio terra**. Sem terra, nobreak e fonte perdem a proteção.
- Cabos de energia e de dados separados (veja a seção 2).
- **A Elitech mexer no quadro elétrico** é instalação elétrica. Exige profissional habilitado e cumprimento da NR-10.

### ABNT NBR 5419: proteção contra descargas atmosféricas (SPDA)
- Câmera e antena no alto de poste ou telhado são alvo de raio e de surto induzido. Use **DPS de rede (dados/PoE) nas duas pontas** do cabo externo e aterre o suporte metálico.
- Projetar SPDA (para-raios) não é serviço de TI. Se o local exigir, indique um especialista.

### Nobreak e fonte
- **Fator de potência:** W = VA × FP. Nobreaks baratos têm FP perto de 0,5 a 0,6; os modernos, de 0,7 a 0,9. **Leia o FP na ficha do modelo**. O padrão da calculadora (0,7) é um meio-termo e pode ser editado.
- **A autonomia calculada é otimista:** a bateria entrega menos com carga alta e envelhece. Considere de 60 a 70% da autonomia calculada e troque a bateria a cada 2 ou 3 anos. Isso vale como item de preventiva.
- **Fonte 12 V:** a folga de 25% sobre a soma das correntes é prática de mercado, não norma. Mantenha.
- NBR 15014 (termos de nobreak) e NBR 15204 (segurança e desempenho) ⚠ servem para conferir a ficha técnica; não mudam o dimensionamento.

---

## 6. Wi-Fi e rádio

- **Anatel:** todo AP, roteador, rádio ou câmera Wi-Fi vendido ou instalado tem que ser **homologado pela Anatel** (Resolução 715/2019). Confira o selo e o código de homologação. Equipamento importado sem selo é irregular.
- O Wi-Fi funciona como **radiação restrita** (não precisa de licença), mas tem limite de potência. Não use firmware que "libera potência".
- **Não há norma de cobertura por m².** Os valores da calculadora (150, 120, 80 e 50 m² por AP, conforme a parede) são uma estimativa de mercado. Por isso a calculadora sempre manda **confirmar com medição no local (site survey)**.
- Prefira 5 GHz com canais de 20 ou 40 MHz em ambiente denso. Em 2,4 GHz, use só os canais 1, 6 e 11.

---

## 7. Rack, portão e alarme

- **Rack:** 1U = 44,45 mm (EIA-310 / IEC 60297). A folga de 20 a 30% livre e a ventilação são boa prática, não norma.
- **Portão automático:** a referência de segurança é a IEC 60335-2-103 ⚠ (confira a adoção pela ABNT). O ponto principal é a **proteção contra esmagamento**: fotocélula e reversão por obstáculo testadas na entrega. O item "Ajustar fins de curso/sensores" do checklist deveria registrar também o **teste da fotocélula e da reversão** (proposta na seção 10).
- **Alarme:** não encontrei norma ABNT obrigatória para residência. A referência internacional é a IEC 62642 / EN 50131 (graus de segurança 1 a 4). Na prática: bateria na central, sirene protegida, teste de comunicação com o monitoramento. O checklist já tem "Testar disparo e comunicação".

---

## 8. Dados, sistema e LGPD

- **LGPD (Lei 13.709/2018):** o que a plataforma faz está em `docs/LGPD.md`.
- **ANPD, agente de pequeno porte (Resolução CD/ANPD 2/2022):** se a Elitech se enquadrar (micro ou pequena empresa, sem tratamento de alto risco), **não precisa nomear encarregado**, mas precisa ter um **canal de contato** para o titular. Tem também prazos em dobro em vários pontos.
- **Incidente de segurança (Resolução CD/ANPD 15/2024):** vazamento com risco relevante deve ser comunicado à ANPD e ao titular em até **3 dias úteis**. Deixe anotado quem faz o quê se o cofre ou a nuvem forem invadidos.
- **Marco Civil da Internet (Lei 12.965/2014):** quem oferece aplicação na internet como empresa guarda os registros de acesso por **6 meses**. O portal do cliente entra nisso; o Supabase guarda o log de autenticação.
- **ISO/IEC 27001 e 27002:** não são obrigatórias. São a referência de boas práticas que o sistema segue: controle de acesso por papel, criptografia, trilha de auditoria e backup.

---

## 9. Responsabilidade técnica e contrato

- **ART (CREA) ou TRT (CFT):** projeto e execução de instalação elétrica, SPDA e, conforme o porte, cabeamento estruturado pedem um profissional registrado e a anotação de responsabilidade (Lei 6.496/1977 para a ART; Lei 13.639/2018 para técnicos). Clientes empresariais e condomínios costumam pedir. **Vale incluir na proposta técnica o nome e o registro do responsável quando houver.**
- **CDC:** garantia legal de **90 dias** para serviço e produto durável (art. 26), além da garantia do fabricante. O as-built e o aceite registrados na plataforma são a sua prova do que foi entregue.
- **NR-35 (trabalho acima de 2 m):** câmera em poste, fachada ou telhado exige treinamento, cinto ou trava-quedas e análise de risco. **NR-10:** qualquer serviço em circuito energizado. **NR-6:** EPI. Se houver ajudante ou funcionário, isso é responsabilidade da empresa perante a fiscalização do trabalho.

---

## 10. Resultado da revisão da plataforma

### O que confere com as normas (sem mudança)
| Onde | Conferido |
|---|---|
| Calculadora de cabo | Limite de 90 m no link fixo e 10 m de cordões (NBR 14565 / TIA-568) |
| Calculadora DORI | 25 / 62,5 / 125 / 250 px/m (IEC 62676-4) |
| Calculadora de PoE | Potências af / at / bt tipos 3 e 4 (IEEE 802.3) |
| Calculadora de rack | 1U = 44,45 mm (EIA-310) |
| Armazenamento CFTV | Fórmula Mbps → GB, igual à dos fabricantes |
| Checklist CFTV | Troca de senha padrão, firmware, placa de aviso (LGPD) |

### Ajustes aplicados em 04/12/2026
1. **Rede:** trocar "Testar continuidade de todos os pontos" por "Testar todos os pontos (mapa de fios e comprimento)" e criar o item opcional "Anexar laudo de certificação, se prometido na proposta".
2. **Rede e CFTV:** "Passar e identificar os cabos" passa a ser "Passar cabos separados da energia e identificar nas duas pontas (TIA-606)".
3. **Rede e CFTV:** novo item "Conferir tomada com terra, circuito do rack e DPS (NBR 5410)".
4. **CFTV:** novo item "Câmeras externas: DPS no cabo e suporte aterrado (NBR 5419)". O item de nitidez passa a dizer "registrar o nível DORI combinado para cada câmera".
5. **Portão:** novo item obrigatório "Testar fotocélula e reversão por obstáculo".
6. **Segurança do técnico:** novo item na visita técnica: "Trabalho em altura ou em quadro elétrico? Registrar EPI e cuidados (NR-35 / NR-10)".
7. **Proposta técnica (PDF):** campo opcional "Responsável técnico e registro (CREA/CFT)" e uma linha com as normas de referência do serviço.
8. **Calculadora de energia:** aviso de que a autonomia real costuma ficar entre 60 e 70% da calculada.
9. **Calculadora de Wi-Fi:** lembrete "use APs homologados pela Anatel".

Os itens 1 a 6 valem para **projetos novos**: os projetos que já existem mantêm o checklist com que foram criados.
No item 7, o responsável técnico é preenchido na aba Documentos, fica gravado em cada versão emitida e não entra no código de integridade. As normas de referência saem automaticamente na proposta, conforme as frentes do projeto (`src/domain/normas.ts`).
