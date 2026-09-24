# MQTT Topic Documentation

This document describes the MQTT topics used for communication between ESP32 devices and the MechaLabs backend.

## Topic Structure

All topics follow the pattern: `mechalabs/v1/devices/{deviceId}/{messageType}`

## Device ID Format

Device IDs should be unique identifiers for your ESP32 devices. Examples:
- `ESP32-LIVING-ROOM-001`
- `GARAGE-SENSOR-V2`
- `FACTORY-LINE-A-01`

## Message Types

### 1. Telemetry (`telemetry`)

**Topic:** `mechalabs/v1/devices/{deviceId}/telemetry`

**Direction:** ESP32 → Backend

**Description:** Real-time sensor data from the device

**Payload:**
```json
{
  "timestamp": "2024-01-15T10:30:00Z",
  "data": {
    "temperature": 25.5,
    "humidity": 65,
    "motor_rpm": 1200,
    "custom_sensor": 42
  }
}
```

**Fields:**
- `timestamp` (optional): ISO 8601 string or numeric Unix epoch timestamp (seconds or milliseconds). If omitted or invalid (e.g. Arduino `millis()` < 2020), server automatically uses current receive time.
- `data`: Object containing key-value pairs of sensor readings
  - Keys must match datastream keys configured in the backend
  - Values can be numbers, booleans, or strings

**Recommended Frequency:** Every 5-60 seconds depending on use case

### 2. State (`state`)

**Topic:** `mechalabs/v1/devices/{deviceId}/state`

**Direction:** ESP32 → Backend

**Description:** Device status updates

**Payload:**
```json
{
  "status": "ONLINE",
  "timestamp": "2024-01-15T10:30:00Z"
}
```

**Valid Status Values:**
- `ONLINE` - Device is operational
- `OFFLINE` - Device is not responding
- `ERROR` - Device encountered an error
- `MAINTENANCE` - Device is under maintenance

**When to Send:**
- On device startup
- When status changes
- Periodically (every 5 minutes) as heartbeat

### 3. Command (`command`)

**Topic:** `mechalabs/v1/devices/{deviceId}/command`

**Direction:** Backend → ESP32

**Description:** Commands to execute on the device

**Payload:**
```json
{
  "commandId": "550e8400-e29b-41d4-a716-446655440000",
  "datastream": "relay_switch",
  "value": true,
  "timestamp": "2024-01-15T10:30:00Z"
}
```

**Fields:**
- `commandId`: Unique UUID for tracking command execution
- `datastream`: The actuator datastream key to control
- `value`: The value to set (boolean, number, or string)
- `timestamp`: When the command was issued

**Required Action:**
1. Execute the command on the specified datastream
2. Send ACK response to acknowledge receipt
3. Send final ACK with execution result

### 4. Command ACK (`command/ack`)

**Topic:** `mechalabs/v1/devices/{deviceId}/command/ack`

**Direction:** ESP32 → Backend

**Description:** Acknowledgment of command execution

**Payload:**
```json
{
  "commandId": "550e8400-e29b-41d4-a716-446655440000",
  "status": "SUCCESS",
  "timestamp": "2024-01-15T10:30:00Z"
}
```

**Valid Status Values:**
- `SUCCESS` - Command executed successfully
- `FAILED` - Command execution failed

**When to Send:**
- Immediately upon receiving a command (status can be interim)
- After command execution completes

## QoS Settings

- **Telemetry:** QoS 0 (at most once) - High frequency, occasional loss acceptable
- **State:** QoS 1 (at least once) - Important but not critical
- **Command:** QoS 1 (at least once) - Must be delivered
- **Command ACK:** QoS 1 (at least once) - Must be delivered

## Security
 
### Authentication
 
MQTT clients authenticate using username/password:
- **Username:** Device ID (e.g., `DEV-4A9AE932`)
- **Password:** Device secret generated during device registration (e.g., `sec_749d11c9...`)

