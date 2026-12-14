# Architecture

## Frontend

- React 19 and TypeScript provide the application shell and typed modules.
- Vite provides development and production builds.
- `src/MailFlowWorkspace.tsx` renders the scenario explorer, illustrated topology/sequence views, step inspector, and synchronized packet-flow trace.
- Inline SVG renders the pan/zoom topology and its animated, directional connections.
- Shared node geometry defines artwork bounds, side ports, and text/badge clearance. The connection router finds orthogonal obstacle-avoiding paths with rounded corners against the full layout, keeping links stable during progressive discovery. Requests and responses use the same path in opposite directions; multi-hop paths remain separate SVG subpaths rather than drawing through intermediate devices. Small, fixed-size endpoint dots replace arrowheads in both network and sequence views; the moving envelope and source/destination badges communicate direction. Camera framing reserves room for routing lanes.
- Device caption backgrounds and connection clearance use the same wrapped-text bounds; local-processing rings render underneath captions. Sequence headers wrap within their lane widths, and header/event heights grow with their text. The sequence toolbar occupies its own row rather than covering SVG labels.
- `src/workspaceData.ts` defines the categorized, deterministic mail-flow scenarios and typed infrastructure metadata.
- Zustand and React Query are available for application and server state in later iterations.
- `src/workspace.css` defines the technical workspace and responsive layout. `src/visualization/device-illustrations.tsx` provides original realistic, shaded SVG hardware and cloud-service illustrations shared by the topology and step inspector. Material gradients use per-instance IDs so repeated devices render independently.

## Data model

`src/workspaceData.ts` combines 22 illustrative mail-flow scenarios with four availability architectures from `src/freebusy-data.ts`. Mail scenarios include envelope addresses and optional forwarding, group-member, and authentication inputs. Free/Busy scenarios include typed component roles, deployment mode, sharing limits, calendar visibility, prerequisites, and documentation sources. Each step describes an equipment type, service zone, hostname, protocol, port, TLS/certificate information, action, and response. Mailbox ownership follows its hosting Exchange service. Public sample IPs use documentation ranges; private examples use RFC 1918 ranges. Microsoft-managed cloud services intentionally do not show customer-facing IPs.

## Main modules

The Mail Flow Explorer synchronizes scenario selection, journey steps, active topology equipment, step details, and packet-flow rows. It includes network and sequence views, editable hostname/example-IP fields, search, theme switching, fullscreen topology, and play/pause/step/reset controls at 0.5x–4x.

`flow-activity.tsx` retains exchange details through queued, playing, paused, completed, and failed states in a compact panel below the visualization. Packet position and active-edge selection share the same hop-progress calculation; the envelope follows each directed SVG path above the equipment layer. Local events render a progress ring instead of a network packet. The network view renders only discovered devices and visible connections, starting with the sender alone. Infrastructure fades in as the journey advances along an ascending isometric route, with DNS infrastructure on a separate branch. Follow mode frames discovered devices on the active exchange, including transit nodes and routed waypoints, and only moves when that exchange would leave the frame. Overview instead frames all discovered equipment. Manual pan/zoom is preserved during playback; explicit camera controls or a reset/rewind to fewer discovered devices restore automatic framing. Reduced-motion preferences disable reveals and camera transitions. Protocol colors are shared with the sequence view. Event rows and device artwork are memoized to avoid rebuilding them on every animation frame. Packet and sequence containers scroll independently to the selected event. Configuration changes reset the simulation; selecting equipment only changes the inspector.

`scenario-graph.ts` separates SMTP endpoints from network transit and mailbox resources. Event generators share a route finder that rejects disconnected paths and prevents transit through unrelated service endpoints. Inbound clients submit to their sending MTA before that MTA resolves the recipient ingress MX and its addresses. SMTP sessions re-establish EHLO capabilities after summarized TLS 1.3 negotiation. Local processing events represent group expansion, shared-mailbox resolution, forwarding, and authentication outcomes without inventing network hops. Authentication uses explicit illustrative SPF and DKIM inputs with strict DMARC alignment; it does not perform cryptographic verification. Generators end at the first failure or blocking policy, and the clock exposes a failed terminal state. Recipient clients initiate access to the delivered message.

## Availability architecture

`freebusy-simulation.ts` builds explicit HTTPS/internal service graphs rather than feeding calendar requests into SMTP, MX lookup, or message-delivery generators. It covers same-tenant Exchange Online, Graph-enabled on-premises-to-cloud hybrid, Classic Full Hybrid cloud-to-on-premises, and cross-organization Exchange sharing. Identity and Autodiscover services use auxiliary layout branches; network perimeter nodes remain transit, never authentication endpoints. Component ownership reflects the hosting organization.

Availability requests stay pending while discovery, OAuth, permission checks, calendar reads, and privacy projection run; responses unwind back to the requesting client. The Graph workflow's app/build/cloud prerequisites and the reverse direction's published Autodiscover/EWS prerequisites are explicit. Cross-organization sharing does not imply a Graph bypass of tenant policy. All results default to time-only availability, with no subjects or locations. Calendar permission denial, disabled organization sharing, and failed infrastructure terminate the trace without returning data. Both event pipelines share timestamp assignment and failure truncation through `finalizeSimulationEvents`.

## Backend integration boundary

All current mail-flow values and events are deterministic examples, not live tenant telemetry or network results. The planned FastAPI services are `mailflow`, `smtp`, `dns`, `ip_intelligence`, `exchange`, `hybrid`, `gateway`, `header_analyzer`, `ndr_analyzer`, `connector_analyzer`, and `simulation_engine`. Keep verified live results clearly separated from simulated values.
