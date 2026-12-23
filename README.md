# Gmail Monitor

O serviço captura Gmail e Zabbix com Playwright e envia as imagens para a API do WhatsApp configurada no `.env`. A autenticação do WhatsApp usa o token da API remota; este projeto não abre sessão WhatsApp Web.

## Execução no Windows

Execute o monitor no próprio computador Windows que consegue acessar o Gmail e o Zabbix. Configure `CHECKPOINT_ZABBIX_URL` no `.env` com a página do Zabbix que deve aparecer na captura. O Gmail e o Zabbix usam o mesmo perfil persistente do navegador, mas mantêm sessões separadas por site.

Instale o Node.js 20 ou mais recente e as dependências com `npm ci`. Em seguida, execute `npm run authenticate` e entre manualmente no Gmail e no Zabbix na janela aberta. O comando não preenche senhas nem contorna MFA ou SSO. Depois, `npm start` captura os dois serviços no intervalo configurado por `CHECKPOINT_INTERVAL` (uma hora por padrão).

Se for usar Chrome instalado em vez do Chromium do Playwright, configure `CHECKPOINT_BROWSER_CDP_ENABLED=true` e `CHECKPOINT_CHROME_EXECUTABLE` com o caminho do `chrome.exe`. A porta DevTools deve continuar vinculada a `127.0.0.1`.

## Chrome visível integrado ao `npm start`

Na máquina desktop, defina `CHECKPOINT_BROWSER_CDP_ENABLED=true` no `.env` local. Ao executar `npm start`, o inicializador abre `google-chrome-stable` com `CHECKPOINT_BROWSER_DATA_DIR`, restringe a porta DevTools à máquina local (`127.0.0.1:9222`) e inicia o monitor conectado a essa mesma sessão. O perfil guarda o login entre execuções.

Se um Chrome já estiver disponível nessa porta, o monitor o reutiliza. Feche qualquer Chrome aberto com o mesmo perfil sem a porta de depuração antes de iniciar o monitor. Ao encerrar `npm start`, o inicializador fecha apenas o Chrome que ele próprio abriu.

A opção CDP fica desativada por padrão para manter o modo headless dos servidores. A porta de depuração concede controle sobre o perfil do navegador e deve permanecer vinculada a `127.0.0.1`.

## Avisos de sessão

Antes de capturar cada tela, o monitor verifica redirecionamentos para outro domínio, rotas de login e formulários de autenticação no Gmail e no Zabbix. Se a autenticação falhar, pula somente aquele checkpoint e envia uma mensagem ao grupo `WHATSAPP_SESSION_ALERT_GROUP_ID` (padrão `120363395504054515@g.us`). O aviso é enviado uma vez por falha contínua; após uma captura autenticada, uma falha futura gera novo aviso. A frequência da verificação é definida por `CHECKPOINT_INTERVAL`.

Com CDP habilitado, renove a sessão na janela do Chrome iniciada junto com `npm start`. Em modo headless, habilite temporariamente o Chrome visível ou use `node src/checkpoint/login.js` para confirmar a sessão Gmail após autenticá-la pelo fluxo aprovado. O monitor continua verificando no próximo ciclo.

Para fazer login interativo e enviar os checkpoints de confirmação imediatamente, pare o monitor, execute `npm run authenticate`, entre no Gmail e no Zabbix na janela que abrir e aguarde as mensagens de confirmação de envio. O comando tem limite de 20 minutos para concluir cada login e usa o mesmo perfil persistente do monitor.

## Execução sem interface gráfica

O navegador usa o perfil persistente `CHECKPOINT_BROWSER_DATA_DIR` em modo headless. A pasta guarda cookies e outros dados de sessão e recebe permissão `700`, portanto o serviço precisa rodar como o proprietário do perfil.

Confira a sessão do Gmail sem abrir uma janela:

```bash
node src/checkpoint/login.js
```

O comando valida uma sessão já existente; não preenche senha nem contorna MFA, SSO ou verificações do Google. Um perfil vazio não consegue autenticar a interface do Gmail do zero sem uma autorização interativa. Para autenticação sem navegador desde a primeira execução, a alternativa suportada é Google Workspace com delegação de domínio e Gmail API; isso exige trocar a captura visual do Gmail por uma integração de API e autorização do administrador. Uma conta Gmail pessoal não oferece essa delegação.

O Gmail e o Zabbix precisam estar autenticados no mesmo perfil persistente. A integração WhatsApp usa `WHATSAPP_API_TOKEN` e a API remota configurada no `.env`; a sessão do WhatsApp fica fora deste projeto.

`CHECKPOINT_BROWSER_HEADLESS=true` mantém o modo padrão sem interface quando CDP está desativado. Não rode dois Chromes simultaneamente usando o mesmo `CHECKPOINT_BROWSER_DATA_DIR`.
