-- AlterEnum
ALTER TYPE "RefundCaseReason" ADD VALUE 'OPERATOR_NO_SHOW';

-- CreateTable
CREATE TABLE "NoShowReport" (
    "id" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "clientProfileId" TEXT NOT NULL,
    "operatorProfileId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NoShowReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "NoShowReport_serviceId_key" ON "NoShowReport"("serviceId");

-- CreateIndex
CREATE INDEX "NoShowReport_clientProfileId_idx" ON "NoShowReport"("clientProfileId");

-- CreateIndex
CREATE INDEX "NoShowReport_operatorProfileId_idx" ON "NoShowReport"("operatorProfileId");

-- AddForeignKey
ALTER TABLE "NoShowReport" ADD CONSTRAINT "NoShowReport_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NoShowReport" ADD CONSTRAINT "NoShowReport_clientProfileId_fkey" FOREIGN KEY ("clientProfileId") REFERENCES "ClientProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NoShowReport" ADD CONSTRAINT "NoShowReport_operatorProfileId_fkey" FOREIGN KEY ("operatorProfileId") REFERENCES "OperatorProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
