export type EquipmentKind =
  | 'computer' | 'laptop' | 'mailServer' | 'dns' | 'router' | 'switch'
  | 'firewall' | 'gateway' | 'serverRack' | 'exchangeServer' | 'internetCloud' | 'cloud'
  | 'exchangeOnline' | 'eop' | 'mailbox' | 'recipient' | 'rootDns'
  | 'tldDns' | 'authoritativeDns' | 'proofpointGateway' | 'mimecastGateway' | 'ciscoGateway'
  | 'edgeTransport' | 'outlookDesktop'

export type FlowStep = {
  availabilityRole?: AvailabilityRole
  id: string
  kind: EquipmentKind
  name: string
  subtitle: string
  hostname: string
  publicIp: string
  privateIp: string
  protocol: string
  port: string
  tls: string
  certificate: string
  zone: string
  description: string
  action: string
  response: string
  status: 'success' | 'warning' | 'failure'
}

export type Scenario = {
  id: string
  name: string
  category: 'Inbound' | 'Outbound' | 'Internal' | 'Hybrid' | 'Security' | 'Free/Busy'
  description: string
  steps: FlowStep[]
  senderAddress: string
  recipientAddress: string
  groupMember?: string
  forwardTo?: string
  authentication?: {
    fromAddress: string
    spfAuthorizedIps: string[]
    dkimDomain: string
    dkimValid: boolean
    dmarcPolicy: 'none' | 'quarantine' | 'reject'
  }
  dnsMode?: 'cached' | 'uncached' | 'none'
  freeBusy?: {
    mode: FreeBusyMode
    accessLevel: 'AvailabilityOnly' | 'LimitedDetails' | 'None'
    sharingEnabled: boolean
    calendarVisible: boolean
    prerequisites: string[]
    sources: { title:string; url:string }[]
  }
}

