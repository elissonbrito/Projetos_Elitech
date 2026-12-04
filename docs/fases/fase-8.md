# Fase 8 · Monitoramento (03/12/2026)

- **Uptime Kuma faz os testes** (ping, HTTP, porta), no cliente ou numa VM. O app não reinventa o monitoramento.
- **Agente** (`src/agente/agente-kuma.ts` → `dist-agente/agente-kuma.mjs`): um arquivo Node 20+, sem dependências.
  - Lê o `/metrics` do Kuma e manda **só o estado**: no ar, fora do ar ou em manutenção, mais a latência.
  - Envia só quando muda, mais um sinal a cada 15 min.
  - Se a nuvem falhar, tenta de novo com espera crescente e só marca como enviado o que a nuvem aceitou.
- **Banco** (`schema.sql`):
  - tabela `agentes`, com o token só em hash SHA-256;
  - tabela `leituras`, guardadas por 30 dias;
  - função `registrar_leituras(token, lote)`, a **única** coisa que o agente consegue fazer. Ela recusa token inválido ou revogado, lote acima de 500 e datas fora da janela;
  - `criar_agente` e `revogar_agente` só para admin.
- **App:**
  - tela **Monitoramento** (pela tela de Chamados), com estado, "há quanto tempo", latência e tempo no ar em 24 h e 7 dias (manutenção não conta);
  - **queda abre chamado** "Fora do ar: …" (prioridade Alta, ligado ao equipamento), sem duplicar. Nova queda com o chamado aberto vira acompanhamento; a volta registra "voltou após X min";
  - leitura atrasada ou repetida não muda nada;
  - **sem nuvem:** cole o `/metrics` para cadastrar os monitores (equipamento sugerido pelo IP) ou para aplicar a leitura de agora;
  - Ajustes → **Agentes**: criar (token mostrado uma vez) e revogar.
- Guia de instalação: `docs/monitoramento.md` (Docker do Kuma, chave de API, agente, serviço systemd endurecido).

## Verificação
| Verificação | Resultado |
|---|---|
| BDD | **165 cenários / 1058 passos** (13 novos em `monitoramento.feature`) |
| Teste de mutação | tirar a trava de chamado duplicado ou a de leitura velha faz cenários falharem (a de leitura velha ganhou cenário próprio, "leitura atrasada", depois de a 1ª mutação passar) |
| Banco (PGlite) | **42/42** (7 novos: só admin cria agente, só hash no banco, token errado/lote grande/data velha recusados, agente não lê, isolamento entre empresas, revogação) |
| Agente | **4/4** contra Kuma e Supabase falsos, inclusive o `.mjs` gerado; o token não aparece no log (`npm run test:agente`) |
| Interface | **12/12** (2 novos: cadastrar pelo /metrics, queda abre chamado, volta registra; Ajustes sem nuvem) |
| Build / typecheck | ok |

## Limitações
- **O chamado automático é aberto quando alguém abre o app** (tela de Chamados ou Monitoramento). Os alertas instantâneos continuam sendo os do próprio Kuma (Telegram, e-mail). Notificação push do app exige uma função no servidor: fica para quando você publicar.
- O app pega até 7 dias de leituras atrasadas. Um aparelho parado por mais tempo pula para o estado atual.
- Nada foi instalado: Kuma, agente e tabelas novas dependem de você aplicar o `schema.sql` e seguir `docs/monitoramento.md`.
