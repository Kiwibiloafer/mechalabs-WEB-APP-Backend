import { exec } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs/promises';
import * as path from 'path';
import { logger } from '../config/logger';

const execAsync = promisify(exec);

const MOSQUITTO_CONTAINER = process.env.MOSQUITTO_CONTAINER ?? 'mechalabs-mosquitto';

// Absolute path to the passwd file on the host (where Node.js runs)
// Falls back to searching relative to this file for local dev
const HOST_PASSWD_FILE =
  process.env.MOSQUITTO_PASSWD_HOST_PATH ??
  path.resolve(__dirname, '../../docker/mosquitto/passwd');

/**
 * Generate a Mosquitto-compatible password hash for a given deviceId + secret.
 * Uses `mosquitto_passwd -b` inside a temporary writable location in the container,
 * reads the generated hash line, then returns just the hash portion.
 */
async function generateMosquittoHash(deviceId: string, plainSecret: string): Promise<string> {
  // Write to /tmp inside the container — always writable
  const tmpFile = `/tmp/mqpasswd_${deviceId}_${Date.now()}`;

  try {
    await execAsync(
      `docker exec ${MOSQUITTO_CONTAINER} mosquitto_passwd -b -c ${tmpFile} ${deviceId} ${plainSecret}`,
    );

    const { stdout } = await execAsync(
      `docker exec ${MOSQUITTO_CONTAINER} cat ${tmpFile}`,
    );

    // Cleanup tmp file
    await execAsync(`docker exec ${MOSQUITTO_CONTAINER} rm -f ${tmpFile}`).catch(() => {});

    const line = stdout.trim();
    if (!line) {
      throw new Error('mosquitto_passwd produced empty output');
    }
    return line; // e.g. "DEV-XXXX:$7$101$..."
  } catch (err) {
    // Cleanup on error
    await execAsync(`docker exec ${MOSQUITTO_CONTAINER} rm -f ${tmpFile}`).catch(() => {});
    throw err;
  }
}

/**
 * Read the current passwd file from the host, returning lines keyed by username.
 */
async function readPasswdFile(): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  try {
    const content = await fs.readFile(HOST_PASSWD_FILE, 'utf8');
    for (const line of content.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const colonIdx = trimmed.indexOf(':');
      if (colonIdx === -1) continue;
      const user = trimmed.substring(0, colonIdx);
      map.set(user, trimmed);
    }
  } catch (err: unknown) {
    // If file doesn't exist yet, start fresh
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  }
  return map;
}

/**
 * Write the passwd map back to the host file.
 */
async function writePasswdFile(entries: Map<string, string>): Promise<void> {
  const content = [...entries.values()].join('\n') + '\n';
  await fs.writeFile(HOST_PASSWD_FILE, content, 'utf8');
}

/**
 * Send SIGHUP to the Mosquitto container so it reloads the passwd file
 * without a full restart.
 */
async function reloadMosquitto(): Promise<void> {
  await execAsync(`docker kill --signal=HUP ${MOSQUITTO_CONTAINER}`);
}

/**
 * Register (or update) a device's MQTT credentials.
 *
 * Flow:
 *  1. Generate Mosquitto hash via container
 *  2. Update the host-side passwd file directly
 *  3. Send SIGHUP to Mosquitto to reload — no container restart needed
 */
export async function registerMqttCredential(deviceId: string, plainSecret: string): Promise<void> {
  try {
    const hashLine = await generateMosquittoHash(deviceId, plainSecret);

    const entries = await readPasswdFile();
    entries.set(deviceId, hashLine);
    await writePasswdFile(entries);

    await reloadMosquitto();

    logger.info({ deviceId }, 'MQTT credentials registered in Mosquitto');
  } catch (err) {
    logger.error({ err, deviceId }, 'Failed to register MQTT credentials in Mosquitto');
    // Don't rethrow — device is already created in DB; credentials can be regenerated
  }
}

/**
 * Remove a device's MQTT credentials from Mosquitto.
 *
 * Flow:
 *  1. Remove the entry from the host-side passwd file
 *  2. Send SIGHUP to Mosquitto to reload
 */
export async function removeMqttCredential(deviceId: string): Promise<void> {
  try {
    const entries = await readPasswdFile();
    if (!entries.has(deviceId)) {
      logger.warn({ deviceId }, 'MQTT credential not found in passwd file, skipping removal');
      return;
    }
    entries.delete(deviceId);
    await writePasswdFile(entries);

    await reloadMosquitto();

    logger.info({ deviceId }, 'MQTT credentials removed from Mosquitto');
  } catch (err) {
    logger.error({ err, deviceId }, 'Failed to remove MQTT credentials from Mosquitto');
  }
}
