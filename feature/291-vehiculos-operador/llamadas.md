### (op) GET /api/me

```json
HTTP 200
{
  "user": {
    "id": "cmy6pb4bb0002icwgax2fg6sr",
    "name": "Operador de prueba",
    "email": null,
    "emailVerified": false,
    "image": null,
    "phoneNumber": "+573000000002",
    "phoneNumberVerified": true,
    "role": "OPERATOR",
    "termsVersion": "2026-12-26",
    "termsAcceptedAt": "2026-12-28T03:13:36.822Z",
    "deletedAt": null,
    "createdAt": "2026-12-28T03:11:55.799Z",
    "updatedAt": "2026-12-28T03:13:36.822Z"
  },
  "operatorProfile": {
    "id": "cmy6pb4d00003icwgun8tdrws",
    "truckType": "plataforma",
    "licensePlate": "ABC123",
    "vehicleTypes": [
      "MOTORCYCLE",
      "CAR",
      "PICKUP_SUV",
      "VAN",
      "TRUCK_BUS"
    ],
    "photoUrl": null,
    "available": true,
    "rating": 0,
    "ratingCount": 0,
    "lastLatitude": 4.65,
    "lastLongitude": -74.1
  }
}
```

### (op) PATCH /api/operator/profile
Cuerpo: `{"vehicleTypes":[]}`

```json
HTTP 400
{
  "error": "Validation failed",
  "code": "VALIDATION_ERROR",
  "issues": [
    {
      "origin": "array",
      "code": "too_small",
      "minimum": 1,
      "inclusive": true,
      "path": [
        "vehicleTypes"
      ],
      "message": "vehicleTypes needs at least one type"
    }
  ]
}
```

### (op) PATCH /api/operator/profile
Cuerpo: `{"vehicleTypes":["CAR","PICKUP_SUV"]}`

```json
HTTP 200
{
  "id": "cmy6pb4d00003icwgun8tdrws",
  "truckType": "plataforma",
  "licensePlate": "ABC123",
  "vehicleTypes": [
    "CAR",
    "PICKUP_SUV"
  ],
  "photoUrl": null,
  "available": true,
  "rating": 0,
  "ratingCount": 0,
  "lastLatitude": 4.65,
  "lastLongitude": -74.1
}
```

### (cl) POST /services
Cuerpo: `{"type":"BREAKDOWN","originLat":4.6501,"originLng":-74.0998,"destLat":4.66,"destLng":-74.06,"vehicleType":"CAR","vehicleDescription":"Chevrolet Spark"}`

```json
HTTP 201
{
  "id": "cmy6pdbkz0000rkwgenfajlyn",
  "status": "PENDING",
  "expiresAt": "2026-12-28T03:28:38.523Z",
  "type": "BREAKDOWN",
  "originLat": 4.6501,
  "originLng": -74.0998,
  "vehicleType": "CAR",
  "vehicleDescription": "Chevrolet Spark"
}
```

### (cl) POST /services
Cuerpo: `{"type":"BREAKDOWN","originLat":4.6501,"originLng":-74.0998,"destLat":4.66,"destLng":-74.06,"vehicleType":"TRUCK_BUS","vehicleDescription":"Chevrolet NPR"}`

```json
HTTP 201
{
  "id": "cmy6pdc5x0001rkwgaiqdodqd",
  "status": "PENDING",
  "expiresAt": "2026-12-28T03:28:39.258Z",
  "type": "BREAKDOWN",
  "originLat": 4.6501,
  "originLng": -74.0998,
  "vehicleType": "TRUCK_BUS",
  "vehicleDescription": "Chevrolet NPR"
}
```

### (op) GET /services/nearby?lat=4.65&lng=-74.1&radiusKm=5

```json
HTTP 200
[
  {
    "id": "cmy6pdbkz0000rkwgenfajlyn",
    "type": "BREAKDOWN",
    "status": "PENDING",
    "description": null,
    "vehicleType": "CAR",
    "vehicleDescription": "Chevrolet Spark",
    "originLat": 4.65,
    "originLng": -74.1,
    "destLat": 4.66,
    "destLng": -74.06,
    "expiresAt": "2026-12-28T03:28:38.523Z",
    "createdAt": "2026-12-28T03:13:38.531Z",
    "updatedAt": "2026-12-28T03:13:38.531Z",
    "photos": [],
    "quoteCount": 0
  },
  {
    "id": "cmy6pb4f80004icwgummdhd86",
    "type": "BREAKDOWN",
    "status": "PENDING",
    "description": "Solicitud de prueba",
    "vehicleType": null,
    "vehicleDescription": null,
    "originLat": 4.65,
    "originLng": -74.1,
    "destLat": null,
    "destLng": null,
    "expiresAt": "2026-12-29T03:11:55.928Z",
    "createdAt": "2026-12-28T03:11:55.940Z",
    "updatedAt": "2026-12-28T03:11:55.940Z",
    "photos": [],
    "quoteCount": 0
  }
]
```

