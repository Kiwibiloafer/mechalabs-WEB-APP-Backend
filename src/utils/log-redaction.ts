/**
 * Sensitive data redaction utility for logging
 * Prevents sensitive information from appearing in logs
 */

// Patterns that should be redacted from logs
const SENSITIVE_PATTERNS = [
  // Passwords
  /"password":\s*"[^"]+"/gi,
  /"password":\s*"[^"]+/gi,
  /password\s*=\s*[^,\s}]+/gi,
  
  // API Keys and Tokens
  /"apiKey":\s*"[^"]+"/gi,
  /"token":\s*"[^"]+"/gi,
  /"accessToken":\s*"[^"]+"/gi,
  /"refreshToken":\s*"[^"]+"/gi,
  /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi,
  
  // Secrets
  /"secret":\s*"[^"]+"/gi,
  /"clientSecret":\s*"[^"]+"/gi,
  
  // MQTT credentials
  /"mqttPassword":\s*"[^"]+"/gi,
  
  // Database URLs
  /postgresql:\/\/[^@]+@[^:]+:[^@]+/gi,
  /mysql:\/\/[^@]+@[^:]+:[^@]+/gi,
  
  // Email addresses (partial redaction)
  /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/gi,
];

// Keys that should be completely redacted
const SENSITIVE_KEYS = [
  'password',
  'apiKey',
  'token',
  'accessToken',
  'refreshToken',
  'secret',
  'clientSecret',
  'mqttPassword',
  'authorization',
  'cookie',
];

/**
 * Redact sensitive data from a string
 */
export const redactSensitiveData = (input: string): string => {
  let redacted = input;

  // Apply pattern-based redaction
  for (const pattern of SENSITIVE_PATTERNS) {
    redacted = redacted.replace(pattern, '[REDACTED]');
  }

  return redacted;
};

/**
 * Redact sensitive keys from an object (returns a new object)
 */
export const redactObject = (obj: unknown): unknown => {
  if (obj === null || obj === undefined) {
    return obj;
  }

  if (typeof obj === 'string') {
    return redactSensitiveData(obj);
  }

  if (Array.isArray(obj)) {
    return obj.map(redactObject);
  }

  if (typeof obj === 'object') {
    const redacted: Record<string, unknown> = {};
    
    for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
      const lowerKey = key.toLowerCase();
      
      if (SENSITIVE_KEYS.some(sensitiveKey => lowerKey.includes(sensitiveKey))) {
        redacted[key] = '[REDACTED]';
      } else {
        redacted[key] = redactObject(value);
      }
    }
    
    return redacted;
  }

  return obj;
};

/**
 * Pino log serializer that redacts sensitive data
 */
export const createRedactedSerializer = () => {
  return {
    serializers: {
      req: (req: any) => {
        return {
          method: req.method,
          url: req.url,
          headers: redactObject(req.headers),
          query: redactObject(req.query),
          body: redactObject(req.body),
        };
      },
      err: (err: any) => {
        const redactedErr = redactObject(err) as Record<string, unknown>;
        return {
          message: err.message,
          stack: err.stack,
          ...redactedErr,
        };
      },
    },
  };
};