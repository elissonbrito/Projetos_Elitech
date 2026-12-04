# Fase 5 · Inventário de ativos com QR (03/12/2026)

- **Ativo:**
  - tipo (os mesmos do diagrama), nome, fabricante, modelo, série, IP, MAC (padronizado), firmware, data de instalação e garantia;
  - situação: em uso, em manutenção, substituído ou descartado (exige motivo);
  - **histórico** de serviços e trocas.
  - Pertence a cliente e local; o projeto é opcional. Coleção nova `ativos`, sincronizada offline como as outras.
- **Etiqueta AT-0001** em sequência por empresa. O **QR guarda o endereço do app** (`…#/a/AT-0001`): a câmera nativa do celular abre a ficha direto, sem leitor dentro do app. A busca também aceita o código digitado.
- **Etiquetas em PDF:** folha A4 com 24 etiquetas de 70 × 37 mm, com QR, marca, código e nome. Há impressão de todas ou de uma só.
- **Entradas:**
  - "Criar ativos a partir do diagrama", sem duplicar;
  - **varredura do Nmap** (XML): entra só IP, MAC e fabricante, e o **hostname é descartado** (LGPD). O app reconhece o aparelho pelo MAC (ou pelo IP, se não houver MAC) e só preenche o que estiver vazio.
- **Saída:** CSV com as colunas de importação do Snipe-IT, protegido contra fórmula. A lista de **garantias vencendo em 30 dias** aparece no topo da tela de ativos.
- **Banco:** tabela `ativos` com a mesma RLS das outras (equipe lê e grava, só admin apaga, visitante sem acesso).

## Verificação
| Verificação | Resultado |
|---|---|
| BDD | **123 cenários / 760 passos** (11 novos em `ativos.feature`) |
| Teste de mutação | aceitar host desligado ou tirar a proteção contra fórmula fazem 2 cenários falharem |
| Banco (PGlite) | **31/31** (4 novos para `ativos`) |
| Interface | **8/8** (novo: cadastrar, QR, abrir por `#/a/AT-0001`, PDF de etiquetas, Nmap sem hostname, CSV) |
| Build / typecheck | ok |

## Limitações
- O endereço do QR depende de onde o app estiver publicado. **Imprima as etiquetas depois de publicar** o app no endereço definitivo. Se o endereço mudar, as etiquetas antigas param de abrir a ficha, mas o código AT-0001 continua valendo na busca.
- Fing (CSV) e NetBox ainda não foram feitos. O CSV do Snipe-IT cobre a ida para ferramentas de inventário.
- Etiqueta criada em dois aparelhos sem internet ao mesmo tempo pode repetir o número, o mesmo risco já conhecido da numeração de projetos.
