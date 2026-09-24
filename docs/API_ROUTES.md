# MechaLabs Backend API Routes Documentation

Complete API documentation for MechaLabs Backend system. This document includes all available endpoints, methods, request/response formats, and permissions.

**Base URL:** `http://localhost:3001/api/v1`

**Authentication:** Most endpoints require Bearer token in Authorization header:
```
Authorization: Bearer <access_token>
```

---

## 📋 Table of Contents

1. [Health Check](#health-check)
2. [Authentication](#authentication)
3. [Devices](#devices)
4. [Datastreams](#datastreams)
5. [Telemetry](#telemetry)
6. [Commands](#commands)
7. [Admin](#admin)

---

## 🔍 Health Check

### GET /api/v1/health
Health check endpoint for monitoring and Docker healthchecks.

**Authentication:** Not required  
**Permission:** Not required

**Request:**
```http
GET /api/v1/health
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "status": "ok",
    "timestamp": "2026-09-17T12:00:00.000Z",
    "uptime": 123.456
  }
}
```

**Function:** System health monitoring and status check

---

## 🔐 Authentication

### POST /api/v1/auth/register
Register a new user account.

**Authentication:** Not required  
**Permission:** Not required  
**Rate Limit:** Yes

**Request:**
```http
POST /api/v1/auth/register
Content-Type: application/json
```

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "Password123!",
  "firstName": "John",
  "lastName": "Doe"
}
```

**Request Body Validation:**
- `email`: Valid email address (required)
- `password`: Min 8 characters (required)
- `firstName`: Min 1 character, max 100 (optional)
- `lastName`: Max 100 characters (optional)

**Response (201 Created):**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "uuid",
      "email": "user@example.com",
      "firstName": "John",
      "lastName": "Doe",
      "role": "USER"
    },
    "accessToken": "jwt_token_string",
    "refreshToken": "jwt_token_string"
  }
}
```

**Function:** User registration with automatic role assignment (default: USER)

---

### POST /api/v1/auth/login
Login with email and password.

**Authentication:** Not required  
**Permission:** Not required  
**Rate Limit:** Yes

**Request:**
```http
POST /api/v1/auth/login
Content-Type: application/json
```

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "Password123!"
}
```

**Request Body Validation:**
- `email`: Valid email address (required)
- `password`: Min 1 character (required)

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "uuid",
      "email": "user@example.com",
      "firstName": "John",
      "lastName": "Doe",
      "role": "USER"
    },
    "accessToken": "jwt_token_string",
    "refreshToken": "jwt_token_string"
  }
}
```

**Function:** User authentication with JWT token generation

---

### POST /api/v1/auth/refresh
Refresh access token using refresh token.

**Authentication:** Not required  
**Permission:** Not required

**Request:**
```http
POST /api/v1/auth/refresh
Content-Type: application/json
```

**Request Body:**
```json
{
  "refreshToken": "refresh_token_string"
}
```

**Request Body Validation:**
- `refreshToken`: Min 1 character (required)

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "accessToken": "new_jwt_token_string",
    "refreshToken": "new_refresh_token_string"
  }
}
```

**Function:** Access token refresh without re-authentication

---

### POST /api/v1/auth/logout
Logout current user session.

**Authentication:** Not required (client-side token invalidation)  
**Permission:** Not required

**Request:**
```http
POST /api/v1/auth/logout
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Logged out successfully"
}
```

**Function:** User logout (client should invalidate stored tokens)

---

### GET /api/v1/auth/me
Get current user profile and permissions.

**Authentication:** Required  
**Permission:** Required (any authenticated user)

**Request:**
```http
GET /api/v1/auth/me
Authorization: Bearer <access_token>
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "email": "user@example.com",
    "firstName": "John",
    "lastName": "Doe",
    "role": "USER",
    "permissions": [
      "USER_READ",
      "DEVICE_READ",
      "DEVICE_CREATE",
      "DEVICE_UPDATE",
      "DEVICE_CONTROL",
      "DATASTREAM_READ",
      "DATASTREAM_MANAGE",
      "TELEMETRY_READ",
      "COMMAND_READ",
      "COMMAND_CREATE"
    ],
    "createdAt": "2026-09-17T12:00:00.000Z"
  }
}
```

**Function:** Get current user information and permissions

---

## 📱 Devices

### POST /api/v1/devices
Create a new device.

**Authentication:** Required  
**Permission:** `DEVICE_CREATE`

**Request:**
```http
POST /api/v1/devices
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Request Body:**
```json
{
  "deviceId": "ESP32-DEVICE-001",
  "name": "ESP32 Sensor Node",
  "description": "Temperature and humidity sensor",
  "firmwareVersion": "1.0.0"
}
```

