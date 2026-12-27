# Segurança, operação e continuidade

> Current planning authority: [MP-1.0 master plan](master-plan/00-master-plan.md), proposed for owner approval. Existing audit facts remain valid; target decisions, task contracts and the restored mandatory Zernio workstream are consolidated there. No implementation is authorized.

## Controles
- TLS, firewall deny-by-default, SSH por chave, administração restrita. Expor somente HTTP/HTTPS e portas SIP/RTP indispensáveis e homologadas.
- Redes privadas e least privilege; não expor consoles administrativos nem docker.sock. Containers não privilegiados quando compatível; capability e mounts mínimos.
- Secrets por instalação e serviço, rotação e revogação. Sem chaves em Git, navegador, log, imagem ou URL.
- SSO e autorização no backend; proteção CSRF/CORS, rate limiting, validação de input, upload seguro, assinatura de webhooks e isolamento.
- Dependências fixadas, revisão de imagem/lockfile, scan de vulnerabilidades, SBOM e verificação antes de release.
- Restringir automações que envolvem terceiros: consentimento/regras da plataforma, limites e contato permitido; ações sobre anúncios com aprovação humana.
- Dados pessoais: minimização, retenção, acesso e trilha de auditoria. Evitar PII em logs; tratar exportação/exclusão e solicitações conforme requisitos aplicáveis.

## Operação
Health/readiness por serviço, logs estruturados com correlation ID sem payload sensível, indicadores de recurso, filas atrasadas, falhas webhook, conectividade externa e certificados. Alertas com runbook. Dashboard mostra status, não chaves.

## Backup
Backups consistentes de PostgreSQL, arquivos/volumes, configurações e sessões suportadas; incluir SQLite enquanto existir. Criptografar, restringir acesso e testar restauração. Cópia independente/offsite opcional recomendada (não é hospedagem de aplicação; depende de aceite). Registrar objetivo de perda de dados e tempo de recuperação após testes. Backup local sozinho não cobre perda da VPS.

## Releases e rollback
Artefatos versionados, changelog, migrações reversíveis quando viável, snapshot/backup testado antes de mudança. Rollback app por digest; reversão de schema somente por procedimento compatível, sem destruir dados novos. Em incidente: conter, preservar logs, rotacionar credenciais, corrigir e documentar.

## Suporte
Guia por módulo com diagnóstico, versão, status e coleta de logs redigidos. Não enviar dados privados ao suporte sem autorização. Responsabilidades e disponibilidade de suporte a definir.


## Phase 001 limits

No production access, application startup, migration or penetration test occurred. The local source archive has no Git history; earlier app security reports are historical evidence, not rerun results. A heuristic text scan records candidate locations only. Public source import must await provenance, distribution-rights and sensitive-data review. [Current risks](fase-001/04-risks-and-incompatibilities.md)
