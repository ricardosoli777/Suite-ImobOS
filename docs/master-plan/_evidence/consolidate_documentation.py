"""Reconcile active documentation with the latest owner request, preserving audit history."""
from pathlib import Path
import json

repo=Path(__file__).resolve().parents[3]
def change(path, old, new):
    p=repo/path
    text=p.read_text('utf-8-sig')
    if old not in text: raise ValueError(f'Missing expected passage: {path}')
    p.write_text(text.replace(old,new),encoding='utf-8')

change('AGENTS.md','Phase 001 authorizes diagnosis and local documentation only.','The current master-plan request authorizes consolidation, planning and local documentation only.')
change('AGENTS.md','10. KLEAD changes are limited to removing bulk messaging/campaign controls. Preserve SDR, AI, automatic responses, roleta and every other non-bulk behavior. New integrations, ingestion/schema/auth/billing redesign are separate work, never prerequisites to broadcast removal. Preserve human approval in Madison.','10. Remove only KLEAD bulk messaging/campaign controls; preserve SDR, AI, automatic responses, roleta and every other non-bulk behavior. The latest master-plan request explicitly adds mandatory Zernio/Meta form intake as a separate integration workstream. Suite auth/infra/UI adapters remain separately authorized tasks. Do not change first-contact, CRM, billing or SDR policies. Preserve human approval in Madison.')
change('AGENTS.md','## Implementation after authorization','See the current [master plan](docs/master-plan/00-master-plan.md) and [task contracts](docs/master-plan/08-execution-backlog.md). Plan approval is distinct from authorization to execute each task.\n\n## Implementation after authorization')
change('README.md','**Status: Phase 001 static foundation audit completed locally. Application integration and the unified installer are not implemented or homologated.**','**Status: Phase 001 static audit completed; MP-1.0 master plan proposed for approval. Application integration and the unified installer are not implemented or homologated.**\n\nReview the [complete interactive master plan](docs/master-plan/review.html), [eleven planning chapters](docs/master-plan/00-master-plan.md) and [84 numbered task contracts](docs/master-plan/08-execution-backlog.md). Navigation order: Conteúdo → Anúncios → Automação → CRM → Prospecção. No implementation starts without task-specific authorization.')
change('README.md','Audited; bulk removal only; SDR/AI/automatic responses and all other capabilities preserved','Audited; remove broadcasts only and add Zernio/Meta intake in a separate workstream; preserve other capabilities')
change('README.md','Provider/adapters to select','Keycloak/OIDC adapters proposed in master plan; pending approval and tests')
change('docs/decisoes.md','Current revision: Phase 001 / r2 / 2026-12-26.','Current revision: master plan MP-1.0 proposed / 2026-12-26; Phase 001 r2 audit history retained.')
change('docs/decisoes.md','| 006 | KLEAD application change is limited to removing bulk messaging and its bulk-campaign controls. Preserve SDR, AI, automatic responses, WhatsApp, inbox, CRM, funnel, roleta, individual follow-up and every other existing behavior. | User-explicit scope correction |','| 006 | Remove only KLEAD bulk messaging/campaign execution; preserve all non-bulk behavior. Latest request explicitly adds Zernio/Meta lead-form intake in an independent workstream. | Latest owner scope supersedes the prior Zernio deferral |')
change('docs/decisoes.md','| 015 | Product spelling is imobOS; repository identifiers and source provenance retain their exact names | User correction |','| 015 | Product spelling is imobOS; repository identifiers and source provenance retain their exact names | User correction |\n| 016 | MP-1.0 consolidates scope in docs/master-plan, 84 task contracts, one task authorization at a time; official Core destination apps/core | Plan proposed, execution not authorized |\n| 017 | Common PostgreSQL 18.7 image and Keycloak 26.8.4 proposed; immutable image lock, compatibility and recovery tests block promotion | Technical proposal, not a passed qualification |\n| 018 | Official navigation: Conteúdo → Anúncios → Automação → CRM → Prospecção; reuse official existing tokens v0.2 | Current owner requirement |')
change('docs/decisoes.md','The current KLEAD removal plan excludes Zernio addition, ingestion redesign, dedupe-schema changes, Meta-provider cutover, automatic-CRM changes, AI/SDR changes, authentication redesign and billing changes. Earlier Zernio/idempotence research is preserved in document history as a separate future integration proposal; it is not a prerequisite or current work item for removing broadcasts.','The prior r2 request deferred Zernio. The latest master-plan request explicitly restores Zernio/Meta form intake as mandatory, including durable deduplication and preservation of the current connector until homologation. These are separate task contracts from broadcast removal: MP-027–029 cover bulk removal; MP-030–035 cover intake. Suite OIDC/UI/infra have their own tasks. No automatic-CRM, AI/SDR, billing or first-contact policy change is authorized. See [current master scope](master-plan/01-scope-matrix.md) and [integration contracts](master-plan/06-api-integrations.md).')
change('docs/decisoes.md','Exact PostgreSQL image/version/digest and upgrade procedure;','The master proposes PostgreSQL 18.7 with a registry-verified common digest and per-app compatibility/restore gates;')
change('docs/modulos/klead.md',"Rica's latest instruction limits application changes to removing bulk messaging and bulk-campaign management.","The removal workstream changes only bulk messaging and bulk-campaign management. The latest master-plan request separately mandates Zernio/Meta form intake, durable deduplication and parallel homologation.")
change('docs/modulos/klead.md','See the [current file/endpoint/dependency plan](../fase-001/06-klead-change-plan.md). Earlier Zernio/intake/deduplication research is preserved in [document history](../fase-001/evidencias/documentation-revisions.json), outside the present KLEAD change. No first-contact/CRM/SDR policy change is implied.','See the [bulk-removal subplan](../fase-001/06-klead-change-plan.md), [current complete scope](../master-plan/01-scope-matrix.md), [Zernio contract](../master-plan/06-api-integrations.md) and [task contracts](../master-plan/08-execution-backlog.md). The previous r2 deferral is historical and is superseded by the latest request. No first-contact/CRM/SDR policy change is implied.')

