-- DCC-14: aceptación de términos y marca de cuenta anonimizada.
ALTER TABLE "User"
  ADD COLUMN "termsVersion" TEXT,
  ADD COLUMN "termsAcceptedAt" TIMESTAMP(3),
  ADD COLUMN "deletedAt" TIMESTAMP(3);
