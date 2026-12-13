import { createDnsSimulation } from './dns-simulation'
import { createDirectedEvent, type SimulationEvent } from './simulation-types'
import type { ScenarioGraphDefinition, ScenarioGraphNode } from './scenario-graph'
import { createSmtpSessionEvents } from './smtp-simulation'

function routePath(graph:ScenarioGraphDefinition,sourceId:string,destinationId:string):string[] {
  const sourceIndex = graph.routeNodeIds.indexOf(sourceId)
  const destinationIndex = graph.routeNodeIds.indexOf(destinationId)
  if (sourceIndex < 0 || destinationIndex < 0) return [sourceId,destinationId]
  const start = Math.min(sourceIndex,destinationIndex)
  const end = Math.max(sourceIndex,destinationIndex)
  const path = graph.routeNodeIds.slice(start,end + 1)
  return sourceIndex <= destinationIndex ? path : path.reverse()
}

function servicePair(
  graph:ScenarioGraphDefinition,
  source:ScenarioGraphNode,
  destination:ScenarioGraphNode,
  id:string,
  protocol:'HTTPS' | 'Internal',
  label:string,
  request:string,
  response:string,
):SimulationEvent[] {
  const pathNodeIds = routePath(graph,source.id,destination.id)
  return [
    createDirectedEvent(graph,{
      id:`${id}-request`,sourceId:source.id,destinationId:destination.id,pathNodeIds,
      protocol,direction:'request',type:'service-request',info:`${label} · request`,command:request,
      size:'1.2 KB',durationMs:700,
    }),
    createDirectedEvent(graph,{
      id:`${id}-response`,sourceId:destination.id,destinationId:source.id,
      pathNodeIds:[...pathNodeIds].reverse(),protocol,direction:'response',type:'service-response',
      info:`${label} · response`,command:response,size:'286 B',durationMs:550,
    }),
  ]
}

function clientSubmission(graph:ScenarioGraphDefinition):SimulationEvent[] {
  const client = graph.nodes.find(node => node.role === 'client' && node.step.kind !== 'recipient')
  if (!client) return []

  if (graph.scenario.category === 'Inbound' || graph.scenario.category === 'Security') {
    return []
  }

  const destination = graph.nodes.find(node =>
    node.role === 'resource' && node.flowStepIndex > client.flowStepIndex)
    ?? graph.nodes.find(node => node.role === 'transport' && node.flowStepIndex > client.flowStepIndex)
  if (!destination) return []
  return servicePair(
    graph,client,destination,'client-submission','HTTPS',
    'Client mail submission','HTTPS / MAPI submit message',
    'Submission accepted (illustrative)',
  )
}

function resourceHandoffs(graph:ScenarioGraphDefinition,afterTransport:boolean):SimulationEvent[] {
  const events:SimulationEvent[] = []
  for (let index = 0; index < graph.routeNodeIds.length - 1; index += 1) {
    const source = graph.nodes.find(node => node.id === graph.routeNodeIds[index])
    const destination = graph.nodes.find(node => node.id === graph.routeNodeIds[index + 1])
    if (!source || !destination) continue
    const isHandoff = source.role === 'resource' && destination.role === 'transport'
    const isDelivery = source.role === 'transport' && destination.role === 'resource'
    if (afterTransport ? !isDelivery : !isHandoff) continue
    events.push(...servicePair(
      graph,source,destination,
      `${afterTransport ? 'mailbox-delivery' : 'transport-handoff'}-${index + 1}`,
      'Internal',
      afterTransport ? 'Transport to mailbox delivery' : 'Mailbox to transport hand-off',
      afterTransport ? 'Commit message to recipient mailbox' : 'Submit message to transport',
      afterTransport ? 'Delivery committed (illustrative)' : 'Transport accepted submission (illustrative)',
    ))
  }
  return events
}

function recipientAccess(graph:ScenarioGraphDefinition):SimulationEvent[] {
  const events:SimulationEvent[] = []
  for (let index = 0; index < graph.routeNodeIds.length - 1; index += 1) {
    const source = graph.nodes.find(node => node.id === graph.routeNodeIds[index])
    const destination = graph.nodes.find(node => node.id === graph.routeNodeIds[index + 1])
    if (!source || destination?.role !== 'recipient') continue
    events.push(...servicePair(
      graph,source,destination,`recipient-access-${index + 1}`,'HTTPS',
      'Recipient message access','HTTPS / MAPI synchronize message',
      'Message visible to recipient (illustrative)',
    ))
  }
  return events
}

export function createMailFlowEvents(graph:ScenarioGraphDefinition):SimulationEvent[] {
  const drafts = [
    ...clientSubmission(graph),
    ...resourceHandoffs(graph,false),
  ]
  let dnsInserted = false
  for (let index = 0; index < graph.mailRouteIds.length - 1; index += 1) {
    const sourceId = graph.mailRouteIds[index]
    const destinationId = graph.mailRouteIds[index + 1]
    if (!dnsInserted && graph.dnsMode !== 'none'
      && (sourceId === graph.dnsTargetId || destinationId === graph.dnsTargetId)) {
      drafts.push(...createDnsSimulation(graph))
      dnsInserted = true
    }
    drafts.push(...createSmtpSessionEvents(graph,sourceId,destinationId,`smtp-${index + 1}`))
  }
  if (!dnsInserted) drafts.push(...createDnsSimulation(graph))
  drafts.push(...resourceHandoffs(graph,true),...recipientAccess(graph))

  let timestampMs = 0
  return drafts.map((event,index) => {
    const time = `${(timestampMs / 1000).toFixed(3)}s`
    const timestamp = timestampMs
    timestampMs += event.durationMs
    return { ...event,index,timestampMs:timestamp,time }
  })
}
