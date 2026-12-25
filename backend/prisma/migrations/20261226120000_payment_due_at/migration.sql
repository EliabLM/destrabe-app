ALTER TABLE "Payment" ADD COLUMN "dueAt" TIMESTAMP(3);

UPDATE "Payment" AS p
SET "dueAt" = (NOW() AT TIME ZONE 'UTC') + INTERVAL '10 minutes',
  "updatedAt" = NOW() AT TIME ZONE 'UTC'
WHERE p.status IN ('PENDING'::"PaymentStatus", 'FAILED'::"PaymentStatus")
  AND EXISTS (
    SELECT 1 FROM "Service" AS s
    WHERE s.id = p."serviceId" AND s.status = 'AWAITING_PAYMENT'::"ServiceStatus"
  );
