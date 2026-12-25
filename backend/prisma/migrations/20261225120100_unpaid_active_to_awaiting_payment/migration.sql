UPDATE "Service" AS s
SET status = 'AWAITING_PAYMENT'::"ServiceStatus", "updatedAt" = NOW()
WHERE s.status = 'ACTIVE'::"ServiceStatus"
  AND NOT EXISTS (
    SELECT 1 FROM "Payment" AS p
    WHERE p."serviceId" = s.id AND p.status = 'CONFIRMED'::"PaymentStatus"
  );
