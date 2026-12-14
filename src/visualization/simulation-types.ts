import type { FlowStep } from '../workspaceData'
import type { ScenarioGraphDefinition, ScenarioGraphNode } from './scenario-graph'

export type SimulationProtocol = 'DNS' | 'TCP' | 'TLS' | 'SMTP' | 'HTTPS' | 'Internal' | 'IP'
export type SimulationDirection = 'request' | 'response'
export const PROTOCOL_COLORS:Record<SimulationProtocol,string> = {
  DNS:'#b49aff',TCP:'#f6b85d',TLS:'#c497ff',SMTP:'#66dcff',
  HTTPS:'#6eb8ff',Internal:'#56d6ad',IP:'#4fc6d7',
}
export const PROTOCOL_OSI_LAYERS:Record<SimulationProtocol,{
  number:3 | 4 | 6 | 7
  name:string
  description:string
}> = {
  DNS:{ number:7,name:'Application',description:'Layer 7: application-level name resolution.' },
  TCP:{ number:4,name:'Transport',description:'Layer 4: reliable transport between endpoints.' },
  TLS:{ number:6,name:'Presentation (approx.)',description:'Educational approximation: TLS provides encryption above TCP and below application protocols, rather than fitting strictly into an OSI layer.' },
  SMTP:{ number:7,name:'Application',description:'Layer 7: application-level mail submission and transfer.' },
  HTTPS:{ number:7,name:'Application',description:'Layer 7: HTTP application requests and responses secured by TLS.' },
  Internal:{ number:7,name:'Application',description:'Local application processing; no network exchange occurs.' },
  IP:{ number:3,name:'Network',description:'Layer 3: addressing and routing between networks.' },
}
export type SimulationEventType =
  | 'dns-query' | 'dns-referral' | 'dns-answer' | 'tcp-handshake'
  | 'smtp-command' | 'smtp-response' | 'smtp-data' | 'tls-handshake'
  | 'service-request' | 'service-response' | 'delivery'
  | 'processing'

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
  failedNodeIds:string[]
}

export type SimulationEventInput = Omit<SimulationEvent,
  'index' | 'timestampMs' | 'time' | 'source' | 'destination' | 'sourceId' | 'destinationId' | 'pathNodeIds' | 'edgeIds' | 'status' | 'flowStepIndex' | 'revealsNodeIds' | 'failedNodeIds'
> & {
  sourceId:string
  destinationId:string
  flowStepIndex?:number
  pathNodeIds?:string[]
  revealsNodeIds?:string[]
}

export function findRoutePath(graph:ScenarioGraphDefinition,sourceId:string,destinationId:string):string[] {
  const paths = [[sourceId]]
  const visited = new Set([sourceId])
  for (const path of paths) {
    const currentId = path[path.length - 1]
    if (currentId === destinationId) return path
    for (const edge of graph.edges.filter(candidate => candidate.type === 'route')) {
      const nextId = edge.sourceId === currentId ? edge.targetId
        : edge.targetId === currentId ? edge.sourceId : undefined
      if (!nextId || visited.has(nextId)) continue
      const next = graph.nodes.find(node => node.id === nextId)
      if (nextId !== destinationId && next?.role !== 'network') continue
      visited.add(nextId)
      paths.push([...path,nextId])
    }
  }
  throw new Error(`No transit route from ${sourceId} to ${destinationId} in ${graph.scenarioId}`)
}

export function stopAtFailure(events:readonly SimulationEvent[]):SimulationEvent[] {
  const index = events.findIndex(event => event.status === 'failure')
  return index < 0 ? [...events] : events.slice(0,index + 1)
}

export function finalizeSimulationEvents(events:readonly SimulationEvent[]):SimulationEvent[] {
  let timestampMs = 0
  return stopAtFailure(events).map((event,index) => {
    const time = `${(timestampMs / 1000).toFixed(3)}s`
    const timestamp = timestampMs
    timestampMs += event.durationMs
    return { ...event,index,timestampMs:timestamp,time }
  })
}

export function createProcessingEvent(
  graph:ScenarioGraphDefinition,
  node:ScenarioGraphNode,
  id:string,
  info:string,
  command:string,
  outcome:SimulationEvent['status'] = 'success',
):SimulationEvent {
  const event = createDirectedEvent(graph,{
    id,sourceId:node.id,destinationId:node.id,pathNodeIds:[node.id],
    protocol:'Internal',direction:'request',type:'processing',info,command,
    size:'Local',durationMs:700,
  })
  if (event.status === 'failure' || outcome === 'success') return event
  return {
    ...event,status:outcome,
    info:outcome === 'failure'
      ? `${info} - ${graph.scenario.freeBusy ? 'availability lookup denied; lookup stopped' : 'policy blocked delivery; delivery stopped'}`
      : info,
    failedNodeIds:outcome === 'failure' ? [node.id] : [],
  }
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
    if (!edge) {
      throw new Error(`Simulation event ${input.id} has no edge from ${from} to ${to} in ${graph.scenarioId}`)
    }
    edgeIds.push(edge.id)
  }
  const failedNodes = pathNodes.flatMap(node => node?.step.status === 'failure' ? [node] : [])

  return {
    ...input,
    info:failedNodes.length > 0
      ? `${input.info} - failed at ${failedNodes.map(node => node.step.name).join(', ')}; ${graph.scenario.freeBusy ? 'lookup' : 'delivery'} stopped`
      : input.info,
    source,
    destination,
    sourceId:source.id,
    destinationId:destination.id,
    pathNodeIds,
    edgeIds,
    revealsNodeIds:input.revealsNodeIds ?? [],
    failedNodeIds:failedNodes.map(node => node.id),
    index:0,
    timestampMs:0,
    time:'0.000s',
    status:pathNodes.some(node => node?.step.status === 'failure')
      ? 'failure'
      : pathNodes.some(node => node?.step.status === 'warning')
        ? 'warning'
        : 'success',
    flowStepIndex:failedNodes[0]?.flowStepIndex ?? input.flowStepIndex ?? destination.flowStepIndex,
  }
}
