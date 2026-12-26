# Identidade e dados

## SSO
Proposta: IdP central compatível com OpenID Connect, cliente próprio por módulo. Authorization Code + PKCE quando aplicável, redirects exatos, validação issuer/audience/exp/nonce/state; cookies host-only, Secure, HttpOnly e SameSite adequado. Não compartilhar cookie de sessão irrestrito entre subdomínios. Não usar JWT aceito sem validação nem encaminhar tokens em URLs.

Cada módulo mapeia o usuário autenticado ao seu registro local e aplica autorização no backend. Acesso negado por padrão; papéis mínimos (administrador, corretor e equipe se suportado). Validar logout, revogação, expiração, reset de credencial e acesso de emergência. Login original permanece até migração homologada; não desabilitar sem recuperação segura.

## Bancos
Um cluster PostgreSQL alvo, com roles e databases independentes. Compatibilidade de versão e migração a validar.

| Banco | Responsabilidade |
|---|---|
| imobos | Core, configuração e referências de identidade |
| klead | CRM, leads, inbox |
| dmflow | contatos e automações Instagram |
| ofertaativa | campanhas e ligações (migração proposta do SQLite) |
| madison | auditorias, regras e anúncios |
| studio | projetos e ativos (a definir) |
| evolution_go_users | dados Evolution Go, nomes atuais a confirmar |
| evolution_go_auth | sessões Evolution Go, nomes atuais a confirmar |

O IdP poderá precisar de banco independente. Nenhum módulo acessa o banco de outro com seus próprios privilégios. Integrações futuras por interfaces explícitas. Um lead pode existir no DMFlow e no KLEAD; não deduplicar transversalmente sem requisito aprovado. Minimizar dados, proteger backups, definir retenção, exportação e exclusão conforme obrigações aplicáveis. Migrações testadas em cópia anonimizada, nunca em produção como primeiro teste.
