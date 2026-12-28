ALTER TABLE "OperatorProfile"
  ADD COLUMN "vehicleTypes" "VehicleType"[] NOT NULL
  DEFAULT ARRAY['MOTORCYCLE', 'CAR', 'PICKUP_SUV', 'VAN', 'TRUCK_BUS']::"VehicleType"[];
