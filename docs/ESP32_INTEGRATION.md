# ESP32 Integration Guide & Reference Firmware

This guide provides end-to-end instructions for integrating ESP32 microcontrollers with the **MechaLabs IoT Cloud Platform** using MQTT, real-time bi-directional telemetry, NTP time synchronization, and actuator command execution.

---

## 1. Architecture & Protocol Overview

```
                      +---------------------------------------+
                      |       MechaLabs Cloud Platform        |
                      |                                       |
                      |  [ REST API ]   [ WebSocket Server ]  |
                      |   Port 3001          Port 3001        |
                      +-------------------+-------------------+
                                          | Internal Event Bus
                                          v
                              +-----------------------+
                              | Mosquitto MQTT Broker |
                              |       Port 1883       |
                              +-----------+-----------+
                                          ^
                     MQTT (Credentials:   |
                     User: deviceId,      |
                     Pass: deviceSecret)  |
                                          v
                              +-----------------------+
                              |      ESP32 Board      |
                              |  - DHT11 Sensor (D4)  |
                              |  - Relay / LED (D2)   |
                              +-----------------------+
```

### 1.1 Automatic Credential Provisioning
When a device is created via the MechaLabs Frontend or REST API (`POST /api/v1/devices`):
1. The backend automatically generates a unique `deviceId` (e.g. `DEV-4A9AE932`) and a secure plaintext `deviceSecret` (e.g. `sec_749d11...`).
2. The backend hashes the secret and updates the Mosquitto broker's password store (`passwd`) via container IPC, sending a `SIGHUP` reload signal.
3. **The device can immediately connect without any manual server configuration.**

---

## 2. Hardware Wiring Reference

The standard reference implementation uses an ESP32 connected to a DHT11 temperature/humidity sensor and an onboard/external LED or relay module:

| Component | ESP32 Pin | Type | Notes |
|---|---|---|---|
| **DHT11 / DHT22** | **GPIO 4** (`D4`) | Input (Digital) | 10k pull-up resistor to 3.3V recommended |
| **LED / Relay** | **GPIO 2** (`D2`) | Output (Digital) | Built-in blue LED on most ESP32 DevKit boards |
| **VCC** | **3.3V / 5V** | Power | Connect 3.3V for DHT11; 5V for Relay if required |
| **GND** | **GND** | Ground | Common system ground |

---

## 3. Required Arduino Libraries

In **Arduino IDE** (Tools -> Manage Libraries) or **PlatformIO**, install:

1. **PubSubClient** by Nick O'Leary (v2.8+)
2. **ArduinoJson** by Benoît Blanchon (**v6.x**)
3. **DHT sensor library** by Adafruit (plus Adafruit Unified Sensor dependency)
4. Built-in ESP32 core libraries: `WiFi.h`, `WiFiUdp.h`, `time.h`

### PlatformIO Configuration (`platformio.ini`)
```ini
[env:esp32dev]
platform = espressif32
board = esp32dev
framework = arduino
monitor_speed = 115200
lib_deps =
    knolleary/PubSubClient@^2.8
    bblanchon/ArduinoJson@^6.21.4
    adafruit/DHT sensor library@^1.4.4
    adafruit/Adafruit Unified Sensor@^1.1.9
```

---

## 4. MQTT Topic & Payload Specifications

### 4.1 Telemetry Upstream
- **Topic:** `mechalabs/v1/devices/{deviceId}/telemetry`
- **Direction:** ESP32 → Backend
- **Interval:** Recommended every 5–15 seconds
- **Payload Format:**
```json
{
  "timestamp": 1727220000,
  "data": {
    "temperature": 27.5,
    "humidity": 60.0,
    "relay_state": true
  }
}
```
> **Note on Timestamps:** The backend accepts ISO 8601 strings or Unix epoch integers (seconds or milliseconds). If NTP is not yet synchronized or timestamp is invalid (`< 2020`), the backend automatically uses server receive time to prevent InfluxDB retention policy errors.

### 4.2 Device Status Upstream
- **Topic:** `mechalabs/v1/devices/{deviceId}/state`
- **Direction:** ESP32 → Backend
- **Payload Format:**
```json
{
  "status": "ONLINE",
  "timestamp": 1727220000
}
```

