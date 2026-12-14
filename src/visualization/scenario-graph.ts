import { createEquipmentStep, type EquipmentKind, type FlowStep, type Scenario } from '../workspaceData'
import { createMailFlowEvents } from './mailflow-events'
import type { SimulationEvent } from './simulation-types'
import { createFreeBusyGraph } from './freebusy-simulation'

export type ScenarioNodeRole = 'client' | 'transport' | 'network' | 'dns' | 'resource' | 'recipient' | 'service'
export type InfrastructureOwner = 'customer' | 'microsoft' | 'third-party' | 'external' | 'logical'

export type ScenarioGraphNode = {
  id:string
  step:FlowStep
  flowStepIndex:number
  role:ScenarioNodeRole
  owner:InfrastructureOwner
}

export type ScenarioGraphEdge = {
  id:string
  sourceId:string
  targetId:string
  protocol:'DNS' | 'SMTP' | 'IP' | 'Internal' | 'HTTPS'
  type:'route' | 'dns'
  bidirectional:boolean
}

export type ScenarioGraphDefinition = {
  scenarioId:string
  scenario:Scenario
  dnsMode:'cached' | 'uncached' | 'none'
  dnsDomain:string
  nodes:ScenarioGraphNode[]
  edges:ScenarioGraphEdge[]
  routeNodeIds:string[]
  mailRouteIds:string[]
  dnsNodeIds:string[]
  dnsAnchorId:string | null
  dnsRequesterId:string | null
  dnsTargetId:string | null
  initialNodeId:string
  branches?:{ nodeId:string; anchorId:string }[]
}

export type ScenarioGraph = ScenarioGraphDefinition & { events:SimulationEvent[] }

const dnsKinds = new Set<EquipmentKind>(['dns','rootDns','tldDns','authoritativeDns'])
const mailKinds = new Set<EquipmentKind>([
  'mailServer','gateway','proofpointGateway','mimecastGateway','ciscoGateway',
  'eop','exchangeOnline','exchangeServer','edgeTransport',
])
const networkKinds = new Set<EquipmentKind>(['router','switch','firewall','internetCloud'])
const clientKinds = new Set<EquipmentKind>(['computer','laptop','outlookDesktop'])
const thirdPartyKinds = new Set<EquipmentKind>(['gateway','proofpointGateway','mimecastGateway','ciscoGateway'])
const microsoftKinds = new Set<EquipmentKind>(['exchangeOnline','eop','mailbox'])

function roleFor(kind:EquipmentKind):ScenarioNodeRole {
  if (dnsKinds.has(kind)) return 'dns'
  if (kind === 'mailbox') return 'resource'
  if (kind === 'recipient') return 'recipient'
  if (clientKinds.has(kind)) return 'client'
  if (networkKinds.has(kind)) return 'network'
  return 'transport'
}

function ownerFor(kind:EquipmentKind):InfrastructureOwner {
  if (microsoftKinds.has(kind)) return 'microsoft'
  if (thirdPartyKinds.has(kind)) return 'third-party'
  if (kind === 'computer') return 'external'
  if (dnsKinds.has(kind) || kind === 'mailServer') return 'external'
  if (kind === 'internetCloud') return 'logical'
  return 'customer'
}

function edgeProtocol(source:ScenarioGraphNode,target:ScenarioGraphNode):ScenarioGraphEdge['protocol'] {
  if (source.role === 'transport' && target.role === 'transport') return 'SMTP'
  if (source.role === 'resource' || target.role === 'resource') return 'Internal'
  return 'IP'
}

function stepNode(step:FlowStep,index:number):ScenarioGraphNode {
  const owner = step.kind === 'mailbox' && step.zone === 'On-Premises Data Center'
    ? 'customer' : ownerFor(step.kind)
  return { id:step.id,step,flowStepIndex:index,role:roleFor(step.kind),owner }
}

