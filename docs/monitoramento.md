# Monitoramento · como ligar (quando você decidir)

Nada disto foi instalado nem enviado. É o passo a passo para quando você quiser.

```
[Equipamentos do cliente] ← ping/HTTP/porta ← [Uptime Kuma] → /metrics → [agente Elitech] → só o estado → [Supabase] → app
```

## 1. Uptime Kuma (no cliente ou numa VM sua)
Licença MIT, gratuito. Precisa de Docker:

```bash
docker run -d --restart=always -p 3001:3001 -v uptime-kuma:/app/data --name uptime-kuma louislam/uptime-kuma:2
```

- Crie um monitor para cada equipamento (Ping para câmera/NVR, HTTP para site, Porta para serviço). **Use no "Hostname" o mesmo IP do ativo no app**: assim o app sugere o vínculo sozinho.
- Em *Configurações → Chaves de API*, crie uma chave para o agente.
- Os alertas do próprio Kuma (Telegram, e-mail) continuam valendo e são instantâneos. O app abre o chamado quando alguém abre a tela de Chamados ou Monitoramento.

## 2. Agente (mesmo computador do Kuma ou outro da rede)
1. No app: **Ajustes → Agentes de monitoramento → Criar**. Copie o token (aparece uma vez).
2. Gere o arquivo do agente: `npm run agente:build` cria `dist-agente/agente-kuma.mjs` (um arquivo só, Node 20 ou mais novo, sem dependências).
3. No servidor:

```bash
sudo install -m 755 agente-kuma.mjs /opt/elitech/agente-kuma.mjs
sudo tee /etc/elitech-agente.env >/dev/null <<'FIM'
KUMA_URL=http://127.0.0.1:3001
KUMA_API_KEY=<chave do Kuma>
SUPABASE_URL=https://<seu-projeto>.supabase.co
SUPABASE_ANON_KEY=<chave publicável>
AGENTE_TOKEN=<token do app>
FIM
sudo chmod 600 /etc/elitech-agente.env
set -a; . /etc/elitech-agente.env; set +a; node /opt/elitech/agente-kuma.mjs --uma-vez   # teste
```

4. Serviço permanente (`/etc/systemd/system/elitech-agente.service`):

```ini
[Unit]
Description=Agente de monitoramento Elitech
After=network-online.target

[Service]
EnvironmentFile=/etc/elitech-agente.env
ExecStart=/usr/bin/node /opt/elitech/agente-kuma.mjs
Restart=always
DynamicUser=yes
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes

[Install]
WantedBy=multi-user.target
```

`sudo systemctl enable --now elitech-agente` · logs: `journalctl -u elitech-agente -f`

## Segurança
- O token do agente **só grava leituras** da sua empresa. Ele não lê nada e não acessa clientes, cofre nem projetos. O banco guarda só o hash (SHA-256).
- Se o computador do agente for perdido: **Ajustes → Revogar**. O agente para na hora.
- Envia só o nome do monitor, o estado e a latência, e só quando muda (mais um sinal a cada 15 min). As leituras ficam 30 dias no banco.
- O agente recusa `SUPABASE_URL` sem https e nunca imprime o token no log.
