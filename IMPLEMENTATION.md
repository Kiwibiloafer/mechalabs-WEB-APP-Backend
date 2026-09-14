# MechaLabs Backend — Minimal Implementation Plan

## 1. Goal

Build a minimal but professional/scalable-ready backend for MechaLabs Cloud.

```text
ESP32
  │
  │ MQTT
  ▼
Mosquitto
  │
  ▼
Express Backend
  ├── PostgreSQL + Prisma  → app/configuration data
  ├── InfluxDB              → IoT time-series data
  └── WebSocket             → realtime updates
  │
  ├── REST API → Android
  └── REST API → Web CMS
```

The existing Android app remains BLE-capable. Cloud connectivity is an additional connection mode.

---

# 2. Tech Stack

- Node.js + TypeScript
- Express
- REST API
- Prisma ORM
- PostgreSQL
- InfluxDB
- MQTT + Mosquitto
- JWT access/refresh tokens
- Argon2id (bcrypt acceptable fallback) for passwords
- Zod validation
- WebSocket (`ws`)
- Helmet
- CORS
- Rate limiting
- Pino logging
- Vitest + Supertest
- Docker Compose
- OpenAPI/Swagger

Do NOT add Kafka, Redis, Kubernetes, microservices, or other infrastructure in this phase.

---

# 3. Database Responsibility

## PostgreSQL

Store relational/application data:

- users
- roles
- permissions
- devices
- device credentials
- datastream definitions
- commands
- application configuration

## InfluxDB

Store telemetry/time-series only:

- sensor values
- device measurements
- timestamps

### Important

InfluxDB is **fully generic**.

There is NO hard-coded sensor catalog.

Do NOT assume:

```text
temperature
humidity
lux
pressure
```

A device can have any datastream:

```text
temperature
humidity
motor_rpm
tank_level
vibration
machine_load
custom_01
anything_else
```

PostgreSQL contains the meaning/metadata of a datastream. InfluxDB only stores its time-series values.

---

# 4. Fully Custom Datastream Model

Prisma `Datastream` must support:

```text
id
deviceId
key
name
dataType
unit
category
direction
minValue
maxValue
isActive
createdAt
updatedAt
```

Rules:

- `(deviceId, key)` must be unique.
- `key` = machine-readable MQTT/API identifier.
- `name` = human-readable display name.
- `dataType` = INTEGER | DOUBLE | BOOLEAN | STRING.
- `unit` = nullable free-form string, NOT enum.
- `category` = SENSOR | ACTUATOR | STATUS | CUSTOM.
- `direction` = READ | WRITE | READ_WRITE.
- No hard-coded sensor types.
- No hard-coded unit list.
- CUSTOM is a first-class supported category.

Examples:

```text
temperature | Temperature | DOUBLE | °C | SENSOR | READ
motor_rpm   | Main Motor   | DOUBLE | RPM | SENSOR | READ
led_status  | LED Status   | BOOLEAN|     | STATUS | READ
custom_01   | Production Index | DOUBLE | index | CUSTOM | READ
```

Backend telemetry ingestion must work generically without code changes for new datastreams.

---

# 5. InfluxDB Model

Use one generic measurement:

```text
measurement: telemetry

tags:
  deviceId
  datastream

field:
  value

timestamp:
  event timestamp
```

Examples:

```text
telemetry,deviceId=ESP32-001,datastream=temperature value=28.4
telemetry,deviceId=ESP32-001,datastream=motor_rpm value=1450
telemetry,deviceId=ESP32-001,datastream=custom_01 value=72.5
```

Do not put raw sensor values in tags.

Initial retention target: 30 days raw telemetry.

---

# 6. Project Structure

Use Clean Architecture, but keep it simple and easy to debug.

