# Guia Prático de Instalação — imobOS (Novos Usuários e Webinário)

Este guia foi escrito para que qualquer corretor de imóveis — mesmo **sem experiência com servidor** — consiga entender e instalar a suíte **imobOS** completa sob **um único domínio** (no exemplo oficial: `imobos.win`, `ADR-022`).

> **Estado atual:** as etapas de descoberta/pré-verificação (`MP-069`), plano aprovado com hash/trava/estado (`MP-070`) e adaptadores DNS/TLS (`MP-071`) já estão prontas e testadas offline. O **comando único interativo** para VPS zerada (bootstrap `curl` com verificação SHA-256 + assistente em português, com opção futura via `npx`) será liberado após o teste real em uma VPS limpa (`MP-072`).

---

## Visão geral em 3 passos simples

| Passo | O que você faz | Tempo estimado |
|---|---|---|
| **1. VPS + Domínio** | Contrata uma VPS **Ubuntu 24.04** e aponta seu domínio no **Cloudflare**. | ~10 min |
| **2. Instalador guiado** | Copia e cola **1 comando** no terminal da VPS e responde às perguntas em português (domínio, IP e serviços). | ~10 min |
| **3. Ativação no navegador** | Abre `https://seudominio.com`, conecta **Gmail** (senha de aplicativo) e sua chave **Google AI Studio (Gemini)**. | ~5 min |

*(Não precisa mexer em arquivo `.env`, instalar Docker na mão nem comprar um domínio para cada ferramenta.)*

---

## Passo 1 — Contratar a VPS e apontar o domínio no Cloudflare

### 1.1. Qual VPS escolher

- **Sistema:** Ubuntu `24.04 LTS` (`amd64` / `x86_64`)
- **Configuração recomendada:** `8 vCPUs`, `16 GiB RAM`, `160 GiB SSD` livre
- **Portas:** `80` e `443` livres (sem outro painel rodando)
- **Relógio:** sincronizado automaticamente via NTP

> *`[Espaço reservado para print: tela de contratação da VPS Ubuntu 24.04 e onde copiar o IPv4]`*

### 1.2. Criar os endereços no Cloudflare (`Somente DNS`)

O **Cloudflare** é usado **apenas para os registros DNS** (não precisa usar Wrangler nem R2).

No painel do seu domínio → **DNS → Registros → Adicionar registro**, crie os **7 registros tipo `A`** abaixo apontando para o **IPv4 da sua VPS** com o proxy **desligado** (nuvem cinza **`Somente DNS`**):

| Nome | Tipo | Conteúdo | Status do proxy | Para que serve |
|---|---|---|---|---|
| `@` (seu domínio) | `A` | `<IPV4_DA_VPS>` | **Somente DNS** | Painel central (Core) |
| `auth` | `A` | `<IPV4_DA_VPS>` | **Somente DNS** | Login único (Keycloak) |
| `studio` | `A` | `<IPV4_DA_VPS>` | **Somente DNS** | Conteúdo (Studio) |
| `ads` | `A` | `<IPV4_DA_VPS>` | **Somente DNS** | Anúncios (Madison) |
| `dmflow` | `A` | `<IPV4_DA_VPS>` | **Somente DNS** | Automação (DMFlow) |
| `crm` | `A` | `<IPV4_DA_VPS>` | **Somente DNS** | CRM (KLEAD) |
| `oferta` | `A` | `<IPV4_DA_VPS>` | **Somente DNS** | Prospecção (Oferta Ativa) |

*(A nuvem cinza **`Somente DNS`** permite que o Traefik gere o cadeado HTTPS automaticamente e mantém as ligações de voz do Oferta Ativa funcionando sem interferência.)*

> *`[Espaço reservado para print: tabela de registros DNS no Cloudflare mostrando os 7 registros A em Somente DNS]`*

### 1.3. Fazer `www.seudominio.com` abrir normalmente (sem erro)

