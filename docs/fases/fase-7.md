# Fase 7 · Chamados de manutenção (03/12/2026)

- **Chamado CHM-AAAA-0001:**
  - cliente, local e equipamentos (AT-…);
  - tipo: incidente, requisição ou preventiva;
  - quem pediu: só nome ou apelido.
  - A numeração não repete nem com aberturas simultâneas (cenário).
- **Prioridade = urgência × impacto** (inspirada no GLPI), com prazos em horas corridas:

  | Prioridade | 1ª resposta | Solução |
  |---|---|---|
  | Crítica | 1 h | 4 h |
  | Alta | 2 h | 8 h |
  | Média | 4 h | 24 h |
  | Baixa | 8 h | 72 h |

- **Ciclo:** aberto → em atendimento ⇄ aguardando cliente → resolvido → fechado. Chamado resolvido pode ser reaberto, mas fechado não muda mais.
  - **"Aguardando cliente" pausa o prazo de solução.**
  - Resolver exige descrever a solução, que vai para o **histórico de cada equipamento** do chamado.
- **Fila de atendimento:** o que vence antes aparece no topo, com etiquetas "Vence em…", "Atrasado…" ou "Prazo pausado".
- **Teste de banda:** o resultado do `iperf3 -c servidor -J` vira uma medição no acompanhamento (Mbps, protocolo, duração).
- **Preventivas:** plano por cliente/local com periodicidade de 1 a 24 meses.
  - Ao abrir a tela de Chamados, os planos vencidos geram o chamado e agendam a próxima data.
  - Não duplica, nem com uma preventiva anterior ainda aberta. Ciclos perdidos são pulados.
  - No mês mais curto, 31/01 + 1 mês = 28/02.
- **Exportação:** CSV dos chamados (Excel pt-BR, protegido contra fórmula). O ativo ganhou o botão "Abrir chamado".
- **Banco:** tabelas `chamados` e `planos` com a mesma RLS das outras.
- **LGPD:** a eliminação do titular limpa quem pediu, os detalhes e as notas, e mantém o que é técnico.

## Verificação
| Verificação | Resultado |
|---|---|
| BDD | **152 cenários / 965 passos** (16 novos) |
| Teste de mutação | tirar a pausa do SLA ou a trava de preventiva duplicada faz cenários falharem (a trava ganhou cenário próprio depois da 1ª mutação passar) |
| Banco (PGlite) | **35/35** |
| Interface | **10/10** (novo: abrir com prioridade Crítica, prazo, iniciar, iperf3, resolver, fechar, CSV) |
| Build / typecheck | ok |

## Limitações
- Prazos contam **horas corridas** (24 × 7). Horário comercial e feriados ficam para quando você precisar.
- Os prazos são os da tabela acima, ainda sem tela para mudar. Se quiser outros, me diga.
- Ainda não há anexo de captura do Wireshark (`.pcapng`), que exige cifra como o cofre. Previsto com o portal (fase 9).
- O cliente ainda não abre chamado sozinho. Isso entra no portal do cliente (fase 9).
