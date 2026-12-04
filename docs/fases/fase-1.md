# Fase 1 · Projetos e etapas — relatório (03/12/2026)

Proposta original: `docs/fases/fase-1-proposta.md`. Referências de ferramentas: `docs/REA-ferramentas.md`.

## O que ficou pronto
- **Projeto antes do orçamento.** Cliente → local → projeto com tipos de serviço; status `levantamento → aguardando_aprovacao → aprovado → em_execucao ⇄ pausado → concluido` (+ `recusado`, `cancelado`, reabertura).
- **8 modelos de etapas** (CFTV, Rede estruturada, Portão e alarme, Automação, Computadores e servidor, Software, Dados, Manutenção). Etapas de **levantamento** liberadas desde o início; etapas de **execução** só após a aprovação. Ordem livre, com aviso.
- **Checklist** com obrigatórios, item extra, data de cada marcação; **fotos** obrigatórias por etapa, sem GPS, com SHA-256; bloquear (com motivo), "não se aplica" (com justificativa), reabrir; datas previstas e atraso; progresso.
- **Itens necessários sem preço** (equipamento/material/serviço, fabricante, código). Itens de calculadora/diagrama são atualizados sem apagar os manuais; item calculado ajustado à mão vira manual (pronto para a fase 2).
- **Documento para orçamento** em versões congeladas com código de integridade; aprovação registra o nº do orçamento externo e a versão usada; itens travam após aprovar.
- **Exportações:** Proposta técnica (PDF no papel timbrado), Lista para orçamento (CSV para Excel pt-BR e JSON `elitech.lista-orcamento` v1), cronograma (CSV para GanttProject), agenda (.ics), checklist (Markdown).
- **Offline/PWA:** instalável; dados e fotos no aparelho (IndexedDB); fila de envio; mescla por etapa; versões do documento nunca se perdem (as da nuvem mantêm o número).
- **Multiempresa:** `organizacao_id` em tudo, papéis admin/técnico/cliente, RLS e Storage por organização.
- **LGPD:** base legal obrigatória, exportação e eliminação do titular, auditoria sem dados pessoais, minimização (sem CPF, fotos sem GPS, exportações sem contato).

## Verificação
| Verificação | Resultado |
|---|---|
| `npm run typecheck` | ok |
| `npm test` (BDD) | **61 cenários / 419 passos** verdes |
| `npm run test:banco` (schema no PGlite) | **25/25** verificações |
| `npm run build` | ok; app abre com ~93 kB gzip; PDF carregado sob demanda |
| `npm run test:e2e` (Playwright, Pixel 7) | **2/2**: fluxo levantamento → foto → itens → documento → PDF → aprovação → execução → recarregar; PWA instalável |
| Teste de mutação manual | quebrar a regra da foto faz o cenário falhar |

Defeitos achados pelos testes e corrigidos: checklist sem resposta imediata ao toque; foto ilegível sem aviso; campos de data estourando o cartão no celular.

## Revisão de segurança (OWASP, escopo da fase 1)
| Item | Situação |
|---|---|
| Controle de acesso (A01) | RLS por organização/papel testado; visitante sem acesso; técnico não apaga (só admin) |
| Falhas criptográficas (A02) | Chave publicável só no front; hash SHA-256 nos documentos e fotos. **Pendente:** dados locais sem criptografia (cofre na fase 6) |
| Injeção (A03) | Sem SQL no front (API parametrizada); React escapa HTML; **CSV com proteção contra fórmula** (cenário) |
| Design inseguro (A04) | Regras críticas repetidas no banco (triggers) e no domínio |
| Configuração (A05) | CSP restritiva no `index.html`, `no-referrer`; cadastro público deve ser desligado no Supabase |
| Componentes (A06) | `npm audit`: 4 avisos **moderados** só em ferramenta de build do PWA (workbox/glob), fora do app publicado; nenhum em dependência de produção |
| Autenticação (A07) | Supabase Auth (e-mail/senha); sessão gerida pelo SDK |
| Integridade (A08) | Versões emitidas imutáveis (trigger); auditoria só acrescenta |
| Logs (A09) | Auditoria sem dados pessoais; erros de sincronização curtos |
| SSRF (A10) | Não se aplica (sem servidor próprio) |

## O que depende de você
1. **Aprovar a fase 1** (testar com `npm run dev` no celular, na mesma rede: `npm run dev -- --host`).
2. **Supabase:** criar o projeto quando quiser usar a nuvem (passo a passo no README). Nada foi enviado a lugar nenhum.
3. **Retenção** (proposta em `docs/LGPD.md`) e revisão jurídica.
4. Revisar os **checklists dos modelos** (`src/data/modelosPadrao.ts`) com a sua prática de campo.

## Limitações conhecidas
- Modelos de etapas ainda não são editáveis pela tela (são dados em código; edição entra junto com a fase 2 se você quiser).
- Importação do CSV no GanttProject deve ser conferida por você no programa (formato de data AAAA-MM-DD).
- Numeração PRJ pode colidir se dois aparelhos criarem projeto offline ao mesmo tempo; com um técnico o risco é baixo, e o banco recusa número duplicado.

## Próxima fase (2 · Calculadoras) — o que vou precisar
- 3 a 5 casos reais de CFTV calculados por você nas calculadoras Intelbras/Hikvision/Dahua (com print).
- Lista dos modelos Intelbras que você mais usa.