const equipment: Record<EquipmentKind, Omit<FlowStep, 'id'>> = {
  computer: {
    kind:'computer',name:'Sender workstation',subtitle:'Mail client',hostname:'client.example.net',
    publicIp:'203.0.113.20',privateIp:'10.0.0.20',protocol:'SMTP submission',port:'587',
    tls:'STARTTLS required',certificate:'Submission server certificate validated by client',zone:'External Internet',
    description:'A user or application submits a message to its configured outbound mail service.',
    action:'Compose message and submit over an authenticated mail connection.',response:'235 2.7.0 Authentication successful',
    status:'success',
  },
  laptop: {
    kind:'laptop',name:'Outlook client',subtitle:'User device',hostname:'outlook-client.example.net',
    publicIp:'203.0.113.21',privateIp:'10.0.0.21',protocol:'HTTPS / MAPI',port:'443',
    tls:'TLS 1.2+',certificate:'Service-managed',zone:'Recipient',
    description:'Outlook or Outlook on the web submits a message to its configured mailbox service over HTTPS.',
    action:'Submit message to the mailbox transport pipeline.',response:'Submission accepted (illustrative)',
    status:'success',
  },
  outlookDesktop: {
    kind:'outlookDesktop',name:'Outlook desktop client',subtitle:'User device',hostname:'outlook-client.example.net',
    publicIp:'203.0.113.21',privateIp:'10.0.0.21',protocol:'HTTPS / MAPI',port:'443',
    tls:'TLS 1.2+',certificate:'Service-managed',zone:'Recipient',
    description:'An illustrative Outlook desktop client submits mail to its configured mailbox service over HTTPS.',
    action:'Submit message to the mailbox transport pipeline.',response:'Submission accepted (illustrative)',
    status:'success',
  },
  mailServer: {
    kind:'mailServer',name:'External mail server',subtitle:'Internet MTA',hostname:'mx.sender.example.net',
    publicIp:'203.0.113.25',privateIp:'Not applicable',protocol:'SMTP',port:'25',
    tls:'STARTTLS when negotiated',certificate:'mx.sender.example.net (example)',zone:'External Internet',
    description:'An illustrative remote MTA sends or receives mail using SMTP.',
    action:'Resolve recipient MX and establish an SMTP connection.',response:'220 mx.sender.example.net ESMTP ready',
    status:'success',
  },
  dns: {
    kind:'dns',name:'Public DNS resolver',subtitle:'MX / A / AAAA lookup',hostname:'resolver.example.net',
    publicIp:'198.51.100.53',privateIp:'Not applicable',protocol:'DNS',port:'53',
    tls:'DNS transport varies',certificate:'Not applicable',zone:'External Internet',
    description:'DNS locates the next mail exchanger. This example uses a documentation address.',
    action:'Resolve the recipient domain MX records and then the target host address.',response:'MX answer returned (illustrative)',
    status:'success',
  },
  rootDns: {
    kind:'rootDns',name:'Root DNS server',subtitle:'DNS delegation',hostname:'root-dns.example.test',
    publicIp:'192.0.2.53',privateIp:'Not applicable',protocol:'DNS',port:'53',
    tls:'DNS transport varies',certificate:'Not applicable',zone:'External Internet',
    description:'A documentation-only root-zone stand-in demonstrates DNS delegation without asserting a real root-server address.',
    action:'Return a referral to the relevant top-level domain.',response:'Referral returned (illustrative)',
    status:'success',
  },
  tldDns: {
    kind:'tldDns',name:'TLD DNS server',subtitle:'Top-level domain delegation',hostname:'tld-dns.example.test',
    publicIp:'192.0.2.54',privateIp:'Not applicable',protocol:'DNS',port:'53',
    tls:'DNS transport varies',certificate:'Not applicable',zone:'External Internet',
    description:'A documentation-only TLD DNS stand-in returns the authoritative-zone referral.',
    action:'Return a referral to the recipient domain authoritative name server.',response:'Authoritative referral returned (illustrative)',
    status:'success',
  },
  authoritativeDns: {
    kind:'authoritativeDns',name:'Authoritative DNS server',subtitle:'MX record authority',hostname:'ns1.example.test',
    publicIp:'198.51.100.54',privateIp:'Not applicable',protocol:'DNS',port:'53',
    tls:'DNS transport varies',certificate:'Not applicable',zone:'External Internet',
    description:'An illustrative authoritative DNS server returns mail-exchange records for the recipient domain.',
    action:'Answer the MX lookup for the recipient domain.',response:'MX answer returned (illustrative)',
    status:'success',
  },
  router: {
    kind:'router',name:'Internet edge router',subtitle:'Routing boundary',hostname:'edge-router.example.net',
    publicIp:'192.0.2.1',privateIp:'10.0.0.1',protocol:'IP routing',port:'—',
    tls:'Not applicable',certificate:'Not applicable',zone:'Network Perimeter',
    description:'Represents a routing boundary between example network segments.',
    action:'Forward traffic to the configured next hop.',response:'Route available (illustrative)',
    status:'success',
  },
  switch: {
    kind:'switch',name:'Network switch',subtitle:'Internal network',hostname:'switch.example.local',
    publicIp:'Not applicable',privateIp:'10.0.0.2',protocol:'Ethernet',port:'—',
    tls:'Not applicable',certificate:'Not applicable',zone:'On-Premises Data Center',
    description:'Represents a customer-managed network switching layer.',
    action:'Forward frames within the configured network segment.',response:'Link up (illustrative)',
    status:'success',
  },
  firewall: {
    kind:'firewall',name:'Perimeter firewall',subtitle:'SMTP policy boundary',hostname:'firewall.example.local',
    publicIp:'192.0.2.10',privateIp:'10.0.0.10',protocol:'Stateful inspection',port:'25 / 587',
    tls:'Pass-through or inspection by policy',certificate:'Customer-managed (if inspected)',zone:'Network Perimeter',
    description:'Represents a customer-managed firewall; it is not part of Microsoft-managed Exchange Online.',
    action:'Evaluate network policy and permit or deny the SMTP session.',response:'Connection permitted (illustrative)',
    status:'success',
  },
  gateway: {
    kind:'gateway',name:'Third-party security gateway',subtitle:'Customer-configured appliance',hostname:'gateway.example',
    publicIp:'192.0.2.45',privateIp:'10.0.0.45',protocol:'SMTP',port:'25',
    tls:'STARTTLS when configured',certificate:'gateway.example (example)',zone:'Third-Party Security',
    description:'A customer-configured third-party gateway inspects mail before relaying it to the next hop.',
    action:'Apply configured reputation, malware, spam, and policy checks.',response:'250 2.0.0 Message accepted (illustrative)',
    status:'success',
  },
  proofpointGateway: {
    kind:'proofpointGateway',name:'Proofpoint gateway',subtitle:'Customer-configured appliance',hostname:'proofpoint-gateway.example.test',
    publicIp:'192.0.2.46',privateIp:'10.0.0.46',protocol:'SMTP',port:'25',
    tls:'STARTTLS when configured',certificate:'Example certificate; not provider data',zone:'Third-Party Security',
    description:'Illustrative customer-configured Proofpoint filtering hop; endpoint values are documentation examples.',
    action:'Apply configured reputation, malware, spam, and policy checks.',response:'250 2.0.0 Message accepted (illustrative)',
    status:'success',
  },
  mimecastGateway: {
    kind:'mimecastGateway',name:'Mimecast gateway',subtitle:'Customer-configured appliance',hostname:'mimecast-gateway.example.test',
    publicIp:'192.0.2.47',privateIp:'10.0.0.47',protocol:'SMTP',port:'25',
    tls:'STARTTLS when configured',certificate:'Example certificate; not provider data',zone:'Third-Party Security',
    description:'Illustrative customer-configured Mimecast filtering hop; endpoint values are documentation examples.',
    action:'Apply configured reputation, malware, spam, and policy checks.',response:'250 2.0.0 Message accepted (illustrative)',
    status:'success',
  },
  ciscoGateway: {
    kind:'ciscoGateway',name:'Cisco security gateway',subtitle:'Customer-configured appliance',hostname:'cisco-gateway.example.test',
    publicIp:'192.0.2.48',privateIp:'10.0.0.48',protocol:'SMTP',port:'25',
    tls:'STARTTLS when configured',certificate:'Example certificate; not provider data',zone:'Third-Party Security',
    description:'Illustrative customer-configured Cisco email-security hop; endpoint values are documentation examples.',
    action:'Apply configured reputation, malware, spam, and policy checks.',response:'250 2.0.0 Message accepted (illustrative)',
    status:'success',
  },
  serverRack: {
    kind:'serverRack',name:'On-premises server rack',subtitle:'Customer infrastructure',hostname:'rack.example.local',
    publicIp:'Not applicable',privateIp:'10.0.1.0/24 (example)',protocol:'Ethernet / IP',port:'—',
    tls:'Depends on service',certificate:'Customer-managed',zone:'On-Premises Data Center',
    description:'Represents customer-owned compute and network infrastructure.',
    action:'Host configured messaging and directory services.',response:'Infrastructure available (illustrative)',
    status:'success',
  },
  exchangeServer: {
    kind:'exchangeServer',name:'Exchange on-premises',subtitle:'Customer-managed Exchange',hostname:'mail.example.com',
    publicIp:'192.0.2.60',privateIp:'10.0.1.15',protocol:'SMTP / TLS',port:'25',
    tls:'TLS required by connector policy',certificate:'mail.example.com (example)',zone:'On-Premises Data Center',
    description:'Customer-managed Exchange transport receives or relays the message.',
    action:'Apply receive/send connector and transport configuration.',response:'250 2.6.0 Queued (illustrative)',
    status:'success',
  },
  edgeTransport: {
    kind:'edgeTransport',name:'Edge Transport server',subtitle:'Customer-managed perimeter transport',hostname:'edge01.example.local',
    publicIp:'192.0.2.61',privateIp:'10.0.1.16',protocol:'SMTP / TLS',port:'25',
    tls:'TLS required by connector policy',certificate:'mail.example.test (example)',zone:'Network Perimeter',
    description:'Customer-managed Edge Transport accepts or relays SMTP at the organization perimeter.',
    action:'Apply configured Edge Transport connectors and transport rules.',response:'250 2.6.0 Queued (illustrative)',
    status:'success',
  },
  cloud: {
    kind:'cloud',name:'Microsoft 365 cloud',subtitle:'Microsoft-managed service boundary',hostname:'Microsoft 365',
    publicIp:'Managed service; not shown',privateIp:'Not applicable',protocol:'Service-managed',port:'—',
    tls:'Microsoft-managed',certificate:'Microsoft-managed',zone:'Microsoft Cloud',
    description:'Logical cloud boundary for Microsoft-managed Microsoft 365 services; not a customer-owned physical server.',
    action:'Route through Microsoft-managed service components.',response:'Service hop (illustrative)',
    status:'success',
  },
  internetCloud: {
    kind:'internetCloud',name:'Public Internet',subtitle:'Transit network',hostname:'Internet (logical network)',
    publicIp:'Not applicable',privateIp:'Not applicable',protocol:'IP routing',port:'—',
    tls:'Not applicable',certificate:'Not applicable',zone:'External Internet',
    description:'A logical representation of public internet transit, not a physical server or a single IP address.',
    action:'Route traffic between independently administered networks.',response:'Transit path (illustrative)',
    status:'success',
  },
  exchangeOnline: {
    kind:'exchangeOnline',name:'Exchange Online transport',subtitle:'Microsoft-managed service',hostname:'Exchange Online',
    publicIp:'Managed service; not shown',privateIp:'Not applicable',protocol:'SMTP / service internal',port:'25 / internal',
    tls:'Microsoft-managed',certificate:'Microsoft-managed',zone:'Microsoft Cloud',
    description:'Microsoft-managed transport applies routing and transport processing. It is shown as a logical service, not a physical customer server.',
    action:'Evaluate transport rules, recipients, connectors, and next-hop routing.',response:'250 2.6.0 Queued (illustrative)',
    status:'success',
  },
  eop: {
    kind:'eop',name:'Exchange Online Protection',subtitle:'Illustrative Microsoft-managed ingress',hostname:'example-com.mail.protection.outlook.com',
    publicIp:'Managed service; not shown',privateIp:'Not applicable',protocol:'SMTP / service internal',port:'25',
    tls:'Microsoft-managed',certificate:'Microsoft-managed',zone:'Microsoft Cloud',
    description:'EOP provides mail hygiene and policy evaluation as a Microsoft-managed service.',
    action:'Evaluate connection filtering, anti-malware, anti-spam, and authentication signals.',response:'250 2.0.0 Accepted (illustrative)',
    status:'success',
  },
  mailbox: {
    kind:'mailbox',name:'Mailbox storage',subtitle:'Logical mailbox resource',hostname:'user@example.com',
    publicIp:'Not applicable',privateIp:'Not applicable',protocol:'Service internal',port:'—',
    tls:'Microsoft-managed',certificate:'Microsoft-managed',zone:'Microsoft Cloud',
    description:'A logical mailbox resource in Exchange Online; it is not an exposed server IP.',
    action:'Resolve recipient and commit the message to the mailbox.',response:'Delivered (illustrative)',
    status:'success',
  },
  recipient: {
    kind:'recipient',name:'Recipient workstation',subtitle:'Outlook / OWA',hostname:'outlook.office.com',
    publicIp:'Managed service; not shown',privateIp:'Not applicable',protocol:'HTTPS / MAPI',port:'443',
    tls:'TLS 1.2+',certificate:'Microsoft-managed',zone:'Recipient',
    description:'The recipient accesses the delivered message through Outlook or Outlook on the web.',
    action:'Sync message to the user experience.',response:'Message visible to recipient (illustrative)',
    status:'success',
  },
}

