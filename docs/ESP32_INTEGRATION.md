# ESP32 Integration Guide

This guide provides step-by-step instructions for integrating ESP32 devices with the MechaLabs IoT platform.

## Prerequisites

- ESP32 development board
- Arduino IDE or PlatformIO
- MQTT library (PubSubClient)
- WiFi connectivity
- MechaLabs backend server running

## Hardware Setup

### Required Components

- ESP32 board (any variant)
- Sensors/actuators as needed
- Power supply
- WiFi connection

### Circuit Diagram Example

```
ESP32 Pinout:
- GPIO 4: DHT22 Temperature Sensor
- GPIO 5: Relay Module
- GPIO 22: LED Indicator
- 3.3V: Sensor Power
- GND: Ground
```

## Software Setup

### 1. Install Required Libraries

**Using Arduino IDE Library Manager:**
- PubSubClient by Nick O'Leary
- WiFi by Arduino
- DHT sensor library (if using DHT sensors)

**Using PlatformIO:**
```ini
[env:esp32]
platform = espressif32
board = esp32dev
framework = arduino
lib_deps = 
    PubSubClient
    WiFi
    DHT sensor library
```

### 2. Basic ESP32 Code Structure

```cpp
#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>

// WiFi Configuration
const char* ssid = "YOUR_WIFI_SSID";
const char* password = "YOUR_WIFI_PASSWORD";

// MQTT Configuration
const char* mqttServer = "your-mqtt-broker.com";
const int mqttPort = 1883;
const char* deviceId = "ESP32-TEST-001";
const char* mqttUser = deviceId;
const char* mqttPassword = "your-device-credential";

// Telemetry Configuration
const unsigned long telemetryInterval = 5000; // 5 seconds

WiFiClient espClient;
PubSubClient client(espClient);

unsigned long lastTelemetry = 0;
unsigned long lastHeartbeat = 0;

void setup() {
  Serial.begin(115200);
  
  // Initialize hardware
  initSensors();
  initActuators();
  
  // Connect to WiFi
  connectWiFi();
  
  // Connect to MQTT
  connectMQTT();
}

void loop() {
  if (!client.connected()) {
    connectMQTT();
  }
  client.loop();
  
  // Send telemetry periodically
  if (millis() - lastTelemetry > telemetryInterval) {
    sendTelemetry();
    lastTelemetry = millis();
  }
  
  // Send heartbeat periodically
  if (millis() - lastHeartbeat > 300000) { // 5 minutes
    sendState("ONLINE");
    lastHeartbeat = millis();
  }
}
```

## WiFi Connection

```cpp
void connectWiFi() {
  Serial.println("Connecting to WiFi...");
  
  WiFi.begin(ssid, password);
  
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  
  Serial.println("WiFi connected");
  Serial.println("IP address: ");
  Serial.println(WiFi.localIP());
}
```

## MQTT Connection

```cpp
void connectMQTT() {
  while (!client.connected()) {
    Serial.print("Attempting MQTT connection...");
    
    if (client.connect(deviceId, mqttUser, mqttPassword)) {
      Serial.println("connected");
      
      // Subscribe to command topic
      String commandTopic = "mechalabs/v1/devices/" + String(deviceId) + "/command";
      client.subscribe(commandTopic.c_str());
      
      // Send online state
      sendState("ONLINE");
      
    } else {
      Serial.print("failed, rc=");
      Serial.print(client.state());
      Serial.println(" retrying in 5 seconds");
      delay(5000);
    }
  }
}

void callback(char* topic, byte* payload, unsigned int length) {
  Serial.print("Message arrived [");
  Serial.print(topic);
  Serial.print("]: ");
  
  String message;
  for (unsigned int i = 0; i < length; i++) {
    message += (char)payload[i];
  }
  Serial.println(message);
  
  // Handle command
  handleCommand(message);
}

// Set callback in setup()
client.setCallback(callback);
```

## Sending Telemetry

```cpp
void sendTelemetry() {
  String topic = "mechalabs/v1/devices/" + String(deviceId) + "/telemetry";
  
  // Create JSON payload
  StaticJsonDocument<256> doc;
  doc["timestamp"] = getISO8601Time();
  
  JsonObject data = doc.createNestedObject("data");
  data["temperature"] = readTemperature();
  data["humidity"] = readHumidity();
  data["relay_state"] = getRelayState();
  
  String payload;
  serializeJson(doc, payload);
  
  if (client.publish(topic.c_str(), payload.c_str())) {
    Serial.println("Telemetry sent successfully");
  } else {
    Serial.println("Failed to send telemetry");
  }
}

// Helper function to get ISO 8601 time
String getISO8601Time() {
  // This is a simplified version - for production, use NTP
  unsigned long epoch = millis() / 1000;
  char timestamp[25];
  sprintf(timestamp, "2024-01-15T%02d:%02d:%02dZ", 
          (epoch / 3600) % 24, (epoch / 60) % 60, epoch % 60);
  return String(timestamp);
}
```

