# language: pt
Funcionalidade: Plano de endereçamento (IP e VLAN) e acesso remoto
  Como técnico que configura a rede do cliente
  Quero registrar as redes (VLAN, faixa e gateway) e conferir os IPs dos equipamentos
  Para não errar sobreposição de faixa, gateway fora da rede ou IP repetido

  Contexto:
    Dado que existe o cliente "Restaurante Sabor" com base legal "execucao_contrato"
    E que o cliente tem o local "Salão" do tipo "restaurante"
    E um projeto "Rede do salão" com os serviços "rede"

  Cenário: Plano válido é salvo
    Quando salvo as redes:
      | nome      | vlan | faixa            | gateway      |
      | Câmeras   | 20   | 192.168.20.0/24  | 192.168.20.1 |
      | Escritório| 10   | 192.168.10.0/24  | 192.168.10.1 |
    Então o projeto deve ter 2 redes

  Esquema do Cenário: Erros que impedem salvar
    Quando tento salvar as redes:
      | nome    | vlan    | faixa    | gateway    |
      | Câmeras | <vlan>  | <faixa>  | <gateway>  |
      | Wi-Fi   | <vlan2> | <faixa2> | <gateway2> |
    Então devo ver o erro "<erro>"

    Exemplos:
      | vlan | faixa            | gateway       | vlan2 | faixa2           | gateway2      | erro               |
      | 5000 | 192.168.20.0/24  | 192.168.20.1  | 30    | 192.168.30.0/24  | 192.168.30.1  | REDE_VLAN          |
      | 20   | 192.168.20.5/24  | 192.168.20.1  | 30    | 192.168.30.0/24  | 192.168.30.1  | REDE_CIDR          |
      | 20   | 192.168.20.0/24  | 192.168.21.1  | 30    | 192.168.30.0/24  | 192.168.30.1  | REDE_GATEWAY       |
      | 20   | 192.168.20.0/24  | 192.168.20.255| 30    | 192.168.30.0/24  | 192.168.30.1  | REDE_GATEWAY       |
      | 20   | 192.168.0.0/16   | 192.168.0.1   | 30    | 192.168.30.0/24  | 192.168.30.1  | REDE_SOBREPOSTA    |
      | 20   | 192.168.20.0/24  | 192.168.20.1  | 20    | 192.168.30.0/24  | 192.168.30.1  | REDE_VLAN_REPETIDA |

  Cenário: Conferência dos equipamentos contra o plano
    Dado que salvei as redes:
      | nome    | vlan | faixa           | gateway      |
      | Câmeras | 20   | 192.168.20.0/24 | 192.168.20.1 |
    E que cadastrei no projeto o ativo "Câmera 1" do tipo "camera" com IP "192.168.20.11" e VLAN 20
    E que cadastrei no projeto o ativo "Câmera 2" do tipo "camera" com IP "192.168.20.11" e VLAN 20
    E que cadastrei no projeto o ativo "Câmera 3" do tipo "camera" com IP "192.168.20.1" e VLAN 20
    E que cadastrei no projeto o ativo "Gravador" do tipo "nvr" com IP "192.168.20.30" e VLAN 10
    E que cadastrei no projeto o ativo "PC" do tipo "computador" com IP "10.0.0.5" e VLAN 20
    Quando confiro o endereçamento
    Então a conferência deve avisar "IP 192.168.20.11 repetido"
    E a conferência deve avisar "Câmera 3 está com o IP do gateway"
    E a conferência deve avisar "Gravador: VLAN 10, mas o IP 192.168.20.30 é da rede Câmeras (VLAN 20)"
    E a conferência deve avisar "PC: o IP 10.0.0.5 não está em nenhuma rede do plano"

  Cenário: VLAN do equipamento fora da faixa
    Quando tento cadastrar no projeto o ativo "Câmera" do tipo "camera" com IP "192.168.20.11" e VLAN 0
    Então devo ver o erro "ATIVO_VLAN"

  Cenário: Acesso remoto guarda só o identificador, nunca a chave
    Dado que cadastrei o ativo "Gravador" do tipo "nvr"
    Quando informo o acesso "rustdesk" com identificador "123 456 789" no ativo "Gravador"
    Então o ativo "Gravador" deve ter o acesso "rustdesk" "123 456 789"
    Quando tento informar o acesso "wireguard" com identificador "yAnz5TF+lXXJte14tji3zlMNq+hd2rYUIgJBgB3fBmk=" no ativo "Gravador"
    Então devo ver o erro "ATIVO_ACESSO_SEGREDO"
    Quando tento informar o acesso "outro" com identificador "senha: 1234" no ativo "Gravador"
    Então devo ver o erro "ATIVO_ACESSO_SEGREDO"
    Quando retiro o acesso do ativo "Gravador"
    Então o ativo "Gravador" não deve ter acesso remoto
