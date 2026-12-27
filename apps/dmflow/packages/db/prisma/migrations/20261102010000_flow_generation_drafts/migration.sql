ALTER TABLE "flows" ADD COLUMN "state" TEXT NOT NULL DEFAULT 'ready';
ALTER TABLE "flows" ADD COLUMN "generation" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "flows" ADD CONSTRAINT "flows_state_check" CHECK ("state" IN ('ready', 'draft'));
CREATE TABLE "flow_generations" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "workspaceId" TEXT NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "requestKey" TEXT NOT NULL,
  "requestHash" TEXT NOT NULL,
  "phase" TEXT NOT NULL DEFAULT 'generating',
  "flowId" TEXT REFERENCES "flows"("id") ON DELETE SET NULL,
  "error" TEXT,
  "model" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "usage" JSONB NOT NULL DEFAULT '{}',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "durationMs" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "flow_generations_workspaceId_userId_requestKey_key" ON "flow_generations"("workspaceId", "userId", "requestKey");
CREATE INDEX "flow_generations_workspaceId_createdAt_idx" ON "flow_generations"("workspaceId", "createdAt");
CREATE INDEX "flow_generations_userId_createdAt_idx" ON "flow_generations"("userId", "createdAt");
