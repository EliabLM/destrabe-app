```sql
select u."phoneNumber", o."truckType", o."vehicleTypes" from "OperatorProfile" o join "User" u on u.id = o."userId" order by u."phoneNumber";
```

```
  phoneNumber  |   truckType    | vehicleTypes 
---------------+----------------+--------------
 +573000000002 | plataforma     | {TRUCK_BUS}
 +573000000003 | Grúa de gancho | {MOTORCYCLE}
(2 rows)

```
