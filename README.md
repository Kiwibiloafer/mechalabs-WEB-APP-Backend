# MechaLabs Cloud Backend

A comprehensive IoT platform backend for ESP32 device management, real-time telemetry, and command execution.

## 🚀 Features

- **Authentication & Authorization**: JWT-based auth with role-based access control
- **Device Management**: RESTful API for device CRUD operations with ownership validation
- **Flexible Datastreams**: Custom sensor/actuator configuration without backend changes
- **MQTT Integration**: Real-time communication with ESP32 devices
- **Telemetry Storage**: InfluxDB for high-performance time-series data
- **Command System**: Bidirectional control with ACK handling and timeout management
- **WebSocket Events**: Real-time dashboard updates without polling
- **Security**: Password hashing, rate limiting, log redaction

## 🏗️ Architecture

```
┌─────────────┐    HTTP/WS    ┌──────────────┐    MQTT    ┌─────────────┐
│   Client    │◄────────────►│   Backend    │◄──────────►│   ESP32     │
│ (Web/Mobile)│               │  (Node.js)   │           │  Devices    │
└─────────────┘               └──────────────┘           └─────────────┘
                                       │
                                       │
                              ┌────────┴────────┐
                              │                 │
                         ┌────▼────┐      ┌────▼────┐
                         │PostgreSQL│      │ InfluxDB │
                         │  (Auth)  │      │(Telemetry)│
                         └──────────┘      └──────────┘
```

## 📋 Prerequisites

- Node.js 18+
- Docker & Docker Compose
- PostgreSQL 14+
- InfluxDB 2.x
- MQTT Broker (Mosquitto/EMQX)

## 🔧 Quick Start

### 1. Clone & Install

```bash
git clone <repository-url>
cd mechalabs-backend
npm install
```

### 2. Environment Setup

```bash
cp .env.example .env
# Edit .env with your configuration
```

### 3. Start Services with Docker

```bash
docker-compose up -d
```

This starts:
- PostgreSQL (port 5432)
- InfluxDB (port 8086)
- Mosquitto MQTT (port 1883)

### 4. Database Setup

```bash
# Run Prisma migrations
npm run prisma:migrate

# Generate Prisma client
npm run prisma:generate

# (Optional) Seed database
npm run prisma:seed
```

### 5. Start Development Server

```bash
npm run dev
```

The server will start on `http://localhost:3000`

## 🧪 Testing

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run specific test file
## 📚 Documentation Directory

Complete system documentation is available in the [`docs/`](docs/) directory:

| Guide | Description |
|---|---|
| 📐 [**Architecture & System Design**](docs/ARCHITECTURE.md) | Multi-engine persistence (Postgres + InfluxDB), relational cascading transactions, MQTT ingest, and command state machines |
| 📑 [**API Routes (Full Specification)**](docs/API_ROUTES.md) | Complete reference for all endpoints, schemas, Zod validation, HTTP status codes, and permissions |
| ⚡ [**API Quick Reference**](docs/API_DOCUMENTATION.md) | Condensed API guide with sample request & response payloads |
| 🔌 [**ESP32 Integration Guide**](docs/ESP32_INTEGRATION.md) | Hardware connection guide, C++ sketches (PubSubClient + TLS), and best practices |
| 📡 [**MQTT Topics Reference**](docs/MQTT_TOPICS.md) | Telemetry, state, and command topics with QoS specifications |

---

## 📡 API Endpoints

Base URL: `http://localhost:3000/api/v1`

### Authentication

- `POST /auth/register` - Register new user
- `POST /auth/login` - Login and get tokens
- `POST /auth/refresh` - Refresh access token
- `GET /auth/me` - Get current authenticated user profile
- `POST /auth/logout` - Invalidate session

### Devices

- `POST /devices` - Create device
- `GET /devices` - List user's devices
- `GET /devices/:id` - Get device details
- `PATCH /devices/:id` - Update device
- `DELETE /devices/:id` - Delete device
- `POST /devices/:id/regenerate-secret` - Rotate device MQTT password with account password verification

### Datastreams

- `POST /devices/:deviceId/datastreams` - Create datastream
- `GET /devices/:deviceId/datastreams` - List device datastreams
- `GET /devices/:deviceId/datastreams/:key` - Get specific datastream
- `PATCH /devices/:deviceId/datastreams/:key` - Update datastream
- `DELETE /devices/:deviceId/datastreams/:key` - Delete datastream

### Telemetry

- `GET /telemetry/:id` - Query historical InfluxDB telemetry time-series

### Commands

