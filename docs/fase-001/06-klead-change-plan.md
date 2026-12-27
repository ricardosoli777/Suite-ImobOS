# KLEAD — removal of bulk messaging only

> Historical audit / r2 scope: source findings below remain evidence. The later [MP-1.0 master plan](../master-plan/00-master-plan.md) supersedes target recommendations, uses apps/core and explicitly restores mandatory Zernio/Meta intake separately from bulk removal. No application source has changed.

> Current owner alignment — r2: one suite root domain with apex dashboard and module subdomains; one common PostgreSQL image/tag/digest as the target; Studio confirmed for VPS/Docker Swarm adaptation; KLEAD changes limited to bulk removal, preserving SDR/AI/automatic responses/roleta and everything else. Code/version observations below describe the unchanged audited files. See [current decisions](../decisoes.md).

Revision: r2 / 2026-12-26. This plan incorporates Rica's explicit scope correction. All source paths are relative to KLEAD-main/KLEAD-main. This remains a plan, with no source edits.

## Authorized change boundary

Remove bulk WhatsApp/message sending and the controls that manage those bulk campaigns. Preserve every other KLEAD capability and its current behavior: SDR, AI, automatic responses, WhatsApp transports, inbox, CRM, funnel, roleta/attendant assignment, individual follow-up, individual text/audio/media sends, prompts/knowledge, existing Meta integrations, users, authentication, billing and history.

No SDR, qualification, auto-response, first-contact, CRM, identity or follow-up rule is changed. Source observations about one form-intake path do not imply a change to the rest of the application.

Earlier Zernio, lead-ingestion/idempotence-schema and provider-cutover proposals are archived in [documentation revisions](evidencias/documentation-revisions.json). They are separate potential future integrations, excluded from this bulk-removal change. Do not add migrations, dependencies or API/provider configuration as a prerequisite to removing broadcasts.

Infrastructure standardization to one PostgreSQL image is a suite infrastructure task and must not be bundled with KLEAD business changes.

## Minimal source review set

| File | Permitted consideration | Preserve |
|---|---|---|
| dashboard/backend/services/campaign_service.py | Disable broadcast entry points: run_campaign, run_campaign_from_queue, generate_queue_thread; remove exclusively bulk runtime code only after caller classification | Existing progress/history and any shared helpers |
| dashboard/backend/routers/instances.py | Block broadcast start/retry/queue-generation/send endpoints; keep safe cancellation during transition | Instance/channel provisioning, credentials, direct send, prompt/knowledge and WhatsApp management |
| dashboard/backend/main.py | Adjust only imports/state coupling required by disabled bulk calls | Scheduler, SDR/AI, automatic response, inbox, follow-up, Meta intake, CRM and every other path |
| dashboard/backend/core/state.py | Review fields referenced only by retired broadcast paths | Shared instances, locks, conversations and retained data |
| dashboard/backend/services/plans.py and auth_service.py | Ensure no plan/role can re-enable bulk starts; review only direct broadcast guards | All other entitlements, RBAC, authentication and ownership behavior |
| dashboard/frontend/app/instances/[id]/page.tsx | Remove the broadcast actions/tabs and bulk-only polling | SDR, inbox, prompts and all non-bulk UI/actions |
| dashboard/frontend/lib/api.ts | Remove/retire exclusively bulk client methods | Individual sends and every other API client contract |
| Existing navigation/feature descriptions | Remove references that offer bulk sending | No layout redesign, price change or commercial contract rewrite |
| Existing campaign tests and relevant regressions | Verify broadcasts are unavailable and existing functions are unchanged | Tests for SDR, auto-response, roleta, follow-up, CRM, inbox and transports |

This is a conservative review set, not a requirement to edit every listed file. Keep an actual diff limited to what broadcast removal needs. The [56-file keyword map](evidencias/klead-impact-candidates.json) includes unrelated campaigns, docs and tests; it is historical search evidence, never a deletion list.

## Endpoint classification

| Interface | Required treatment |
|---|---|
| POST /start-campaign, /send-queue/{instance_id}, /retry-failed/{instance_id}, /generate-queue/{instance_id} | Prevent bulk execution for all roles and direct API clients |
| Broadcast queue editing/skip and generation controls | Remove bulk-only controls; preserve safe cancellation of already running work |
| /stop-campaign/{instance_id} | Keep safe stop available while draining/canceling existing bulk jobs |
| /upload-contacts, /contacts, /import-contacts-text, /instance/.../campaign-context | Retire only if exclusively used for broadcasting; preserve any non-bulk caller or data |
| /history, /sends, /logs, /status | Preserve historical data and shared diagnostics; remove only controls that start/retry broadcasts |
| /send-direct, conversation /send, /send-audio, /send-media | Preserve individual messaging unchanged |
| /test-message, /preview-prompt | Preserve legitimate individual testing/prompt behavior |
| /assignments/generate-queue and /assignments/start/stop | Preserve roleta/attendant distribution; these are not broadcast queues |
| Meta Ads campaign/metrics/analysis and direct Meta webhooks | Preserve unchanged; ad campaigns are not message-broadcast campaigns |
| CRM, inbox polls, confirmation, SDR and follow-up endpoints | Preserve unchanged |

## Dependencies and data that stay

Keep outbound_routing.py, evolution_service.py, openai_service.py, responder_service.py, scheduler.py, assignment_service.py, the Meta/OAuth/CAPI services, all *_pg_service.py persistence, document/import helpers and their dependencies wherever non-bulk callers exist.

Do not update or remove third-party packages merely because they are imported by the campaign module. No new dependency or schema is required by this plan. Keep old campaign records, progress files, conversation history, settings and database content; no deletion or reset.

## Implementation sequence after authorization

1. Record an isolated synthetic regression baseline for current non-bulk behavior, including SDR/AI automatic responses, individual sends, follow-up, roleta, inbox/CRM and current integrations.
2. Disable new bulk execution reversibly at backend entry points, including retry paths and privileged/direct callers. Safely cancel/drain any existing bulk worker without deleting its records.
3. Remove exclusively bulk UI/actions and client/runtime references. Adjust shared files only to the extent required by broadcast removal.
4. Run focused regression and API-denial checks; inspect the diff for unintended non-bulk changes.
5. Document disabled functionality and restoration of the prior application version. Leave data/schema/configuration intact.

## Acceptance

- No UI, API, role or retained retry path can initiate or resume a bulk campaign.
- SDR, AI, automatic responses, individual follow-up, roleta, WhatsApp, inbox, CRM/funnel and all other non-bulk behavior match the baseline.
- Existing integrations, user/auth/billing behavior, dependency versions, schema and history are unchanged.
- Current campaign history/progress remains preserved.
- Rollback restores prior application code/configuration without destructive data operations.
- The reviewed diff contains only changes necessary to remove broadcast capability.

Existing tests worth retaining include test_campaign_disparador.py, plan-gating tests, test_scheduler.py, test_responder_service.py, test_outbound_routing.py, test_webhook_inbound_flow.py, test_assignment_roleta.py, identity/ownership tests, CRM/history tests, Meta/OAuth/CAPI tests and billing/auth tests. New checks must exercise denied bulk entry/retry and unchanged automatic-response/individual workflows.

No tests requiring missing dependencies, migration, source edit or deployment were executed during this documentation revision.