for filename in ['arquitetura.md','design-system.md','distribuicao.md','homologacao.md','identidade-e-dados.md','instalacao.md','integracoes.md','inventario.md','roadmap.md','seguranca-e-operacao.md','visao-e-escopo.md']:
    p=repo/'docs'/filename
    text=p.read_text('utf-8-sig')
    notice='> Current planning authority: [MP-1.0 master plan](master-plan/00-master-plan.md), proposed for owner approval. Existing audit facts remain valid; target decisions, task contracts and the restored mandatory Zernio workstream are consolidated there. No implementation is authorized.\n\n'
    first,rest=text.split('\n',1)
    p.write_text(first+'\n\n'+notice+rest.lstrip('\n'),encoding='utf-8')

phase=repo/'docs/fase-001'
for p in [phase/'README.md',*sorted(phase.glob('[0-9][0-9]-*.md'))]:
    text=p.read_text('utf-8-sig')
    first,rest=text.split('\n',1)
    note='> Historical audit / r2 scope: source findings below remain evidence. The later [MP-1.0 master plan](../master-plan/00-master-plan.md) supersedes target recommendations, uses apps/core and explicitly restores mandatory Zernio/Meta intake separately from bulk removal. No application source has changed.\n\n'
    p.write_text(first+'\n\n'+note+rest.lstrip('\n'),encoding='utf-8')

p=repo/'docs/master-plan/01-scope-matrix.md'
text=p.read_text('utf-8-sig')
text+='\n## Asterisk configuration provenance correction\n\nThe source includes `ofertaativa-main/ofertaativa-main/asterisk/pjsip.conf.example`; `pjsip.conf` is generated at runtime by backend/main.py (generation around lines1915/1931), not an existing checked-in configuration. MP-041 therefore labels the future apps/oferta-ativa/asterisk/pjsip.conf as a planned generated artifact, private and never published with credentials.\n'
p.write_text(text,encoding='utf-8')
print('Active documentation reconciled; historical original-oficial snapshot untouched.')
