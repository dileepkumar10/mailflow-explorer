import type { AvailabilityRole, EquipmentKind, FlowStep, FreeBusyMode, Scenario } from './workspaceData'

const sharingSource = {
  title:'Organization relationships and sharing limits',
  url:'https://learn.microsoft.com/en-us/exchange/sharing/organization-relationships/organization-relationships',
}
const hybridSources = [
  { title:'Shared Free/Busy in Exchange hybrid',url:'https://learn.microsoft.com/en-us/exchange/shared-free-busy' },
  { title:'Dedicated hybrid app and Graph prerequisites',url:'https://learn.microsoft.com/en-us/exchange/hybrid-deployment/deploy-dedicated-hybrid-app' },
]
const modes:{ mode:FreeBusyMode; id:string; name:string; description:string }[] = [
  { mode:'internal',id:'freebusy-internal',name:'Free/Busy: Within Exchange Online',
    description:'An authenticated Outlook/OWA scheduling request reads permitted availability in the same tenant; no email is sent.' },
  { mode:'hybrid-to-online',id:'freebusy-onprem-online',name:'Free/Busy: On-Premises to Exchange Online',
    description:'Graph-enabled hybrid example: on-premises Availability uses a dedicated hybrid app and OAuth to query cloud availability.' },
  { mode:'hybrid-to-onprem',id:'freebusy-online-onprem',name:'Free/Busy: Exchange Online to On-Premises',
    description:'Classic Full Hybrid example: cloud Availability discovers the on-premises HTTPS service and queries it using OAuth.' },
  { mode:'cross-organization',id:'freebusy-cross-organization',name:'Free/Busy: Cross-Tenant / Organization',
    description:'Tenant A requests Tenant B availability through configured organization relationships; the remote tenant enforces sharing limits.' },
]

