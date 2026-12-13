export type FlowStep = {
  id: string
  name: string
  subtitle: string
  type: 'sender' | 'dns' | 'gateway' | 'eop' | 'exchange' | 'mailbox' | 'smtp' | 'connector'
  hostname: string
  ip: string
  protocol: string
  port: number
  status: 'success' | 'warning' | 'failure'
  detail: string
  conversation?: string[]
}

export type Scenario = {
  id: string
  name: string
  category: string
  description: string
  steps: FlowStep[]
}

const inbound: FlowStep[] = [
  { id:'sender', name:'External Sender', subtitle:'sender.example.net', type:'sender', hostname:'mx.sender.example.net', ip:'203.0.113.20', protocol:'SMTP', port:25, status:'success', detail:'Outbound MTA initiates the initial TCP and SMTP session.', conversation:['220 mx.sender.example.net ESMTP ready','EHLO mx.sender.example.net','250-mx.sender.example.net','MAIL FROM:<sales@example.net>','250 2.1.0 Sender OK','RCPT TO:<alex@contoso.com>','250 2.1.5 Recipient OK'] },
  { id:'dns', name:'DNS Resolution', subtitle:'MX lookup', type:'dns', hostname:'ns1.example.net', ip:'198.51.100.53', protocol:'DNS', port:53, status:'success', detail:'The sending MTA resolves the recipient domain MX records.' },
  { id:'gateway', name:'Proofpoint Gateway', subtitle:'Inbound relay', type:'gateway', hostname:'gateway.example.security', ip:'192.0.2.45', protocol:'SMTP / TLS', port:25, status:'success', detail:'Optional third-party gateway performs URL, attachment, and reputation inspection.', conversation:['220 gateway.example.security ESMTP','EHLO mx.sender.example.net','250 STARTTLS','STARTTLS','220 2.0.0 Ready'] },
  { id:'eop', name:'Exchange Online Protection', subtitle:'Connection filtering', type:'eop', hostname:'eop-contoso.securemail.example', ip:'192.0.2.10', protocol:'SMTP / TLS', port:25, status:'success', detail:'EOP evaluates connection policy, SCL, SPF, DKIM, and DMARC.' },
  { id:'connector', name:'Inbound Connector', subtitle:'Partner scope', type:'connector', hostname:'Contoso Inbound Partner', ip:'192.0.2.45', protocol:'TLS enforced', port:25, status:'success', detail:'Connector scope validates the gateway public IP and certificate domain.' },
  { id:'exchange', name:'Exchange Online Transport', subtitle:'Transport pipeline', type:'exchange', hostname:'exchange.contoso.com', ip:'203.0.113.30', protocol:'SMTP', port:25, status:'success', detail:'Transport rules, recipient resolution, and routing policy are applied.' },
  { id:'mailbox', name:'Recipient Mailbox', subtitle:'alex@contoso.com', type:'mailbox', hostname:'outlook.office.com', ip:'—', protocol:'MAPI / HTTPS', port:443, status:'success', detail:'The message is accepted and delivered to the primary mailbox.' },
]