```text
mechalabs-backend/
├── prisma/
│   ├── schema.prisma
│   └── seed.ts
├── src/
│   ├── app.ts
│   ├── server.ts
│   ├── config/
│   ├── routes/
│   │   ├── index.ts
│   │   ├── auth.routes.ts
│   │   ├── users.routes.ts
│   │   ├── devices.routes.ts
│   │   ├── datastreams.routes.ts
│   │   ├── telemetry.routes.ts
│   │   └── commands.routes.ts
│   ├── controllers/
│   ├── services/
│   ├── repositories/
│   ├── validators/
│   ├── middleware/
│   │   ├── auth.middleware.ts
│   │   ├── permission.middleware.ts
│   │   ├── validate.middleware.ts
│   │   └── rate-limit.middleware.ts
│   ├── errors/
│   │   └── error-handler.ts
│   ├── mqtt/
│   ├── telemetry/
│   ├── realtime/
│   └── utils/
├── tests/
├── docker/
│   └── mosquitto/
├── docker-compose.yml
├── Dockerfile
├── .env.example
└── README.md
```

Dependency flow:

```text
Route
 ↓
Controller
 ↓
Service / Use Case
 ↓
Repository
 ↓
Prisma / InfluxDB / MQTT
```

Controllers must NOT query databases directly.

---

# 7. Docker Compose

Run these services:

```text
PostgreSQL
InfluxDB
Mosquitto
```

Requirements:

- persistent volumes
- healthchecks
- development credentials from environment variables
- Mosquitto config with authentication/ACL
- no anonymous MQTT access

Backend can initially run locally with:

```bash
npm run dev
```

Later it can also be containerized.

---

# 8. PostgreSQL Core Models

Minimum models:

```text
User
Role
Permission
Device
DeviceCredential
Datastream
Command
```

Important constraints:

```text
User.email                UNIQUE
Device.deviceId           UNIQUE
Datastream(deviceId,key)  UNIQUE
```

Indexes:

```text
Device.ownerId
Device.status
Device.lastSeenAt
Datastream.deviceId
Command.deviceId
Command.status
Command.createdAt
```

Use Prisma migrations.

---

# 9. Authentication & Security

## User authentication

- Register
- Login
- Refresh
- Logout
- JWT access token
- JWT refresh token
- Argon2id password hashing

Access token target: ~15 minutes.

Refresh token target: ~7 days.

JWT payload should contain only minimal identity/authorization claims.

## Middleware

Implement:

```text
authenticate()
requireRole(...)
requirePermission(...)
validate(...)
rateLimit(...)
```

## Permissions

Minimum:

```text
USER_READ
USER_MANAGE

DEVICE_READ
DEVICE_CREATE
DEVICE_UPDATE
DEVICE_DELETE
DEVICE_CONTROL

DATASTREAM_READ
DATASTREAM_MANAGE

TELEMETRY_READ

COMMAND_READ
COMMAND_CREATE
```

## Security

Use:

- Helmet
- strict CORS
- rate limiting
- request body size limit
- Zod validation
- safe error responses
- request IDs
- structured logging
- secret redaction

Never log passwords, JWTs, refresh tokens, device secrets, or Authorization headers.

---

# 10. MQTT

Topics:

```text
mechalabs/v1/devices/{deviceId}/telemetry
mechalabs/v1/devices/{deviceId}/state
mechalabs/v1/devices/{deviceId}/command
mechalabs/v1/devices/{deviceId}/command/ack
```

## Telemetry payload

```json
{
  "timestamp": "2026-09-14T00:00:00.000Z",
  "data": {
    "temperature": 28.4,
    "humidity": 61.2,
    "motor_rpm": 1450
  }
}
```

## Command payload

```json
{
  "commandId": "uuid",
  "datastream": "led",
  "value": true,
  "timestamp": "2026-09-14T00:00:00.000Z"
}
```

## ACK

```json
{
  "commandId": "uuid",
  "status": "SUCCESS",
  "timestamp": "2026-09-14T00:00:00.000Z"
}
```

Device MQTT access must be restricted by topic ACL.

A device must not access another device's topics.

---

# 11. Device Management

REST:

```text
GET    /api/v1/devices
POST   /api/v1/devices
GET    /api/v1/devices/:deviceId
PATCH  /api/v1/devices/:deviceId
DELETE /api/v1/devices/:deviceId
```

