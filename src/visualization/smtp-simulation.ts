import { createDirectedEvent, createProcessingEvent, findRoutePath, stopAtFailure, type SimulationEvent } from './simulation-types'
import type { ScenarioGraphDefinition, ScenarioGraphNode } from './scenario-graph'

function inspectMessage(graph:ScenarioGraphDefinition,sender:ScenarioGraphNode,node:ScenarioGraphNode) {
  const events:SimulationEvent[] = []
  let disposition:'allow' | 'reject' | 'quarantine' = 'allow'
  if (node.step.kind !== 'eop') return { events,disposition }
  events.push(createProcessingEvent(graph,node,'eop-filtering','EOP filtering',
    'Evaluate connection reputation, malware and spam policies: allow (illustrative)'))
  const authentication = graph.scenario.authentication
  if (!authentication) return { events,disposition }

  const domain = graph.scenario.senderAddress.split('@')[1]
  const fromDomain = authentication.fromAddress.split('@')[1]
  const spfPass = authentication.spfAuthorizedIps.includes(sender.step.publicIp)
  const dkimPass = authentication.dkimValid
  const aligned = (spfPass && domain === fromDomain)
    || (dkimPass && authentication.dkimDomain === fromDomain)
  if (!aligned && authentication.dmarcPolicy !== 'none') disposition = authentication.dmarcPolicy
  events.push(
    createProcessingEvent(graph,node,'auth-spf','SPF evaluation',
      `SPF: ${spfPass ? 'pass' : 'fail'}; MAIL FROM domain ${domain}; compare connecting IP ${sender.step.publicIp} with illustrative authorized IPs`,
      spfPass ? 'success' : 'warning'),
    createProcessingEvent(graph,node,'auth-dkim','DKIM verification',
      `DKIM: ${dkimPass ? 'pass' : 'fail'}; d=${authentication.dkimDomain}; signature validity is a simulated input`,
      dkimPass ? 'success' : 'warning'),
    createProcessingEvent(graph,node,'auth-dmarc','DMARC alignment and policy',
      `DMARC: ${aligned ? 'pass' : 'fail'}; From domain ${fromDomain}; require aligned SPF or DKIM; aspf=s; adkim=s; p=${authentication.dmarcPolicy}; ${disposition}`,
      aligned ? 'success' : 'warning'),
  )
  return { events,disposition }
}