export function createFreeBusyScenarios(createStep:(kind:EquipmentKind,id:string)=>FlowStep):Scenario[] {
  return modes.map(({ mode,id,name,description }) => {
    const toOnline = mode === 'hybrid-to-online'
    const toOnprem = mode === 'hybrid-to-onprem'
    const cross = mode === 'cross-organization'
    const hybrid = toOnline || toOnprem
    const requester = 'organizer@example.com'
    const attendee = cross ? 'attendee@example.net' : 'attendee@example.com'
    const sourceZone = toOnline ? 'On-Premises Data Center' : cross ? 'Microsoft Cloud - Tenant A' : 'Microsoft Cloud'
    const targetZone = toOnprem ? 'On-Premises Data Center' : cross ? 'Microsoft Cloud - Tenant B' : 'Microsoft Cloud'
    const component = (role:AvailabilityRole,kind:EquipmentKind,details:Partial<FlowStep>):FlowStep => ({
      ...createStep(kind,`${id}-${role}`),availabilityRole:role,
      protocol:'HTTPS',port:'443',tls:'TLS 1.2+',
      publicIp:'Managed service; not shown',privateIp:'Not applicable',
      certificate:'Service TLS certificate validated by caller',zone:sourceZone,
      description:'Logical calendar availability component; no SMTP transport or message delivery.',
      action:'Process a calendar availability request.',response:'Availability operation completed (illustrative)',
      ...details,
    })
    const steps:FlowStep[] = [
      component('client','outlookDesktop',{
        name:'Scheduling client',subtitle:'Outlook / OWA',hostname:toOnline ? 'outlook-client.example.com' : 'outlook.office.com',
        publicIp:'203.0.113.21',privateIp:'10.0.0.21',zone:toOnline ? sourceZone : 'Recipient',
        description:'An already authenticated user opens Scheduling Assistant and requests attendee availability. No meeting invitation is submitted.',
        action:`Request ${attendee} availability for 09:00-11:00 UTC on 2026-12-15.`,
      }),
      component('source',toOnline ? 'exchangeServer' : 'exchangeOnline',{
        name:toOnline ? 'On-prem Availability' : cross ? 'Tenant A Availability' : 'Cloud Availability',
        subtitle:'Requesting Exchange Availability service',hostname:toOnline ? 'mail.example.com' : 'outlook.office365.com',
        publicIp:toOnline ? '192.0.2.60' : 'Managed service; not shown',
        description:'Resolves the attendee mailbox location and routes an availability query, not a transport message. Service operations and client APIs are summarized.',
        action:'Resolve recipient location and the applicable availability routing configuration.',
      }),
    ]
    if (hybrid) steps.push(component('perimeter','firewall',{
      name:'HTTPS perimeter',subtitle:'Customer network boundary',hostname:'firewall.example.local',
      publicIp:'192.0.2.10',privateIp:'10.0.0.10',zone:'Network Perimeter',protocol:'HTTPS pass-through',port:'443',
      tls:'TLS passed through to the service',certificate:'Not a TLS endpoint in this example',
      description:'Permits the required HTTPS path. This is not an SMTP gateway and does not terminate OAuth.',
      action:toOnline ? 'Permit outbound HTTPS to Microsoft Graph and Microsoft Entra ID.' : 'Permit inbound HTTPS to published Autodiscover and Availability/EWS.',
    }))
    if (toOnline) {
      steps.push(component('identity','cloud',{
        name:'Microsoft Entra ID',subtitle:'Dedicated hybrid app authentication',hostname:'login.microsoftonline.com',zone:'Microsoft Cloud',
        description:'Validates the dedicated Exchange hybrid app certificate assertion and issues an OAuth access token. Token material is simulated.',
        action:'Authorize the configured dedicated hybrid application; no real token or certificate is loaded.',
      }))
      steps.push(component('api','cloud',{
        name:'Microsoft Graph',subtitle:'Graph-enabled hybrid availability',hostname:'graph.microsoft.com',zone:'Microsoft Cloud',
        description:'The supported Graph-based hybrid workflow provides access to cloud Free/Busy. Exact native hybrid API payloads are summarized, not captured.',
        action:'Validate application authorization and route the availability operation to Exchange Online.',
      }))
    }
    if (toOnprem) steps.push(component('discovery','exchangeServer',{
      name:'On-prem Autodiscover',subtitle:'HTTPS service discovery',hostname:'autodiscover.example.com',
      publicIp:'192.0.2.61',zone:targetZone,
      description:'The configured intra-organization discovery endpoint locates the published on-premises availability service. DNS and TLS setup are summarized; no MX lookup is used.',
      action:'Return https://mail.example.com/EWS/Exchange.asmx for the example on-premises mailbox.',
    }))
    if (mode !== 'internal') steps.push(component('target',toOnprem ? 'exchangeServer' : 'exchangeOnline',{
      name:toOnprem ? 'On-prem Availability' : cross ? 'Tenant B Availability' : 'Cloud Availability',
      subtitle:'Attendee Exchange Availability service',hostname:toOnprem ? 'mail.example.com' : 'outlook.office365.com',
      publicIp:toOnprem ? '192.0.2.60' : 'Managed service; not shown',zone:targetZone,
      description:'Authenticates the remote availability request and enforces organization sharing configuration, scope, and calendar permissions before reading availability.',
      action:'Authorize the caller and limit the response to permitted calendar information.',
    }))
    steps.push(component('calendar','mailbox',{
      name:'Attendee calendar',subtitle:'Logical calendar resource',hostname:attendee,
      publicIp:'Not applicable',zone:targetZone,protocol:'Service internal',port:'Internal',
      tls:toOnprem ? 'Customer-managed internal service' : 'Microsoft-managed internal service',
      certificate:toOnprem ? 'Customer-managed' : 'Microsoft-managed',
      description:'Illustrative calendar resource, not a separate exposed server. Reading availability neither delivers an email nor creates a meeting.',
      action:'Read the permitted busy intervals for the requested time range.',
    }))
    const prerequisites = [
      'Existing authenticated Outlook/OWA session; service endpoints, DNS resolution, and TLS connectivity are assumed configured.',
      'Calendar permissions and any organization sharing scope must permit the lookup. AvailabilityOnly omits subjects and locations.',
      ...(hybrid ? [
        'Supported Full Hybrid deployment, OAuth trust, correct recipient routing, and HCW-configured organization relationships.',
        ...(toOnline ? [
          'Microsoft 365 Global and Exchange Server SE with May 2026 HU or a later supported build; dedicated hybrid app with consented Graph permissions and Graph-based workflow enabled.',
          'Do not use the retired shared-service-principal EWS workflow. Other hybrid features can still require EWS permissions.',
        ] : [
          'Classic published HTTPS topology: intra-organization Autodiscover endpoint and on-premises EWS/Availability reachable on TCP 443; OAuth issuer, audience, and certificate validation configured.',
          'The dedicated hybrid app requirement applies to on-premises-to-cloud calls; this reverse lookup is not shown as using that app. Hybrid Agent publication is not modeled.',
        ]),
      ] : cross ? [
        'Organization relationships configured in both organizations with matching domains, FreeBusyAccessEnabled, access levels, and any sharing scope.',
        'This is Exchange organization sharing, not an anonymous calendar, B2B invitation, or a Graph call that bypasses the remote organization policy. Reverse lookups require the reciprocal configuration.',
      ] : [
        'Both mailboxes are in the same Exchange Online tenant. No federation, hybrid connector, external organization relationship, or SMTP connector is required.',
      ]),
    ]
    return {
      id,name,description,category:'Free/Busy',steps,senderAddress:requester,recipientAddress:attendee,dnsMode:'none',
      freeBusy:{
        mode,accessLevel:'AvailabilityOnly',sharingEnabled:true,calendarVisible:true,prerequisites,
        sources:hybrid ? [...hybridSources,sharingSource] : [sharingSource],
      },
    }
  })
}
