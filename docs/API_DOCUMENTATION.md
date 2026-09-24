# MechaLabs API Documentation

Base URL: `http://localhost:3001/api/v1`

## Authentication

Most endpoints require authentication via JWT bearer token.

### Get Access Token

```http
POST /login
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "Password123!"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": "user-id",
      "email": "user@example.com",
      "role": {
        "name": "USER"
      }
    }
  }
}
```

### Using the Token

Include in Authorization header:
```http
Authorization: Bearer <accessToken>
```

## Devices

### Create Device

```http
POST /devices
Authorization: Bearer <token>
Content-Type: application/json

{
  "deviceId": "ESP32-LIVING-ROOM-001",
  "name": "Living Room Sensor",
  "description": "Temperature and humidity sensor"
}
```

**Response (201):**
```json
{
  "success": true,
  "data": {
    "device": {
      "id": "device-uuid",
      "deviceId": "ESP32-LIVING-ROOM-001",
      "name": "Living Room Sensor",
      "description": "Temperature and humidity sensor",
      "status": "OFFLINE",
      "lastSeenAt": null,
      "createdAt": "2024-01-15T10:00:00Z",
      "ownerId": "user-id"
    },
    "credentials": {
      "deviceId": "ESP32-LIVING-ROOM-001",
      "deviceSecret": "sec_749d11c961316bc57991e3101c01718c"
    }
  }
}
```
> **Note:** The backend automatically registers these credentials in the Mosquitto broker password file. Store `deviceSecret` safely, as it will not be shown again.

### List Devices

```http
GET /devices
Authorization: Bearer <token>
```

**Query Parameters:**
- `skip` (optional): Number of records to skip
- `take` (optional): Number of records to return

**Response (200):**
```json
{
  "success": true,
  "data": {
    "devices": [...],
    "total": 10
  }
}
```

### Get Device

```http
GET /devices/{id}
Authorization: Bearer <token>
```

**Response (200):**
```json
{
  "success": true,
  "data": {
    "id": "device-id",
    "deviceId": "ESP32-LIVING-ROOM-001",
    "name": "Living Room Sensor",
    "status": "ONLINE",
    "lastSeenAt": "2024-01-15T10:30:00Z"
  }
}
```

### Update Device

```http
PATCH /devices/{id}
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Updated Name",
  "description": "Updated description"
}
```

**Response (200):**
```json
{
  "success": true,
  "data": {
    "id": "device-id",
    "deviceId": "ESP32-LIVING-ROOM-001",
    "name": "Updated Name",
    "description": "Updated description"
  }
}
```

### Delete Device

```http
DELETE /devices/{id}
Authorization: Bearer <token>
```

**Response (200):**
```json
{
  "success": true,
  "message": "Device deleted successfully"
}
```

### Regenerate Device Secret

Rotate device MQTT password with user password verification:

```http
POST /devices/{id}/regenerate-secret
Authorization: Bearer <token>
Content-Type: application/json

{
  "accountPassword": "MyAccountPassword123!"
}
```

**Response (200):**
```json
{
  "success": true,
  "data": {
    "deviceId": "ESP32-LIVING-ROOM-001",
    "deviceSecret": "sec_7a8f9b2c3d4e5f6a7b8c9d0e1f2a3b4c"
  }
}
```

## Datastreams

### Create Datastream

```http
POST /devices/{deviceId}/datastreams
Authorization: Bearer <token>
Content-Type: application/json

{
  "key": "temperature",
  "name": "Temperature Sensor",
  "unit": "°C",
  "category": "environmental",
  "direction": "READ"
}
```

**Valid Directions:**
- `READ` - Sensor data (device → backend)
- `WRITE` - Actuator control (backend → device)
- `READ_WRITE` - Both directions

**Response (201):**
```json
{
  "success": true,
  "data": {
    "id": "datastream-id",
    "key": "temperature",
    "name": "Temperature Sensor",
    "unit": "°C",
    "category": "environmental",
    "direction": "READ"
  }
}
```

### List Datastreams

```http
GET /devices/{deviceId}/datastreams
Authorization: Bearer <token>
```

**Response (200):**
```json
{
  "success": true,
  "data": [
    {
      "id": "datastream-id",
      "key": "temperature",
      "name": "Temperature Sensor",
      "unit": "°C",
      "category": "environmental",
      "direction": "READ"
    }
  ]
}
```

### Update Datastream

```http
PATCH /devices/{deviceId}/datastreams/{key}
Authorization: Bearer <token>
Content-Type: application/json

{
  "name": "Updated Name",
  "unit": "°F"
}
```

**Response (200):**
```json
{
  "success": true,
  "data": {
    "id": "datastream-id",
    "key": "temperature",
    "name": "Updated Name",
    "unit": "°F"
  }
}
```

### Delete Datastream

```http
DELETE /devices/{deviceId}/datastreams/{key}
Authorization: Bearer <token>
```

**Response (200):**
```json
{
  "success": true,
  "message": "Datastream deleted successfully"
}
```

## Telemetry

### Query Historical Telemetry

```http
GET /devices/{deviceId}/telemetry
Authorization: Bearer <token>
```

**Query Parameters:**
- `datastream` (optional): Filter by datastream key
- `from` (optional): Start time (ISO 8601)
- `to` (optional): End time (ISO 8601)
- `limit` (optional): Maximum number of records (default: 100)

**Example:**
```http
GET /devices/ESP32-LIVING-ROOM-001/telemetry?datastream=temperature&limit=10
```

