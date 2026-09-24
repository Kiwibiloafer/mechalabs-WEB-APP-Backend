# MechaLabs Backend — Architecture & System Design

This document details the core architecture, data pipelines, database design, and protocol specifications of the **MechaLabs IoT Cloud Backend**.

---

## 1. High-Level Architecture Overview

MechaLabs Backend is a hybrid event-driven and RESTful IoT platform engineered using **Node.js**, **Express**, **TypeScript**, **PostgreSQL (Prisma ORM)**, **InfluxDB 2.x**, **Aedes / Mosquitto MQTT**, and **Native WebSockets**.

```mermaid
graph TD
    Client[Web Frontend / Mobile App] -->|HTTPS REST / JWT| ExpressAPI[Express.js REST API]
    Client -->|WSS / Real-time Feed| WSServer[WebSocket Server]
    
    ESP32[ESP32 / Edge Hardware] -->|MQTTS / TCP 1883/8883| MQTTBroker[MQTT Broker / Aedes]
    
    subgraph "MechaLabs Backend Engine"
        ExpressAPI --> AuthModule[Auth & RBAC Middleware]
        ExpressAPI --> DeviceModule[Device & Datastream Services]
        ExpressAPI --> AdminModule[Admin Control Service]
        
        MQTTBroker --> MQTTHooks[MQTT Auth & Message Handlers]
        MQTTHooks --> TelemetryIngest[Telemetry Ingestion Pipeline]
        MQTTHooks --> CommandDispatcher[Command & ACK Engine]
        
        TelemetryIngest -->|Push Event| WSServer
        CommandDispatcher -->|Push Event| WSServer
    end
    
    subgraph "Persistence Layer"
        AuthModule --> PostgreSQL[(PostgreSQL 14+ via Prisma)]
        DeviceModule --> PostgreSQL
        AdminModule --> PostgreSQL
        CommandDispatcher --> PostgreSQL
        
        TelemetryIngest -->|Write Points| InfluxDB[(InfluxDB 2.x Time-Series)]
        ExpressAPI -->|Flux Queries| InfluxDB
    end
```

---

## 2. Directory Structure & Module Organization

```
src/
├── config/                  # Environment, database, InfluxDB & broker setup
│   ├── env.ts               # Type-safe environment variable validation (Zod)
│   ├── database.ts          # Prisma client instance
│   ├── influxdb.ts          # InfluxDB 2.x client, write API, query API
│   ├── mqtt.ts              # MQTT broker connection & subscriber
│   └── websocket.ts         # WebSocket server setup & client registry
│
├── controllers/             # Express request & response handlers
│   ├── auth.controller.ts
│   ├── device.controller.ts
│   ├── datastream.controller.ts
│   ├── telemetry.controller.ts
│   ├── command.controller.ts
│   └── admin.controller.ts
│
├── middleware/              # Global and route-specific middleware
│   ├── auth.middleware.ts   # JWT verification & requireRole / requirePermission
│   ├── error.middleware.ts  # Centralized AppError handler
│   ├── rateLimit.middleware.ts # Sliding-window rate limiter
│   └── validate.middleware.ts  # Zod schema validation interceptor
│
├── repositories/            # Data access layer (Prisma queries)
│   ├── user.repository.ts
│   ├── device.repository.ts
│   ├── datastream.repository.ts
│   └── command.repository.ts
│
├── services/                # Core business logic & domain orchestrators
│   ├── auth.service.ts
│   ├── device.service.ts
│   ├── datastream.service.ts
│   ├── telemetry.service.ts
│   ├── command.service.ts
│   └── admin.service.ts
│
├── validators/              # Zod schemas for payload validation
│   ├── auth.validator.ts
│   ├── device.validator.ts
│   ├── datastream.validator.ts
│   └── command.validator.ts
│
├── errors/                  # Custom application errors (AppError)
├── utils/                   # Password hashing, tokens, logger
└── index.ts                 # Application entry point
```

---

## 3. Database Architecture (PostgreSQL & Prisma)

### 3.1 Entity Relationship Diagram

