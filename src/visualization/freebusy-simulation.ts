import type { AvailabilityRole, Scenario } from '../workspaceData'
import type { ScenarioGraph, ScenarioGraphDefinition, ScenarioGraphEdge, ScenarioGraphNode } from './scenario-graph'
import { createDirectedEvent, createProcessingEvent, finalizeSimulationEvents, findRoutePath, type SimulationDirection, type SimulationEvent } from './simulation-types'

export function createFreeBusyGraph(scenario:Scenario):ScenarioGraph {
  const config = scenario.freeBusy
  if (!config) throw new Error(`Scenario ${scenario.id} has no Free/Busy configuration`)
  const nodes:ScenarioGraphNode[] = scenario.steps.map((step,flowStepIndex) => ({
    id:step.id,step,flowStepIndex,
    role:step.availabilityRole === 'client' ? 'client'
      : step.availabilityRole === 'perimeter' ? 'network'
        : step.availabilityRole === 'calendar' ? 'resource' : 'service',
    owner:step.availabilityRole === 'client' || step.zone === 'On-Premises Data Center' || step.zone === 'Network Perimeter'
      ? 'customer' : 'microsoft',
  }))
  const components = new Map<AvailabilityRole,ScenarioGraphNode>()
  for (const node of nodes) {
    const role = node.step.availabilityRole
    if (!role || components.has(role)) throw new Error(`Invalid availability component in ${scenario.id}: ${node.id}`)
    components.set(role,node)
  }
  const required = (role:AvailabilityRole) => {
    const node = components.get(role)
    if (!node) throw new Error(`Missing ${role} availability component in ${scenario.id}`)
    return node
  }
  const client = required('client')
  const source = required('source')
  const target = config.mode === 'internal' ? source : required('target')
  const calendar = required('calendar')
  const identity = components.get('identity')
  const discovery = components.get('discovery')
  const perimeter = components.get('perimeter')
  const api = components.get('api')
  if (config.mode === 'hybrid-to-online' && (!identity || !api || !perimeter)) {
    throw new Error(`Graph-enabled hybrid architecture is incomplete in ${scenario.id}`)
  }
  if (config.mode === 'hybrid-to-onprem' && (!discovery || !perimeter)) {
    throw new Error(`Published on-premises availability architecture is incomplete in ${scenario.id}`)
  }
  const edges:ScenarioGraphEdge[] = []
  const connect = (from:ScenarioGraphNode,to:ScenarioGraphNode,protocol:ScenarioGraphEdge['protocol']='HTTPS') => {
    edges.push({ id:`${from.id}-to-${to.id}`,sourceId:from.id,targetId:to.id,protocol,type:'route',bidirectional:true })
  }
  connect(client,source)
  if (perimeter) connect(source,perimeter)
  if (identity) connect(perimeter ?? source,identity)
  if (discovery) connect(perimeter ?? source,discovery)
  if (api) {
    connect(perimeter ?? source,api)
    connect(api,target,'Internal')
  } else if (target !== source) connect(perimeter ?? source,target)
  connect(target,calendar,'Internal')
  const branches = [identity,discovery].flatMap(node => node ? [{
    nodeId:node.id,anchorId:node === discovery ? (perimeter ?? source).id : source.id,
  }] : [])
  const branchIds = new Set(branches.map(branch => branch.nodeId))
  const graph:ScenarioGraphDefinition = {
    scenarioId:scenario.id,scenario,nodes,edges,
    routeNodeIds:nodes.filter(node => !branchIds.has(node.id)).map(node => node.id),
    branches,mailRouteIds:[],dnsNodeIds:[],dnsMode:'none',
    dnsDomain:scenario.recipientAddress.slice(scenario.recipientAddress.lastIndexOf('@') + 1),
    dnsAnchorId:null,dnsRequesterId:null,dnsTargetId:null,initialNodeId:client.id,
  }
  const drafts:SimulationEvent[] = []
  const send = (
    id:string,from:ScenarioGraphNode,to:ScenarioGraphNode,protocol:'HTTPS' | 'Internal',
    direction:SimulationDirection,info:string,command:string,
  ) => drafts.push(createDirectedEvent(graph,{
    id,sourceId:from.id,destinationId:to.id,pathNodeIds:findRoutePath(graph,from.id,to.id),
    protocol,direction,type:direction === 'request' ? 'service-request' : 'service-response',
    info,command,size:'Logical',durationMs:direction === 'request' ? 700 : 550,
  }))
  const window = `Attendee: ${scenario.recipientAddress}\n2026-12-15 09:00-11:00 UTC; 30-minute slots`
  send('availability-client-request',client,source,'HTTPS','request','Scheduling Assistant availability request',
    `HTTPS calendar availability request (logical Outlook/OWA operation)\n${window}\nExisting authenticated user session; no meeting invitation is sent.`)
  drafts.push(createProcessingEvent(graph,source,'availability-routing','Resolve attendee availability routing',
    config.mode === 'internal'
      ? `Resolve ${scenario.recipientAddress} in the same tenant; no external organization relationship is required.`
      : `Resolve ${scenario.recipientAddress}, mailbox location, and configured ${config.mode === 'cross-organization' ? 'organization relationship' : 'hybrid intra-organization routing and organization relationship'}. Not an SMTP connector.`))
  if (identity) {
    send('availability-token-request',source,identity,'HTTPS','request','Dedicated hybrid app OAuth token request',
      'HTTPS OAuth token acquisition (summarized)\nDedicated Exchange hybrid app; configured certificate assertion and consented Graph permissions.\nNo live credentials or tokens.')
    send('availability-token-response',identity,source,'HTTPS','response','Dedicated hybrid app token issued',
      'OAuth access token issued for the configured Graph-based hybrid workflow (simulated; token value omitted).')
  }
  if (discovery) {
    send('availability-discovery-request',source,discovery,'HTTPS','request','Hybrid Autodiscover availability endpoint',
      `HTTPS https://${discovery.step.hostname}/autodiscover/autodiscover.svc\nResolve availability endpoint for ${scenario.recipientAddress}; configured OAuth discovery, not MX discovery.`)
    send('availability-discovery-response',discovery,source,'HTTPS','response','On-premises availability endpoint discovered',
      `Availability endpoint: https://${target.step.hostname}/EWS/Exchange.asmx\nIllustrative configured response; on-premises EWS is distinct from retired legacy cloud EWS workflows.`)
    drafts.push(createProcessingEvent(graph,source,'availability-oauth','Prepare cross-premises OAuth request',
      'Use configured server-to-server OAuth trust for the published on-premises service. Token issuance details are summarized; the dedicated outbound hybrid app is not used for this reverse direction.'))
  }
  if (api) {
    send('availability-graph-request',source,api,'HTTPS','request','Graph-based hybrid Free/Busy query',
      `HTTPS Graph-based hybrid availability operation (native API payload summarized)\nAuthorization: dedicated hybrid app OAuth (simulated)\n${window}`)
    send('availability-cloud-request',api,target,'Internal','request','Graph to Exchange availability service',
      `Resolve the cloud calendar and request availability; logical Microsoft-managed service boundary.\n${window}`)
  } else if (target !== source) {
    send('availability-remote-request',source,target,'HTTPS','request',
      config.mode === 'cross-organization' ? 'Exchange cross-organization availability query' : 'OAuth on-premises availability query',
      `${config.mode === 'cross-organization' ? 'HTTPS Exchange organization-sharing request (authentication and internal service APIs summarized)' : `HTTPS https://${target.step.hostname}/EWS/Exchange.asmx\nOAuth-authenticated availability request`}\n${window}`)
  }
  const allowed = config.calendarVisible && config.accessLevel !== 'None'
    && (config.mode === 'internal' || config.sharingEnabled)
  drafts.push(createProcessingEvent(graph,target,'availability-authorization','Authorize calendar availability access',
    allowed
      ? `Validate caller and calendar permissions${config.mode === 'internal' ? '' : ', organization relationship, sharing scope, and enabled Free/Busy access'}. Maximum response: ${config.accessLevel}.`
      : 'AccessDenied: calendar permissions or organization sharing do not permit this lookup. Do not read or return calendar data.',
    allowed ? 'success' : 'failure'))
  send('availability-calendar-request',target,calendar,'Internal','request','Read permitted calendar availability',
    `Read illustrative busy intervals, not a full mailbox or message body.\n${window}`)
  send('availability-calendar-response',calendar,target,'Internal','response','Calendar busy intervals returned',
    'Illustrative busy interval: 2026-12-15 10:00-11:00 UTC. No appointment subject or location is read in the AvailabilityOnly example.')
  drafts.push(createProcessingEvent(graph,target,'availability-projection','Apply availability response privacy',
    config.accessLevel === 'LimitedDetails'
      ? 'Return time plus subject/location only where calendar permissions allow; private item details remain protected.'
      : 'Return only free/busy times. Remove appointment subjects, locations, and message content.'))
  const result = `Illustrative availability result, not a captured wire payload:\n${JSON.stringify({
    scheduleId:scenario.recipientAddress,timeZone:'UTC',start:'2026-12-15T09:00:00',end:'2026-12-15T11:00:00',
    availabilityViewInterval:30,availabilityView:'0022',legend:'0=free, 2=busy',
  },null,2)}`
  if (api) {
    send('availability-cloud-response',target,api,'Internal','response','Exchange availability result',result)
    send('availability-graph-response',api,source,'HTTPS','response','Graph-based hybrid availability result',result)
  } else if (target !== source) {
    send('availability-remote-response',target,source,'HTTPS','response','Remote permitted availability result',result)
  }
  send('availability-client-response',source,client,'HTTPS','response','Scheduling Assistant displays Free/Busy',result)
  return { ...graph,events:finalizeSimulationEvents(drafts) }
}
