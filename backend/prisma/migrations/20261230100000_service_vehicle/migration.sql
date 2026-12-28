-- CreateEnum
CREATE TYPE "VehicleType" AS ENUM ('MOTORCYCLE', 'CAR', 'PICKUP_SUV', 'VAN', 'TRUCK_BUS');

-- AlterTable
ALTER TABLE "Service" ADD COLUMN "vehicleType" "VehicleType",
ADD COLUMN "vehicleDescription" TEXT;