### 4.3 Downstream Commands
- **Topic:** `mechalabs/v1/devices/{deviceId}/command`
- **Direction:** Backend → ESP32
- **Payload Format:**
```json
{
  "commandId": "550e8400-e29b-41d4-a716-446655440000",
  "datastream": "relay_switch",
  "value": true,
  "timestamp": "2026-09-24T14:30:00.000Z"
}
```

### 4.4 Command Acknowledgement (ACK)
- **Topic:** `mechalabs/v1/devices/{deviceId}/command/ack`
- **Direction:** ESP32 → Backend
- **Payload Format:**
```json
{
  "commandId": "550e8400-e29b-41d4-a716-446655440000",
  "status": "SUCCESS",
  "timestamp": 1727220002
}
```

---

## 5. Complete Tested Arduino Firmware (`.ino`)

Below is the official, field-tested reference code (identical to `mechalabs-example-esp32-code.ino`):

```cpp
#include <WiFi.h>
#include <WiFiUdp.h>
#include <time.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <DHT.h>

// ==========================================
// PIN CONFIGURATION
// ==========================================
#define DHT_PIN 4
#define DHT_TYPE DHT11
#define LED_PIN 2

DHT dht(DHT_PIN, DHT_TYPE);

// ==========================================
// WIFI CREDENTIALS (2.4 GHz Required)
// ==========================================
const char* ssid = "YOUR_WIFI_SSID";
const char* wifiPassword = "YOUR_WIFI_PASSWORD";

// ==========================================
// MQTT CREDENTIALS
// ==========================================
// - Server: IP or domain of your MechaLabs backend host
// - Port: Default 1883
// - Device ID: ID assigned in MechaLabs Dashboard (e.g. DEV-4A9AE932)
// - MQTT Password: Plain secret provided at device creation
const char* mqttServer = "192.168.1.100";
const int mqttPort = 1883;

const char* deviceId = "DEV-XXXXXXXX";
const char* mqttUser = deviceId;
const char* mqttPassword = "sec_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx";

// ==========================================
// MQTT TOPICS & STATE
// ==========================================
String telemetryTopic;
String commandTopic;
String stateTopic;
String ackTopic;

WiFiClient espClient;
PubSubClient client(espClient);

unsigned long lastSensorRead = 0;
const unsigned long sensorInterval = 5000; // 5 seconds

float temperature = 0.0;
float humidity = 0.0;
bool ledState = false;

// ==========================================
// FUNCTION DECLARATIONS
// ==========================================
void connectWiFi();
void syncNTP();
void connectMQTT();
void mqttCallback(char* topic, byte* payload, unsigned int length);
void readSensor();
void sendTelemetry();
void sendState(String status);
void sendCommandACK(String commandId, String status);
bool executeCommand(String datastream, String value);

// ==========================================
// SETUP
// ==========================================
void setup()
{
  Serial.begin(115200);
  delay(1000);

  Serial.println();
  Serial.println("==================================");
  Serial.println(" MECHALABS ESP32 CONTROLLER ");
  Serial.println("==================================");

  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);
  ledState = false;

  dht.begin();
  Serial.println("[INIT] DHT sensor initialized");

  // Format MQTT topics dynamically
  telemetryTopic = "mechalabs/v1/devices/" + String(deviceId) + "/telemetry";
  commandTopic   = "mechalabs/v1/devices/" + String(deviceId) + "/command";
  stateTopic     = "mechalabs/v1/devices/" + String(deviceId) + "/state";
  ackTopic       = "mechalabs/v1/devices/" + String(deviceId) + "/command/ack";

  connectWiFi();
  syncNTP();

  client.setServer(mqttServer, mqttPort);
  client.setCallback(mqttCallback);

  connectMQTT();
}

// ==========================================
// WIFI CONNECTION
// ==========================================
void connectWiFi()
{
  Serial.println();
  Serial.print("[WIFI] Connecting to SSID: ");
  Serial.println(ssid);

  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, wifiPassword);

  while (WiFi.status() != WL_CONNECTED)
  {
    delay(500);
    Serial.print(".");
  }

  Serial.println();
  Serial.println("[WIFI] Connected successfully!");
  Serial.print("[WIFI] IP Address: ");
  Serial.println(WiFi.localIP());
}

// ==========================================
// NTP TIME SYNCHRONIZATION
// ==========================================
void syncNTP()
{
  // UTC+7 for Western Indonesian Time (WIB); adjust for your timezone
  const long gmtOffset_sec = 7 * 3600;
  const int daylightOffset_sec = 0;

  configTime(gmtOffset_sec, daylightOffset_sec, "pool.ntp.org", "time.nist.gov");

  Serial.println("[NTP] Syncing real-time clock...");
  struct tm timeinfo;
  int retries = 0;
  while (!getLocalTime(&timeinfo) && retries < 20)
  {
    delay(500);
    Serial.print(".");
    retries++;
  }

  Serial.println();
  if (retries >= 20)
  {
    Serial.println("[NTP] WARN: Could not sync time. Fallback to server time.");
  }
  else
  {
    Serial.print("[NTP] Time synchronized: ");
    Serial.println(&timeinfo, "%Y-%m-%d %H:%M:%S");
  }
}

// ==========================================
// MQTT CONNECTION & SUBSCRIPTIONS
// ==========================================
void connectMQTT()
{
  while (!client.connected())
  {
    Serial.println();
    Serial.println("[MQTT] Connecting to broker...");
    Serial.print("[MQTT] Device ID: ");
    Serial.println(deviceId);

    // Client ID = deviceId, Username = deviceId, Password = deviceSecret
    if (client.connect(deviceId, mqttUser, mqttPassword))
    {
      Serial.println("[MQTT] Connected to MechaLabs Broker!");

      // Subscribe to actuator commands
      if (client.subscribe(commandTopic.c_str()))
      {
        Serial.print("[MQTT] Subscribed to: ");
        Serial.println(commandTopic);
      }

      // Notify platform that device is ONLINE
      sendState("ONLINE");
    }
    else
    {
      Serial.print("[MQTT] Connection failed. RC=");
      Serial.print(client.state());
      Serial.println(". Retrying in 5 seconds...");
      delay(5000);
    }
  }
}

// ==========================================
// MQTT INCOMING MESSAGE CALLBACK
// ==========================================
void mqttCallback(char* topic, byte* payload, unsigned int length)
{
  Serial.println();
  Serial.println("========== MQTT COMMAND RECEIVED ==========");
  Serial.print("Topic: ");
  Serial.println(topic);

  String message = "";
  for (unsigned int i = 0; i < length; i++)
  {
    message += (char)payload[i];
  }
  Serial.print("Payload: ");
  Serial.println(message);

  StaticJsonDocument<256> doc;
  DeserializationError error = deserializeJson(doc, message);

  if (error)
  {
    Serial.println("[ERROR] Failed to parse command JSON");
    return;
  }

  String commandId  = doc["commandId"] | "";
  String datastream = doc["datastream"] | "";

  // Support boolean, numeric, and string representations
  String value = "";
  if (doc["value"].is<bool>())
  {
    value = doc["value"].as<bool>() ? "true" : "false";
  }
  else if (!doc["value"].isNull())
  {
    value = doc["value"].as<String>();
  }

  Serial.print("Command ID : ");
  Serial.println(commandId);
  Serial.print("Datastream : ");
  Serial.println(datastream);
  Serial.print("Value      : ");
  Serial.println(value);

  bool success = executeCommand(datastream, value);

  // Acknowledge command execution back to backend
  if (commandId.length() > 0)
  {
    sendCommandACK(commandId, success ? "SUCCESS" : "FAILED");
  }
  Serial.println("===========================================");
}

// ==========================================
// ACTUATOR COMMAND EXECUTION
// ==========================================
bool executeCommand(String datastream, String value)
{
  // Handles common relay/LED datastream keys
  if (datastream == "relay_switch" ||
      datastream == "relay_state"  ||
      datastream == "led_switch"   ||
      datastream == "led_state")
  {
    value.trim();
    value.toLowerCase();

    if (value == "true" || value == "1" || value == "on")
    {
      ledState = true;
      digitalWrite(LED_PIN, HIGH);
      Serial.println("[ACTUATOR] State -> ON");
      return true;
    }
    else if (value == "false" || value == "0" || value == "off")
    {
      ledState = false;
      digitalWrite(LED_PIN, LOW);
      Serial.println("[ACTUATOR] State -> OFF");
      return true;
    }
    else
    {
      Serial.println("[ERROR] Invalid boolean value received");
      return false;
    }
  }

  Serial.print("[ERROR] Unhandled datastream key: ");
  Serial.println(datastream);
  return false;
}

// ==========================================
// READ DHT11 SENSOR
// ==========================================
void readSensor()
{
  float newTemp = dht.readTemperature();
  float newHum  = dht.readHumidity();

  if (isnan(newTemp) || isnan(newHum))
  {
    Serial.println("[WARN] Failed to read from DHT11 sensor!");
    return;
  }

  temperature = newTemp;
  humidity    = newHum;

  Serial.println();
  Serial.println("---------- SENSOR READINGS ----------");
  Serial.printf("Temperature : %.1f C\n", temperature);
  Serial.printf("Humidity    : %.1f %%\n", humidity);
  Serial.printf("Relay/LED   : %s\n", ledState ? "ON" : "OFF");
  Serial.println("-------------------------------------");
}

// ==========================================
// SEND TELEMETRY PACKET
// ==========================================
void sendTelemetry()
{
  StaticJsonDocument<256> doc;

  time_t nowEpoch = time(nullptr);
  doc["timestamp"] = (unsigned long)nowEpoch;

  JsonObject data = doc.createNestedObject("data");
  data["temperature"] = temperature;
  data["humidity"]    = humidity;
  data["relay_state"] = ledState;

  String payload;
  serializeJson(doc, payload);

  if (client.publish(telemetryTopic.c_str(), payload.c_str()))
  {
    Serial.println("[MQTT] Telemetry published successfully:");
    Serial.println(payload);
  }
  else
  {
    Serial.println("[MQTT] Failed to publish telemetry!");
  }
}

// ==========================================
// SEND DEVICE STATE
// ==========================================
void sendState(String status)
{
  StaticJsonDocument<128> doc;
  doc["status"] = status;
  doc["timestamp"] = (unsigned long)time(nullptr);

  String payload;
  serializeJson(doc, payload);

  client.publish(stateTopic.c_str(), payload.c_str());
  Serial.printf("[MQTT] State update sent: %s\n", status.c_str());
}

// ==========================================
// SEND COMMAND ACK
// ==========================================
void sendCommandACK(String commandId, String status)
{
  StaticJsonDocument<128> doc;
  doc["commandId"] = commandId;
  doc["status"]    = status;
  doc["timestamp"] = (unsigned long)time(nullptr);

  String payload;
  serializeJson(doc, payload);

  if (client.publish(ackTopic.c_str(), payload.c_str()))
  {
    Serial.printf("[MQTT] ACK published: %s -> %s\n", commandId.c_str(), status.c_str());
  }
  else
  {
    Serial.println("[MQTT] Failed to publish ACK!");
  }
}

// ==========================================
// MAIN LOOP
// ==========================================
void loop()
{
  if (WiFi.status() != WL_CONNECTED)
  {
    Serial.println("[WIFI] Reconnecting...");
    connectWiFi();
  }

  if (!client.connected())
  {
    connectMQTT();
  }

  client.loop();

  // Periodic sensor sampling & transmission
  if (millis() - lastSensorRead >= sensorInterval)
  {
    lastSensorRead = millis();
    readSensor();

    if (client.connected())
    {
      sendTelemetry();
    }
  }
}
```