> **Automatic Provisioning:** The MechaLabs backend automatically synchronizes device credentials with Mosquitto's password file upon creation or credential regeneration, issuing a `SIGHUP` reload to the Mosquitto container. No manual broker editing is necessary.

### Authorization

Devices can only:
- Publish to their own topics (`mechalabs/v1/devices/{theirDeviceId}/...`)
- Subscribe to their command topic (`mechalabs/v1/devices/{theirDeviceId}/command`)

## Error Handling

### Connection Errors

If MQTT connection fails:
1. Implement exponential backoff for reconnection
2. Start with 1 second, double each retry up to 60 seconds
3. Log connection errors locally

### Payload Errors

If invalid payload received:
1. Log the error locally
2. Continue normal operation
3. Consider sending a state message with status `ERROR`

## Example Implementation

### Arduino/ESP32 Example

```cpp
#include <WiFi.h>
#include <PubSubClient.h>

const char* mqttServer = "your-mqtt-broker.com";
const int mqttPort = 1883;
const char* deviceId = "ESP32-TEST-001";
const char* mqttUser = deviceId;
const char* mqttPassword = "your-device-credential";

WiFiClient espClient;
PubSubClient client(espClient);

void setup() {
  // WiFi setup...
  
  client.setServer(mqttServer, mqttPort);
  client.setCallback(callback);
  
  connectMQTT();
}

void connectMQTT() {
  while (!client.connected()) {
    if (client.connect(deviceId, mqttUser, mqttPassword)) {
      // Subscribe to command topic
      client.subscribe(("mechalabs/v1/devices/" + String(deviceId) + "/command").c_str());
      
      // Send online state
      sendState("ONLINE");
    } else {
      delay(5000);
    }
  }
}

void callback(char* topic, byte* payload, unsigned int length) {
  // Handle command
  String commandTopic = "mechalabs/v1/devices/" + String(deviceId) + "/command";
  
  if (String(topic) == commandTopic) {
    // Parse and execute command
    // Send ACK
  }
}

void sendTelemetry() {
  String topic = "mechalabs/v1/devices/" + String(deviceId) + "/telemetry";
  String payload = "{\"timestamp\":\"" + getTime() + "\",\"data\":{\"temperature\":" + String(readTemp()) + "}}";
  client.publish(topic.c_str(), payload.c_str());
}

void sendState(String status) {
  String topic = "mechalabs/v1/devices/" + String(deviceId) + "/state";
  String payload = "{\"status\":\"" + status + "\",\"timestamp\":\"" + getTime() + "\"}";
  client.publish(topic.c_str(), payload.c_str());
}

void loop() {
  if (!client.connected()) {
    connectMQTT();
  }
  client.loop();
  
  // Send telemetry every 5 seconds
  static unsigned long lastTelemetry = 0;
  if (millis() - lastTelemetry > 5000) {
    sendTelemetry();
    lastTelemetry = millis();
  }
}
```

## Testing

### Using mosquitto_pub/sub

**Subscribe to commands:**
```bash
mosquitto_sub -h localhost -u ESP32-TEST-001 -P your-password -t "mechalabs/v1/devices/ESP32-TEST-001/command"
```

**Publish telemetry:**
```bash
mosquitto_pub -h localhost -u ESP32-TEST-001 -P your-password -t "mechalabs/v1/devices/ESP32-TEST-001/telemetry" -m '{"timestamp":"2024-01-15T10:30:00Z","data":{"temperature":25.5}}'
```

**Publish state:**
```bash
mosquitto_pub -h localhost -u ESP32-TEST-001 -P your-password -t "mechalabs/v1/devices/ESP32-TEST-001/state" -m '{"status":"ONLINE"}'
```

## Troubleshooting

### Common Issues

1. **Connection Refused**
   - Check MQTT broker is running
   - Verify credentials
   - Check network connectivity

2. **Messages Not Arriving**
   - Verify topic structure matches exactly
   - Check QoS settings
   - Ensure proper ACL permissions

3. **Payload Validation Errors**
   - Ensure JSON is valid
   - Check data types match expected format
   - Verify timestamp format (ISO 8601)