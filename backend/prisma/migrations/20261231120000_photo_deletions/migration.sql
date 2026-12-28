-- CreateTable
CREATE TABLE "PhotoDeletion" (
    "key" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PhotoDeletion_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "PhotoDeletion_createdAt_idx" ON "PhotoDeletion"("createdAt");