**Request Body Validation:**
- `deviceId`: 3-64 characters, alphanumeric with hyphens/underscores (optional, auto-generated if not provided)
- `name`: Min 2 characters, max 100 (required)
- `description`: Max 255 characters (optional)
- `firmwareVersion`: Max 50 characters (optional)

**Response (201 Created):**
```json
{
  "success": true,
  "data": {
    "device": {
      "id": "uuid",
      "deviceId": "ESP32-DEVICE-001",
      "name": "ESP32 Sensor Node",
      "description": "Temperature and humidity sensor",
      "ownerId": "user_uuid",
      "status": "UNKNOWN",
      "firmwareVersion": "1.0.0",
      "lastSeenAt": null,
      "createdAt": "2026-09-17T12:00:00.000Z",
      "updatedAt": "2026-09-17T12:00:00.000Z"
    },
    "credentials": {
      "deviceId": "ESP32-DEVICE-001",
      "deviceSecret": "generated_secret_here"
    }
  }
}
```

**Function:** Create new IoT device with MQTT credentials

---

### GET /api/v1/devices
Get all devices (with pagination).

**Authentication:** Required  
**Permission:** `DEVICE_READ`

**Request:**
```http
GET /api/v1/devices?skip=0&take=10
Authorization: Bearer <access_token>
```

**Query Parameters:**
- `skip`: Number of records to skip (optional, default: 0)
- `take`: Number of records to return (optional, default: all)

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "devices": [
      {
        "id": "uuid",
        "deviceId": "ESP32-DEVICE-001",
        "name": "ESP32 Sensor Node",
        "description": "Temperature and humidity sensor",
        "ownerId": "user_uuid",
        "status": "ONLINE",
        "firmwareVersion": "1.0.0",
        "lastSeenAt": "2026-09-17T12:00:00.000Z",
        "createdAt": "2026-09-17T12:00:00.000Z",
        "updatedAt": "2026-09-17T12:00:00.000Z"
      }
    ],
    "total": 1
  }
}
```

**Function:** List all devices with pagination (users see only their devices, admins see all)

---

### GET /api/v1/devices/:id
Get device by ID or deviceId.

**Authentication:** Required  
**Permission:** `DEVICE_READ`

**Request:**
```http
GET /api/v1/devices/ESP32-DEVICE-001
Authorization: Bearer <access_token>
```

**Path Parameters:**
- `id`: Device UUID or deviceId (human-readable ID)

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "deviceId": "ESP32-DEVICE-001",
    "name": "ESP32 Sensor Node",
    "description": "Temperature and humidity sensor",
    "ownerId": "user_uuid",
    "status": "ONLINE",
    "firmwareVersion": "1.0.0",
    "lastSeenAt": "2026-09-17T12:00:00.000Z",
    "createdAt": "2026-09-17T12:00:00.000Z",
    "updatedAt": "2026-09-17T12:00:00.000Z"
  }
}
```

**Function:** Get specific device details by ID or deviceId

---

### PATCH /api/v1/devices/:id
Update device information.