## Sending State Updates

```cpp
void sendState(String status) {
  String topic = "mechalabs/v1/devices/" + String(deviceId) + "/state";
  
  StaticJsonDocument<128> doc;
  doc["status"] = status;
  doc["timestamp"] = getISO8601Time();
  
  String payload;
  serializeJson(doc, payload);
  
  client.publish(topic.c_str(), payload.c_str());
  Serial.println("State sent: " + status);
}
```

## Handling Commands

```cpp
void handleCommand(String payload) {
  StaticJsonDocument<256> doc;
  DeserializationError error = deserializeJson(doc, payload);
  
  if (error) {
    Serial.println("Failed to parse command");
    return;
  }
  
  String commandId = doc["commandId"];
  String datastream = doc["datastream"];
  String value = doc["value"];
  
  Serial.println("Command received:");
  Serial.println("  Command ID: " + commandId);
  Serial.println("  Datastream: " + datastream);
  Serial.println("  Value: " + value);
  
  // Execute command based on datastream
  bool success = executeCommand(datastream, value);
  
  // Send ACK
  sendCommandACK(commandId, success ? "SUCCESS" : "FAILED");
}

bool executeCommand(String datastream, String value) {
  if (datastream == "relay_switch") {
    bool newState = (value == "true" || value == "1");
    setRelay(newState);
    return true;
  }
  
  if (datastream == "led_brightness") {
    int brightness = value.toInt();
    setLEDBrightness(brightness);
    return true;
  }
  
  // Add custom datastream handlers here
  
  Serial.println("Unknown datastream: " + datastream);
  return false;
}

void sendCommandACK(String commandId, String status) {
  String topic = "mechalabs/v1/devices/" + String(deviceId) + "/command/ack";
  
  StaticJsonDocument<128> doc;
  doc["commandId"] = commandId;
  doc["status"] = status;
  doc["timestamp"] = getISO8601Time();
  
  String payload;
  serializeJson(doc, payload);
  
  client.publish(topic.c_str(), payload.c_str());
  Serial.println("ACK sent: " + status);
}
```

## Sensor Integration Examples

### DHT22 Temperature/Humidity Sensor

```cpp
#include <DHT.h>

#define DHTPIN 4
#define DHTTYPE DHT22

DHT dht(DHTPIN, DHTTYPE);

void initSensors() {
  dht.begin();
}

float readTemperature() {
  float temp = dht.readTemperature();
  if (isnan(temp)) {
    Serial.println("Failed to read temperature");
    return 0.0;
  }
  return temp;
}

float readHumidity() {
  float hum = dht.readHumidity();
  if (isnan(hum)) {
    Serial.println("Failed to read humidity");
    return 0.0;
  }
  return hum;
}
```

### Relay Control

```cpp
#define RELAY_PIN 5

void initActuators() {
  pinMode(RELAY_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, LOW);
}

void setRelay(bool state) {
  digitalWrite(RELAY_PIN, state ? HIGH : LOW);
  Serial.println("Relay set to: " + String(state ? "ON" : "OFF"));
}

bool getRelayState() {
  return digitalRead(RELAY_PIN) == HIGH;
}
```

### LED Brightness Control (PWM)

```cpp
#define LED_PIN 22

void setLEDBrightness(int brightness) {
  // Convert 0-100 to 0-255 for PWM
  int pwmValue = map(brightness, 0, 100, 0, 255);
  analogWrite(LED_PIN, pwmValue);
  Serial.println("LED brightness set to: " + String(brightness) + "%");
}
```

## Error Handling

### Connection Recovery

```cpp
void maintainConnections() {
  static unsigned long lastWiFiCheck = 0;
  
  // Check WiFi connection every 30 seconds
  if (millis() - lastWiFiCheck > 30000) {
    if (WiFi.status() != WL_CONNECTED) {
      Serial.println("WiFi disconnected, reconnecting...");
      connectWiFi();
    }
    lastWiFiCheck = millis();
  }
  
  // MQTT connection is handled in main loop
}
```

### Error State Reporting

