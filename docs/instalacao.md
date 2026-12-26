# Instalador ImobOS — especificação v0.1

Nenhum instalador foi implementado. O fluxo abaixo é o contrato de entrega.

## Pré-requisitos
- VPS Linux suportada (distribuição e sizing a validar em homologação), IP público e acesso administrativo autorizado.
- Domínio já adquirido pelo cliente, zona DNS ativa. Cloudflare é a opção inicial de gerenciamento DNS, não de hospedagem.
- Token restrito à zona (permissões necessárias de leitura e edição DNS) ou modo manual quando outro DNS for usado. Não pedir acesso global.
- Domínio, e-mail admin e módulos habilitados escolhidos antes de provisionar. Credenciais geradas com entropia e protegidas.
- Acesso a imagens autorizadas/registro privado se aplicável. Contas Zernio, SIP, IA, WhatsApp e SMTP são configuradas pelo cliente conforme necessidade.

## Etapas
| Fase | Resultado obrigatório |
|---|---|
| Preflight | detectar SO, CPU/RAM/disco, portas, DNS, Docker existente e conflitos; bloquear condições inseguras |
| Plano | mostrar recursos, subdomínios, serviços, versões e mudanças; pedir confirmação antes de alterações |
| DNS | verificar zona; criar A/AAAA somente válidos para domínio e subdomínios habilitados; preservar registros existentes; conflito requer confirmação |
| Infra | Docker/Swarm, redes, firewall, volumes, Traefik e TLS; não apagar stacks não gerenciadas |
| Dados | provisionar bancos, roles, filas, buckets; backup e migrações ordenadas |
| Aplicações | imagens assinadas/verificadas e fixadas, healthchecks e ordem de dependências |
| Identidade | IdP, clientes OIDC, redirects e onboarding de admin seguro |
| Validação | DNS, certificados, health, login, ingress, permissões, persistência e smoke tests |
| Entrega | URL, relatório sem segredos, instruções de conexões, backup e suporte |

Subdomínios a criar: crm, oa, dm, ads, studio e auth (apenas módulos habilitados); raiz do domínio para o dashboard. Não usar mail. Wildcard é opcional e só com justificativa; evitar criar registros desnecessários. Em DNS Cloudflare, usar proxy somente em protocolos compatíveis. SIP/RTP deve seguir configuração do operador. Certificado TLS deve ter renovação e alerta.

## Operação idempotente
Reexecutar detecta estado real, não duplica DNS, bancos, volumes ou usuários. Persistir estado/versionamento sem segredos em claro. Locks evitam execuções concorrentes. Não sobrescrever configurações nem apagar dados automaticamente. Separar preflight/plan/apply/verify e dry-run. Atualização por módulo e migrações compatíveis; backup antes de mudanças. Falha parcial registra estado e interrompe dependentes; recuperação orientada.

## Segurança
Instalador executado por administrador com consentimento. Validação de parâmetros e não interpolar entrada não confiável em shell. Segredos com permissões mínimas/sistema de secrets, nunca em argumentos/logs. Após DNS, revogar token se não houver manutenção automática. Dashboard não recebe acesso irrestrito ao Docker socket; agente de manutenção separado e restrito, se aprovado.

## Critérios
Teste em VPS limpa, reexecução idempotente, atualização, falha simulada e restore, certs e login. Não divulgar comando de instalação antes de uma release real homologada.