### (op) GET /services/cmy6pdc5x0001rkwgaiqdodqd

```json
HTTP 404
{
  "error": "Not Found",
  "code": "NOT_FOUND"
}
```

### (op) POST /services/cmy6pdc5x0001rkwgaiqdodqd/quotes
Cuerpo: `{"amount":90000,"estimatedMinutes":25}`

```json
HTTP 409
{
  "error": "Operator does not carry this vehicle type",
  "code": "VEHICLE_TYPE_NOT_CARRIED"
}
```

### (op) POST /services/cmy6pdbkz0000rkwgenfajlyn/quotes
Cuerpo: `{"amount":90000,"estimatedMinutes":25}`

```json
HTTP 201
{
  "id": "cmy6pdddd0002rkwgz0b90sya",
  "amount": 90000,
  "estimatedMinutes": 25,
  "note": null
}
```

### (op) PATCH /api/operator/profile
Cuerpo: `{"vehicleTypes":["TRUCK_BUS"]}`

```json
HTTP 200
{
  "id": "cmy6pb4d00003icwgun8tdrws",
  "truckType": "plataforma",
  "licensePlate": "ABC123",
  "vehicleTypes": [
    "TRUCK_BUS"
  ],
  "photoUrl": null,
  "available": true,
  "rating": 0,
  "ratingCount": 0,
  "lastLatitude": 4.65,
  "lastLongitude": -74.1
}
```

### (op) GET /services/cmy6pdbkz0000rkwgenfajlyn

```json
HTTP 200
{
  "id": "cmy6pdbkz0000rkwgenfajlyn",
  "type": "BREAKDOWN",
  "status": "QUOTED",
  "description": null,
  "vehicleType": "CAR",
  "vehicleDescription": "Chevrolet Spark",
  "originLat": 4.65,
  "originLng": -74.1,
  "destLat": 4.66,
  "destLng": -74.06,
  "expiresAt": "2026-12-28T03:28:38.523Z",
  "createdAt": "2026-12-28T03:13:38.531Z",
  "updatedAt": "2026-12-28T03:13:40.869Z",
  "photos": []
}
```

### (cl) GET /services/cmy6pdbkz0000rkwgenfajlyn/quotes

```json
HTTP 200
[
  {
    "id": "cmy6pdddd0002rkwgz0b90sya",
    "serviceId": "cmy6pdbkz0000rkwgenfajlyn",
    "operatorProfileId": "cmy6pb4d00003icwgun8tdrws",
    "amount": 90000,
    "estimatedMinutes": 25,
    "note": null,
    "createdAt": "2026-12-28T03:13:40.849Z",
    "operator": {
      "truckType": "plataforma",
      "rating": 0
    },
    "commission": 9000,
    "operatorAmount": 81000
  }
]
```

### (op3) POST /api/operator/profile
Cuerpo: `{"truckType":"Grúa de gancho","licensePlate":"XYZ987"}`

```json
HTTP 400
{
  "error": "Validation failed",
  "code": "VALIDATION_ERROR",
  "issues": [
    {
      "expected": "array",
      "code": "invalid_type",
      "path": [
        "vehicleTypes"
      ],
      "message": "Invalid input: expected array, received undefined"
    }
  ]
}
```

### (op3) POST /api/operator/profile
Cuerpo: `{"truckType":"Grúa de gancho","licensePlate":"XYZ987","vehicleTypes":["MOTORCYCLE"]}`

```json
HTTP 201
{
  "id": "cmy6pdf6m0003rkwg7s72q95a",
  "truckType": "Grúa de gancho",
  "licensePlate": "XYZ987",
  "vehicleTypes": [
    "MOTORCYCLE"
  ],
  "photoUrl": null,
  "available": false,
  "rating": 0,
  "ratingCount": 0,
  "lastLatitude": null,
  "lastLongitude": null
}
```

