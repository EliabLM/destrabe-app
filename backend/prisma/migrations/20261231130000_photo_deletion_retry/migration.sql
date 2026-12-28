-- AlterTable
ALTER TABLE "PhotoDeletion" ADD COLUMN     "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE INDEX "PhotoDeletion_nextAttemptAt_idx" ON "PhotoDeletion"("nextAttemptAt");