**Authentication:** Required  
**Permission:** `DEVICE_UPDATE`

**Request:**
```http
PATCH /api/v1/devices/ESP32-DEVICE-001
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Request Body:**
```json
{
  "name": "Updated Device Name",
  "description": "Updated description",
  "firmwareVersion": "1.1.0"
}
```

**Request Body Validation:**
- `name`: Min 2 characters, max 100 (optional)
- `description`: Max 255 characters (optional)
- `firmwareVersion`: Max 50 characters (optional)

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "deviceId": "ESP32-DEVICE-001",
    "name": "Updated Device Name",
    "description": "Updated description",
    "ownerId": "user_uuid",
    "status": "ONLINE",
    "firmwareVersion": "1.1.0",
    "lastSeenAt": "2026-09-17T12:00:00.000Z",
    "createdAt": "2026-09-17T12:00:00.000Z",
    "updatedAt": "2026-09-17T12:05:00.000Z"
  }
}
```

**Function:** Update device metadata (name, description, firmware version)

---

### DELETE /api/v1/devices/:id
Delete a device.

**Authentication:** Required  
**Permission:** `DEVICE_DELETE`

**Request:**
```http
DELETE /api/v1/devices/ESP32-DEVICE-001
Authorization: Bearer <access_token>
```

**Path Parameters:**
- `id`: Device UUID or deviceId

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Device deleted successfully"
}
```

**Function:** Delete device and all associated data (datastreams, commands, etc.)

---

### POST /api/v1/devices/:id/regenerate-secret
Rotate and regenerate the MQTT device secret. Requires account password verification.

**Authentication:** Required  
**Permission:** `DEVICE_UPDATE` or `ADMIN` role

**Request:**
```http
POST /api/v1/devices/ESP32-DEVICE-001/regenerate-secret
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Request Body:**
```json
{
  "accountPassword": "Password123!"
}
```

**Request Body Validation:**
- `accountPassword`: User's account password (required for security re-verification)

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "deviceId": "ESP32-DEVICE-001",
    "deviceSecret": "sec_7a8f9b2c3d4e5f6a7b8c9d0e1f2a3b4c"
  }
}
```

**Function:** Verifies the user's password, invalidates the previous MQTT credential hash, stores a new hash, and returns the plaintext secret once.

---

## 📊 Datastreams

### GET /api/v1/devices/:deviceId/datastreams
Get all datastreams for a device.

**Authentication:** Required  
**Permission:** `DATASTREAM_READ`

**Request:**
```http
GET /api/v1/devices/ESP32-DEVICE-001/datastreams
Authorization: Bearer <access_token>
```

**Path Parameters:**
- `deviceId`: Device UUID or deviceId

**Response (200 OK):**
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "deviceId": "device_uuid",
      "key": "temperature",
      "name": "Temperature",
      "dataType": "DOUBLE",
      "unit": "°C",
      "category": "SENSOR",
      "direction": "READ",
      "minValue": -40.0,
      "maxValue": 80.0,
      "isActive": true,
      "createdAt": "2026-09-17T12:00:00.000Z",
      "updatedAt": "2026-09-17T12:00:00.000Z"
    }
  ]
}
```

**Function:** List all datastreams (sensors/actuators) for a specific device

---

### POST /api/v1/devices/:deviceId/datastreams
Create a new datastream for a device.

**Authentication:** Required  
**Permission:** `DATASTREAM_MANAGE`

