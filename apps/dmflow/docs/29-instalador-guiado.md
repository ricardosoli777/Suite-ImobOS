# Instalador guiado — computador e VPS

[README](../README.md) · [Código do assistente](../installer/install.py)

## Começar

Precisa de internet e permissão para instalar programas. No Windows, use PowerShell em Windows com suporte ao Docker Desktop e virtualização habilitada. No Mac, use Terminal; no servidor, conecte por SSH ao Linux. O instalador pergunta antes de instalar dependências administrativas. Termos do Docker, senha do sistema e reinicializações precisam da participação da pessoa.

### Windows

```powershell
Invoke-WebRequest -UseBasicParsing https://raw.githubusercontent.com/ricardosoli777/DmFlow/main/installer/install.ps1 -OutFile "$env:TEMP\dmflow-install.ps1"
powershell -NoProfile -ExecutionPolicy Bypass -File "$env:TEMP\dmflow-install.ps1" -Mode local
```

### macOS ou Linux no computador

```bash
curl --fail --location --proto '=https' https://raw.githubusercontent.com/ricardosoli777/DmFlow/main/installer/install.sh -o dmflow-install.sh
bash dmflow-install.sh --mode local
```

### VPS Linux

Use uma conta com `sudo` ou root. Compra da VPS/domínio é feita pela pessoa no fornecedor escolhido.

```bash
curl --fail --location --proto '=https' https://raw.githubusercontent.com/ricardosoli777/DmFlow/main/installer/install.sh -o dmflow-install.sh
bash dmflow-install.sh --mode vps
```

Se o Linux mínimo não tiver `curl`, instale pelo gerenciador da distribuição antes de baixar (Ubuntu/Debian: `sudo apt-get update` e `sudo apt-get install -y curl ca-certificates`). O bootstrap busca um snapshot de commit do GitHub, sem precisar de Git. A pasta padrão é `~/DmFlow`; no comando Bash use `--directory /caminho/DmFlow`, no PowerShell `-Directory 'C:\Apps\DmFlow'`. Pasta ocupada por outro conteúdo não é sobrescrita. Ao repetir o download, uma instalação existente é retomada sem substituir o código.

Também pode baixar Code → Download ZIP, extrair e executar `setup.ps1` ou `bash setup.sh` na raiz do projeto. Neste caso não há download adicional do código.

## O que o assistente faz

1. Registra sistema, arquitetura, CPU, memória, disco, portas e versões das ferramentas relevantes em um inventário sem senhas. Não lê todos os aplicativos nem audita outros projetos.
2. Prepara Python 3.9+ se ausente. Windows usa WinGet; Linux usa APT/DNF; macOS usa Homebrew e pode oferecer instalar o Homebrew oficial. Python executa apenas o assistente: não é uma dependência do aplicativo em containers.
3. Oferece instalar Docker. Windows usa WinGet e oferece preparar WSL; Mac usa Homebrew ou o DMG oficial. Docker Desktop pode pedir aceitação de termos e reinicialização. Em Linux, instalação automática do Docker cobre Ubuntu 22.04/24.04/26.04/26.10 e Debian 12/13 pelo repositório oficial. Outras distribuições podem usar Docker/Compose já instalados.
4. Gera senhas aleatórias independentes para PostgreSQL/MinIO, segredo JWT e chave Base64 de criptografia de 32 bytes. Monta `DATABASE_URL` com a senha correspondente. Nunca troca automaticamente chaves existentes.
5. Pede nome, celular e e-mail do administrador. O seed cria usuário e workspace com papel OWNER. O login é por link de e-mail, sem senha fixa de administrador.
6. Pede Gmail + senha de aplicativo ou chave Resend + remetente verificado. Pode escolher `depois`, mas o login ficará pendente. Pode enviar um e-mail de teste após subir o aplicativo, se a pessoa autorizar.
7. Salva `.env`, documento de credenciais, instruções e pendências. Senhas não aparecem no inventário nem no terminal; o diretório privado usa permissões do proprietário (ACL no Windows, 700/600 no Unix).
8. Valida Compose, conflitos de portas/projetos e DNS; compila as imagens com a URL correta da API; inicia PostgreSQL/Redis/MinIO; executa migrações e seed; inicia API/worker/painel.
9. Confere healthchecks, administrador/workspace no banco, escrita/leitura/remoção de um objeto temporário no armazenamento e HTTP do painel e API. No modo Caddy, espera HTTPS válido nos dois domínios. Não desativa validação de certificado.

