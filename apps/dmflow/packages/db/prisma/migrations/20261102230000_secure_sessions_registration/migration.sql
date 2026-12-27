ALTER TABLE "users" ADD COLUMN "name" TEXT, ADD COLUMN "phone" TEXT, ADD COLUMN "emailVerifiedAt" TIMESTAMP(3);
-- Existing accounts were previously authenticated by magic links; preserve their access.
UPDATE "users" SET "emailVerifiedAt" = "createdAt";
CREATE TABLE "AuthSession" ("id" TEXT NOT NULL PRIMARY KEY, "userId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "expiresAt" TIMESTAMP(3) NOT NULL, "revokedAt" TIMESTAMP(3));
CREATE INDEX "AuthSession_userId_expiresAt_idx" ON "AuthSession"("userId", "expiresAt");