**Request:**
```http
POST /api/v1/devices/ESP32-DEVICE-001/datastreams
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Request Body:**
```json
{
  "key": "temperature",
  "name": "Temperature",
  "dataType": "DOUBLE",
  "unit": "°C",
  "category": "SENSOR",
  "direction": "READ",
  "minValue": -40.0,
  "maxValue": 80.0
}
```

**Request Body Validation:**
- `key`: 1-64 characters, alphanumeric with underscores (required)
- `name`: Min 1 character, max 100 (required)
- `dataType`: Enum: `INTEGER`, `DOUBLE`, `BOOLEAN`, `STRING` (required)
- `unit`: Max 32 characters (optional)
- `category`: Enum: `SENSOR`, `ACTUATOR`, `STATUS`, `CUSTOM` (default: SENSOR)
- `direction`: Enum: `READ`, `WRITE`, `READ_WRITE` (default: READ)
- `minValue`: Number (optional)
- `maxValue`: Number (optional)

**Response (201 Created):**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "deviceId": "device_uuid",
    "key": "temperature",
    "name": "Temperature",
    "dataType": "DOUBLE",
    "unit": "°C",
    "category": "SENSOR",
    "direction": "READ",
    "minValue": -40.0,
    "maxValue": 80.0,
    "isActive": true,
    "createdAt": "2026-09-17T12:00:00.000Z",
    "updatedAt": "2026-09-17T12:00:00.000Z"
  }
}
```

**Function:** Create new datastream (sensor/actuator definition) for a device

---

### GET /api/v1/devices/:deviceId/datastreams/:key
Get specific datastream by key.

**Authentication:** Required  
**Permission:** `DATASTREAM_READ`

**Request:**
```http
GET /api/v1/devices/ESP32-DEVICE-001/datastreams/temperature
Authorization: Bearer <access_token>
```

**Path Parameters:**
- `deviceId`: Device UUID or deviceId
- `key`: Datastream key

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "deviceId": "device_uuid",
    "key": "temperature",
    "name": "Temperature",
    "dataType": "DOUBLE",
    "unit": "°C",
    "category": "SENSOR",
    "direction": "READ",
    "minValue": -40.0,
    "maxValue": 80.0,
    "isActive": true,
    "createdAt": "2026-09-17T12:00:00.000Z",
    "updatedAt": "2026-09-17T12:00:00.000Z"
  }
}
```

**Function:** Get specific datastream details

---

### PATCH /api/v1/devices/:deviceId/datastreams/:key
Update datastream configuration.

**Authentication:** Required  
**Permission:** `DATASTREAM_MANAGE`

**Request:**
```http
PATCH /api/v1/devices/ESP32-DEVICE-001/datastreams/temperature
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Request Body:**
```json
{
  "name": "Temperature Sensor",
  "unit": "°C",
  "minValue": -50.0,
  "maxValue": 100.0,
  "isActive": true
}
```

**Request Body Validation:**
- `name`: Min 1 character, max 100 (optional)
- `unit`: Max 32 characters (optional)
- `category`: Enum: `SENSOR`, `ACTUATOR`, `STATUS`, `CUSTOM` (optional)
- `direction`: Enum: `READ`, `WRITE`, `READ_WRITE` (optional)
- `minValue`: Number (optional)
- `maxValue`: Number (optional)
- `isActive`: Boolean (optional)

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "deviceId": "device_uuid",
    "key": "temperature",
    "name": "Temperature Sensor",
    "dataType": "DOUBLE",
    "unit": "°C",
    "category": "SENSOR",
    "direction": "READ",
    "minValue": -50.0,
    "maxValue": 100.0,
    "isActive": true,
    "createdAt": "2026-09-17T12:00:00.000Z",
    "updatedAt": "2026-09-17T12:05:00.000Z"
  }
}
```

**Function:** Update datastream configuration

---

### DELETE /api/v1/devices/:deviceId/datastreams/:key
Delete a datastream.

**Authentication:** Required  
**Permission:** `DATASTREAM_MANAGE`

**Request:**
```http
DELETE /api/v1/devices/ESP32-DEVICE-001/datastreams/temperature
Authorization: Bearer <access_token>
```

**Path Parameters:**
- `deviceId`: Device UUID or deviceId
- `key`: Datastream key

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Datastream deleted successfully"
}
```

**Function:** Delete datastream and associated data

---

