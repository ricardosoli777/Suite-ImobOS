# Identidade central e acesso independente aos aplicativos

Proposta: Keycloak26.8.4 em auth.<suite-domain>, realm imobos e um cliente OIDC confidencial por módulo. Core é cliente OIDC, sem atuar como provedor ou proxy obrigatório. Autorização continua pertencendo a cada aplicativo. Interface principal de login em pt-BR.

Consumir descoberta OIDC e endpoints padronizados, evitando duplicação manual de URLs. [Interfaces OIDC Keycloak](https://www.keycloak.org/securing-apps/oidc-layers)

## Fluxo de login no navegador

1. Abrir o módulo diretamente no subdomínio. Sem sessão local válida, iniciar Authorization Code com PKCE por biblioteca mantida.
2. Guardar state, nonce e verificador PKCE no servidor ou armazenamento temporário protegido. Redirecionamentos HTTPS exatos, sem curingas.
3. Backend troca o código e valida emissor, público, assinatura/JWKS, validade, nonce e contexto. Cabeçalho enviado pelo navegador não comprova identidade.
4. Vincular emissor+subject a usuário/workspace/instância/agente existente explicitamente autorizado. Não unir contas somente por e-mail não verificado.
5. Criar cookie local ao host, Secure/HttpOnly e SameSite adequado. Sem cookie irrestrito Domain=.suite compartilhado entre aplicativos.
6. Aplicar RBAC e propriedade locais em cada ação do backend. Grupo no IdP não concede acesso automático a instâncias, anúncios ou troncos.
7. Renovar sob política limitada; revogar e auditar. Testar logout central, backchannel e invalidação local; documentar atraso máximo e negar mudanças sensíveis após revogação.

Não armazenar tokens em URLs, logs, metadados públicos, localStorage ou estado da interface. Credenciais de serviço têm escopo próprio e não viram sessões de navegador.

## Clientes e mapeamentos

| Cliente OIDC | Sessão/identidade local | Arquivos e trabalho previsto |
|---|---|---|
| imobos-core | Usuário/sessão e perfis administrativos próprios | Novos apps/core/lib/auth e rotas de callback/sessão |
| imobos-klead | Usuário/instância existentes e semântica klead_token | services/auth_service.py, routers/auth.py, frontend/lib/auth.ts, proxy.ts; adaptador novo delimitado |
| imobos-dmflow | Usuário/workspace e AuthSession/jti | backend/src/routes/auth.ts, lib/auth.ts e Prisma AuthSession; registros novos de transação/vínculo |
| imobos-oa | Agente/admin/gerente e sessão SQLite existentes | backend/auth.py, main.py e models.py; sem promoção automática a superadmin |
| imobos-ads | Modo servidor público explícito ligado a Better Auth/workspace | apps/web/libs/auth/{madison-auth,local-auth,local-request}.ts e novo adaptador |
| imobos-studio | Sessão servidor/proprietário/projeto novos; login YouTube preservado | interface/servidor.mjs, youtube/rotas/cofre e novas abstrações |

Claims propostos: sub/iss como identidade; e-mail verificado como contato; perfis realm/módulo como indicação limitada de associação; permissão exige vínculo local explícito. Sem tabela operacional compartilhada de clientes ou chave primária universal entre aplicativos.

## Transição do login existente

Manter login original até homologar adaptador e regressões. Primeiro administrador vincula identidade existente mediante prova de propriedade; não permitir tomada de conta por coincidência de e-mail. Importação/vínculos idempotentes preservam IDs locais e associações de dados.

KLEAD mantém permissões de SDR/roleta; admin central não vira superadmin SQLite; DMFlow confere workspace. Não publicar Madison desativando Host/origin ou simulando loopback. Studio exige autorização real de arquivos/processos, além de proxy de autenticação.

## Identidades de máquinas e provedores

Adaptadores somente leitura do Core recebem credenciais por módulo/endpoints permitidos, sem acesso a bancos. Webhooks usam assinaturas de provedores, não OIDC interativo. Liveness mínimo fica em redes confiáveis; prontidão detalhada exige credencial operacional.

Consentimento Zernio/Meta/Google/WhatsApp/SIP é separado do login. Entrar no imobOS não conecta anúncios, publica conteúdo nem aprova alteração externa. Credenciais ficam criptografadas no módulo responsável, fora de claims.

## Sessões e indisponibilidade

- Core fora: URLs diretas e sessões válidas continuam funcionando.
- IdP fora: sessões existentes seguem limites de validade/revogação aceitos; novos logins falham claramente.
- Módulo fora: demais módulos e IdP permanecem utilizáveis.
- Recuperação de emergência: administrador local por SSH/VPN/manutenção, habilitado explicitamente e auditado; sem desvio público permanente.
- Logout: sessão local revogada imediatamente; encerrar sessão central pelo fluxo suportado e testar invalidação dos demais módulos.
- Desativação/revogação: demonstrar bloqueio de renovação e operações sensíveis dentro do prazo aprovado; sem prometer invalidação global instantânea antes dos testes.
- Rotação JWKS/relógio: cache e tolerância limitados; não aceitar token impossível de verificar quando descoberta falhar.

## Implantação e recuperação do Keycloak

Banco/perfil identity independentes na imagem PG18.7. Contêiner otimizado de produção, hostname e confiança de proxy explícitos, saúde/métricas em rede privada. Sem banco de desenvolvimento ou start-dev. Backup criptografado inclui realm/clientes/chaves/banco. Console restrito; substituir/remover admin inicial após confirmar administrador permanente. [Contêineres Keycloak](https://www.keycloak.org/server/containers)

Aceite: SSO direto em cada módulo; negar desconhecidos/sem vínculo e acesso cruzado; rejeitar CSRF/replay/state inválido; logout/renovação/revogação/JWKS homologados; APIs/webhooks protegidos no servidor; recuperação sem apagar logins/dados originais.

## Padrões de sessão propostos

Novo fluxo central: token5min; sessão local com30min de inatividade e8h absolutas; operações privilegiadas revalidam autorização em até5min. Desativação/revogação deve bloquear renovação e novas autorizações sensíveis em até5min com conectividade normal. Sem renovação offline indefinida ou desvio de proteção. Login original mantém semântica até homologar sua transição; testar coexistência. São propostas, não configurações atuais verificadas.
## Cadastro e link de acesso com Gmail — opção2 confirmada

Decisão de Rica: depois da instalação/cadastro, enviar link de acesso pelo Gmail com senha de aplicativo. Gmail é transporte de e-mail; OIDC continua estabelecendo identidade e sessões independentes. Não substituir esse pedido por “Entrar com Google”.

Fluxo planejado:

1. Instalador conclui infraestrutura e entrega início protegido ao primeiro responsável por canal local/SSH. O segredo de configuração inicial é temporário e de uso único, sem publicação ou log aberto.
2. Responsável cadastra seu e-mail e configura remetente Gmail/senha de aplicativo em canal HTTPS protegido. Isso ocorre na ativação, sem exigir chaves de IA ou de outros aplicativos para instalar a base.
3. Enviar confirmação de acesso ao e-mail cadastrado. Falha SMTP preserva cadastro pendente e permite nova tentativa; não ativa administrador público nem imprime link nos logs.
4. Link autenticador com validade proposta de15min, consumo único, resposta sem enumerar contas, limites de tentativas e callback exato. Vínculos existentes nunca são unidos apenas por e-mail. Administração e associações a módulos exigem permissões explícitas.
5. Após autenticar no provedor de identidade, módulos recebem código OIDC e criam suas sessões locais. Abrir módulo diretamente continua permitido sem Core.

Gmail usa smtp.gmail.com465/TLS ou587/STARTTLS com verificação de certificado, usuário remetente e senha de aplicativo guardada como segredo. A Conta Google precisa oferecer senha de aplicativo e ter verificação em duas etapas; políticas de conta/Workspace podem restringir. A senha comum da conta não é solicitada. [Documentação Google](https://support.google.com/accounts/answer/185833?hl=pt-BR)

**Lacuna de implementação explicitada:** configurar SMTP no Keycloak não comprova login por link. O fluxo central requer extensão de autenticação compatível e revisada. Candidato técnico: [sky-cloak/keycloak-magic-link](https://github.com/sky-cloak/keycloak-magic-link), cuja fonte declara0.3.0/Apache2 e base26.0.7. Isso não comprova compatibilidade com Keycloak26.8.4, segurança ou direitos de todos os artefatos. MP-002/019/086 bloqueiam liberação até revisar fonte/licença, fixar referência/checksum e testar.

Não selecionar automaticamente a alternativa PhaseTwo: sua fonte declara Elastic License2 e precisa de avaliação específica para distribuição/uso. Não substituir Keycloak, desativar suas proteções ou usar link de recuperação de senha como login improvisado para contornar essa lacuna. Se candidato não passar, apresentar solução revisada antes de implementar.

Testes obrigatórios: expiração, repetição concorrente, reinício, scanner/prévia de e-mail sem consumo indevido, CSRF/state/callback, destinatário/usuário errado, limite de envio, SMTP revogado, cadastro interrompido, sessão SSO e recuperação administrativa. Nenhum envio real foi efetuado nesta fase.

O DMFlow mantém temporariamente o login próprio e Gmail existentes até homologar SSO e o novo fluxo, preservando AuthSession/jti. Retirar Resend é tarefa própria, sem apagar dados de cadastro ou credenciais antigas; configurações anteriores podem ser arquivadas privadamente, sem uso como alternativa no alvo novo.
