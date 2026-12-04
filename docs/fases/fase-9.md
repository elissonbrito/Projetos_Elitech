# Fase 9 · Portal do cliente (03/12/2026)

- **Acesso:**
  1. Na ficha do cliente, em **Acesso ao portal**, você informa o e-mail (só admin).
  2. O login é criado no painel do Supabase (*Authentication → Invite user*), então o **cadastro público continua desligado**.
  3. No primeiro login, o convite vira acesso, **só com o e-mail confirmado**.
  - "Tirar acesso" remove o convite e o vínculo, e eliminar os dados do cliente (LGPD) também tira o acesso.
- **Quem é só cliente cai no portal**, sem nada do app da equipe. Ninguém da equipe perde acesso.
- **O que o cliente vê.** Ele vem de funções do banco (`portal_meu`); o cliente **não consegue ler as tabelas**.
  - Projetos: andamento, etapas, versões da proposta (escopo e itens) e o PDF da proposta.
  - Equipamentos: etiqueta, modelo, série, garantia e se está no ar.
  - Chamados: situação, andamento e solução.
  - **Nunca:** anotações, fotos, plantas, diagrama, observação dos itens, IP, MAC, firmware, notas internas dos chamados, cofre, nem nada de outro cliente.
- **O que o cliente faz:**
  - **Pedir atendimento:** local, equipamento e urgência. O pedido vira chamado na sua fila ao abrir a tela de Chamados, com a mesma prioridade (urgência × impacto). Não duplica, nem se a rede cair no meio. O limite é de 20 pedidos por dia.
  - **Aceitar a proposta:** só a última versão e só enquanto aguarda aprovação. O banco confere a versão e o código de integridade e grava e-mail e data. O aceite não pode ser alterado nem apagado (nem pelo admin) e aparece na aba Documentos do projeto. **O nº do orçamento continua sendo você quem registra.**

## Verificação
| Verificação | Resultado |
|---|---|
| BDD | **175 cenários / 1114 passos** (10 novos em `portal.feature`) |
| Teste de mutação | tirar a trava de chamado duplicado na conversão faz o cenário "a rede cai" falhar |
| Banco (PGlite) | **50/50** (8 novos: convite só por admin e com e-mail confirmado, cliente sem leitura de tabela, **nada interno vaza** (11 marcadores conferidos), pedido só no próprio local, aceite conferido e imutável, revogação) |
| Agente | 4/4 |
| Interface | **13/13**. Novo: o portal roda numa **versão do app em modo nuvem contra um Supabase falso**: login, PDF da proposta, aceite, pedido, abas; confere que o portal nunca consulta tabelas da equipe e que não há erro de CSP |
| Build / typecheck | ok |

## Limitações
- O portal precisa de internet; não funciona offline como o app da equipe.
- Fotos, as-built e plantas ainda não aparecem no portal. Para isso, o Storage precisa de regra por cliente. Me diga se quer.
- O cliente não recebe aviso por e-mail quando o chamado muda. Isso exige uma função no servidor, que fica para quando você publicar.
- Para o login do cliente, use o "Invite user" do Supabase, que manda o e-mail de convite do próprio Supabase. Personalize o texto do e-mail lá.