## 📈 Telemetry

### GET /api/v1/devices/:deviceId/telemetry
Get historical telemetry data from InfluxDB.

**Authentication:** Required  
**Permission:** `TELEMETRY_READ`

**Request:**
```http
GET /api/v1/devices/ESP32-DEVICE-001/telemetry?datastream=temperature&limit=10&from=2026-09-17T00:00:00Z&to=2026-09-17T23:59:59Z
Authorization: Bearer <access_token>
```

**Path Parameters:**
- `deviceId`: Device UUID or deviceId

**Query Parameters:**
- `datastream`: Filter by specific datastream key (optional)
- `limit`: Maximum number of records to return (optional)
- `from`: Start time in ISO format (optional)
- `to`: End time in ISO format (optional)

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "deviceId": "ESP32-DEVICE-001",
    "count": 2,
    "points": [
      {
        "time": "2026-09-17T12:00:00.000Z",
        "datastream": "temperature",
        "value": 25.5
      },
      {
        "time": "2026-09-17T12:01:00.000Z",
        "datastream": "temperature",
        "value": 26.0
      }
    ]
  }
}
```

**Function:** Query historical sensor data from InfluxDB with time range filtering

---

## 🎮 Commands

### POST /api/v1/devices/:deviceId/commands
Send a command to a device.

**Authentication:** Required  
**Permission:** `COMMAND_CREATE`

**Request:**
```http
POST /api/v1/devices/ESP32-DEVICE-001/commands
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Request Body:**
```json
{
  "datastream": "relay_1",
  "value": true
}
```

**Request Body Validation:**
- `datastream`: Datastream key (required)
- `value`: String, number, or boolean (required)

**Response (201 Created):**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "deviceId": "ESP32-DEVICE-001",
    "datastreamId": "datastream_uuid",
    "value": "true",
    "status": "PENDING",
    "sentAt": null,
    "ackedAt": null,
    "createdAt": "2026-09-17T12:00:00.000Z",
    "updatedAt": "2026-09-17T12:00:00.000Z"
  }
}
```

**Function:** Send command to device via MQTT and track execution status

---

### GET /api/v1/devices/:deviceId/commands
Get all commands for a device.

**Authentication:** Required  
**Permission:** `COMMAND_READ`

**Request:**
```http
GET /api/v1/devices/ESP32-DEVICE-001/commands?skip=0&take=10&status=PENDING
Authorization: Bearer <access_token>
```

**Path Parameters:**
- `deviceId`: Device UUID or deviceId

**Query Parameters:**
- `skip`: Number of records to skip (optional)
- `take`: Number of records to return (optional)
- `status`: Filter by command status: `PENDING`, `SENT`, `SUCCESS`, `FAILED`, `TIMEOUT` (optional)

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "commands": [
      {
        "id": "uuid",
        "deviceId": "ESP32-DEVICE-001",
        "datastreamId": "datastream_uuid",
        "value": "true",
        "status": "SUCCESS",
        "sentAt": "2026-09-17T12:00:01.000Z",
        "ackedAt": "2026-09-17T12:00:02.000Z",
        "createdAt": "2026-09-17T12:00:00.000Z",
        "updatedAt": "2026-09-17T12:00:02.000Z"
      }
    ],
    "total": 1
  }
}
```

**Function:** List commands with pagination and status filtering

---

### GET /api/v1/devices/:deviceId/commands/:commandId
Get specific command by ID.

**Authentication:** Required  
**Permission:** `COMMAND_READ`

**Request:**
```http
GET /api/v1/devices/ESP32-DEVICE-001/commands/command-uuid
Authorization: Bearer <access_token>
```

