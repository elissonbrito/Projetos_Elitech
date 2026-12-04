# LGPD na plataforma Elitech Projetos

> Descreve o que o sistema faz hoje (fase 1). Não substitui revisão jurídica.

## Papéis
- **Elitech como controladora** dos dados de contato dos seus clientes (nome, telefone, e-mail, endereço do local), usados para levantar, executar e documentar os serviços.
- **Elitech como operadora** quando trata dados do cliente por conta dele (ex.: inventário da rede, gravações de CFTV do cliente). O **cliente é o controlador das imagens** das câmeras e deve sinalizar as áreas monitoradas; a etapa "Entrega" do CFTV já traz esse lembrete no checklist. A cláusula de operador/controlador deve estar no contrato do cliente.

## Dados tratados (fase 1)
| Dado | Onde | Finalidade | Base legal (art. 7º) |
|---|---|---|---|
| Nome, telefone, e-mail | Cliente | Contato sobre o serviço | Escolhida no cadastro (padrão: V, execução de contrato) |
| CNPJ, razão social, situação, atividade (dados públicos da Receita) | Cliente empresa | Identificar a empresa e reconhecê-la no sistema de orçamentos | V |
| Endereço do local | Local | Ir ao local e documentar a instalação | Idem |
| Fotos de etapas | Projeto (arquivo no aparelho e no Storage privado) | Comprovar o serviço | V e IX |
| Planta do local (imagem) | Projeto (arquivo no aparelho e no Storage privado) | Projetar e documentar a instalação | V |
| Ativos (modelo, série, IP, MAC, firmware dos equipamentos) | Ativos | Inventário, garantia e manutenção | V |
| Senhas de acesso aos equipamentos do cliente | Cofre (**cifrado no aparelho**; nuvem só guarda texto cifrado) | Configurar e manter os equipamentos | V |
| Quem pediu o chamado (nome/apelido) e anotações | Chamados | Atender o cliente | V |
| Estado dos equipamentos (nome do monitor, no ar/fora, latência) | Leituras (30 dias) e monitores | Manutenção e chamados | V |
| E-mail do cliente com acesso ao portal; aceite da proposta (e-mail, data, versão, código) | Convites e aceites (nuvem) | Dar acesso e comprovar o aceite | V |
| Ações do técnico | Auditoria | Segurança e rastreabilidade | IX (legítimo interesse) |
| Capturas de rede (Wireshark) anexadas a chamados | Arquivo **cifrado no aparelho** (chave do cofre); nuvem só guarda o cifrado | Diagnóstico | V |
| Acesso remoto do equipamento (tipo e identificador público, sem senha) | Ativos | Manutenção | V |

A **base legal, a finalidade, o canal e a data** são obrigatórios no cadastro do cliente (`features/lgpd.feature`).

## Minimização (o que o sistema deixa de guardar)
- **Sem CPF**: a plataforma de projetos não precisa dele. Nem a importação do sistema de orçamentos traz o CPF (cenário de teste).
- **CNPJ só de empresa**, e não guardamos o quadro de sócios (QSA), que é dado pessoal.
- **Fotos sem localização**: a imagem é regravada no celular antes de salvar, o que descarta os metadados EXIF/GPS (`src/infra/foto.ts`).
- **Câmeras do cliente**: o sistema nunca guarda vídeo; nas próximas fases só metadados (modelo, IP, retenção configurada).
- **Lista para orçamento** (CSV/JSON) leva só o nome do cliente, sem telefone, e-mail ou endereço.
- **Agenda (.ics) e cronograma** não levam endereço nem contato.
- **Varredura do Nmap**: só IP, MAC e fabricante da placa entram no inventário. O **nome do aparelho (hostname) é descartado**, porque costuma trazer nome de pessoa, como "iPhone-da-Maria" (cenário de teste). Aparelhos pessoais que aparecerem na varredura podem ser descartados na lista.
- **Auditoria** registra ação, ids e número do projeto, **nunca** nome, telefone ou endereço (cenário de teste dedicado).
- **Erros de sincronização** guardam só código/mensagem técnica curta.
- **Varredura do Fing**: mesma regra do Nmap, o nome do aparelho é descartado (cenário de teste).
- **Capturas de rede** podem conter senhas e dados pessoais de quem usava a rede: são cifradas antes de gravar, **apagadas sozinhas em 30 dias** e saem junto na eliminação dos dados do cliente. Baixar exige o cofre aberto e fica na auditoria.
- **Exportação para o GLPI** não leva o nome de quem pediu o chamado.

