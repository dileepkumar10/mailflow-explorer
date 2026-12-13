# API Planning

The first frontend release uses deterministic local scenario data. Suggested REST resources for a subsequent FastAPI implementation:

| Resource | Methods | Purpose |
|---|---|---|
| `/api/scenarios` | GET, POST, PUT | Read and store mail-flow scenarios |
| `/api/gateways` | GET, POST, PUT | Manage provider gateway configurations |
| `/api/smtp/simulate` | POST | Execute a deterministic SMTP conversation simulation |
| `/api/dns/lookup` | POST | Perform allowlisted DNS lookups |
| `/api/headers/analyze` | POST | Parse submitted email headers |
| `/api/ndr/analyze` | POST | Decode NDR content and status codes |
| `/api/connectors/analyze` | POST | Run heuristic connector configuration checks |

Live network and tenant operations must use validated inputs, SSRF controls, rate limiting, audit logging, and secret-free frontend configuration.
