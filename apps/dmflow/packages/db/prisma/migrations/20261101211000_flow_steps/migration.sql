CREATE TABLE "flow_steps" (
 "id" TEXT NOT NULL,
 "flowRunId" TEXT NOT NULL,
 "nodeId" TEXT NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'entered',
 "attempts" INTEGER NOT NULL DEFAULT 1,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "flow_steps_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "flow_steps_flowRunId_fkey" FOREIGN KEY ("flowRunId") REFERENCES "flow_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "flow_steps_flowRunId_nodeId_key" ON "flow_steps"("flowRunId", "nodeId");
