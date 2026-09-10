# Graph Report - _shared  (2026-09-10)

## Corpus Check
- Corpus is ~5,365 words - fits in a single context window. You may not need a graph.

## Summary
- 103 nodes · 135 edges · 13 communities (12 shown, 1 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Logging and telemetry
- Auth primitives and tests
- ERP contracts
- Auth types and roles
- Rate limiting
- Payload validation
- Cron authentication
- CORS controls
- Request parsing
- Supabase authentication
- AAL2 authorization
- Contract test utilities

## God Nodes (most connected - your core abstractions)
1. `jsonError()` - 6 edges
2. `authenticate()` - 6 edges
3. `Logger` - 6 edges
4. `verifyWebhook()` - 5 edges
5. `requireRole()` - 4 edges
6. `requireAal2()` - 4 edges
7. `requireElevatedAal2()` - 4 edges
8. `emit()` - 4 edges
9. `createLogger()` - 4 edges
10. `decodeJwtAal()` - 3 edges

## Surprising Connections (you probably didn't know these)
- `authenticate()` --calls--> `jsonError()`  [EXTRACTED]
  auth.ts → auth.ts  _Bridges community 9 → community 10_
- `verifyWebhook()` --calls--> `jsonError()`  [EXTRACTED]
  auth.ts → auth.ts  _Bridges community 1 → community 10_

## Import Cycles
- None detected.

## Communities (13 total, 1 thin omitted)

### Community 0 - "Logging and telemetry"
Cohesion: 0.20
Nodes (8): createLogger(), emit(), getOrCreateRequestId(), LogContext, Logger, LogLevel, serializeError(), withRequestId()

### Community 1 - "Auth primitives and tests"
Cohesion: 0.20
Nodes (7): AuthContext, hmacSha256Hex(), jsonOk(), AUTH_OPTS, OPTS, timingSafeEqual(), verifyWebhook()

### Community 2 - "ERP contracts"
Cohesion: 0.21
Nodes (10): ERPJobPatchSchema, ERPJobRequestSchema, ERPJobResponseSchema, ERPListResponseSchema, ERPLotRequestSchema, ErrorResponseSchema, validateContract(), WebhookPayloadSchema (+2 more)

### Community 3 - "Auth types and roles"
Cohesion: 0.22
Nodes (8): Aal, AppRole, AuthenticateOptions, AuthResult, ELEVATED_ROLES, EnvelopeOptions, UserLike, WebhookResult

### Community 4 - "Rate limiting"
Cohesion: 0.24
Nodes (6): checkRateLimit(), RateLimitIdentity, RateLimitOptions, resolveKey(), Supa, CORS

### Community 5 - "Payload validation"
Cohesion: 0.22
Nodes (8): ApprovePasswordResetPayload, approvePasswordResetSchema, bitrix24DataSchema, MLPredictionPayload, mlPredictionPayloadSchema, stripeDataSchema, WebhookPayload, webhookPayloadSchema

### Community 6 - "Cron authentication"
Cohesion: 0.32
Nodes (3): requireCronSecret(), requireUserOrCronSecret(), CORS

### Community 7 - "CORS controls"
Cohesion: 0.38
Nodes (6): ALLOWED_ORIGINS, DEFAULT_ORIGINS, EXTRA_ORIGINS, getCorsHeaders(), handleCorsPreflight(), pickAllowedOrigin()

### Community 8 - "Request parsing"
Cohesion: 0.47
Nodes (5): badRequest(), ParseContext, parseOrError(), ParseResult, readJson()

### Community 9 - "Supabase authentication"
Cohesion: 0.40
Nodes (4): authenticate(), decodeJwtAal(), getUser(), UserClient

### Community 10 - "AAL2 authorization"
Cohesion: 0.67
Nodes (4): jsonError(), requireAal2(), requireElevatedAal2(), requireRole()

## Knowledge Gaps
- **36 isolated node(s):** `OPTS`, `AUTH_OPTS`, `AppRole`, `ELEVATED_ROLES`, `Aal` (+31 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **What connects `OPTS`, `AUTH_OPTS`, `AppRole` to the rest of the system?**
  _36 weakly-connected nodes found - possible documentation gaps or missing edges._