Node.js, PostgreSQL, Redis, MinIO, OpenSSL e FFmpeg ficam nos containers. Git, VS Code, Portainer e Python/Paramiko para SSH não são necessários para executar o DMFlow.

MinIO Community é compilado automaticamente de um commit fixo do código oficial, com checksum do arquivo-fonte, pelo Dockerfile em `infra/minio/`. Não depende mais de `minio/minio:latest`, cujo download falhou no teste de máquina nova. Go também fica apenas no container de build. Mantemos o protocolo S3 e os volumes existentes. A Community Edition está arquivada upstream; esta configuração preserva compatibilidade, não pressupõe manutenção futura do projeto. [Distribuição oficial por código-fonte](https://github.com/minio/minio#source-only-distribution).

Reserve pelo menos 10 GB livres para começar o build; recomendamos 20 GB ou mais, 2 vCPUs e 8 GB de RAM para a instalação inicial. São margens operacionais, não capacidade de atendimento validada por benchmark. Abaixo de 4 GB o assistente informa o risco de falha do build e pergunta se continua.

## Domínio e HTTPS na VPS

O caminho automático de VPS usa **Compose + Caddy**, separado do deploy avançado Swarm/Traefik que já existe no repositório.

1. Compre/use um domínio em qualquer registrador.
2. No provedor DNS autoritativo, crie dois registros **A**, por exemplo `app.seudominio.com` e `api.seudominio.com`, ambos com o IPv4 público da VPS.
3. Cloudflare é opcional. Se usar, comece com **Somente DNS**, nuvem cinza. Não crie AAAA sem IPv6 corretamente configurado. O assistente verifica se ambos os nomes resolvem exclusivamente para o IPv4 informado.
4. No firewall da VPS e no painel do provedor, permita entrada TCP **80 e 443**. Preserve SSH. O assistente não altera regras de firewall existentes.
5. Informe os dois nomes, sem `https://`, no assistente. Com portas livres, Caddy obtém e renova certificados automaticamente.

Sem domínio, é possível salvar a configuração como pendente; o início da instalação VPS aguarda os dois nomes/DNS. Não existe compra automática de domínio, criação de conta em provedores, pagamento ou alteração de DNS sem autorização/credencial desses serviços.

Se a VPS já tem Traefik/Nginx/Caddy/Portainer usando 80/443, escolha **external**. O instalador mantém esses serviços, sobe o DMFlow nas portas locais escolhidas e escreve em `.dmflow-install/LEIA-ME.txt` os encaminhamentos necessários. O HTTPS do proxy existente é uma pendência explícita; não informa que o domínio já está funcionando. Se o proxy roda em container, conecte-o à rede `<projeto>_default` e use `frontend:3000`/`backend:4000`; `127.0.0.1` dentro do proxy não aponta ao host. Para integração especializada Swarm/Traefik, use o [guia avançado](08-reprodutibilidade-docker-github.md).

PostgreSQL/Redis e o armazenamento não são publicados na internet. Painel, API e console MinIO ficam ligados a `127.0.0.1` no host; somente Caddy publica 80/443. Para acessar MinIO na VPS, use túnel SSH até a porta local configurada.

## O que fica salvo

Para configurar e-mail pela opção mais simples, siga o [guia Gmail passo a passo: conta, verificação em duas etapas, senha de aplicativo e portas SMTP](22-conexoes-e-primeiro-uso.md#gmail). O próprio assistente mostra os links e pede os dados; SMTP e remetente são preenchidos automaticamente.

| Arquivo | Conteúdo |
|---|---|
| `.env` | Configuração completa usada pelos containers, incluindo chaves e e-mail |
| `.dmflow-install/credenciais.txt` | Documento privado de recuperação com as mesmas credenciais |
| `.dmflow-install/inventario.json` | Ferramentas, versões, recursos e portas; sem valores do `.env` |
| `.dmflow-install/LEIA-ME.txt` | Endereços, administrador, comandos e orientação para proxy existente |
| `.dmflow-install/pendencias.txt` | DNS, HTTPS, e-mail ou conexões externas ainda necessárias |
| `.dmflow-install/state.json` | Fase e projeto para retomada |
| `.dmflow-install/install.log` | Saída das etapas, com valores de segredos conhecidos removidos |
| `.dmflow-install/env-backup-*.txt` | Recuperação da configuração anterior quando alterada |

Esses arquivos privados estão excluídos do Git. Guarde uma cópia privada das credenciais com os backups de banco e mídias. A chave de criptografia original é necessária para recuperar credenciais Zernio já armazenadas. Não envie o `.env` nem o documento de credenciais em issues.

## Retomar, mudar respostas e conferir

Repita o mesmo comando depois de reinicialização ou falha de rede. Na pasta extraída:

| Objetivo | PowerShell | Bash |
|---|---|---|
| Instalar/retomar | `powershell -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1` | `bash setup.sh` |
| Inventário, sem configurar/instalar | `powershell -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1 -CheckOnly` | `bash setup.sh --check` |
| Só gerar configuração/documentos | `powershell -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1 -ConfigureOnly -Mode local` | `bash setup.sh --configure-only --mode local` |
| Revisar respostas preservando chaves | `powershell -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1 -Reconfigure` | `bash setup.sh --reconfigure` |
| Adotar `.env` manual válido, após backup | `powershell -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1 -ImportEnv` | `bash setup.sh --import-env` |

`--check`/`-CheckOnly` salva o inventário e retorna 0 se a consulta concluiu, mesmo se Docker estiver ausente. Para o verificador antigo que reprova pré-requisitos ausentes, use `scripts/doctor.sh --check` ou `scripts/doctor.ps1`. Se Python não está instalado, o modo check informa e encerra sem instalá-lo.

O assistente não sobrescreve `.env` manual sem `--import-env`, não recria senha perdida, não remove pacotes conflitantes, não assume volumes de projeto desconhecido, não inicializa Swarm, não para outros serviços e não apaga volumes. Com `.env` perdido, restaure o documento/backup. Para uma atualização do código, faça backup e siga o [guia de operação](23-operacao-backup-e-diagnostico.md); repetir o comando de download não é atualização automática.

Depois da instalação, acesse `/login` e use o e-mail informado. Configure Instagram/Zernio no painel e, se quiser criar fluxos com IA, cadastre a chave do provedor no navegador. O instalador não pode emitir chaves desses provedores em nome da pessoa. [Conexões e primeiro uso](22-conexoes-e-primeiro-uso.md).

## Fontes oficiais e verificação

- [Docker Windows e requisitos](https://docs.docker.com/desktop/setup/install/windows-install/), [WSL](https://learn.microsoft.com/en-us/windows/wsl/install), [Docker Mac](https://docs.docker.com/desktop/setup/install/mac-install/).
- [Docker Ubuntu](https://docs.docker.com/engine/install/ubuntu/), [Debian](https://docs.docker.com/engine/install/debian/), [plugin Compose](https://docs.docker.com/compose/install/linux/).
- [Caddy reverse proxy e HTTPS](https://caddyserver.com/docs/quick-starts/reverse-proxy).

Testes do assistente: `python -m unittest discover -s installer/tests -v`. O workflow Installer executa os testes em Windows, macOS e Linux e o smoke de instalação Compose em Ubuntu. Testes de lógica/ACL e de sintaxe não equivalem a uma instalação de Docker Desktop em cada hardware físico; prompts do sistema, políticas corporativas e virtualização ainda podem exigir ação local.