**Path Parameters:**
- `deviceId`: Device UUID or deviceId
- `commandId`: Command UUID

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "deviceId": "ESP32-DEVICE-001",
    "datastreamId": "datastream_uuid",
    "value": "true",
    "status": "SUCCESS",
    "sentAt": "2026-09-17T12:00:01.000Z",
    "ackedAt": "2026-09-17T12:00:02.000Z",
    "createdAt": "2026-09-17T12:00:00.000Z",
    "updatedAt": "2026-09-17T12:00:02.000Z"
  }
}
```

**Function:** Get specific command details and execution status

---

## 🔌 WebSocket

### WebSocket Connection
Real-time event streaming for device updates.

**URL:** `ws://localhost:3000/ws?token=<access_token>`

**Authentication:** Required (via query parameter)

**Connection:**
```javascript
const ws = new WebSocket('ws://localhost:3000/ws?token=your_access_token');
```

**WebSocket Messages:**

**Subscribe to device updates:**
```json
{
  "type": "subscribe",
  "deviceId": "ESP32-DEVICE-001"
}
```

**Unsubscribe from device updates:**
```json
{
  "type": "unsubscribe"
}
```

**Server events (received messages):**
```json
{
  "type": "telemetry.updated",
  "deviceId": "ESP32-DEVICE-001",
  "data": {
    "datastream": "temperature",
    "value": 25.5,
    "timestamp": "2026-09-17T12:00:00.000Z"
  }
}
```

**Function:** Real-time bi-directional communication for device events and live updates

---

## 🚨 Error Responses

All endpoints follow consistent error response format:

