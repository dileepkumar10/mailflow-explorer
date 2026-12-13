import { createDirectedEvent, type SimulationEvent } from './simulation-types'
import type { ScenarioGraphDefinition } from './scenario-graph'

function routePath(graph:ScenarioGraphDefinition,sourceId:string,destinationId:string):string[] {
  const sourceIndex = graph.routeNodeIds.indexOf(sourceId)
  const destinationIndex = graph.routeNodeIds.indexOf(destinationId)
  if (sourceIndex < 0 || destinationIndex < 0) return [sourceId,destinationId]
  const start = Math.min(sourceIndex,destinationIndex)
  const end = Math.max(sourceIndex,destinationIndex)
  const path = graph.routeNodeIds.slice(start,end + 1)
  return sourceIndex <= destinationIndex ? path : path.reverse()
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

  const pathNodeIds = routePath(graph,sourceId,destinationId)
  const events:SimulationEvent[] = []
  const port = source.role === 'client' ? source.step.port : '25'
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
    events.push(createDirectedEvent(graph,{
      id:`${sessionId}-${suffix}`,
      sourceId:fromId,
      destinationId:toId,
      pathNodeIds:path,
      protocol,direction,type,info,command,size,
      durationMs:type === 'tls-handshake' ? 850 : type === 'smtp-data' ? 1100 : 600,
    }))
  }

  add('tcp-syn',sourceId,destinationId,'TCP','tcp-handshake','request',
    'TCP connection · SYN',`SYN · port ${port}`,'60 B')
  add('tcp-syn-ack',destinationId,sourceId,'TCP','tcp-handshake','response',
    'TCP connection · SYN-ACK','SYN, ACK','60 B')
  add('tcp-ack',sourceId,destinationId,'TCP','tcp-handshake','request',
    'TCP connection · ACK','ACK','60 B')
  add('greeting',destinationId,sourceId,'SMTP','smtp-response','response',
    'SMTP server greeting',`220 ${destination.step.hostname} ESMTP ready (illustrative)`,'75 B')
  add('ehlo',sourceId,destinationId,'SMTP','smtp-command','request',
    'SMTP command · EHLO',`EHLO ${source.step.hostname}`,'86 B')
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
      'TLS negotiation · ServerHello','ServerHello · negotiated parameters (illustrative)','1.1 KB')
  }

  add('mail-from',sourceId,destinationId,'SMTP','smtp-command','request',
    'SMTP command · MAIL FROM','MAIL FROM:<sender@example.test>','94 B')
  add('mail-from-ok',destinationId,sourceId,'SMTP','smtp-response','response',
    'SMTP response · sender accepted','250 2.1.0 Sender OK (illustrative)','74 B')
  add('rcpt-to',sourceId,destinationId,'SMTP','smtp-command','request',
    'SMTP command · RCPT TO','RCPT TO:<recipient@example.test>','98 B')
  add('rcpt-to-ok',destinationId,sourceId,'SMTP','smtp-response','response',
    'SMTP response · recipient accepted','250 2.1.5 Recipient OK (illustrative)','78 B')
  add('data',sourceId,destinationId,'SMTP','smtp-command','request',
    'SMTP command · DATA','DATA','68 B')
  add('data-ready',destinationId,sourceId,'SMTP','smtp-response','response',
    'SMTP response · send message content','354 End data with <CRLF>.<CRLF> (illustrative)','84 B')
  add('message-data',sourceId,destinationId,'SMTP','smtp-data','request',
    'SMTP message content · end of DATA','Subject: Illustrative mail-flow trace\\r\\n.','2.4 KB')
  add('message-accepted',destinationId,sourceId,'SMTP','smtp-response','response',
    'SMTP response · message accepted','250 2.0.0 Message accepted (illustrative)','82 B')
  add('quit',sourceId,destinationId,'SMTP','smtp-command','request',
    'SMTP command · QUIT','QUIT','68 B')
  add('quit-response',destinationId,sourceId,'SMTP','smtp-response','response',
    'SMTP response · session closed','221 2.0.0 Service closing transmission channel','88 B')
  return events
}

export function createSmtpSimulation(graph:ScenarioGraphDefinition):SimulationEvent[] {
  const sessions:SimulationEvent[] = []
  for (let index = 0; index < graph.mailRouteIds.length - 1; index += 1) {
    const sourceId = graph.mailRouteIds[index]
    const destinationId = graph.mailRouteIds[index + 1]
    sessions.push(...createSmtpSessionEvents(graph,sourceId,destinationId,`smtp-${index + 1}`))
  }
  return sessions
}
