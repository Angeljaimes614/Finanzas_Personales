# Finanzas IA — Backend

Backend del asistente financiero inteligente. Función 1: **Sistema de Mensajes Inteligente** (interpretación NLP con Gemini Flash → persistencia → respuesta natural).

## Arranque rápido (Windows + PowerShell)

```powershell
# 1. Pegar tu API key de Gemini
Copy-Item .env.example .env
# editar .env y poner GEMINI_API_KEY

# 2. Levantar Postgres + Redis
docker compose up -d

# 3. Instalar y migrar
npm install
npm run prisma:generate
npm run prisma:migrate -- --name init
npm run prisma:seed

# 4. Arrancar el backend
npm run start:dev

# 5. En otra terminal, probar la Función 1
./test-messages.ps1
```

## Probar manualmente

```powershell
curl.exe -X POST http://localhost:3001/messages `
  -H "Content-Type: application/json" `
  -d '{"text":"gasté 20 en pizza"}'
```

Respuesta esperada:

```json
{
  "reply": "Listo, registré un gasto de $20 en comida.",
  "event": { "type": "expense", "amount": 20, "category": "comida", "...": "..." },
  "record": { "kind": "transaction", "id": "..." }
}
```

## Endpoints

- `GET  /health` — chequeo de salud.
- `POST /messages` — pipeline Función 1. Body: `{ "text": "...", "userId?": "uuid" }`.

## Estructura

```
backend/
  prisma/
    schema.prisma     # User, Transaction, Debt
    seed.ts           # usuario de prueba
  src/
    main.ts
    app.module.ts
    health.controller.ts
    prisma/           # cliente Prisma como módulo global
    gemini/           # cliente Gemini Flash + prompt + tipos
    messages/         # endpoint /messages
  docker-compose.yml  # postgres + redis
  test-messages.ps1   # smoke test con los 7 ejemplos del briefing
```