export function createSmtpSessionEvents(
  graph:ScenarioGraphDefinition,
  sourceId:string,
  destinationId:string,
  sessionId:string,
):SimulationEvent[] {
  const source = graph.nodes.find(node => node.id === sourceId)
  const destination = graph.nodes.find(node => node.id === destinationId)
  if (!source || !destination) {
    throw new Error(`SMTP session ${sessionId} references a node outside ${graph.scenarioId}`)
  }

  const pathNodeIds = findRoutePath(graph,sourceId,destinationId)
  const events:SimulationEvent[] = []
  const port = source.role === 'client' ? source.step.port : '25'
  const sourceName = source.step.hostname.includes(' ')
    ? `${source.step.kind}.example.test` : source.step.hostname
  const destinationName = destination.step.hostname.includes(' ')
    ? `${destination.step.kind}.example.test` : destination.step.hostname
  const add = (
    suffix:string,
    fromId:string,
    toId:string,
    protocol:'TCP' | 'TLS' | 'SMTP',
    type:'tcp-handshake' | 'smtp-command' | 'smtp-response' | 'smtp-data' | 'tls-handshake',
    direction:'request' | 'response',
    info:string,
    command:string,
    size:string,
  ) => {
    const reverse = fromId === destinationId
    const path = reverse ? [...pathNodeIds].reverse() : pathNodeIds
    const event = createDirectedEvent(graph,{
      id:`${sessionId}-${suffix}`,
      sourceId:fromId,
      destinationId:toId,
      pathNodeIds:path,
      protocol,direction,type,info,command,size,
      durationMs:type === 'tls-handshake' ? 850 : type === 'smtp-data' ? 1100 : 600,
    })
    events.push(event)
    return event
  }

  add('tcp-syn',sourceId,destinationId,'TCP','tcp-handshake','request',
    'TCP connection · SYN',`SYN · port ${port}`,'60 B')
  add('tcp-syn-ack',destinationId,sourceId,'TCP','tcp-handshake','response',
    'TCP connection · SYN-ACK','SYN, ACK','60 B')
  add('tcp-ack',sourceId,destinationId,'TCP','tcp-handshake','request',
    'TCP connection · ACK','ACK','60 B')
  add('greeting',destinationId,sourceId,'SMTP','smtp-response','response',
    'SMTP server greeting',`220 ${destinationName} ESMTP ready (illustrative)`,'75 B')
  add('ehlo',sourceId,destinationId,'SMTP','smtp-command','request',
    'SMTP command · EHLO',`EHLO ${sourceName}`,'86 B')
  add('ehlo-response',destinationId,sourceId,'SMTP','smtp-response','response',
    'SMTP response · capabilities','250-STARTTLS · 250 SIZE (illustrative)','112 B')

  const tlsEnabled = [source.step.tls,destination.step.tls]
    .every(value => value.length > 0 && !/not applicable|disabled|none/i.test(value))
  if (tlsEnabled) {
    add('starttls',sourceId,destinationId,'SMTP','smtp-command','request',
      'SMTP command · STARTTLS','STARTTLS','68 B')
    add('starttls-ready',destinationId,sourceId,'SMTP','smtp-response','response',
      'SMTP response · ready for TLS','220 Ready to start TLS (illustrative)','78 B')
    add('tls-client-hello',sourceId,destinationId,'TLS','tls-handshake','request',
      'TLS negotiation · ClientHello','ClientHello · supported versions and cipher suites','517 B')
    add('tls-server-hello',destinationId,sourceId,'TLS','tls-handshake','response',
      'TLS negotiation · server handshake','ServerHello / Certificate / Finished (summarized; certificate accepted)','1.1 KB')
    add('tls-client-finished',sourceId,destinationId,'TLS','tls-handshake','request',
      'TLS negotiation · complete','Client Finished · TLS 1.3 established (illustrative)','80 B')
    add('ehlo-tls',sourceId,destinationId,'SMTP','smtp-command','request',
      'SMTP command · EHLO after TLS',`EHLO ${sourceName}`,'86 B')
    add('ehlo-tls-response',destinationId,sourceId,'SMTP','smtp-response','response',
      'SMTP response · post-TLS capabilities',
      source.role === 'client' ? '250-AUTH XOAUTH2 · 250 SIZE (illustrative)' : '250 SIZE (illustrative)','112 B')
  }
  if (source.role === 'client') {
    if (!tlsEnabled) {
      throw new Error(`Authenticated submission ${sessionId} requires TLS in ${graph.scenarioId}`)
    }
    add('auth',sourceId,destinationId,'SMTP','smtp-command','request',
      'SMTP submission · authenticate','AUTH XOAUTH2 [credentials omitted]','120 B')
    add('auth-ok',destinationId,sourceId,'SMTP','smtp-response','response',
      'SMTP submission · authentication accepted','235 2.7.0 Authentication successful (illustrative)','78 B')
  }

  const recipient = destination.step.kind === 'mailServer' && graph.scenario.forwardTo
    ? graph.scenario.forwardTo : graph.scenario.recipientAddress
  add('mail-from',sourceId,destinationId,'SMTP','smtp-command','request',
    'SMTP command · MAIL FROM',`MAIL FROM:<${graph.scenario.senderAddress}>`,'94 B')
  add('mail-from-ok',destinationId,sourceId,'SMTP','smtp-response','response',
    'SMTP response · sender accepted','250 2.1.0 Sender OK (illustrative)','74 B')
  add('rcpt-to',sourceId,destinationId,'SMTP','smtp-command','request',
    'SMTP command · RCPT TO',`RCPT TO:<${recipient}>`,'98 B')
  add('rcpt-to-ok',destinationId,sourceId,'SMTP','smtp-response','response',
    'SMTP response · recipient accepted','250 2.1.5 Recipient OK (illustrative)','78 B')
  add('data',sourceId,destinationId,'SMTP','smtp-command','request',
    'SMTP command · DATA','DATA','68 B')
  add('data-ready',destinationId,sourceId,'SMTP','smtp-response','response',
    'SMTP response · send message content','354 End data with <CRLF>.<CRLF> (illustrative)','84 B')
  add('message-data',sourceId,destinationId,'SMTP','smtp-data','request',
    'SMTP message content · end of DATA',
    `From: <${graph.scenario.authentication?.fromAddress ?? graph.scenario.senderAddress}>\\r\\nTo: <${graph.scenario.recipientAddress}>\\r\\nSubject: Illustrative mail-flow trace\\r\\n\\r\\nExample message body\\r\\n.\\r\\n`,'2.4 KB')
  const inspection = inspectMessage(graph,source,destination)
  events.push(...inspection.events)
  if (inspection.disposition === 'reject') {
    const rejection = add('policy-reject',destinationId,sourceId,'SMTP','smtp-response','response',
      'SMTP rejection · DMARC policy; delivery stopped','550 5.7.26 Message rejected by illustrative DMARC policy','100 B')
    rejection.status = 'failure'
    rejection.failedNodeIds = [destinationId]
    return stopAtFailure(events)
  }
  add('message-accepted',destinationId,sourceId,'SMTP','smtp-response','response',
    'SMTP response · message accepted','250 2.0.0 Message accepted (illustrative)','82 B')
  add('quit',sourceId,destinationId,'SMTP','smtp-command','request',
    'SMTP command · QUIT','QUIT','68 B')
  add('quit-response',destinationId,sourceId,'SMTP','smtp-response','response',
    'SMTP response · session closed','221 2.0.0 Service closing transmission channel','88 B')
  if (inspection.disposition === 'quarantine') {
    events.push(createProcessingEvent(graph,destination,`${sessionId}-quarantined`,'Message quarantined',
      'Accepted into quarantine by illustrative DMARC policy; not delivered to the inbox','failure'))
  }
  return stopAtFailure(events)
}

export function createSmtpSimulation(graph:ScenarioGraphDefinition):SimulationEvent[] {
  const sessions:SimulationEvent[] = []
  for (let index = 0; index < graph.mailRouteIds.length - 1; index += 1) {
    const sourceId = graph.mailRouteIds[index]
    const destinationId = graph.mailRouteIds[index + 1]
    sessions.push(...createSmtpSessionEvents(graph,sourceId,destinationId,`smtp-${index + 1}`))
  }
  return stopAtFailure(sessions)
}