Each device has:

```text
deviceId
name
ownerId
status
firmwareVersion
lastSeenAt
createdAt
updatedAt
```

Device credentials must be stored securely and never returned from normal list/detail endpoints.

---

# 12. Datastream Management

REST:

```text
GET    /api/v1/devices/:deviceId/datastreams
POST   /api/v1/devices/:deviceId/datastreams
PATCH  /api/v1/devices/:deviceId/datastreams/:datastreamId
DELETE /api/v1/devices/:deviceId/datastreams/:datastreamId
```

New datastreams require NO backend source-code changes.

---

# 13. Telemetry Flow

```text
ESP32
 ↓
MQTT
 ↓
Mosquitto
 ↓
MQTT subscriber
 ↓
Validate device/topic/payload
 ↓
Write to InfluxDB
 ↓
Update device lastSeenAt/status
 ↓
Broadcast WebSocket event
```

Do NOT store high-frequency raw telemetry in PostgreSQL.

---

# 14. Device State

State messages update:

```text
status
lastSeenAt
```

Minimum states:

```text
ONLINE
OFFLINE
UNKNOWN
```

A lightweight interval can detect stale devices in the minimal version.

Design it so a future external scheduler/queue can replace it.

---

# 15. Command Flow

```text
Android/Web
 ↓
POST /commands
 ↓
Controller
 ↓
CommandService
 ↓
Validate permission/device/datastream
 ↓
Create command in PostgreSQL
 ↓
Publish MQTT
 ↓
ESP32
 ↓
ACK
 ↓
Update command status
 ↓
WebSocket event
```

Command status:

```text
PENDING
SENT
SUCCESS
FAILED
TIMEOUT
```

---

# 16. REST API

## Auth

```text
POST /api/v1/auth/register
POST /api/v1/auth/login
POST /api/v1/auth/refresh
POST /api/v1/auth/logout
```

## Users

```text
GET /api/v1/users/me
GET /api/v1/users
```

## Devices

```text
GET    /api/v1/devices
POST   /api/v1/devices
GET    /api/v1/devices/:deviceId
PATCH  /api/v1/devices/:deviceId
DELETE /api/v1/devices/:deviceId
```

## Datastreams

```text
GET    /api/v1/devices/:deviceId/datastreams
POST   /api/v1/devices/:deviceId/datastreams
PATCH  /api/v1/devices/:deviceId/datastreams/:datastreamId
DELETE /api/v1/devices/:deviceId/datastreams/:datastreamId
```

## Telemetry

```text
GET /api/v1/devices/:deviceId/telemetry
```

Query:

```text
datastream
from
to
limit
```

## Commands

```text
GET  /api/v1/devices/:deviceId/commands
POST /api/v1/devices/:deviceId/commands
GET  /api/v1/devices/:deviceId/commands/:commandId
```

All list endpoints must have bounded pagination (`limit <= 100`).

---

# 17. API Response Format

Success:

```json
{
  "success": true,
  "data": {}
}
```

List:

```json
{
  "success": true,
  "data": [],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 100
  }
}
```

Error:

```json
{
  "success": false,
  "error": {
    "code": "DEVICE_NOT_FOUND",
    "message": "Device not found"
  }
}
```

Use one global error handler.

Never expose stack traces or internal infrastructure details in production.

---

# 18. WebSocket

Authenticate WebSocket connections.

Events:

```text
device.status
telemetry.updated
command.updated
```

Example:

```json
{
  "event": "telemetry.updated",
  "data": {
    "deviceId": "ESP32-001",
    "datastream": "temperature",
    "value": 28.4,
    "timestamp": "2026-09-14T00:00:00.000Z"
  }
}
```

---

# 19. Phases

Implement and debug one phase at a time.

## Phase 1 — Foundation

- TypeScript + Express
- Project structure
- Config/env validation
- Pino
- Helmet/CORS
- Global error handler
- Health endpoint

Checkpoint:

