-- Preserve the definition available at upgrade for active legacy runs.
-- Historical definitions that were already overwritten cannot be reconstructed.
UPDATE "flow_runs" r
SET "context" = r."context" || jsonb_build_object('definitionSnapshot', f."definition", 'flowVersion', f."version")
FROM "flows" f
WHERE r."flowId" = f."id"
AND r."status" IN ('running', 'waiting', 'scheduled', 'paused')
AND NOT (r."context" ? 'definitionSnapshot');
