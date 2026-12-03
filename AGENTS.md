# AGENTS.md — Control de acceso biométrico (RFID + huella)

## Qué es
Sistema de acceso y asistencia para universidad con doble factor: tarjeta RFID
(RC522) + huella (R307). La huella se valida **localmente en el R307**; al
backend solo viaja el `fingerprint_template_id` (slot). Nunca se almacenan
huellas crudas.

## Estado real del repo (leer antes de tocar nada)
La aplicación real son tres piezas: `apps/frontend`, `supabase/` y `firmware/`.
- `apps/backend` (NestJS), `apps/*/Dockerfile`, `README.md` de la raíz, `docs/`
  y `.env.example` de la raíz son **remanentes de la "Fase 0"** (Docker/MQTT).
  No son fuente de verdad, no se usan y no se deben "arreglar" ni tomar como guía.
- No hay `package.json` raíz ni workspace: los comandos se ejecutan **dentro de
  `apps/frontend`**.
- `supabase/.temp/` es estado local del CLI: no versionar.
- Stack prohibido (no proponer): Docker, MQTT/Mosquitto, Redis, NestJS, Prisma,
  Render, Railway.

## Comandos (Windows, desde `apps/frontend`)
```powershell
npm.cmd install
npm.cmd run dev        # http://localhost:3000
npm.cmd run lint       # eslint --max-warnings=0
npm.cmd run typecheck
npm.cmd run build
```
Verificación mínima antes de entregar: `typecheck` + `lint` + `build`.
Funciones Edge: `deno check supabase/functions/<fn>/index.ts`. No hay
`supabase/config.toml`: migraciones y funciones se aplican/despliegan a mano
(dashboard o CLI) contra el proyecto; el repo no las ejecuta solo.

## Arquitectura
El panel (Next.js App Router) habla con Supabase Postgres con RLS. El ESP32 habla
**solo** con dos Edge Functions por HTTPS; nunca usa `service_role` ni la DB.

- **`access-webhook`**: autentica `X-API-Key` (SHA-256 vs `devices.api_key_hash`,
  exigiendo `estado = ACTIVO`), deduce el `device_id`, resuelve la credencial
  RFID y la de huella en `credentials`, decide y llama a la RPC
  `record_access_event` (evento + asistencia en una transacción). Responde
  `{ autorizado, motivo, nombre }`. El backend es la autoridad: un `DENEGADO`
  local del ESP32 nunca se convierte en permitido.
- **`device-sync`**: heartbeat cada 3 s. Actualiza telemetría del dispositivo y
  llama a la RPC `sync_device_commands`, que cierra/reporta comandos y reserva
  el siguiente `PENDIENTE` como `EN_CURSO`. Responde `{ server_time, command }`.
- **Comandos**: el panel inserta en `device_commands` (`PENDIENTE`) con un slot
  reservado por `reserve_fingerprint_slot`; el ESP32 los ejecuta y reporta cada
  paso por el mismo heartbeat. Al completar `ENROLL_USUARIO` la RPC inserta
  RFID + HUELLA de forma atómica; `DELETE_HUELLA` desactiva la huella.
- **Asistencia**: solo eventos `PERMITIDO`. Primera marca del día = entrada; la
  siguiente con ≥ 2 minutos = salida; una sola salida por día. Zona horaria
  `America/La_Paz` (el ESP32 envía UTC).

## Reglas de datos no obvias
- Idempotencia por `access_events.event_uuid`; el ESP32 reenvía el mismo UUID
  desde su cola offline. Un duplicado devuelve el resultado ya almacenado.
- Un solo comando activo por dispositivo (índice parcial UNIQUE
  `device_commands_one_active_per_device`).
- En producción la columna de tipo de credencial puede llamarse
  `credential_type` en lugar de `credential_tipo`. La migración
  `20261120042818_auto_advance_occupied_fingerprint_slots.sql` parchea la
  función en runtime a propósito; no "normalizar" ese SQL.
- `record_access_event` tuvo una sobrecarga de 9 argumentos eliminada
  deliberadamente para evitar ambigüedad en PostgREST. No reintroducirla.
- RLS: lectura para `authenticated`, escrituras sensibles vía `service_role`.
  `SUPABASE_SERVICE_ROLE_KEY` solo en Server Actions/Route Handlers
  (`src/lib/supabase/admin.ts`), nunca en componentes cliente.

## Despliegue / gotchas
- `access-webhook` necesita **"Enforce JWT Verification" desactivado**.
- `device-sync` depende de `sync_device_commands`; si la migración no está
  aplicada responde `500 migration_not_applied` y el enrolamiento real no
  funciona (el panel solo simula el progreso).
- Orden de migraciones por nombre de archivo; no reordenar ni renombrar.
- Slots de huella: rango 1–999. El slot ocupado localmente se reporta como
  `FALLIDO / SLOT_OCUPADO_LOCAL` y el panel reintenta con otro.
- `.env.local` está ignorado por Git (`.env.*`): nunca commitear claves.

## ESP32 (`firmware/cerradura_biometrica/cerradura_biometrica.ino`)
Pinout fijo: RC522 `SDA=5 SCK=18 MOSI=23 MISO=19 RST=21` (¡solo 3.3 V!);
R307 `TX→16 RX→17` a 57600 (5 V); relé `14` (activo LOW); LED RGB `R=27 G=26 B=25`.
- Un solo `.ino`, Arduino IDE estándar. Máquina de estados sin `delay()`;
  watchdog de 30 s.
- **NTP obligatorio**: sin hora válida no lee tarjeta, no hace heartbeat y no
  encola eventos.
- Config en NVS (SSID, contraseña, API key, URLs). Si falta, levanta el portal
  cautivo `Cerradura-XXXX` en `192.168.4.1`; no hay URLs hardcodeadas.
- `WiFiClientSecure::setInsecure()` es deuda técnica conocida (producción:
  `setCACert`).
- Cola offline en LittleFS `/pending` (un JSON por evento, máx. 100, 2 envíos
  cada 10 s). HTTP 400/422 descarta; red/401/403/404/429/5xx conserva.
- Los comandos remotos solo arrancan en `ST_REPOSO`, sin tarjeta pendiente de
  retirar y sin reporte anterior pendiente.

## Referencias que sí valen
- `firmware/cerradura_biometrica/README.md`: contratos, estados, OTA, cola.
- `apps/frontend/README.md`: variables, migraciones, rutas y reglas del panel.
- `supabase/functions/device-sync/README.md`: contrato completo de sincronización.
- `CHANGELOG.md`: última verificación real contra Supabase/Vercel.
