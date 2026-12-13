# External API foundation (v1)

This API is a generic inbound transport layer for external systems. It deliberately does not assume a supplier's software, database engine, table names, or business fields.

## Security model

- An administrator creates a separate integration credential for an existing active supplier account.
- The secret is shown once. Only its SHA-256 hash is stored.
- Credentials are scoped to `events:write`; they cannot read the storefront, database, customer records, other suppliers, or commercial listings.
- Credentials may expire and can be revoked by an administrator.
- Requests use HTTPS and a server-to-server bearer token. Do not embed credentials in browser code or desktop application source distributed to end users.
- Each incoming event is stored as pending data. No payload is applied to the catalog or storefront automatically.

## Admin endpoints

All admin endpoints require an authenticated administrator session.

- `GET /api/admin/integrations` — list integration metadata (never returns a secret).
- `POST /api/admin/integrations` — create a credential. JSON body: `{ "supplierUserId": "<supplier-user-uuid>", "name": "Sistema externo", "expiresInDays": 365 }`. The response contains `apiKey` once.
- `POST /api/admin/integrations/{integrationId}/revoke` — revoke a credential.
- `GET /api/admin/integration-events?status=pending&limit=50` — inspect received events as administrator. Supported status filters: `pending`, `processed`, `failed`, `all`.

## External endpoints

### Health check

`GET /api/integrations/v1/ping`

Header: `Authorization: Bearer ts_live_...`

### Receive events

`POST /api/integrations/v1/events`

Headers:

- `Authorization: Bearer ts_live_...`
- `Content-Type: application/json`

Generic envelope example (the `payload` remains source-defined and is not mapped yet):

```json
{
  "batchId": "optional-source-batch-001",
  "events": [
    {
      "eventId": "source-record-change-001",
      "eventType": "record.changed",
      "occurredAt": "2026-12-12T12:00:00.000Z",
      "payload": {
        "source": "external-system",
        "record": {
          "anySourceField": "any source value"
        }
      }
    }
  ]
}
```

Limits and behavior:

- 1–25 events per request; maximum serialized request size 1 MB.
- `eventId` is unique per integration and provides idempotency. Re-sending the same event ID is counted as a duplicate instead of inserting it again.
- `eventType` is a generic event label. `payload` accepts an arbitrary JSON object; no product, price, stock, or database field names are prescribed.
- The response is `202 Accepted` and returns accepted/duplicate counts and a sync ID.
- Received events remain pending until an administrator-approved mapping/adapter is implemented. The v1 receiver does not execute SQL from a supplier, import database tables, or publish catalog changes.

## Future adapter layer

When a real provider system is selected, an adapter can translate that system's permitted fields into the existing internal catalog and inventory model. The adapter must validate ownership, source IDs, quantities, monetary values, and replay/idempotency behavior before applying changes. The external system must never receive database credentials.