type ScenarioDefinition = {
  id: string
  category: Scenario['category']
  name: string
  description: string
  path: EquipmentKind[]
  recipientAddress?: string
  groupMember?: string
  forwardTo?: string
  authentication?: Scenario['authentication']
  dnsMode?: Scenario['dnsMode']
}

const definitions: ScenarioDefinition[] = [
  { id:'inbound-exo',category:'Inbound',name:'Internet to Exchange Online',description:'External SMTP sender to an Exchange Online mailbox through EOP.',path:['computer','rootDns','authoritativeDns','mailServer','router','eop','exchangeOnline','mailbox','recipient'] },
  { id:'inbound-gateway',category:'Inbound',name:'Internet → Gateway → Exchange Online',description:'Inbound mail inspected by a customer-configured security gateway before EOP.',path:['computer','dns','mailServer','gateway','eop','exchangeOnline','mailbox'] },
  { id:'inbound-gateway-cached',category:'Inbound',name:'Internet → Gateway → Exchange Online (DNS cache hit)',description:'Inbound mail through a customer-configured gateway with an illustrative cached MX lookup.',path:['computer','dns','mailServer','gateway','eop','exchangeOnline','mailbox'],dnsMode:'cached' },
  { id:'inbound-onprem',category:'Inbound',name:'Internet to On-Premises Exchange',description:'Internet mail routed through the perimeter to customer-managed Exchange.',path:['computer','dns','internetCloud','mailServer','router','firewall','exchangeServer','mailbox','recipient'] },
  { id:'inbound-hybrid',category:'Inbound',name:'Internet to Hybrid Exchange',description:'Illustrative internet ingress through a gateway and hybrid organization.',path:['computer','dns','internetCloud','mailServer','gateway','eop','exchangeOnline','exchangeServer','mailbox','recipient'] },
  { id:'outbound-exo',category:'Outbound',name:'Exchange Online to Internet',description:'Exchange Online submits outbound mail to a destination MX.',path:['outlookDesktop','mailbox','exchangeOnline','eop','dns','internetCloud','router','mailServer','recipient'] },
  { id:'outbound-gateway',category:'Outbound',name:'Exchange Online via Third-Party Gateway',description:'An outbound connector routes mail to a customer-configured smart host.',path:['laptop','mailbox','exchangeOnline','gateway','firewall','dns','internetCloud','mailServer','recipient'] },
  { id:'outbound-onprem',category:'Outbound',name:'On-Premises to Internet',description:'Customer-managed Exchange relays mail to an internet destination.',path:['laptop','exchangeServer','firewall','router','dns','internetCloud','mailServer','recipient'] },
  { id:'outbound-hybrid',category:'Outbound',name:'Hybrid to Internet',description:'Hybrid transport routes outbound mail through Exchange Online Protection.',path:['laptop','exchangeServer','exchangeOnline','eop','dns','internetCloud','mailServer','recipient'] },
  { id:'internal-exo',category:'Internal',name:'Exchange Online to Exchange Online',description:'Internal mailbox delivery through the Exchange Online transport pipeline.',path:['laptop','mailbox','exchangeOnline','mailbox','recipient'] },
  { id:'shared-mailbox',category:'Internal',name:'Shared Mailbox Delivery',description:'Resolve a shared mailbox and deliver its message for authorized client access.',path:['laptop','mailbox','exchangeOnline','mailbox','recipient'],recipientAddress:'shared@example.com' },
  { id:'distribution-group',category:'Internal',name:'Distribution Group Delivery',description:'Expand a distribution group to one illustrative member and deliver to that member mailbox.',path:['laptop','mailbox','exchangeOnline','mailbox','recipient'],recipientAddress:'team@example.com',groupMember:'member@example.com' },
  { id:'forwarding',category:'Internal',name:'Mailbox Forwarding',description:'Deliver to the local mailbox and forward a copy to a configured external destination.',path:['laptop','mailbox','exchangeOnline','mailbox','dns','mailServer','recipient'],forwardTo:'forwarded@example.net' },
  { id:'hybrid-exo-onprem',category:'Hybrid',name:'Exchange Online to On-Premises',description:'Exchange Online connector routes mail to on-premises Exchange.',path:['laptop','mailbox','exchangeOnline','firewall','exchangeServer','mailbox','recipient'] },
  { id:'hybrid-onprem-exo',category:'Hybrid',name:'On-Premises to Exchange Online',description:'On-premises send connector routes to Exchange Online.',path:['laptop','exchangeServer','firewall','eop','exchangeOnline','mailbox','recipient'] },
  { id:'centralized-transport',category:'Hybrid',name:'Centralized Mail Transport',description:'Hybrid outbound flow routes internet-bound messages through on-premises Exchange.',path:['laptop','mailbox','exchangeOnline','exchangeServer','firewall','dns','mailServer','recipient'] },
  { id:'hybrid-connector',category:'Hybrid',name:'Hybrid Connector Routing',description:'Illustrative connector and TLS path between Exchange Online and on-premises Exchange.',path:['laptop','mailbox','exchangeOnline','eop','firewall','edgeTransport','exchangeServer','mailbox'] },
  { id:'eop-inspection',category:'Security',name:'EOP Inspection',description:'Illustrative inbound connection, authentication, and filtering stages.',path:['computer','dns','internetCloud','mailServer','eop','exchangeOnline','mailbox'] },
  { id:'proofpoint',category:'Security',name:'Proofpoint Filtering',description:'Illustrative gateway inspection and forwarding to EOP.',path:['computer','dns','internetCloud','mailServer','proofpointGateway','firewall','eop','exchangeOnline','mailbox'] },
  { id:'mimecast',category:'Security',name:'Mimecast Filtering',description:'Illustrative third-party gateway path; provider IPs are not asserted.',path:['computer','dns','internetCloud','mailServer','mimecastGateway','eop','exchangeOnline','mailbox'] },
  { id:'cisco-security',category:'Security',name:'Cisco Email Security',description:'Illustrative security-gateway inspection path using example endpoints.',path:['computer','dns','internetCloud','mailServer','ciscoGateway','firewall','eop','exchangeOnline','mailbox'] },
  { id:'authentication',category:'Security',name:'SPF / DKIM / DMARC Evaluation',description:'Evaluate illustrative SPF authorization, DKIM validity, and strict DMARC alignment at EOP.',path:['computer','dns','internetCloud','mailServer','eop','exchangeOnline','mailbox'],authentication:{ fromAddress:'sender@example.net',spfAuthorizedIps:['203.0.113.25'],dkimDomain:'example.net',dkimValid:true,dmarcPolicy:'reject' } },
]