export const scenarios: Scenario[] = [
  { id:'inbound', name:'Inbound Internet Mail', category:'Exchange Online', description:'External sender through gateway, EOP, and Exchange Online.', steps: inbound },
  { id:'outbound', name:'Outbound Internet Mail', category:'Exchange Online', description:'Outlook through Exchange Online to a destination MX.', steps:[
    { id:'sender',name:'Outlook / OWA',subtitle:'alex@contoso.com',type:'sender',hostname:'outlook.office.com',ip:'—',protocol:'HTTPS / MAPI',port:443,status:'success',detail:'The sender submits the message through the Outlook client.' },
    { id:'exchange',name:'Exchange Mailbox',subtitle:'Primary mailbox',type:'mailbox',hostname:'outlook.office.com',ip:'—',protocol:'MAPI',port:443,status:'success',detail:'Mailbox creates and submits the message to Exchange transport.' },
    { id:'exchange2',name:'Exchange Online Transport',subtitle:'Outbound pipeline',type:'exchange',hostname:'exchange.contoso.com',ip:'203.0.113.30',protocol:'SMTP',port:25,status:'success',detail:'Transport rules and outbound spam filtering are applied.' },
    { id:'eop',name:'Exchange Online Protection',subtitle:'Outbound filtering',type:'eop',hostname:'outbound.contoso.protection.example',ip:'198.51.100.10',protocol:'SMTP / TLS',port:25,status:'success',detail:'Outbound authentication and reputation controls are evaluated.' },
    { id:'gateway',name:'Third-Party Smart Host',subtitle:'Optional gateway',type:'gateway',hostname:'gateway.example.security',ip:'192.0.2.45',protocol:'SMTP / TLS',port:25,status:'warning',detail:'The outbound connector routes mail to an optional smart host.' },
    { id:'dns',name:'Destination MX Lookup',subtitle:'example.net',type:'dns',hostname:'ns1.example.net',ip:'198.51.100.53',protocol:'DNS',port:53,status:'success',detail:'The resolver retrieves the destination domain MX records.' },
    { id:'smtp',name:'Destination SMTP Server',subtitle:'Remote MX',type:'smtp',hostname:'mx.example.net',ip:'203.0.113.80',protocol:'SMTP / TLS',port:25,status:'success',detail:'The destination server accepts the message for final delivery.' },
  ]},
  { id:'internal', name:'Internal Exchange Online', category:'Exchange Online', description:'Mailbox-to-mailbox delivery with rules and recipient expansion.', steps:[
    { id:'sender',name:'Sender Mailbox',subtitle:'alex@contoso.com',type:'mailbox',hostname:'outlook.office.com',ip:'—',protocol:'MAPI',port:443,status:'success',detail:'The sender submits the message to the Exchange mailbox store.' },
    { id:'exchange',name:'Exchange Online Transport',subtitle:'Mail flow rules',type:'exchange',hostname:'exchange.contoso.com',ip:'203.0.113.30',protocol:'Internal',port:0,status:'success',detail:'Rules, recipient expansion, and routing are evaluated.' },
    { id:'group',name:'Distribution Group',subtitle:'Project-Support',type:'connector',hostname:'project-support@contoso.com',ip:'—',protocol:'Recipient expansion',port:0,status:'success',detail:'The group expands to approved member mailboxes.' },
    { id:'mailbox',name:'Recipient Mailbox',subtitle:'sam@contoso.com',type:'mailbox',hostname:'outlook.office.com',ip:'—',protocol:'MAPI',port:443,status:'success',detail:'The message is delivered to the recipient mailbox.' },
  ]},
  { id:'hybrid-out', name:'Exchange Hybrid: Cloud to On-Premises', category:'Hybrid Exchange', description:'Exchange Online routes a message to an on-premises Exchange server.', steps:[
    { id:'sender',name:'Sender Mailbox',subtitle:'Online recipient',type:'mailbox',hostname:'outlook.office.com',ip:'—',protocol:'MAPI',port:443,status:'success',detail:'The message is submitted from an Exchange Online mailbox.' },
    { id:'eop',name:'Exchange Online Protection',subtitle:'Accepted domain routing',type:'eop',hostname:'eop-contoso.securemail.example',ip:'192.0.2.10',protocol:'SMTP',port:25,status:'success',detail:'The authoritative domain and organization relationship determine the route.' },
    { id:'connector',name:'Intra-Organization Connector',subtitle:'Hybrid routing',type:'connector',hostname:'Outbound to Office 365',ip:'—',protocol:'TLS',port:25,status:'success',detail:'The connector routes the message to the on-premises organization.' },
    { id:'exchange',name:'Exchange On-Premises',subtitle:'Exchange 2019',type:'exchange',hostname:'mail.contoso.local',ip:'10.20.30.40',protocol:'SMTP / TLS',port:25,status:'success',detail:'The receive connector accepts the message from Exchange Online.' },
    { id:'mailbox',name:'Remote Mailbox',subtitle:'jordan@contoso.com',type:'mailbox',hostname:'mail.contoso.local',ip:'10.20.30.40',protocol:'MAPI',port:443,status:'success',detail:'The mailbox server delivers to the on-premises mailbox database.' },
  ]},
]

export const gatewayExamples = [
  { name:'Proofpoint', host:'gateway.example.security', ip:'192.0.2.45', status:'Active' },
  { name:'Mimecast', host:'mimecast.example.security', ip:'192.0.2.46', status:'Configured' },
  { name:'Cisco Secure Email', host:'cisco.example.security', ip:'192.0.2.47', status:'Available' },
]