---

## 6. Datastream Setup in MechaLabs Dashboard

To ensure that the published values and command controls display properly in the MechaLabs UI, create the following Datastreams on your device detail page:

| Key | Name | Data Type | Unit | Category | Direction |
|---|---|---|---|---|---|
| `temperature` | Room Temperature | `DOUBLE` | `°C` | `SENSOR` | `READ` |
| `humidity` | Relative Humidity | `DOUBLE` | `°%` | `SENSOR` | `READ` |
| `relay_state` | Relay/LED Status | `BOOLEAN` | — | `ACTUATOR` | `READ` |
| `relay_switch`| Relay Switch Control | `BOOLEAN` | — | `ACTUATOR` | `WRITE` |

---

## 7. Troubleshooting & Verification

### 7.1 ESP32 RC Codes (PubSubClient `client.state()`)
- `RC = -2`: Connection timeout (verify broker IP and port).
- `RC = 4`: Bad credentials (verify `deviceId` and `deviceSecret`).
- `RC = 5`: Unauthorized (ensure device ID matches ACL topic permissions).

### 7.2 InfluxDB Telemetry Not Visible
- Ensure NTP synchronized correctly. Timestamps before 2020 are treated as unsynced Arduino `millis()` and substituted with server time.
- Verify that `temperature` and `humidity` values are numbers, and `relay_state` is boolean.