export const scenarioCategories: Scenario['category'][] = ['Inbound','Outbound','Internal','Hybrid','Security','Free/Busy']

const mailScenarios: Scenario[] = definitions.map(definition => {
  const inbound = definition.category === 'Inbound' || definition.category === 'Security'
  const externalRecipient = definition.category === 'Outbound'
    || definition.id === 'centralized-transport'
  const senderAddress = inbound ? 'sender@example.net' : 'sender@example.com'
  const recipientAddress = definition.recipientAddress
    ?? (externalRecipient ? 'recipient@example.net' : 'recipient@example.com')
  const firstTransport = definition.path.findIndex(kind =>
    kind === 'exchangeOnline' || kind === 'exchangeServer' || kind === 'mailServer')
  const steps = definition.path.map((kind,index):FlowStep => {
    const step = { ...equipment[kind],id:`${definition.id}-${index}` }
    if (kind === 'mailServer' && !inbound) {
      step.name = 'Destination mail server'
      step.hostname = 'mx.example.net'
    }
    if (kind === 'mailbox') {
      const senderMailbox = index < firstTransport
      const hostingTransport = definition.path.slice(0,index).reverse()
        .find(candidate => candidate === 'exchangeOnline' || candidate === 'exchangeServer')
      step.hostname = senderMailbox ? senderAddress : definition.groupMember ?? recipientAddress
      step.name = senderMailbox ? 'Sender mailbox'
        : definition.id === 'shared-mailbox' ? 'Shared mailbox' : 'Recipient mailbox'
      step.subtitle = senderMailbox ? 'Sender mailbox resource' : 'Recipient mailbox resource'
      if (hostingTransport === 'exchangeServer') {
        step.zone = 'On-Premises Data Center'
        step.tls = 'Customer-managed'
        step.certificate = 'Customer-managed'
        step.description = 'A logical mailbox resource hosted by customer-managed on-premises Exchange.'
      }
    }
    if (kind === 'recipient') {
      const onPremises = definition.path.slice(0,index).reverse()
        .find(candidate => candidate === 'exchangeOnline' || candidate === 'exchangeServer') === 'exchangeServer'
      step.hostname = onPremises ? 'recipient-client.example.com' : 'recipient-client.example.net'
      step.publicIp = '203.0.113.30'
      step.privateIp = '10.0.0.30'
      step.certificate = 'Mail service certificate validated by client'
      step.description = 'The recipient client initiates HTTPS access to its mail service to read the delivered message.'
    }
    return step
  })
  return { ...definition,senderAddress,recipientAddress,steps }
})

export function createEquipmentStep(kind:EquipmentKind,id:string):FlowStep {
  return { ...equipment[kind],id }
}

export const scenarios:Scenario[] = [...mailScenarios,...createFreeBusyScenarios(createEquipmentStep)]

export const getScenario = (id: string) => scenarios.find(scenario => scenario.id === id) ?? scenarios[0]
import { createFreeBusyScenarios } from './freebusy-data'

export type FreeBusyMode = 'internal' | 'hybrid-to-online' | 'hybrid-to-onprem' | 'cross-organization'
export type AvailabilityRole = 'client' | 'source' | 'identity' | 'discovery' | 'perimeter' | 'api' | 'target' | 'calendar'