- `POST /devices/:deviceId/commands` - Dispatch actuator command via MQTT downstream
- `GET /devices/:deviceId/commands` - List device command dispatch history

### Admin (Requires ADMIN Role)

- `GET /admin/stats` - Platform-wide statistics (users and device counts)
- `GET /admin/roles` - List configured roles with permissions and member counts
- `GET /admin/users` - List all users (paginated) with device counts
- `POST /admin/users` - Create user with custom role assignment
- `GET /admin/users/:id` - Get single user details
- `GET /admin/users/:id/devices` - Inspect all devices owned by specific user
- `PATCH /admin/users/:id/role` - Assign new role to user
- `PATCH /admin/users/:id/toggle` - Toggle active/inactive status
- `DELETE /admin/users/:id` - Delete user account with transactional cascade
- `GET /admin/devices` - Global registry of all devices platform-wide with owner info

## 🔌 WebSocket Connection

Connect to `ws://localhost:3000/ws?token=<access_token>`

### Subscribe to Device Updates

```javascript
const ws = new WebSocket('ws://localhost:3000/ws?token=YOUR_ACCESS_TOKEN');

ws.onopen = () => {
  ws.send(JSON.stringify({
    type: 'subscribe',
    deviceId: 'YOUR_DEVICE_ID'
  }));
};

ws.onmessage = (event) => {
  const data = JSON.parse(event.data);
  // Handle real-time events
  // Types: telemetry.updated, device.status, command.updated
};
```

## 📡 MQTT Topics

### Publishing (ESP32 → Backend)

- `mechalabs/v1/devices/{deviceId}/telemetry` - Device telemetry data
- `mechalabs/v1/devices/{deviceId}/state` - Device state updates
- `mechalabs/v1/devices/{deviceId}/command/ack` - Command ACK responses

### Subscribing (Backend → ESP32)

- `mechalabs/v1/devices/{deviceId}/command` - Commands to execute

### MQTT Payload Examples

**Telemetry:**
```json
{
  "timestamp": "2024-01-15T10:30:00Z",
  "data": {
    "temperature": 25.5,
    "humidity": 65,
    "motor_rpm": 1200
  }
}
```

**State:**
```json
{
  "status": "ONLINE",
  "timestamp": "2024-01-15T10:30:00Z"
}
```

**Command ACK:**
```json
{
  "commandId": "uuid-here",
  "status": "SUCCESS",
  "timestamp": "2024-01-15T10:30:00Z"
}
```

## 🔐 Security

- **Password Hashing**: Argon2 for secure password storage
- **JWT Tokens**: Access tokens (15min) + Refresh tokens (7 days)
- **Rate Limiting**: API endpoint protection
- **Input Validation**: Zod schemas for all inputs
- **Log Redaction**: Sensitive data automatically redacted from logs
- **Role-Based Access**: User/Admin roles with permission checks

## 🧪 Environment Variables

See `.env.example` for all required variables:

```env
# Server
NODE_ENV=development
PORT=3000

# Database
DATABASE_URL="postgresql://user:password@localhost:5432/mechalabs"

# JWT
JWT_ACCESS_SECRET=your-secret-key
JWT_REFRESH_SECRET=your-refresh-secret-key
JWT_ACCESS_EXPIRY=15m
JWT_REFRESH_EXPIRY=7d

# MQTT
MQTT_HOST=localhost
MQTT_PORT=1883
MQTT_USERNAME=backend
MQTT_PASSWORD=your-mqtt-password

# InfluxDB
INFLUX_URL=http://localhost:8086
INFLUX_TOKEN=your-influx-token
INFLUX_ORG=mechalabs
INFLUX_BUCKET=telemetry
```

## 🛠️ Development

### Code Structure

```
src/
├── config/           # Configuration files
├── controllers/     # HTTP request handlers
├── middleware/      # Express middleware
├── mqtt/           # MQTT client and handlers
├── repositories/   # Database access layer
├── routes/         # API route definitions
├── services/       # Business logic layer
├── types/          # TypeScript type definitions
├── utils/          # Utility functions
├── validators/     # Zod validation schemas
├── websocket/      # WebSocket server
└── server.ts       # Application entry point
```

### Build for Production

```bash
npm run build
npm start
```

## 📊 Monitoring

### Health Check

```bash
curl http://localhost:3000/api/v1/health
```

### Logs

Logs are output in JSON format (Pino). In development, they're pretty-printed.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Commit your changes
4. Push to the branch
5. Create a Pull Request

## 📄 License

MIT License - see LICENSE file for details

## 🆘 Support

For issues and questions, please open an issue on GitHub.