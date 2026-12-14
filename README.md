# MailFlow Explorer

An interactive email-infrastructure visualization and troubleshooting workspace for Microsoft Exchange Online, Exchange on-premises, SMTP, DNS, third-party email security gateways, and calendar Free/Busy.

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

The current release provides deterministic, clearly simulated data across 26 scenarios: 22 mail-flow scenarios and four Free/Busy architectures. It includes:

- A searchable scenario explorer with expandable journey steps.
- An isometric showcase with a softly lit dark grid, realistic shaded equipment, raised platforms, contact shadows, and clear device/IP captions. Solid, rounded links dock at visible side ports and avoid device artwork, platforms, labels, and activity badges. Historical links are muted; the selected request or response is highlighted with small endpoint dots instead of arrowheads. Sequence exchanges also use solid lines. Only the starting device is visible initially; devices and connections appear progressively as the flow reaches them.
- Network and sequence views, animated connections, and fullscreen canvas. Device captions have larger wrapped text and high-contrast backgrounds. Sequence lanes wrap long names and hostnames, reserve room for their headers, and expand event rows for long descriptions so text cannot collide with exchange lines or view controls.
- The visualization gets more desktop space, the inspector stacks below it on tablets, and small screens use a single column. Visualization rows grow to fit wrapped headings instead of overlapping the inspector or trace.
- Synchronized playback, step details, and packet-flow events.
- An OSI indicator beside the scenario title and description shows layers 1-7, highlights the active exchange's layer in violet, and displays its name above the numbers. It wraps below the description on narrow screens. The layer is also shown in step details and as a compact badge during fullscreen playback: application (L7) for DNS, SMTP, HTTPS, and local processing; transport (L4) for TCP; network (L3) for IP. TLS is labeled presentation (L6) as an educational approximation, not a strict OSI assignment.
- A persistent exchange panel shows the current protocol, request/response direction, endpoints, full command, and progress, including while paused and in fullscreen. Packets follow the highlighted hop; local processing uses a device progress ring.
- Next/previous preview an event; Step executes the selected event. Packet and sequence views follow the active exchange without scrolling the page. Selecting a device opens its inspector without rewinding playback; editing its configuration resets the trace.
- Fullscreen includes playback controls. **Follow flow** keeps the active exchange large, including every transit device and its connection detours; it moves only when the exchange would leave the frame. **Overview** fits all discovered equipment and follows the expanding architecture. Dragging or zooming switches to manual exploration and stays unchanged during playback. Follow flow or Overview restores automatic framing; resetting/rewinding to fewer devices or changing scenarios also exits manual exploration. Reduced-motion settings disable fades and camera transitions.
- Editable hostname and example-IP fields.
- Authenticated SMTP client submission, sender-MTA recipient MX lookup, and A/AAAA address resolution before the destination relay session.
- Post-STARTTLS handshake completion and fresh EHLO capabilities before message submission.
- Distinct sender, shared, group-member, and on-premises mailbox identities; forwarding delivers locally before relaying a copy without routing network traffic through mailbox storage.
- Explicit group expansion (one illustrative member), shared-mailbox resolution, and SPF/DKIM/DMARC processing. The authentication example compares the sending IP with illustrative SPF authorization and evaluates strict DMARC alignment using a simulated DKIM-validity input.
- Client-initiated HTTPS recipient access. The first failed network/DNS operation or blocking policy ends the trace without subsequent successful delivery.

All IPs shown in simulated external infrastructure use documentation address ranges. Microsoft-managed services are represented as logical cloud services and do not expose invented IPs.

Live DNS, SMTP, tenant, Graph, and email-header lookups are not performed by the frontend. A FastAPI backend can be added behind the existing modular architecture for subsequent releases.

The trace is an educational model, not a wire capture or tenant validation. TLS 1.3 handshakes, Microsoft-managed service boundaries, and recursive A/AAAA subqueries are summarized. DKIM cryptography, real policy configuration, SRS/ARC forwarding behavior, retries, and NDR generation are not implemented. Address answers use documentation IPv4 addresses with no AAAA record in that example, or explicitly omit Microsoft-managed addresses. Connectors and upstream smart-host addresses are assumed configured in scenarios without a public MX lookup.

## Free/Busy architectures

Select **Free/Busy** in the navigation or scenario categories. All four scenarios use the same progressive equipment discovery, request/response animation, inspector, and sequence view as mail flow:

| Scenario | Architecture |
| --- | --- |
| Within Exchange Online | Authenticated scheduling client -> same-tenant Availability service -> permitted calendar intervals -> client. No external organization relationship is needed. |
| On-premises to Exchange Online | On-premises Availability -> dedicated hybrid app OAuth through Microsoft Entra ID -> Microsoft Graph -> cloud Availability -> calendar -> response. This explicitly models the Graph-enabled Microsoft 365 Global workflow on Exchange Server SE with May 2026 HU or a later supported build, configured permissions/consent, and the feature enabled. |
| Exchange Online to on-premises | Cloud Availability -> configured Autodiscover -> published on-premises Availability/EWS over HTTPS 443 -> calendar -> response. This is a Classic Full Hybrid publication example using OAuth, not Hybrid Agent publication or the reverse dedicated-app call. |
| Cross-tenant / organization | Tenant A Availability -> Tenant B Availability -> permitted calendar intervals -> response. Both organizations must configure the appropriate organization relationship; the target's sharing level, scope, and calendar permissions bound the result. |

These are availability lookups, not SMTP delivery or meeting invitations. Client sessions, service endpoint DNS/TLS setup, native client API payloads, and internal Microsoft service boundaries are summarized. The illustrative result covers 09:00-11:00 UTC on 2026-12-15 in 30-minute slots: `0022` means one hour free followed by one hour busy. The default `AvailabilityOnly` result contains no appointment subject or location. Denied sharing, hidden calendars, and component failures stop the lookup before calendar data is returned.

Architecture prerequisites and source links are also available in the inspector. No real sign-in, tokens, certificates, calendar access, or tenant configuration changes occur.

References:
- [Microsoft: Shared Free/Busy in hybrid deployments](https://learn.microsoft.com/en-us/exchange/shared-free-busy)
- [Microsoft: Dedicated hybrid application and Graph prerequisites](https://learn.microsoft.com/en-us/exchange/hybrid-deployment/deploy-dedicated-hybrid-app)
- [Microsoft: Organization relationships and sharing limits](https://learn.microsoft.com/en-us/exchange/sharing/organization-relationships/organization-relationships)
