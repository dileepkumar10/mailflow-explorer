import { createDnsSimulation } from './dns-simulation'
import { createDirectedEvent, createProcessingEvent, finalizeSimulationEvents, findRoutePath, type SimulationEvent } from './simulation-types'
import type { ScenarioGraphDefinition, ScenarioGraphNode } from './scenario-graph'
import { createSmtpSessionEvents } from './smtp-simulation'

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
  const pathNodeIds = findRoutePath(graph,source.id,destination.id)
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

  if (client.step.protocol === 'SMTP submission') {
    const server = graph.nodes.find(node => node.id === graph.mailRouteIds[0])
    if (!server) throw new Error(`Scenario ${graph.scenarioId} has no submission server`)
    return createSmtpSessionEvents(graph,client.id,server.id,'submission')
  }

  const destination = graph.nodes.find(node =>
    (node.role === 'resource' || node.role === 'transport')
      && node.flowStepIndex > client.flowStepIndex)
  if (!destination) return []
  return servicePair(
    graph,client,destination,'client-submission','HTTPS',
    'Client mail submission','HTTPS / MAPI submit message',
    'Submission accepted (illustrative)',
  )
}

function resourceHandoffs(graph:ScenarioGraphDefinition,afterTransport:boolean):SimulationEvent[] {
  const events:SimulationEvent[] = []
  const firstTransport = graph.nodes.find(node => node.id === graph.mailRouteIds[0])
  for (let index = 0; index < graph.routeNodeIds.length - 1; index += 1) {
    const source = graph.nodes.find(node => node.id === graph.routeNodeIds[index])
    const destination = graph.nodes.find(node => node.id === graph.routeNodeIds[index + 1])
    if (!source || !destination) continue
    const isHandoff = source.role === 'resource' && destination.role === 'transport'
      && source.flowStepIndex < (firstTransport?.flowStepIndex ?? -1)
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
      graph,destination,source,`recipient-access-${index + 1}`,'HTTPS',
      'Recipient message access','HTTPS / MAPI synchronize message',
      'Message visible to recipient (illustrative)',
    ))
  }
  return events
}

function transportProcessing(graph:ScenarioGraphDefinition,node:ScenarioGraphNode):SimulationEvent[] {
  const events:SimulationEvent[] = []
  if (node.step.kind === 'exchangeOnline') {
    if (graph.scenario.groupMember) {
      events.push(createProcessingEvent(graph,node,'group-expansion','Distribution group expansion',
        `Resolve ${graph.scenario.recipientAddress} -> ${graph.scenario.groupMember} (one illustrative member)`))
    }
    if (graph.scenarioId === 'shared-mailbox') {
      events.push(createProcessingEvent(graph,node,'shared-mailbox-resolution','Shared mailbox resolution',
        `Resolve ${graph.scenario.recipientAddress} as a shared mailbox; client access requires delegation`))
    }
  }
  return events
}

export function createMailFlowEvents(graph:ScenarioGraphDefinition):SimulationEvent[] {
  const drafts = [
    ...clientSubmission(graph),
    ...resourceHandoffs(graph,false),
  ]
  const deliveries = resourceHandoffs(graph,true)
  const processed = new Set<string>()
  const processTransport = (id:string) => {
    if (processed.has(id)) return
    processed.add(id)
    const node = graph.nodes.find(candidate => candidate.id === id)
    if (!node) throw new Error(`Transport ${id} is missing from ${graph.scenarioId}`)
    drafts.push(...transportProcessing(graph,node))
    if (graph.scenario.forwardTo && node.step.kind === 'exchangeOnline') {
      drafts.push(...deliveries)
      drafts.push(createProcessingEvent(graph,node,'mailbox-forwarding','Mailbox forwarding decision',
        `Deliver to ${graph.scenario.recipientAddress} and forward a copy to ${graph.scenario.forwardTo}`))
    }
  }
  let dnsInserted = false
  for (let index = 0; index < graph.mailRouteIds.length - 1; index += 1) {
    const sourceId = graph.mailRouteIds[index]
    const destinationId = graph.mailRouteIds[index + 1]
    processTransport(sourceId)
    if (!dnsInserted && graph.dnsMode !== 'none'
      && sourceId === graph.dnsRequesterId && destinationId === graph.dnsTargetId) {
      drafts.push(...createDnsSimulation(graph))
      dnsInserted = true
    }
    drafts.push(...createSmtpSessionEvents(graph,sourceId,destinationId,`smtp-${index + 1}`))
  }
  const lastTransportId = graph.mailRouteIds[graph.mailRouteIds.length - 1]
  if (lastTransportId) processTransport(lastTransportId)
  if (!dnsInserted) drafts.push(...createDnsSimulation(graph))
  if (!graph.scenario.forwardTo) drafts.push(...deliveries)
  drafts.push(...recipientAccess(graph))

  return finalizeSimulationEvents(drafts)
}
