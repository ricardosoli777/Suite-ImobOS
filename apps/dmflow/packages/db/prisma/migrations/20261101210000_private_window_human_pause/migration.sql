ALTER TABLE "contacts" ADD COLUMN "lastPrivateInboundAt" TIMESTAMP(3);
ALTER TABLE "contacts" ADD COLUMN "automationPaused" BOOLEAN NOT NULL DEFAULT false;

-- Backfill only from evidence of incoming private messages; public comments
-- never establish private authorization. Preserve lastInboundAt history.
UPDATE "contacts" c SET "lastPrivateInboundAt" = evidence.latest
FROM (
 SELECT c2.id, MAX(e."createdAt") AS latest
 FROM "contacts" c2
 JOIN "zernio_connections" z ON z."instagramAccountId" = c2."instagramAccountId"
 JOIN "events_raw" e ON e."workspaceId" = c2."workspaceId"
 WHERE e.payload->>'event' = 'message.received'
 AND e.payload->'account'->>'platform' = 'instagram'
 AND e.payload->'message'->>'platform' = 'instagram'
 AND COALESCE(e.payload->'conversation'->>'id', '') <> ''
 AND e.payload->'message'->>'direction' = 'incoming'
 AND e.payload->'message'->'sender'->>'id' = c2.igsid
 AND COALESCE(e.payload->'account'->>'accountId', e.payload->'account'->>'id') = z."accountId"
 GROUP BY c2.id
) evidence WHERE c.id = evidence.id;
