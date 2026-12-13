import type { FlowStep } from '../workspaceData'
import type { ScenarioGraphDefinition, ScenarioGraphNode } from './scenario-graph'

export type SimulationProtocol = 'DNS' | 'TCP' | 'TLS' | 'SMTP' | 'HTTPS' | 'Internal' | 'IP'
export type SimulationDirection = 'request' | 'response'
export type SimulationEventType =
  | 'dns-query' | 'dns-referral' | 'dns-answer' | 'tcp-handshake'
  | 'smtp-command' | 'smtp-response' | 'smtp-data' | 'tls-handshake'
  | 'service-request' | 'service-response' | 'delivery'

export type SimulationEvent = {
  id:string
  index:number
  timestampMs:number
  time:string
  source:ScenarioGraphNode
  destination:ScenarioGraphNode
  sourceId:string
  destinationId:string
  pathNodeIds:string[]
  edgeIds:string[]
  protocol:SimulationProtocol
  direction:SimulationDirection
  type:SimulationEventType
  info:string
  command:string
  size:string
  durationMs:number
  status:FlowStep['status']
  flowStepIndex:number
  revealsNodeIds:string[]
}

export type SimulationEventInput = Omit<SimulationEvent,
  'index' | 'timestampMs' | 'time' | 'source' | 'destination' | 'sourceId' | 'destinationId' | 'pathNodeIds' | 'edgeIds' | 'status' | 'flowStepIndex' | 'revealsNodeIds'
> & {
  sourceId:string
  destinationId:string
  flowStepIndex?:number
  pathNodeIds?:string[]
  revealsNodeIds?:string[]
}

export function createDirectedEvent(graph:ScenarioGraphDefinition,input:SimulationEventInput):SimulationEvent {
  const nodes = new Map(graph.nodes.map(node => [node.id,node]))
  const source = nodes.get(input.sourceId)
  const destination = nodes.get(input.destinationId)
  if (!source || !destination) {
    throw new Error(`Simulation event ${input.id} references a node outside ${graph.scenarioId}`)
  }

  const pathNodeIds = input.pathNodeIds ?? [source.id,destination.id]
  const pathNodes = pathNodeIds.map(id => nodes.get(id))
  if (pathNodes.some(node => node === undefined)) {
    throw new Error(`Simulation event ${input.id} has an invalid route in ${graph.scenarioId}`)
  }
  const edgeIds:string[] = []
  for (let index = 0; index < pathNodeIds.length - 1; index += 1) {
    const from = pathNodeIds[index]
    const to = pathNodeIds[index + 1]
    const edge = graph.edges.find(candidate =>
      (candidate.sourceId === from && candidate.targetId === to)
      || (candidate.sourceId === to && candidate.targetId === from))
    if (edge) edgeIds.push(edge.id)
  }

  return {
    ...input,
    source,
    destination,
    sourceId:source.id,
    destinationId:destination.id,
    pathNodeIds,
    edgeIds,
    revealsNodeIds:input.revealsNodeIds ?? [],
    index:0,
    timestampMs:0,
    time:'0.000s',
    status:pathNodes.some(node => node?.step.status === 'failure')
      ? 'failure'
      : pathNodes.some(node => node?.step.status === 'warning')
        ? 'warning'
        : 'success',
    flowStepIndex:input.flowStepIndex ?? destination.flowStepIndex,
  }
}