```text
GET /api/v1/health → 200
```

---

## Phase 2 — Docker + Databases

- Docker Compose
- PostgreSQL
- InfluxDB
- Mosquitto
- persistent volumes
- healthchecks
- basic connectivity

Checkpoint:

```text
PostgreSQL ✅
InfluxDB ✅
Mosquitto ✅
```

---

## Phase 3 — Prisma + PostgreSQL

- Prisma schema
- User/Role/Permission
- Device
- DeviceCredential
- Datastream
- Command
- migrations
- seed
- repositories

Checkpoint:

Create/read/update/delete test records successfully.

---

## Phase 4 — Auth + Permissions

- register/login
- JWT access/refresh
- logout
- password hashing
- auth middleware
- role/permission middleware
- auth rate limiting

Checkpoint:

```text
no token → 401
invalid token → 401
no permission → 403
valid user → allowed
```

---

## Phase 5 — Device + Datastream API

- Device CRUD
- Device ownership checks
- Device credential handling
- Datastream CRUD
- Fully custom key/name/unit/category
- Zod validation

Checkpoint:

Create a device with arbitrary datastreams such as:

```text
temperature
motor_rpm
custom_01
```

without backend code changes.

---

## Phase 6 — MQTT

- MQTT client
- reconnect handling
- topic constants
- device authentication
- ACL
- telemetry subscriber
- command publisher
- ACK subscriber

Checkpoint:

```text
ESP32 → MQTT → Backend
Backend → MQTT → ESP32
```

---

## Phase 7 — InfluxDB Telemetry

- Validate MQTT payload
- write telemetry to InfluxDB
- read historical telemetry
- retention policy
- update device lastSeenAt/status

Checkpoint:

ESP32 sends telemetry every 5 seconds and data is queryable by:

```text
deviceId
datastream
time range
```

---

## Phase 8 — Command System

- create command
- persist in PostgreSQL
- publish MQTT
- receive ACK
- status update
- timeout
- permission checks

Checkpoint:

Control an ESP32 LED/relay from REST API.

---

## Phase 9 — WebSocket

- authenticated connections
- telemetry.updated
- device.status
- command.updated

Checkpoint:

Realtime dashboard updates without polling.

---

## Phase 10 — Testing + Hardening

- unit tests
- integration tests
- auth tests
- permission tests
- MQTT tests
- command flow tests
- security tests
- rate-limit tests
- input validation tests
- sensitive log redaction

Checkpoint:

All critical flows pass tests.

---

## Phase 11 — Documentation

- README
- `.env.example`
- Prisma migration instructions
- Docker instructions
- API/OpenAPI documentation
- MQTT topic documentation
- payload examples
- ESP32 integration documentation

Checkpoint:

A new developer can start the backend from the README only.

---

# 20. Definition of Done

Minimal backend is complete when:

- REST API works
- JWT authentication works
- Roles/permissions work
- Device CRUD works
- Datastreams are fully custom
- PostgreSQL + Prisma works
- InfluxDB telemetry works
- MQTT communication works
- ESP32 authentication works
- Telemetry every 1–5 seconds works
- Device online/offline state works
- Commands + ACK work
- WebSocket realtime works
- Validation/error handling works
- Security middleware works
- Tests cover critical paths
- Docker Compose starts all infrastructure
- Documentation is complete

---

# 21. Golden Rule

Do not implement the entire backend at once.

For every phase:

```text
IMPLEMENT
 ↓
RUN
 ↓
TEST
 ↓
DEBUG
 ↓
COMMIT
 ↓
NEXT PHASE
```

The architecture must remain simple now, while keeping these future extension points open:

```text
Automation
OTA
Notifications
Multi-tenancy
Fleet Management
Redis
Kafka
Kubernetes
Microservices
```

Do not implement future features until the minimal end-to-end pipeline is stable:

```text
ESP32
 ↓
MQTT
 ↓
Express
 ├── PostgreSQL
 ├── InfluxDB
 └── WebSocket
 ↓
Android / Web
```
