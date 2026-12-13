# MailFlow Explorer

An interactive mail-infrastructure visualization and troubleshooting workspace for Microsoft Exchange Online, Exchange on-premises, SMTP, DNS, and third-party email security gateways.

## Requirements

- Node.js 22 or newer
- npm 10 or newer

## Start locally

```powershell
npm install
npm run dev
```

Open the URL printed by Vite (normally `http://localhost:5173`).

## Production build

```powershell
npm run build
npm run preview
```

## Tests

```powershell
npm test
```

## Docker

```powershell
docker compose up --build
```

The web application will be available at `http://localhost:8080`.

## Implementation scope

The current release provides deterministic, clearly simulated mail-flow data across 21 inbound, outbound, internal, hybrid, and security scenarios. It includes:

- A searchable scenario explorer with expandable journey steps.
- A dark technical topology with original, selectable SVG equipment illustrations.
- Network and sequence views, animated connections, and fullscreen canvas.
- Synchronized playback, step details, and packet-flow events.
- Editable hostname and example-IP fields.

All IPs shown in simulated external infrastructure use documentation address ranges. Microsoft-managed services are represented as logical cloud services and do not expose invented IPs.

Live DNS, SMTP, tenant, Graph, and email-header lookups are not performed by the frontend. A FastAPI backend can be added behind the existing modular architecture for subsequent releases.
