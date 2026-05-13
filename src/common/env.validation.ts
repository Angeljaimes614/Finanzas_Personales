/**
 * Validación del .env al arrancar. Si falta una variable crítica, el app no arranca
 * y dice exactamente qué falta. Esto evita errores tardíos en producción.
 */
export function validateEnv(config: Record<string, unknown>) {
  const required = ['DATABASE_URL', 'REDIS_URL', 'JWT_SECRET', 'GEMINI_API_KEY'];
  const missing: string[] = [];
  for (const key of required) {
    const v = config[key];
    if (v == null || v === '' || v === 'pega-aqui-tu-key' || v === 'cambia-esto-en-produccion') {
      missing.push(key);
    }
  }
  if (missing.length > 0) {
    throw new Error(
      `Variables de entorno faltantes o sin configurar: ${missing.join(', ')}.\n` +
      `Editá backend/.env y completá esos valores.`,
    );
  }

  // Defaults seguros para opcionales
  const defaults: Record<string, string> = {
    PORT: '3001',
    NODE_ENV: 'development',
    JWT_ACCESS_TTL: '15m',
    JWT_REFRESH_TTL_DAYS: '30',
    THROTTLE_GLOBAL_LIMIT: '120',
    THROTTLE_AUTH_LIMIT: '10',
    GEMINI_MODEL: 'gemini-2.5-flash',
    DEFAULT_CURRENCY: 'USD',
    DEV_DEFAULT_USER_ID: '00000000-0000-0000-0000-000000000001',
  };
  for (const [k, v] of Object.entries(defaults)) {
    if (config[k] == null || config[k] === '') config[k] = v;
  }
  return config;
}
