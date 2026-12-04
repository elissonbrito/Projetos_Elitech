# Fase 3 · Diagrama de topologia (03/12/2026)

- **Editor no celular** (React Flow 13, licença MIT): tem 14 tipos de aparelho (roteador, switch, switch PoE, AP, câmera, NVR, servidor, nobreak, alarme, portão…). As ligações podem ser UTP, fibra ou Wi-Fi, cada uma com metragem. Você toca para editar, define o número de portas de switch e NVR e salva com o aviso de "alterações não salvas".
- **Conferências em tempo real:**
  - UTP acima de 90 m;
  - mais cabos do que portas;
  - câmera ou AP sem UTP até um switch PoE ou NVR (vai precisar de fonte);
  - aparelho sem ligação.
- **Gerar itens para o orçamento:** os aparelhos são contados por tipo, e o cabo vem da metragem total com 10% de folga, em caixas de 305 m, mais conectores RJ45 e fibra. O mecanismo é o mesmo das calculadoras: só substitui itens `diagrama:` e preserva o que você ajustou à mão. Depois da aprovação, os itens travam, mas o desenho continua editável. Projeto concluído ou cancelado não aceita mudanças.
- **Exportação `.drawio`** (XML do draw.io, sem compressão): o arquivo abre no draw.io ou no diagrams.net, e de lá dá para gerar PNG/PDF ou levar ao Visio. O texto digitado é protegido para não quebrar o arquivo (cenário de teste).

## Verificação
| Verificação | Resultado |
|---|---|
| BDD | **103 cenários / 617 passos** (8 novos em `diagrama.feature`) |
| Interface | **5/5** (novo: adicionar aparelhos, ligar arrastando, conferência, salvar, gerar itens, baixar .drawio) |
| Banco / build / typecheck | 25/25 · ok · ok |

Defeitos encontrados e corrigidos:
- a trava de projeto concluído não valia para o diagrama;
- no celular, um aparelho novo podia aparecer fora da área visível da tela.

## Limitações
- Ainda não **importa** `.drawio`. Arquivos salvos pelo draw.io costumam vir comprimidos, então essa importação fica para quando houver necessidade real.
- O diagrama ainda **não aparece na Proposta técnica (PDF)**. Ele pode entrar junto com o as-built (fase 6).
- Cabos do diagrama e da calculadora de cabeamento somam itens separados: use um dos dois por projeto.
