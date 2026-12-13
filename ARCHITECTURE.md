# Architecture

## Frontend

- React 19 and TypeScript provide the application shell and typed modules.
- Vite provides development and production builds.
- `src/MailFlowWorkspace.tsx` renders the scenario explorer, illustrated topology/sequence views, step inspector, and synchronized packet-flow trace.
- React Flow renders the pan/zoom topology and its animated, directional connections.
- `src/workspaceData.ts` defines the categorized, deterministic mail-flow scenarios and typed infrastructure metadata.
- Zustand and React Query are available for application and server state in later iterations.
- `src/workspace.css` defines the compact technical workspace and responsive layout; infrastructure illustrations are original inline SVGs.

## Data model

`src/workspaceData.ts` defines 21 categorized illustrative scenarios. Each step describes an equipment type, service zone, hostname, protocol, port, TLS/certificate information, action, and response. Public sample IPs use documentation ranges; private examples use RFC 1918 ranges. Microsoft-managed cloud services intentionally do not show customer-facing IPs.

## Main modules

The Mail Flow Explorer synchronizes scenario selection, journey steps, active topology equipment, step details, and packet-flow rows. It includes network and sequence views, editable hostname/example-IP fields, search, theme switching, fullscreen topology, and play/pause/step/reset controls at 0.5x–4x.

## Backend integration boundary

All current mail-flow values and events are deterministic examples, not live tenant telemetry or network results. The planned FastAPI services are `mailflow`, `smtp`, `dns`, `ip_intelligence`, `exchange`, `hybrid`, `gateway`, `header_analyzer`, `ndr_analyzer`, `connector_analyzer`, and `simulation_engine`. Keep verified live results clearly separated from simulated values.
