# KLEAD — bulk-removal scope

The removal workstream changes only bulk messaging and bulk-campaign management. The latest master-plan request separately mandates Zernio/Meta form intake, durable deduplication and parallel homologation. Preserve everything else: SDR, AI, automatic responses, WhatsApp, inbox, CRM, funnel, individual follow-up, roleta, existing integrations, authentication, billing and all history.

The current source at KLEAD-main/KLEAD-main is unchanged. Its bulk controls share files/helpers with preserved features, so removal must be narrow and regression-tested.

See the [bulk-removal subplan](../fase-001/06-klead-change-plan.md), [current complete scope](../master-plan/01-scope-matrix.md), [Zernio contract](../master-plan/06-api-integrations.md) and [task contracts](../master-plan/08-execution-backlog.md). The previous r2 deferral is historical and is superseded by the latest request. No first-contact/CRM/SDR policy change is implied.

PostgreSQL-image standardization belongs to suite infrastructure planning, with database independence and compatibility validation. It does not authorize altering KLEAD business rules.

Implementation awaits the separately authorized execution phase.