```cpp
void reportError(String errorMessage) {
  Serial.println("ERROR: " + errorMessage);
  
  // Send error state to backend
  sendState("ERROR");
  
  // Optional: Send error details via telemetry
  String topic = "mechalabs/v1/devices/" + String(deviceId) + "/telemetry";
  
  StaticJsonDocument<256> doc;
  doc["timestamp"] = getISO8601Time();
  
  JsonObject data = doc.createNestedObject("data");
  data["error"] = errorMessage;
  data["uptime"] = millis() / 1000;
  
  String payload;
  serializeJson(doc, payload);
  
  client.publish(topic.c_str(), payload.c_str());
}
```

## Power Management

### Deep Sleep Mode

```cpp
#include "esp_sleep.h"

#define DEEP_SLEEP_INTERVAL 300000000 // 5 minutes in microseconds

void enterDeepSleep() {
  Serial.println("Entering deep sleep mode");
  ESP.deepSleep(DEEP_SLEEP_INTERVAL);
}

// Use in setup() if device should sleep periodically
void setup() {
  // ... initialization code ...
  
  // After completing tasks, enter deep sleep
  // enterDeepSleep();
}
```

## Security Best Practices

### 1. Use HTTPS for OTA Updates

```cpp
#include <HTTPUpdate.h>

void performOTAUpdate() {
  String firmwareUrl = "https://your-server.com/firmware.bin";
  
  WiFiClientSecure client;
  client.setCACert(root_ca); // Load your CA certificate
  
  t_httpUpdate_return ret = ESPhttpUpdate.update(client, firmwareUrl);
  
  switch (ret) {
    case HTTP_UPDATE_OK:
      Serial.println("Update successful");
      break;
    case HTTP_UPDATE_FAIL:
      Serial.println("Update failed");
      break;
    default:
      Serial.println("Update error");
      break;
  }
}
```

### 2. Secure Credential Storage

```cpp
#include <Preferences.h>

Preferences preferences;

void saveCredentials(const char* user, const char* pass) {
  preferences.begin("credentials", false);
  preferences.putString("mqtt_user", user);
  preferences.putString("mqtt_pass", pass);
  preferences.end();
}

void loadCredentials(char* user, char* pass) {
  preferences.begin("credentials", false);
  String u = preferences.getString("mqtt_user", "");
  String p = preferences.getString("mqtt_pass", "");
  preferences.end();
  
  strcpy(user, u.c_str());
  strcpy(pass, p.c_str());
}
```

## Testing and Debugging

### Serial Output Monitoring

```cpp
void debugTelemetry() {
  Serial.println("=== Telemetry Debug ===");
  Serial.print("Temperature: ");
  Serial.println(readTemperature());
  Serial.print("Humidity: ");
  Serial.println(readHumidity());
  Serial.print("Relay State: ");
  Serial.println(getRelayState() ? "ON" : "OFF");
  Serial.println("========================");
}
```

### MQTT Message Testing

Use the backend's MQTT testing interface or mosquitto tools:

```bash
# Subscribe to device telemetry
mosquitto_sub -h localhost -t "mechalabs/v1/devices/ESP32-TEST-001/telemetry" -v

# Send test command
mosquitto_pub -h localhost -t "mechalabs/v1/devices/ESP32-TEST-001/command" -m '{"commandId":"test-123","datastream":"relay_switch","value":true}'
```

## Complete Example

See the `examples/` directory for complete working examples:
- `basic_sensor/` - Simple temperature/humidity sensor
- `relay_control/` - Relay control with command handling
- `advanced_ota/` - OTA updates with HTTPS

## Troubleshooting

### Common Issues

1. **WiFi Connection Fails**
   - Check SSID and password
   - Verify WiFi signal strength
   - Check router settings

2. **MQTT Connection Fails**
   - Verify broker address and port
   - Check credentials
   - Ensure broker is running
   - Check firewall settings

3. **Telemetry Not Received**
   - Verify topic structure
   - Check JSON payload format
   - Ensure device is subscribed to correct topics
   - Check backend logs

4. **Commands Not Executed**
   - Verify datastream key matches backend configuration
   - Check callback function is registered
   - Verify actuator wiring
   - Check serial monitor for errors

## Next Steps

1. **Configure Backend Datastreams**: Set up datastreams in the backend that match your sensor keys
2. **Test Integration**: Use the backend's web interface to verify telemetry and commands
3. **Add More Sensors**: Integrate additional sensors following the same pattern
4. **Implement Custom Logic**: Add device-specific logic and features
5. **Deploy**: Prepare your device for production deployment

## Support

For issues and questions:
- Check the backend logs for error messages
- Review MQTT topic documentation
- Consult API documentation for backend endpoints
- Open an issue on GitHub for bugs