export function createScenarioGraph(scenario:Scenario):ScenarioGraph {
  if (scenario.freeBusy) return createFreeBusyGraph(scenario)
  const steps = scenario.steps
  const dnsStepIndex = steps.findIndex(step => step.kind === 'dns')
  const requiresDns = dnsStepIndex >= 0 || steps.some(step => step.kind === 'mailServer')
  const dnsMode = scenario.dnsMode ?? (requiresDns ? 'uncached' : 'none')
  const mailStepIndexes = steps.flatMap((step,index) => mailKinds.has(step.kind) ? [index] : [])
  const inboundSourceIndex = steps.findIndex(step => step.kind === 'mailServer')
  const isInbound = scenario.category === 'Inbound' || scenario.category === 'Security'
  const anchorIndex = isInbound
    ? inboundSourceIndex
    : mailStepIndexes.filter(index => dnsStepIndex < 0 || index < dnsStepIndex).slice(-1)[0]
      ?? mailStepIndexes[0]
      ?? -1
  const existingDnsStepIndex = steps.findIndex(step => dnsKinds.has(step.kind))
  const dnsFlowStepIndex = dnsStepIndex >= 0
    ? dnsStepIndex
    : existingDnsStepIndex >= 0 ? existingDnsStepIndex : Math.max(anchorIndex,0)
  const nodes = steps
    .map(stepNode)
    .filter(node => {
      if (node.role !== 'dns') return true
      if (dnsMode === 'none') return false
      if (dnsMode === 'cached') return node.step.kind === 'dns'
      return true
    })

  const addDnsNode = (kind:EquipmentKind) => {
    let node = nodes.find(candidate => candidate.step.kind === kind)
    if (!node) {
      const step = createEquipmentStep(kind,`${scenario.id}-dns-${kind}`)
      node = { id:step.id,step,flowStepIndex:dnsFlowStepIndex,role:'dns',owner:ownerFor(kind) }
      nodes.push(node)
    }
    return node
  }

  const dnsNodeIds:string[] = []
  let dnsAnchorId:string | null = null
  let dnsRequesterId:string | null = null
  if (dnsMode !== 'none') {
    const resolver = addDnsNode('dns')
    dnsNodeIds.push(resolver.id)
    if (dnsMode === 'uncached') {
      dnsNodeIds.push(addDnsNode('rootDns').id)
      dnsNodeIds.push(addDnsNode('tldDns').id)
      dnsNodeIds.push(addDnsNode('authoritativeDns').id)
    }
    const requesterIndex = anchorIndex
    dnsRequesterId = requesterIndex >= 0 ? steps[requesterIndex].id : null
    dnsAnchorId = dnsRequesterId
  }

  const routeNodeIds = nodes.filter(node => node.role !== 'dns').map(node => node.id)
  const mailRouteIds = routeNodeIds.filter(id => {
    const node = nodes.find(candidate => candidate.id === id)
    return node !== undefined && mailKinds.has(node.step.kind)
  })
  const dnsAnchorRouteIndex = mailRouteIds.indexOf(dnsAnchorId ?? '')
  const dnsTargetId = isInbound
    ? mailRouteIds[dnsAnchorRouteIndex + 1] ?? null
    : dnsAnchorRouteIndex >= 0
      ? mailRouteIds.slice(dnsAnchorRouteIndex + 1).find(id =>
        nodes.find(node => node.id === id)?.step.kind === 'mailServer')
        ?? mailRouteIds[dnsAnchorRouteIndex + 1]
        ?? null
      : null
  const initialNodeId = (isInbound
    ? nodes.find(node => node.step.kind === 'computer')
    : nodes.find(node => node.role === 'client'))
    ?.id ?? routeNodeIds[0]
  const edges:ScenarioGraphEdge[] = []
  const addEdge = (sourceId:string,targetId:string,type:'route' | 'dns') => {
    if (edges.some(edge => (edge.sourceId === sourceId && edge.targetId === targetId)
      || (edge.sourceId === targetId && edge.targetId === sourceId))) return
    const source = nodes.find(node => node.id === sourceId)
    const target = nodes.find(node => node.id === targetId)
    if (!source || !target) return
    edges.push({
      id:`${sourceId}-to-${targetId}`,
      sourceId,
      targetId,
      protocol:type === 'dns' ? 'DNS' : edgeProtocol(source,target),
      type,
      bidirectional:true,
    })
  }

  for (let index = 0; index < routeNodeIds.length - 1; index += 1) {
    const source = nodes.find(node => node.id === routeNodeIds[index])
    const firstTransportIndex = mailStepIndexes[0] ?? -1
    if (source?.role === 'resource' && source.flowStepIndex > firstTransportIndex
      && nodes.find(node => node.id === routeNodeIds[index + 1])?.role === 'transport') continue
    addEdge(routeNodeIds[index],routeNodeIds[index + 1],'route')
  }
  for (let index = 0; index < mailRouteIds.length - 1; index += 1) {
    const sourceId = mailRouteIds[index]
    const targetId = mailRouteIds[index + 1]
    const path = routeNodeIds.slice(routeNodeIds.indexOf(sourceId),routeNodeIds.indexOf(targetId) + 1)
      .filter(id => id === sourceId || id === targetId
        || nodes.find(node => node.id === id)?.role === 'network')
    for (let hop = 0; hop < path.length - 1; hop += 1) {
      addEdge(path[hop],path[hop + 1],'route')
    }
  }
  if (dnsAnchorId) {
    const resolverId = dnsNodeIds[0]
    addEdge(dnsRequesterId ?? dnsAnchorId,resolverId,'dns')
    if (dnsMode === 'uncached') {
      for (const id of dnsNodeIds.slice(1)) addEdge(resolverId,id,'dns')
    }
  }

  const routingAddress = scenario.forwardTo ?? scenario.recipientAddress
  const dnsDomain = routingAddress.slice(routingAddress.lastIndexOf('@') + 1)
  const definition:ScenarioGraphDefinition = {
    scenarioId:scenario.id,
    scenario,
    dnsMode,
    dnsDomain,
    nodes,
    edges,
    routeNodeIds,
    mailRouteIds,
    dnsNodeIds,
    dnsAnchorId,
    dnsRequesterId,
    dnsTargetId,
    initialNodeId,
  }
  return { ...definition,events:createMailFlowEvents(definition) }
}
