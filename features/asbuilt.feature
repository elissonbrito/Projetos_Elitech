# language: pt
Funcionalidade: As-built (documentação do que foi instalado)
  Como técnico que entrega a obra
  Quero um PDF com equipamentos, ligações, plantas, fotos e, se eu escolher, os acessos
  Para o cliente receber tudo documentado e assinar o termo de entrega

  Contexto:
    Dado que existe o cliente "Restaurante Sabor" com base legal "execucao_contrato"
    E que o cliente tem o local "Salão" do tipo "restaurante"

  Cenário: Só depois de iniciar a execução
    Dado um projeto "CFTV do salão" com os serviços "cftv"
    Quando tento gerar o as-built
    Então devo ver o erro "ASBUILT_ANTES_DA_EXECUCAO"

  Cenário: Equipamentos e ligações entram; senhas não, por padrão
    Dado um projeto em execução "CFTV do salão"
    E que o diagrama do projeto tem internet, 1 switch PoE e 2 câmeras
    E que as câmeras estão ligadas ao switch com 35 metros de cabo
    E crio os ativos a partir do diagrama
    E que criei o cofre com a senha mestra "frase longa da elitech"
    E guardo o acesso "Gravador" com usuário "admin" e senha "abc12345"
    Quando gero o as-built
    Então o as-built deve ter 3 equipamentos e 2 ligações
    E o as-built não deve ter acessos
    E o PDF do as-built deve ser gerado

  Cenário: Incluir senhas exige o cofre aberto e fica registrado
    Dado um projeto em execução "CFTV do salão"
    E que criei o cofre com a senha mestra "frase longa da elitech"
    E guardo o acesso "Gravador" com usuário "admin" e senha "abc12345"
    E tranco o cofre
    Quando tento gerar o as-built com as senhas
    Então devo ver o erro "COFRE_TRANCADO"
    Quando abro o cofre com a senha mestra "frase longa da elitech"
    E gero o as-built com as senhas
    Então o as-built deve trazer o acesso "Gravador" com a senha "abc12345"
    E a auditoria deve registrar "cofre.senhas_no_asbuilt"
    E o PDF do as-built deve ser gerado
