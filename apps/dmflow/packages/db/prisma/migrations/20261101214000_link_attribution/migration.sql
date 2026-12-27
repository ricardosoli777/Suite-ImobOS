ALTER TABLE "link_clicks" ADD COLUMN "flowRunId" TEXT;
CREATE INDEX "link_clicks_flowRunId_idx" ON "link_clicks"("flowRunId");