```
┌────────────────┐        ┌───────────────────────┐
│     Roles      │1      *│   RolePermissions     │*      1┌──────────────┐
│  (ADMIN, USER) ├────────┤ (roleId, permissionId)├────────┤ Permissions  │
└───────┬────────┘        └───────────────────────┘        └──────────────┘
        │1
        │
        │*
┌───────┴────────┐1      *┌───────────────────────┐
│     Users      ├────────┤        Devices        │
└────────────────┘        └───┬───────────────┬───┘
                              │1             1│
                              │*             1│
               ┌──────────────┴─┐        ┌────┴────────────────┐
               │  Datastreams   │        │   DeviceCredential  │
               └──────┬─────────┘        │   (secretHash)      │
                      │1                 └─────────────────────┘
                      │*
               ┌──────┴─────────┐
               │    Commands    │
               └────────────────┘
```

### 3.2 Relational Integrity & Cascading Deletion
- `DeviceCredential`, `Datastream`, and `Command` records specify `onDelete: Cascade` referencing `Device`.
- When an administrator deletes a user via `DELETE /api/v1/admin/users/:id`, `userRepository.deleteById` initiates an atomic database transaction (`prisma.$transaction`) that cleanly cleans up associated device credentials, datastreams, commands, and device records before deleting the user.

---

## 4. Multi-Engine Persistence Strategy

MechaLabs utilizes a dual-database approach tailored to distinct workload characteristics:

| Engine | Storage Type | Primary Responsibilities | Performance Target |
|---|---|---|---|
| **PostgreSQL** | Relational / ACID | Users, RBAC, device inventory, datastream schemas, commands | Strong consistency, relational queries |
| **InfluxDB 2.x** | Time-Series / Columnar | Sensor telemetry (`temperature`, `vibration`, `humidity`, etc.) | High write throughput, fast aggregate Flux queries |

---

## 5. MQTT Ingestion & Downstream Actuator Pipeline

### 5.1 Telemetry Ingestion Flow
1. Edge devices publish JSON payloads to:
   ```
   mechalabs/v1/devices/{deviceId}/telemetry
   ```
2. The MQTT broker handler parses the incoming payload, validates device authentication, and converts metrics into InfluxDB `Point` objects.
3. Points are written asynchronously in batch to the InfluxDB bucket.
4. The event is broadcast immediately to connected WebSocket clients watching that device channel.

### 5.2 Actuator Command State Machine
When a user dispatches an actuator command via `POST /devices/:id/commands`:

```
Client dispatches command
        │
        ▼
   [ PENDING ] ─── Command record created in PostgreSQL
        │
        ▼
     [ SENT ] ──── Published to MQTT topic: mechalabs/v1/devices/{deviceId}/command
        │
        ├─► Device receives & executes → Publishes to .../command/ack
        │        │
        │        ▼
        │   [ SUCCESS ] ── Status updated, ackedAt timestamp recorded
        │
        └─► Device unresponsive after timeout threshold
                 │
                 ▼
            [ TIMEOUT ] ── Auto-transitioned if ACK not received
```

---

## 6. Security Architecture

1. **Password Hashing**: Passwords and device secrets are securely hashed using `bcrypt` (12 salt rounds).
2. **Secret Non-Recovery**: Plaintext `deviceSecret` values are displayed to the user exactly once during provisioning or password-verified rotation, then discarded from server memory.
3. **Role-Based Access Control**:
   - Authentication middleware extracts and verifies JWT bearer tokens.
   - `requireRole('ADMIN')` enforces administrative isolation across `/api/v1/admin/*` endpoints.
   - Device ownership checks (`findByIdOrDeviceId`) allow access only to the device owner or users with the `ADMIN` role.
4. **Rate Limiting**: Sliding-window rate limiters prevent brute-force attacks against authentication endpoints.
5. **Automatic Mosquitto Password Sync**: Device credentials are automatically hashed via `mosquitto_passwd` inside the Mosquitto container and synced to the password file with a zero-downtime `SIGHUP` reload, enabling instant hardware connectivity upon device registration.