**400 Bad Request:**
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": [...]
  }
}
```

**401 Unauthorized:**
```json
{
  "success": false,
  "error": {
    "code": "UNAUTHORIZED",
    "message": "Authentication required"
  }
}
```

**403 Forbidden:**
```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Forbidden: insufficient permissions"
  }
}
```

**404 Not Found:**
```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "The requested resource was not found"
  }
}
```

**409 Conflict:**
```json
{
  "success": false,
  "error": {
    "code": "EMAIL_ALREADY_EXISTS",
    "message": "Email already registered"
  }
}
```

**500 Internal Server Error:**
```json
{
  "success": false,
  "error": {
    "code": "INTERNAL_ERROR",
    "message": "An internal server error occurred"
  }
}
```

---

## 👑 Admin

All `/api/v1/admin/*` endpoints require authentication and **ADMIN** role (`requireRole('ADMIN')`).

---

### GET /api/v1/admin/stats
Retrieve platform-wide statistics.

**Authentication:** Required  
**Role:** `ADMIN`

**Request:**
```http
GET /api/v1/admin/stats
Authorization: Bearer <access_token>
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "users": {
      "total": 42,
      "active": 39,
      "inactive": 3
    },
    "devices": {
      "total": 128,
      "online": 84,
      "offline": 44
    }
  }
}
```

---

### GET /api/v1/admin/roles
List all configured roles with permission mappings and assigned user counts.

**Authentication:** Required  
**Role:** `ADMIN`

**Request:**
```http
GET /api/v1/admin/roles
Authorization: Bearer <access_token>
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": [
    {
      "id": "role_uuid_admin",
      "name": "ADMIN",
      "description": "Full platform administrator",
      "permissions": [
        { "permission": { "id": "p1", "name": "USER_MANAGE" } },
        { "permission": { "id": "p2", "name": "DEVICE_DELETE" } }
      ],
      "_count": { "users": 2 },
      "createdAt": "2026-09-17T12:00:00.000Z",
      "updatedAt": "2026-09-17T12:00:00.000Z"
    }
  ]
}
```

---

### GET /api/v1/admin/users
List all platform users with device counts (paginated).

**Authentication:** Required  
**Role:** `ADMIN`

**Query Parameters:**
- `skip` (optional): Number of records to skip
- `take` (optional): Number of records to return

**Request:**
```http
GET /api/v1/admin/users?skip=0&take=50
Authorization: Bearer <access_token>
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "users": [
      {
        "id": "user_uuid",
        "email": "engineer@mechalabs.io",
        "firstName": "Alex",
        "lastName": "Rider",
        "isActive": true,
        "lastLoginAt": "2026-09-22T08:00:00.000Z",
        "createdAt": "2026-09-17T12:00:00.000Z",
        "updatedAt": "2026-09-22T08:00:00.000Z",
        "role": {
          "id": "role_uuid",
          "name": "OPERATOR"
        },
        "_count": {
          "devices": 5
        }
      }
    ],
    "total": 42
  }
}
```

---

### POST /api/v1/admin/users
Create a new user account with a designated role (admin-initiated).

**Authentication:** Required  
**Role:** `ADMIN`

**Request:**
```http
POST /api/v1/admin/users
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Request Body:**
```json
{
  "email": "technician@mechalabs.io",
  "password": "SecurePassword123!",
  "firstName": "John",
  "lastName": "Doe",
  "roleId": "role_uuid_operator"
}
```

**Request Body Validation:**
- `email`: Valid email address (required)
- `password`: String, min 8 characters (required)
- `roleId`: Valid role UUID (required)
- `firstName`: String (optional)
- `lastName`: String (optional)

**Response (201 Created):**
```json
{
  "success": true,
  "data": {
    "id": "user_uuid",
    "email": "technician@mechalabs.io",
    "firstName": "John",
    "lastName": "Doe",
    "role": {
      "id": "role_uuid_operator",
      "name": "OPERATOR"
    },
    "isActive": true,
    "createdAt": "2026-09-22T12:00:00.000Z"
  }
}
```

---

### GET /api/v1/admin/users/:id
Retrieve single user profile with device count.

**Authentication:** Required  
**Role:** `ADMIN`

**Request:**
```http
GET /api/v1/admin/users/user_uuid
Authorization: Bearer <access_token>
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "id": "user_uuid",
    "email": "engineer@mechalabs.io",
    "firstName": "Alex",
    "lastName": "Rider",
    "isActive": true,
    "role": { "id": "role_uuid", "name": "USER" },
    "_count": { "devices": 3 }
  }
}
```

---

### GET /api/v1/admin/users/:id/devices
Retrieve all devices belonging to a specific user (allows inspection and management by administrators).

**Authentication:** Required  
**Role:** `ADMIN`

**Request:**
```http
GET /api/v1/admin/users/user_uuid/devices
Authorization: Bearer <access_token>
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "devices": [
      {
        "id": "device_uuid",
        "deviceId": "ESP32-LATHE-01",
        "name": "Lathe RPM Monitor",
        "status": "ONLINE",
        "firmwareVersion": "2.1.0",
        "lastSeenAt": "2026-09-22T10:00:00.000Z"
      }
    ],
    "total": 1
  }
}
```

---

### PATCH /api/v1/admin/users/:id/role
Change the assigned role of a user.

**Authentication:** Required  
**Role:** `ADMIN`

**Request:**
```http
PATCH /api/v1/admin/users/user_uuid/role
Authorization: Bearer <access_token>
Content-Type: application/json
```

**Request Body:**
```json
{
  "roleId": "role_uuid_admin"
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "id": "user_uuid",
    "email": "engineer@mechalabs.io",
    "role": {
      "id": "role_uuid_admin",
      "name": "ADMIN"
    }
  }
}
```

---

### PATCH /api/v1/admin/users/:id/toggle
Toggle a user account active/inactive. Note: Administrators cannot deactivate their own account.

**Authentication:** Required  
**Role:** `ADMIN`

**Request:**
```http
PATCH /api/v1/admin/users/user_uuid/toggle
Authorization: Bearer <access_token>
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "id": "user_uuid",
    "email": "engineer@mechalabs.io",
    "isActive": false
  }
}
```

---

### DELETE /api/v1/admin/users/:id
Permanently delete a user account. Safely cascades in a database transaction to delete all devices, datastreams, commands, and credentials owned by this user. Note: Administrators cannot delete their own account.

**Authentication:** Required  
**Role:** `ADMIN`

**Request:**
```http
DELETE /api/v1/admin/users/user_uuid
Authorization: Bearer <access_token>
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "User deleted successfully"
}
```

---

### GET /api/v1/admin/devices
Global device registry across all platform accounts (paginated). Includes owner metadata.

**Authentication:** Required  
**Role:** `ADMIN`

**Query Parameters:**
- `skip` (optional): Number of records to skip
- `take` (optional): Number of records to return

**Request:**
```http
GET /api/v1/admin/devices?skip=0&take=100
Authorization: Bearer <access_token>
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "devices": [
      {
        "id": "device_uuid",
        "deviceId": "ESP32-PUMP-01",
        "name": "Coolant Pump",
        "status": "ONLINE",
        "firmwareVersion": "1.0.4",
        "lastSeenAt": "2026-09-22T11:45:00.000Z",
        "createdAt": "2026-09-18T09:00:00.000Z",
        "owner": {
          "id": "owner_uuid",
          "email": "plant-manager@factory.com",
          "firstName": "Sarah",
          "lastName": "Connor"
        }
      }
    ],
    "total": 128
  }
}
```

---

## 📝 Permissions

### User Role (Default)
- `USER_READ`
- `DEVICE_READ`
- `DEVICE_CREATE`
- `DEVICE_UPDATE`
- `DEVICE_CONTROL`
- `DATASTREAM_READ`
- `DATASTREAM_MANAGE`
- `TELEMETRY_READ`
- `COMMAND_READ`
- `COMMAND_CREATE`

### Admin Role
- All permissions including:
- `USER_MANAGE`
- `DEVICE_DELETE`

---

## 🔄 Data Types

### DataType Enum
- `INTEGER`: Whole numbers
- `DOUBLE`: Decimal numbers
- `BOOLEAN`: true/false
- `STRING`: Text values

### DatastreamCategory Enum
- `SENSOR`: Sensor readings
- `ACTUATOR`: Control outputs
- `STATUS`: Device status
- `CUSTOM`: Custom data types

### DatastreamDirection Enum
- `READ`: Read-only (sensors)
- `WRITE`: Write-only (actuators)
- `READ_WRITE`: Both read and write

### CommandStatus Enum
- `PENDING`: Command created, not sent
- `SENT`: Command sent via MQTT
- `SUCCESS`: Command acknowledged by device
- `FAILED`: Command execution failed
- `TIMEOUT`: Command timed out

### DeviceStatus Enum
- `ONLINE`: Device connected
- `OFFLINE`: Device disconnected
- `UNKNOWN`: Status unknown

---

## 🌐 MQTT Topics (Reference)

Device should publish/subscribe to these MQTT topics:

**Telemetry Publishing:**
- `mechalabs/v1/devices/{deviceId}/telemetry`

**State Publishing:**
- `mechalabs/v1/devices/{deviceId}/state`

**Command Reception:**
- `mechalabs/v1/devices/{deviceId}/command`

**Command Acknowledgment:**
- `mechalabs/v1/devices/{deviceId}/command/ack`

---

## 📚 Additional Notes

1. **Device Ownership:** Regular users can only access their own devices, admins can access all devices
2. **Pagination:** Use `skip` and `take` parameters for paginated endpoints
3. **Time Zones:** All timestamps are in ISO 8601 format (UTC)
4. **Rate Limiting:** Auth endpoints have rate limiting applied
5. **Device IDs:** Can use either UUID or human-readable deviceId in most endpoints
6. **Data Validation:** All endpoints use Zod schemas for request validation
7. **Error Handling:** Consistent error response format across all endpoints
8. **Authentication:** Bearer token required for most endpoints (except health, register, login)
9. **Permissions:** Role-based access control with granular permissions
10. **WebSocket:** Real-time updates available via WebSocket connection