CREATE TYPE "PaymentAttemptStatus" AS ENUM ('PENDING', 'APPROVED', 'DECLINED', 'CLOSED', 'REFUND_PENDING');

CREATE TYPE "RefundReason" AS ENUM ('DUPLICATE', 'AMOUNT_MISMATCH', 'SERVICE_CHANGED', 'LATE');

CREATE TABLE "PaymentAttempt" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'COP',
    "status" "PaymentAttemptStatus" NOT NULL DEFAULT 'PENDING',
    "transactionId" TEXT,
    "receivedAmount" INTEGER,
    "receivedCurrency" TEXT,
    "refundReason" "RefundReason",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentAttempt_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PaymentAttempt_reference_key" ON "PaymentAttempt"("reference");

CREATE INDEX "PaymentAttempt_paymentId_idx" ON "PaymentAttempt"("paymentId");

ALTER TABLE "PaymentAttempt" ADD CONSTRAINT "PaymentAttempt_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

