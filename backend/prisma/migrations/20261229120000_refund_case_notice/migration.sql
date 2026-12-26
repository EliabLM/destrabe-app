-- CreateTable
CREATE TABLE "RefundCaseNotice" (
    "refundCaseId" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefundCaseNotice_pkey" PRIMARY KEY ("refundCaseId")
);

-- AddForeignKey
ALTER TABLE "RefundCaseNotice" ADD CONSTRAINT "RefundCaseNotice_refundCaseId_fkey" FOREIGN KEY ("refundCaseId") REFERENCES "RefundCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
