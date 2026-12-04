# Elitech Projetos

Plataforma da Elitech (Maricá/RJ) para gestão de projetos de infraestrutura de TI: CFTV, redes, automação,
portões/alarmes, computadores/servidores, software e dados. Feita para **um técnico no celular, em campo e sem internet**.

**Sistema independente.** Não depende de nenhum sistema de orçamento: o projeto vem **antes** do orçamento e gera
a *Proposta técnica* (PDF, para o cliente aprovar) e a *Lista para orçamento* (CSV/JSON, formato aberto) para montar o orçamento onde você quiser.

## Clientes em comum com o orçamento
- **Empresa pelo CNPJ:** digite o CNPJ e toque em *Buscar*. Razão social, nome fantasia, telefone, situação, atividade e endereço vêm dos dados abertos da Receita (BrasilAPI), e o endereço pode virar o local "Sede". Sem internet, tudo pode ser digitado e conferido na Receita depois. O CNPJ novo com letras também é aceito.
- **Sem cadastro duplicado:** o mesmo CNPJ não entra duas vezes.
- **Ajustes → Sistema de orçamentos:**
  - *Trazer clientes do backup do orçamento*: lê o backup JSON do orçamento, reconhece cada cliente pelo CNPJ ou pelo vínculo, só preenche o que estiver vazio e **não traz CPF**.
  - *Gerar arquivo de clientes novos para o orçamento*: gera um arquivo no formato de backup do orçamento, com os clientes que ele ainda não tem. No orçamento, use **Restaurar backup**. O sistema de orçamentos não precisou de nenhuma alteração.
- A **Lista para orçamento** (JSON) passa a identificar o cliente empresa pelo CNPJ e pela razão social.

## Fluxo
Cliente e local → **Levantamento** (visita, checklist, fotos, itens sem preço) → **Documento para orçamento** (versão congelada com código de integridade)
→ orçamento feito fora → **Aprovação registrada** (nº do orçamento + versão usada) → **Execução** por etapas → Concluído.

## Como rodar
```bash
npm install
npm run dev          # abre no navegador (modo local se não houver .env)
npm test             # cenários BDD (Gherkin em português)
npm run test:banco   # testa supabase/schema.sql num Postgres embutido (PGlite), sem rede
npm run build        # gera dist/ (PWA instalável)
npm run test:e2e     # testes de interface (Playwright, tela de celular); rode depois do build
npm run test:tudo    # tudo acima, em ordem
npx tsx scripts/gerar-amostra.ts privado   # PDF de exemplo com dados fictícios
```
Na primeira vez, `npx playwright install chromium` baixa o navegador dos testes.

## Arquitetura (clean architecture)
```
src/
  domain/        regras puras: projeto, etapas, itens, documento, cliente, local, exportações, mescla offline
  application/   casos de uso (servicos.ts), portas, fila por projeto, pendências e sincronizador offline
  infra/         IndexedDB (aparelho), Supabase (nuvem), memória (testes), preparo de fotos
  data/          modelos de etapas por tipo de serviço (CFTV, rede, portão/alarme…)
  pdf/           papel timbrado e proposta técnica (jsPDF)
  ui/            telas React; só falam com application/ (via composition.ts)
features/        BDD: *.feature + steps (rodam sobre os casos de uso, sem navegador)
e2e/             Playwright (fluxo principal no celular + PWA)
supabase/        schema.sql (multiempresa, RLS, travas, Storage)
scripts/         teste do banco e PDF de exemplo
docs/            REA das ferramentas, LGPD, identidade visual, relatórios de fase
```
Dependências: `ui → application → domain`; `infra → application/domain`. O domínio não importa nada de fora.

## Modos de dados
- **Sem `.env`**: tudo fica no aparelho (IndexedDB), sem login. Bom para testar.
- **Com Supabase** (`VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` no `.env`, só a chave publicável):
  login, uma cópia no aparelho e **fila de envio**. Sem sinal, tudo continua funcionando; quando a internet volta,
  as alterações e fotos sobem sozinhas. Etapas alteradas em aparelhos diferentes são mescladas (cada etapa vale pela sua alteração mais recente) e versões do documento nunca se perdem.

### Preparar o Supabase (você faz, quando decidir)
1. Criar um projeto novo (região São Paulo, de preferência).
2. Rodar `supabase/schema.sql` no SQL Editor (pode rodar de novo sem perder dados).
3. Criar seu usuário em Authentication → Users e desligar o cadastro público.
4. Criar a organização e se tornar admin (comandos no fim do `schema.sql`).
5. Preencher o `.env` a partir do `.env.example`.

## Segurança (resumo)
- RLS em todas as tabelas, por organização e papel; visitante sem login não acessa nada.
- Travas no banco: execução só com aprovação registrada; etapa concluída exige checklist obrigatório e foto; versões emitidas imutáveis; projeto concluído/cancelado só reabre; auditoria só acrescenta.
- Fotos em bucket privado, pasta por organização; EXIF/GPS removidos no celular.
- Nenhuma chave secreta no front. Detalhes em `docs/LGPD.md`.

## Fases
| Fase | Módulo | Situação |
|---|---|---|
| 1 | Projetos, etapas, itens, documento para orçamento, offline/PWA, multiempresa | **pronta** (ver `docs/fases/fase-1.md`) |
| 1.1 | Cliente pelo CNPJ e troca de clientes com o orçamento | **pronta** (ver `docs/fases/fase-1.1.md`) |
| 2 | Calculadoras técnicas (CFTV, PoE, cabo, DORI, energia, Wi-Fi, rack) | **pronta** (ver `docs/fases/fase-2.md`); falta conferir com casos reais |
| 3 | Diagrama de topologia (conferências, itens, exportação .drawio) | **pronta** (ver `docs/fases/fase-3.md`) |
| 4 | Planta do local com pontos, escala e medição | **pronta** (ver `docs/fases/fase-4.md`) |
| 5 | Inventário de ativos com etiqueta QR, Nmap e CSV Snipe-IT | **pronta** (ver `docs/fases/fase-5.md`) |
| 6 | As-built (PDF de entrega) e cofre de senhas cifrado | **pronta** (ver `docs/fases/fase-6.md`) |
| 7 | Chamados com prioridade e SLA, preventivas periódicas, iperf3 | **pronta** (ver `docs/fases/fase-7.md`) |
| 8 | Monitoramento (Uptime Kuma + agente), chamado automático na queda | **pronta** (ver `docs/fases/fase-8.md` e `docs/monitoramento.md`) |
| 9 | Portal do cliente (projetos, equipamentos, chamados, pedido de atendimento e aceite da proposta) | **pronta** (ver `docs/fases/fase-9.md`) |
| 10 | O que faltava do REA: planta DXF, plano de IP/VLAN, abrir .drawio, Fing, NetBox, GLPI, captura do Wireshark cifrada, acesso remoto no ativo, TB real do HD | **pronta** (ver `docs/fases/fase-10.md`) |
| 11 | Montagem de rack (parede e piso, vários por projeto): montagem automática, ajuste, orçamento, proposta e folha de montagem | **pronta** (ver `docs/fases/fase-11.md`) |