1. Em **DNS → Registros**, crie **1 registro `CNAME`**: Nome **`www`**, Destino **`imobos.win`** (ou o seu domínio), Status do proxy **LIGADO (`Com proxy` / nuvem laranja)**.
2. Em **Regras → Regras de redirecionamento**, clique no modelo **Redirecionar de WWW para a raiz** (`301 - Permanent Redirect`, preservando query string) e implante. Deixe **somente 1** regra habilitada.

> **Importante:** nunca apague registros `MX`, `TXT` (`_dmarc`, `*._domainkey`, `spf`), `CAA` ou `NS` que já existam no domínio.

> *`[Espaço reservado para print: regra Redirecionar de WWW para a raiz habilitada em 1 de 10]`*

### 1.4. Quando trocar de VPS no futuro

1. Edite apenas os **7 registros `A`** para o novo IPv4 (todos em **`Somente DNS`**).
2. O redirecionamento `www` acompanha automaticamente — não precisa alterar.

---

## Passo 2 — Rodar o instalador na VPS

### Como será no webinário (comando único — previsto na `MP-072`)

- **Caminho recomendado para iniciantes:** um **comando único de bootstrap (`curl` com verificação SHA-256)** direto no Ubuntu 24.04 zerado — funciona mesmo sem Node.js instalado e abre um assistente guiado em português.
- **Opção alternativa (`npx`):** para quem já tem Node.js instalado, o mesmo assistente poderá ser aberto via `npx`. *(O `npx` sozinho exige Node.js pré-instalado, que não vem por padrão no Ubuntu 24.04 — por isso o `curl` será o caminho principal do webinário.)*

*(Os comandos finais publicados serão adicionados aqui somente depois de testados na VPS limpa.)*

> *`[Espaço reservado para print: terminal da VPS mostrando o assistente guiado em português]`*

### Comandos técnicos já disponíveis hoje (`MP-069` e `MP-070`)

1. **Conferir se a VPS está pronta (somente leitura — não altera nada):**
   ```bash
   python3 -m installer.preflight.cli --live --domain imobos.win --target-ip <IPV4_DA_VPS>
   ```
   - Saída `0` = aprovado (`pass` ou `warn`).
   - Saída `2` = algo precisa ser corrigido antes de instalar (`fail`).

2. **Gerar o plano aprovado com trava contra alteração acidental:**
   ```bash
   python3 -m installer.plan.cli \
     --fixture <snapshot.json> \
     --domain imobos.win \
     --target-ip <IPV4_DA_VPS> \
     --out /var/lib/imobos/installer/plan.json \
     --approve-by "Seu Nome" \
     --approve-out /var/lib/imobos/installer/approval.json
   ```

---

## Passo 3 — Ativação no navegador (sem editar arquivos)

1. **Primeiro acesso e Gmail:** informe seu e-mail e uma **senha de aplicativo do Gmail** (`smtp.gmail.com`, `465/TLS` ou `587/STARTTLS`) para receber os links seguros de login (`15 min`, uso único).
2. **IA da suíte (opcional na subida inicial):** cole sua chave do **Google AI Studio (Gemini)** — provedor principal — e, se desejar, adicione **OpenAI** ou **Anthropic**. Todos os modelos liberados pela sua chave aparecem automaticamente, sem limite de 5 e sem troca paga automática.
3. **CRM (KLEAD) e Anúncios (Madison):**
   - No **KLEAD** (`crm.seudominio.com`), conecte via **modo manual Meta** ou **Zernio v2** (1 conta Zernio por instância — crie mais instâncias se usar múltiplas contas/BMs).
   - Os KPIs e auditorias de campanhas ficam no **Madison** (`ads.seudominio.com`).

> *`[Espaço reservado para print: tela inicial do imobOS Core em tema claro/escuro com os 5 módulos]`*

---

## Referências técnicas

- [Módulos do instalador (`MP-069`–`MP-071`)](../installer/README.md)
- [Especificação completa do instalador](master-plan/07-installer-spec.md)
- [Decisão do domínio oficial (`ADR-022`) e Zernio (`ADR-023`)](decisoes.md)
- [Contrato OIDC (`MP-019`)](master-plan/mp-019-contratos-oidc.md)
- [Contrato do catálogo dinâmico de IA (`MP-085`)](contracts/ai-catalog-v1.md)
