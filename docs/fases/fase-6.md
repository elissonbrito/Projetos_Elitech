# Fase 6 · As-built e cofre de senhas (03/12/2026)

## Cofre de senhas
- Guarda Wi-Fi, gravador, roteador etc. por cliente, com local e equipamento (AT-0001) opcionais. Acessado pelo cliente, pela ficha do ativo ou em Ajustes.
- **Cifrado no aparelho** (Web Crypto, sem biblioteca extra):
  - uma chave de dados aleatória **AES-GCM 256** cifra cada acesso, inclusive o nome do acesso e o usuário;
  - essa chave fica guardada embrulhada pela **senha mestra** (PBKDF2-SHA256, 600 mil iterações, recomendação OWASP) e pelo **código de recuperação**.
  - Nuvem e IndexedDB só têm texto cifrado. O teste de interface confere o IndexedDB bruto.
- **Senha mestra:** mínimo de 10 caracteres. Trocar a senha mestra não recifra os acessos.
- **Código de recuperação:** aparece uma vez só e vale uma vez; ao ser usado, o app gera outro.
- **Tranca** pelo botão ou sozinho após 5 min sem uso. A chave fica só na memória.
- **Cifra amarrada ao registro** (organização + id): copiar a cifra de um acesso para outro no banco é detectado (`SEGREDO_ADULTERADO`).
- **Auditoria** (sem conteúdo): criar, alterar, **revelar**, remover, senha mestra errada, troca, recuperação.
- **Banco:**
  - tabela `cofre` com a mesma RLS das outras (o papel cliente não acessa);
  - restrição `cofre_so_cifrado` recusa linha com `senha`, `rotulo` ou `usuario` em claro.
- **LGPD:** eliminar o titular apaga os acessos dele, sem precisar abrir o cofre.

## As-built (PDF de entrega)
- Fica na aba Documentos, em projeto em execução ou concluído.
- Traz etapas com datas de conclusão, **equipamentos instalados** (etiqueta, modelo, série, IP/MAC, garantia), **ligações do diagrama** (de, para, meio, metros), **plantas com os pontos**, até 12 **fotos da execução** e o **termo de entrega** para assinatura.
- **Senhas:** só entram se você marcar a opção **e** o cofre estiver aberto. O PDF sai como `…-CONFIDENCIAL.pdf`, com aviso no rodapé, e a inclusão é registrada na auditoria.

## Verificação
| Verificação | Resultado |
|---|---|
| BDD | **136 cenários / 866 passos** (9 do cofre, 3 do as-built, 1 da planta) |
| Teste de mutação | tirar o vínculo da cifra ao registro ou a tranca automática faz 2 cenários falharem |
| Banco (PGlite) | **33/33** (2 novos: isolamento do cofre e recusa de senha em claro) |
| Interface | **9/9** (novo: cofre completo e IndexedDB sem texto em claro; fluxo principal baixa o as-built) |
| Build / typecheck | ok |

Encontrado e corrigido (fase 4): tocar rápido para marcar pontos na planta podia gerar dois "Câmera IP 1", porque o número vinha da tela. Agora o número é calculado sobre o que já está gravado (cenário novo). Depois da correção, a bateria de interface rodou 4 vezes seguidas, 36/36.

## Limitações
- **Se esquecer a senha mestra e perder o código de recuperação, os acessos se perdem.** É o preço de ninguém mais conseguir ler.
- O cofre é um só por empresa e todos da equipe usam a mesma senha mestra. Senha individual por técnico fica para quando houver mais de um.
- "Copiar" usa a área de transferência do celular, que o app não consegue limpar sozinho.
- No as-built, o diagrama sai como tabela de ligações, não como desenho. Para o desenho, use o `.drawio` da fase 3.
