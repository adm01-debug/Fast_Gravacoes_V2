# Storage

Policies de `storage.objects`/`storage.buckets` em `policies.md`. Contagens em `stats.md`.

| bucket | público | limite por arquivo | mime permitidos | criado em |
|---|---|---|---|---|
| backups | não | 50.0 MB | application/json | 2026-12-04 03:19:01.683256+00:00 |
| execution-evidence | não | 10.0 MB | image/jpeg, image/png, image/webp, image/heic, image/heif | 2026-11-21 17:38:11.086452+00:00 |
| production-photos | não | 10.0 MB | image/jpeg, image/png, image/webp, image/heic, image/heif | 2026-11-21 17:38:10.093416+00:00 |
| technical-documents | não | 20.0 MB | image/jpeg, image/png, image/webp, image/heic, image/heif, application/pdf, application/msword, application/vnd.openxmlformats-officedocument.wordprocessingml.document | 2026-11-21 17:38:10.474777+00:00 |
| tpm-evidences | não | 10.0 MB | image/jpeg, image/png, image/webp, image/heic, image/heif | 2026-11-21 17:38:10.777930+00:00 |

## Configuração (Management API)

```json
{
  "capabilities": {
    "iceberg_catalog": true,
    "list_v2": true,
    "object_versioning": true
  },
  "external": {
    "upstreamTarget": "canary"
  },
  "features": {
    "icebergCatalog": {
      "enabled": false,
      "maxCatalogs": 2,
      "maxNamespaces": 10,
      "maxTables": 10
    },
    "imageTransformation": {
      "enabled": false
    },
    "purgeCache": {
      "enabled": false
    },
    "s3Protocol": {
      "enabled": true
    },
    "vectorBuckets": {
      "enabled": false,
      "maxBuckets": 10,
      "maxIndexes": 5
    }
  },
  "fileSizeLimit": 52428800,
  "migrationVersion": "s3-multipart-uploads-parts-index"
}
```
