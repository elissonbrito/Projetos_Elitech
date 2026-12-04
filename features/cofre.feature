# language: pt
Funcionalidade: Cofre de senhas dos clientes
  Como técnico que configura Wi-Fi, gravador e roteador
  Quero guardar as senhas cifradas no aparelho, com uma senha mestra
  Para não deixá-las em anotação, foto ou mensagem, e ninguém (nem a nuvem) ler sem a senha

  Contexto:
    Dado que existe o cliente "Restaurante Sabor" com base legal "execucao_contrato"
    E que o cliente tem o local "Salão" do tipo "restaurante"

  Cenário: Senha mestra curta é recusada
    Quando tento criar o cofre com a senha mestra "curta"
    Então devo ver o erro "COFRE_SENHA_FRACA"

  Cenário: Guardar e ver uma senha; nada fica em claro
    Dado que criei o cofre com a senha mestra "frase longa da elitech"
    Quando guardo o acesso "Wi-Fi do salão" com usuário "" e senha "S3nh@-Secreta-123"
    Então a lista do cofre deve mostrar "Wi-Fi do salão" sem a senha
    E ao revelar "Wi-Fi do salão" devo ver a senha "S3nh@-Secreta-123"
    E nenhum dado gravado nem a auditoria deve conter "S3nh@-Secreta-123" nem "Wi-Fi do salão"
    E a auditoria deve registrar "cofre.segredo_revelado"

  Cenário: Cofre trancado e senha mestra errada
    Dado que criei o cofre com a senha mestra "frase longa da elitech"
    E guardo o acesso "Gravador" com usuário "admin" e senha "abc12345"
    Quando tranco o cofre
    E tento revelar "Gravador"
    Então devo ver o erro "COFRE_TRANCADO"
    Quando tento abrir o cofre com a senha mestra "frase errada qualquer"
    Então devo ver o erro "COFRE_SENHA_ERRADA"
    E a auditoria deve registrar "cofre.senha_errada"
    Quando abro o cofre com a senha mestra "frase longa da elitech"
    Então ao revelar "Gravador" devo ver a senha "abc12345"

  Cenário: Tranca sozinho depois de 5 minutos sem uso
    Dado que criei o cofre com a senha mestra "frase longa da elitech"
    Quando passam 6 minutos
    E tento guardar o acesso "Roteador" com usuário "admin" e senha "x1y2z3w4"
    Então devo ver o erro "COFRE_TRANCADO"

  Cenário: Trocar a senha mestra mantém as senhas guardadas
    Dado que criei o cofre com a senha mestra "frase longa da elitech"
    E guardo o acesso "Gravador" com usuário "admin" e senha "abc12345"
    Quando troco a senha mestra de "frase longa da elitech" para "outra frase bem comprida"
    E tranco o cofre
    E tento abrir o cofre com a senha mestra "frase longa da elitech"
    Então devo ver o erro "COFRE_SENHA_ERRADA"
    Quando abro o cofre com a senha mestra "outra frase bem comprida"
    Então ao revelar "Gravador" devo ver a senha "abc12345"

  Cenário: Esqueci a senha mestra: código de recuperação (vale uma vez)
    Dado que criei o cofre com a senha mestra "frase longa da elitech" e anotei o código de recuperação
    E guardo o acesso "Gravador" com usuário "admin" e senha "abc12345"
    E tranco o cofre
    Quando tento recuperar o cofre com o código "AAAA-BBBB-CCCC-DDDD-EEEE-FFFF" e a nova senha "nova frase de acesso"
    Então devo ver o erro "COFRE_CODIGO_ERRADO"
    Quando recupero o cofre com o código anotado e a nova senha "nova frase de acesso"
    Então ao revelar "Gravador" devo ver a senha "abc12345"
    Quando tento recuperar o cofre com o código anotado antigo e a nova senha "mais uma frase longa"
    Então devo ver o erro "COFRE_CODIGO_ERRADO"

  Cenário: Cifra copiada de outro registro não abre
    Dado que criei o cofre com a senha mestra "frase longa da elitech"
    E guardo o acesso "Gravador" com usuário "admin" e senha "abc12345"
    E guardo o acesso "Wi-Fi" com usuário "" e senha "wifi-1234"
    Quando alguém copia a cifra de "Wi-Fi" para "Gravador" direto no banco
    E tento revelar "Gravador"
    Então devo ver o erro "SEGREDO_ADULTERADO"

  Cenário: Eliminar os dados do cliente apaga as senhas dele
    Dado que criei o cofre com a senha mestra "frase longa da elitech"
    E guardo o acesso "Gravador" com usuário "admin" e senha "abc12345"
    Quando anonimizo o cliente "Restaurante Sabor"
    Então o cofre não deve ter acessos

  Cenário: Outra empresa não vê o cofre
    Dado que criei o cofre com a senha mestra "frase longa da elitech"
    Quando entro na organização "Outra Empresa"
    Então o cofre ainda não deve existir
