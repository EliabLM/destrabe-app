-- CreateEnum
CREATE TYPE "DistanceKind" AS ENUM ('ROAD', 'STRAIGHT_LINE');

-- AlterTable
ALTER TABLE "Service" ADD COLUMN     "distanceKind" "DistanceKind",
ADD COLUMN     "distanceMeters" INTEGER;