**Response (200):**
```json
{
  "success": true,
  "data": {
    "deviceId": "ESP32-LIVING-ROOM-001",
    "count": 2,
    "points": [
      {
        "time": "2024-01-15T10:30:00Z",
        "datastream": "temperature",
        "value": 25.5
      },
      {
        "time": "2024-01-15T10:29:55Z",
        "datastream": "temperature",
        "value": 25.3
      }
    ]
  }
}
```

## Commands

### Send Command

```http
POST /devices/{deviceId}/commands
Authorization: Bearer <token>
Content-Type: application/json

{
  "datastream": "relay_switch",
  "value": true
}
```

**Response (201):**
```json
{
  "success": true,
  "data": {
    "id": "command-id",
    "status": "SENT",
    "datastreamId": "datastream-id",
    "value": "true",
    "createdAt": "2024-01-15T10:30:00Z"
  }
}
```

**Command Status Flow:**
1. `PENDING` - Created in database
2. `SENT` - Published to MQTT
3. `SUCCESS` - Device acknowledged successful execution
4. `FAILED` - Device acknowledged failure
5. `TIMEOUT` - No response within timeout period

### List Commands

```http
GET /devices/{deviceId}/commands
Authorization: Bearer <token>
```

**Query Parameters:**
- `skip` (optional): Number of records to skip
- `take` (optional): Number of records to return
- `status` (optional): Filter by status

**Response (200):**
```json
{
  "success": true,
  "data": {
    "commands": [...],
    "total": 5
  }
}
```

### Get Command Status

```http
GET /devices/{deviceId}/commands/{commandId}
Authorization: Bearer <token>
```

**Response (200):**
```json
{
  "success": true,
  "data": {
    "id": "command-id",
    "status": "SUCCESS",
    "value": "true",
    "createdAt": "2024-01-15T10:30:00Z",
    "updatedAt": "2024-01-15T10:30:01Z"
  }
}
```

## Error Responses

All endpoints may return error responses:

### 400 Bad Request
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid input data",
    "details": {
      "email": "Invalid email format"
    }
  }
}
```

### 401 Unauthorized
```json
{
  "success": false,
  "error": {
    "code": "UNAUTHORIZED",
    "message": "Invalid or expired token"
  }
}
```

### 403 Forbidden
```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Insufficient permissions"
  }
}
```

### 404 Not Found
```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Resource not found"
  }
}
```

### 409 Conflict
```json
{
  "success": false,
  "error": {
    "code": "CONFLICT",
    "message": "Resource already exists"
  }
}
```

### 500 Internal Server Error
```json
{
  "success": false,
  "error": {
    "code": "INTERNAL_ERROR",
    "message": "An unexpected error occurred"
  }
}
```

## Admin API

All admin endpoints require Bearer token with **ADMIN** role.

### Platform Statistics
```http
GET /admin/stats
Authorization: Bearer <token>
```
Returns total users, active users, total devices, and online devices count.

### User Management

```http
# List users with device counts
GET /admin/users?skip=0&take=50
Authorization: Bearer <token>

# Create user with designated role
POST /admin/users
Authorization: Bearer <token>
Content-Type: application/json

{
  "email": "technician@mechalabs.io",
  "password": "Password123!",
  "firstName": "John",
  "lastName": "Doe",
  "roleId": "role-uuid"
}

# Inspect devices of a specific user
GET /admin/users/{id}/devices
Authorization: Bearer <token>

# Update role of a user
PATCH /admin/users/{id}/role
Authorization: Bearer <token>
Content-Type: application/json

{ "roleId": "role-uuid" }

# Toggle active status
PATCH /admin/users/{id}/toggle
Authorization: Bearer <token>

# Permanently delete user (cascades to devices)
DELETE /admin/users/{id}
Authorization: Bearer <token>
```

### Global Devices Registry
```http
# List all devices across the entire platform
GET /admin/devices?skip=0&take=100
Authorization: Bearer <token>
```
Returns all registered devices with their owner profile.

### Role Directory
```http
# List all roles, permissions, and member counts
GET /admin/roles
Authorization: Bearer <token>
```

## Rate Limiting

API endpoints are rate-limited to prevent abuse:

- **Window:** 60 seconds
- **Max Requests:** 100 per window per IP

Rate limit headers are included in responses:
```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1642246800
```

## WebSocket Events

Connect to `ws://localhost:3000/ws?token=<accessToken>`

### Event Types

#### telemetry.updated
```json
{
  "type": "telemetry.updated",
  "deviceId": "ESP32-LIVING-ROOM-001",
  "data": {
    "timestamp": "2024-01-15T10:30:00Z",
    "data": {
      "temperature": 25.5,
      "humidity": 65
    }
  }
}
```

#### device.status
```json
{
  "type": "device.status",
  "deviceId": "ESP32-LIVING-ROOM-001",
  "data": {
    "status": "ONLINE"
  }
}
```

#### command.updated
```json
{
  "type": "command.updated",
  "deviceId": "ESP32-LIVING-ROOM-001",
  "data": {
    "commandId": "command-id",
    "status": "SUCCESS",
    "datastream": "relay_switch",
    "value": true
  }
}
```

### Subscribing to Device Events

```javascript
const ws = new WebSocket('ws://localhost:3000/ws?token=YOUR_TOKEN');

ws.onopen = () => {
  ws.send(JSON.stringify({
    type: 'subscribe',
    deviceId: 'ESP32-LIVING-ROOM-001'
  }));
};

ws.onmessage = (event) => {
  const data = JSON.parse(event.data);
  console.log('Event:', data.type, data.data);
};
```