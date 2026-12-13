# Integraciones externas — API v1

Esta API es una capa genérica de recepción de datos. No presupone qué programa utiliza el proveedor, qué motor de base de datos tiene, cómo se llaman sus tablas ni qué campos comerciales maneja.

## Seguridad

- El administrador crea una credencial independiente para una cuenta de proveedor activa.
- La clave secreta se muestra una sola vez. En Neon solo se conserva su hash SHA-256.
- La credencial tiene permiso exclusivo `events:write`: no puede consultar la tienda, la base de datos, clientes, otros proveedores ni precios comerciales.
- Las credenciales tienen vencimiento y pueden revocarse desde la administración.
- La conexión está pensada para servidor a servidor mediante HTTPS y Bearer token. No se debe incluir la clave en código de navegador ni en código fuente distribuido de una aplicación de escritorio.
- Los datos recibidos se guardan como eventos pendientes. No modifican el inventario ni publican productos automáticamente.

## Endpoints de administración

Todos requieren una sesión autenticada de administrador.

- `GET /api/admin/integrations`: lista integraciones y metadatos; nunca devuelve claves secretas.
- `POST /api/admin/integrations`: crea una credencial. Cuerpo JSON: `{ "supplierUserId": "<uuid-del-proveedor>", "name": "Sistema externo", "expiresInDays": 365 }`. La respuesta contiene `apiKey` una sola vez.
- `POST /api/admin/integrations/{integrationId}/revoke`: revoca una credencial.
- `GET /api/admin/integration-events?status=pending&limit=50`: consulta eventos recibidos como administrador. Estados admitidos: `pending`, `processed`, `failed`, `all`.

## Endpoints para sistemas externos

### Comprobar conexión

`GET /api/integrations/v1/ping`

Encabezado: `Authorization: Bearer ts_live_...`

### Enviar eventos

`POST /api/integrations/v1/events`

Encabezados:

- `Authorization: Bearer ts_live_...`
- `Content-Type: application/json`

Ejemplo de sobre genérico (el contenido de `payload` pertenece al sistema de origen; todavía no se transforma):

```json
{
  "batchId": "lote-origen-001",
  "events": [
    {
      "eventId": "registro-origen-001",
      "eventType": "record.changed",
      "occurredAt": "2026-12-12T12:00:00.000Z",
      "payload": {
        "source": "external-system",
        "record": {
          "cualquierCampoDelSistemaOrigen": "cualquier valor"
        }
      }
    }
  ]
}
```

## Límites y comportamiento

- Entre 1 y 25 eventos por solicitud; tamaño máximo del cuerpo: 1 MB.
- `eventId` identifica cada evento de forma única dentro de una integración. Reenviar el mismo identificador se registra como duplicado y no inserta otra copia.
- `eventType` es una etiqueta genérica. `payload` acepta cualquier objeto JSON; no se imponen nombres de campos para modelo, precio, existencias ni tablas de origen.
- La respuesta es `202 Accepted` e incluye el identificador de sincronización y los conteos de eventos aceptados y duplicados.
- Los eventos quedan pendientes hasta que se configure y apruebe un adaptador de transformación. Esta versión no ejecuta SQL enviado por proveedores, no importa tablas completas y no publica cambios en el catálogo.

## Adaptador futuro

Cuando se conozca el programa real del proveedor, se podrá crear un adaptador para convertir únicamente los datos autorizados al modelo interno de catálogo e inventario. Antes de aplicarlos, el adaptador deberá validar la pertenencia al proveedor, identificadores de origen, existencias, importes e idempotencia. El proveedor nunca recibe credenciales de Neon.
