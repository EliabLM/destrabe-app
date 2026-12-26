-- CreateEnum
CREATE TYPE "RefundCaseReason" AS ENUM ('OPERATOR_CANCELLED', 'CLIENT_CANCELLED');

-- CreateEnum
CREATE TYPE "RefundCaseStatus" AS ENUM ('PENDING', 'DONE');

-- AlterTable
ALTER TABLE "Service" ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "cancelledBy" "UserRole";

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "confirmedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "RefundCase" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "attemptId" TEXT,
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'COP',
    "reason" "RefundCaseReason" NOT NULL,
    "status" "RefundCaseStatus" NOT NULL DEFAULT 'PENDING',
    "note" TEXT,
    "closedAt" TIMESTAMP(3),
    "closedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RefundCase_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RefundCase_attemptId_key" ON "RefundCase"("attemptId");

-- CreateIndex
CREATE INDEX "RefundCase_paymentId_idx" ON "RefundCase"("paymentId");

-- CreateIndex
CREATE INDEX "RefundCase_status_createdAt_idx" ON "RefundCase"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "RefundCase" ADD CONSTRAINT "RefundCase_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefundCase" ADD CONSTRAINT "RefundCase_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "PaymentAttempt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefundCase" ADD CONSTRAINT "RefundCase_closedByUserId_fkey" FOREIGN KEY ("closedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

