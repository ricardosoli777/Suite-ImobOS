ALTER TABLE "events_raw" ADD COLUMN "dispatchState" TEXT NOT NULL DEFAULT 'queued';
UPDATE "events_raw" SET "dispatchState" = 'completed' WHERE "processed" = true;