## Consulta de CNPJ (BrasilAPI)
- Usa a **BrasilAPI**, que serve os dados abertos do CNPJ publicados pela Receita Federal. É gratuita, de código aberto e não pede chave.
- **Só o CNPJ sai do aparelho**, e só depois de passar na validação dos dígitos verificadores. Um CNPJ inválido nunca é enviado (cenário de teste). Nome, contato e qualquer dado de pessoa física nunca saem por essa consulta. A requisição vai sem *referrer*.
- A CSP do app permite falar só com o Supabase e com `brasilapi.com.br`.
- **MEI e empresário individual:** a razão social costuma ser o nome da pessoa. Por isso a eliminação do titular apaga também os dados da empresa.

## Troca de clientes com o sistema de orçamentos
- A troca é feita **por arquivo**, gerado e restaurado pelo próprio usuário. Nenhum sistema acessa o outro. O mesmo controlador (a Elitech) usa os dados para outra etapa da mesma relação: orçamento e contrato.
- Clientes que vêm do orçamento chegam com o canal "importado do sistema de orçamentos". Se a base legal for **consentimento**, confirme com o titular se ele aceita o uso dos dados também para o projeto, porque o consentimento vale para uma finalidade específica.
- Clientes já anonimizados no orçamento são ignorados.

## Direitos do titular (art. 18)
- **Acesso e portabilidade**: tela do cliente → "Exportar dados do titular" (JSON com cadastro, locais e projetos).
- **Correção**: edição do cadastro.
- **Eliminação**: **tira o acesso ao portal** (convite e vínculo). Nos **chamados**, apaga quem pediu, os detalhes e as anotações livres; mantém título, solução e medições, que são técnicos. Apaga também as **senhas do cofre** daquele cliente, as **capturas de rede** dos chamados e as **plantas** (imagem e pontos, no aparelho e na nuvem), porque a planta de uma casa ou empresa mostra o interior do local e a posição das câmeras. Além disso, "Eliminar dados pessoais" anonimiza nome, contato, endereços dos locais, legendas de fotos e anotações das etapas. Fica **bloqueada enquanto houver projeto aprovado/em execução** (o serviço ainda está sendo prestado).

## Segurança
- Supabase: RLS em todas as tabelas, por organização (`organizacao_id`) e papel (`membros`); visitante sem login não acessa nada; fotos em bucket **privado** com pasta por organização; trilha de auditoria só acrescenta (trigger impede alteração/remoção); versões emitidas do documento são imutáveis. Testado com `npm run test:banco`.
- Só a chave **publicável (anon)** vai para o front. Nunca a `service_role`.
- **Senhas de clientes nunca no texto**: o cofre com criptografia no aparelho (AES-GCM) é a fase 6. Até lá, a tela de anotações avisa para não escrever senhas.

## Riscos e pendências (resolver antes de usar com clientes reais)
1. **Dados no aparelho (IndexedDB) não são criptografados**: use bloqueio de tela no celular. A criptografia local entra com o cofre (fase 6).
2. **Retenção ainda não automatizada**: proposta a decidir com o contador/advogado — projetos recusados/cancelados: 2 anos; concluídos: 5 anos após a garantia; fotos: junto com o projeto.
3. Registrar a **BrasilAPI** como serviço de terceiro na política de privacidade (recebe só o CNPJ).
4. Confirmar a **região do projeto Supabase** (preferir São Paulo, `sa-east-1`) e registrar o Supabase como suboperador.
5. Publicar a **Política de Privacidade** e o contato do encarregado.
6. Manter o registro das operações de tratamento (ROPA).
