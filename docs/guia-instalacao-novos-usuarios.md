# Guia de instalação da suíte imobOS (novos usuários)

Este guia resume o passo a passo oficial para subir a suíte **imobOS** completa sob **um único domínio raiz** (no exemplo oficial: `imobos.win`, `ADR-022`), em uma **VPS limpa**, preservando dados e sem sobrescrever recursos alheios.

*(A suíte é parametrizável: quem obtiver o repositório pelo GitHub pode trocar `imobos.win` pelo seu próprio domínio raiz.)*

---

## 1. Requisitos recomendados da VPS

- **Sistema operacional:** Ubuntu `24.04 LTS` (`amd64` / `x86_64`)
- **Recursos mínimos:** `8 vCPUs`, `16 GiB RAM`, `160 GiB SSD livre`
- **Docker Engine:** `>= 28.0.0` (Swarm de nó único)
- **Portas de entrada:** `80/tcp` e `443/tcp` livres (Traefik é o único ingress)
- **Relógio:** NTP sincronizado (desvio `<= 30s`)

---

## 2. Configuração de DNS no Cloudflare

O **Cloudflare** é usado **somente para os registros DNS** (não é necessário usar Wrangler nem R2).

### 2.1. Os 7 registros `A` obrigatórios (`Somente DNS` / `DNS only`)

Crie todos apontando para o **IPv4 da sua VPS** com o **proxy desligado** (nuvem cinza **`Somente DNS`**) para que o Traefik emita e renove os certificados TLS diretamente e para que o tráfego SIP/UDP do Oferta Ativa funcione sem interferência:

| Nome | Tipo | Destino | Status do proxy | TTL | Finalidade |
|---|---|---|---|---|---|
| `@` (`imobos.win`) | `A` | `<IPV4_DA_VPS>` | **Somente DNS** | Auto | Core (dashboard raiz) |
| `auth` | `A` | `<IPV4_DA_VPS>` | **Somente DNS** | Auto | Keycloak OIDC |
| `studio` | `A` | `<IPV4_DA_VPS>` | **Somente DNS** | Auto | Studio (Conteúdo) |
| `ads` | `A` | `<IPV4_DA_VPS>` | **Somente DNS** | Auto | Madison (Anúncios) |
| `dmflow` | `A` | `<IPV4_DA_VPS>` | **Somente DNS** | Auto | DMFlow (Automação) |
| `crm` | `A` | `<IPV4_DA_VPS>` | **Somente DNS** | Auto | KLEAD (CRM) |
| `oferta` | `A` | `<IPV4_DA_VPS>` | **Somente DNS** | Auto | Oferta Ativa (Prospecção) |

### 2.2. Como evitar o erro `"Os visitantes não conseguem acessar www.<dominio>"`

Se alguém digitar `https://www.imobos.win` no navegador, é preciso existir um registro **`www`** e uma regra de redirecionamento:

1. **DNS → Registros:** crie `CNAME` com Nome **`www`**, Destino **`imobos.win`**, Status do proxy **LIGADO (`Com proxy` / nuvem laranja)** e TTL `Auto`. *(O proxy precisa estar ligado **apenas** no `www` para o Cloudflare executar o redirecionamento na borda.)*
2. **Regras → Regras de redirecionamento:** use o modelo **Redirecionar de WWW para a raiz** (`https://www.*` → `https://${1}`, código **`301`**, preservando query string).

> **Dica:** mantenha **exatamente 1** regra `www -> root` habilitada e nunca apague registros `MX`, `TXT` (`_dmarc`, `*._domainkey`, `spf`), `CAA` ou `NS` existentes.

### 2.3. Trocando o IP da VPS no futuro

Ao migrar para uma VPS nova:
1. Atualize os **7 registros `A`** (`@`, `auth`, `studio`, `ads`, `dmflow`, `crm`, `oferta`) para o novo IPv4.
2. Confira que **todos os 7** (inclusive o `@` raiz) estão como **`Somente DNS`**.
3. O `CNAME www -> imobos.win` continua funcionando automaticamente sem precisar mexer nele.

---

## 3. Pré-verificação somente leitura (`MP-069`)

Na VPS Ubuntu 24.04 (nenhuma alteração é feita no servidor):

```bash
python3 -m installer.preflight.cli --live --domain imobos.win --target-ip <IPV4_DA_VPS>
```

- Código de saída `0` = aprovado (`pass` ou `warn`).
- Código de saída `2` = **bloqueado** (`fail` — corrija SO, recursos, portas, conflitos DNS ou propriedade ambígua antes de seguir).

---

## 4. Plano determinístico e aprovação por hash (`MP-070`)

Antes de qualquer mudança na VPS, gere o plano com hash SHA-256 (sem segredos) a partir do snapshot de descoberta:

```bash
python3 -m installer.plan.cli \
  --fixture <snapshot.json> \
  --domain imobos.win \
  --target-ip <IPV4_DA_VPS> \
  --out /var/lib/imobos/installer/plan.json \
  --approve-by "Seu Nome" \
  --approve-out /var/lib/imobos/installer/approval.json
```

Se qualquer entrada material (domínio, IP, módulo ou digest de imagem) mudar depois, o `planHash` deixa de bater e o instalador **bloqueia a execução/retomada** até nova aprovação.

---

## 5. Ativação após instalar (Gmail e IA)

1. **Acesso inicial protegido:** configure o remetente **Gmail com senha de aplicativo** (`smtp.gmail.com`, `465/TLS` ou `587/STARTTLS`) para envio dos links de acesso (`15 min`, uso único via `POST`).
2. **IA da suíte (opcional na instalação base):** cadastre sua chave **Google AI Studio (Gemini)** — provedor principal — e, se quiser, **OpenAI** ou **Anthropic**. O catálogo lista todos os modelos disponíveis pela sua chave, sem teto de 5 e sem troca automática para modelos pagos.
3. **KLEAD (CRM):** escolha entre **conexão manual Meta** (página, conta de anúncio, token e CAPI direto) ou **Zernio v2** (entrada de formulários e CAPI exclusivo por instância). Os KPIs e auditoria de anúncios ficam no **Madison** (`ads.<domínio>`).

---

## Referências técnicas

- [Especificação completa do instalador](master-plan/07-installer-spec.md)
- [README do instalador](../installer/README.md)
- [Decisão do domínio oficial (`ADR-022`)](decisoes.md)
- [Contrato OIDC (`MP-019`)](contracts/../master-plan/mp-019-contratos-oidc.md)
- [Contrato do catálogo dinâmico de IA (`MP-085`)](contracts/ai-catalog-v1.md)
