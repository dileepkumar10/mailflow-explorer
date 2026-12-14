import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { getScenario, scenarios } from '../workspaceData'
import { getHopProgress, pointOnConnection, routeEventPath, routeTopology } from './connection-router'
import { fitCamera, selectCameraNodes } from './camera-controller'
import { createTopologyLayout, projectIsometric } from './isometric-projection'
import { createScenarioGraph } from './scenario-graph'
import { createDnsSimulation } from './dns-simulation'
import { createSmtpSimulation } from './smtp-simulation'
import { DeviceIllustration } from './device-illustrations'
import { FlowActivity } from './flow-activity'
import { NetworkCanvas } from './network-canvas'
import { nodeArtBounds, nodeLabelLines, nodeObstacles } from './node-geometry'
import { SequenceDiagram } from './sequence-diagram'
import { OsiLayerIndicator } from './osi-layer-indicator'

describe('OSI layer indicator', () => {
  it('shows all seven layers and highlights only the active exchange layer', () => {
    for (const [protocol,number,name] of [
      ['SMTP',7,'Application'],['TCP',4,'Transport'],['TLS',6,'Presentation (approx.)'],
    ] as const) {
      const markup = renderToStaticMarkup(createElement(OsiLayerIndicator,{ protocol }))
      expect(markup.match(/<li\b/g)).toHaveLength(7)
      expect(markup.match(/aria-current="true"/g)).toHaveLength(1)
      expect(markup).toMatch(new RegExp(`<li[^>]*aria-current="true"[^>]*>${number}</li>`))
      expect(markup).toContain(`aria-label="OSI layer: ${name} (Layer ${number})"`)
    }
  })

  describe('diagram text layout', () => {
    it('wraps names at word boundaries and splits hostnames that exceed a lane width', () => {
      expect(nodeLabelLines('Third-party security gateway')).toEqual(['Third-party','security gateway'])
      const hostname = 'example-com.mail.protection.outlook.com'
      const lines = nodeLabelLines(hostname,22)
      expect(lines.length).toBeGreaterThan(1)
      expect(lines.every(line => line.length <= 22)).toBe(true)
      expect(lines.join('')).toBe(hostname)
    })

    it('keeps long sequence descriptions above their exchange line without dropping hostname text', () => {
      const graph = createScenarioGraph(getScenario('inbound-gateway'))
      graph.events[0] = { ...graph.events[0],info:'A long availability and transport description '.repeat(16).trim() }
      const markup = renderToStaticMarkup(createElement(SequenceDiagram,{
        graph,activeIndex:0,eventStarted:true,discoveredNodeIds:graph.nodes.map(node => node.id),
        completedEventIndexes:[],nodeVisibility:new Map(),onSelectNode:()=>{},onSelectEvent:()=>{},
      }))
      const headers = [...markup.matchAll(/class="sequence-lane-host">([\s\S]*?)<\/text>/g)]
      const gatewayHost = headers.find(header => header[1].includes('example-com.mail.protection.outlook.com'))
      expect(gatewayHost).toBeDefined()
      const chunks = [...gatewayHost![1].matchAll(/<tspan[^>]*>([^<]*)<\/tspan>/g)].map(match => match[1])
      expect(chunks.length).toBeGreaterThan(1)
      expect(chunks.join('')).toBe('example-com.mail.protection.outlook.com')
      const label = markup.match(/<text x="16" y="([\d.]+)" class="sequence-message-label">([\s\S]*?)<\/text>/)
      const line = markup.match(/<path d="M[\d.]+ ([\d.]+)H[\d.]+" class="sequence-message-line/)
      if (!label || !line) throw new Error('Missing sequence description or exchange line')
      const lineCount = [...label[2].matchAll(/<tspan\b/g)].length
      expect(lineCount).toBeGreaterThan(1)
      expect(Number(line[1]) - (Number(label[1]) + (lineCount - 1) * 18)).toBeGreaterThan(12)
    })
  })
})

describe('visible exchange activity', () => {
  it('keeps the response, endpoints and command visible after a single event completes', () => {
    const graph = createScenarioGraph(getScenario('inbound-gateway'))
    const event = graph.events.find(candidate => candidate.id === 'smtp-1-greeting')
    if (!event) throw new Error('Missing SMTP greeting fixture')
    const markup = renderToStaticMarkup(createElement(FlowActivity,{
      event,total:graph.events.length,progress:1,status:'paused',started:false,completed:true,
    }))
    expect(markup).toContain('RESPONSE')
    expect(markup).toContain('Event complete')
    expect(markup).toContain(event.source.step.name)
    expect(markup).toContain(event.destination.step.name)
    expect(markup).toContain(event.command)
    expect(markup).toContain('aria-valuenow="100"')
    expect(markup).toContain('aria-label="OSI layer: Application (Layer 7)"')
  })

  it('distinguishes paused requests from local processing without inventing a network exchange', () => {
    const graph = createScenarioGraph(getScenario('authentication'))
    const request = graph.events[0]
    const paused = renderToStaticMarkup(createElement(FlowActivity,{
      event:request,total:graph.events.length,progress:.42,status:'paused',started:true,completed:false,
    }))
    expect(paused).toContain('REQUEST')
    expect(paused).toContain('Paused')
    expect(paused).toContain('aria-valuenow="42"')
    const event = graph.events.find(candidate => candidate.id === 'auth-spf')
    if (!event) throw new Error('Missing processing fixture')
    const local = renderToStaticMarkup(createElement(FlowActivity,{
      event,total:graph.events.length,progress:.5,status:'playing',started:true,completed:false,
    }))
    expect(local).toContain('LOCAL PROCESSING')
    expect(local).not.toContain('>TO<')
    expect(local).toContain(event.command)
    expect(local).toContain('Local application processing; no network exchange occurs.')
  })

  it('updates the visible OSI layer for the active exchange instead of the device service', () => {
    for (const [protocol,label] of [
      ['TCP','Transport (Layer 4)'],['DNS','Application (Layer 7)'],
      ['TLS','Presentation (approx.) (Layer 6)'],['HTTPS','Application (Layer 7)'],
    ]) {
      const graph = createScenarioGraph(getScenario(protocol === 'HTTPS' ? 'freebusy-internal' : 'inbound-gateway'))
      const event = graph.events.find(candidate => candidate.protocol === protocol)
      if (!event) throw new Error(`Missing ${protocol} exchange fixture`)
      const markup = renderToStaticMarkup(createElement(FlowActivity,{
        event,total:graph.events.length,progress:0,status:'ready',started:false,completed:false,
      }))
      expect(markup).toContain(`aria-label="OSI layer: ${label}"`)
    }
  })
})

describe('directional packet movement', () => {
  it('keeps the packet on the same hop as its highlight and clamps endpoint progress', () => {
    expect(getHopProgress(.5,3)).toEqual({ index:1,progress:.5 })
    expect(getHopProgress(1,3)).toEqual({ index:2,progress:1 })
    expect(getHopProgress(-1,3)).toEqual({ index:0,progress:0 })
    expect(getHopProgress(2,3)).toEqual({ index:2,progress:1 })
    expect(getHopProgress(.5,0)).toEqual({ index:-1,progress:0 })
  })

  it('reverses response paths and reports a disconnected visual route instead of dropping segments', () => {
    const graph = createScenarioGraph(getScenario('inbound-onprem'))
    const connections = routeTopology(graph,createTopologyLayout(graph))
    const connection = connections[0]
    expect(routeEventPath([connection.targetId,connection.sourceId],connections)).toBe(connection.reversePath)
    expect(routeEventPath([connection.sourceId,connection.targetId],connections)).toBe(connection.path)
    expect(routeEventPath([connection.sourceId],connections)).toBe('')
    expect(() => routeEventPath([connection.sourceId,'missing-node'],connections)).toThrow('Missing visual connection')
  })

  it('docks outside equipment and keeps routing and packet clearance around every scenario label', () => {
    for (const scenario of scenarios) {
      const graph = createScenarioGraph(scenario)
      const nodes = createTopologyLayout(graph)
      const connections = routeTopology(graph,nodes)
      const camera = fitCamera(nodes,2)
      for (const connection of connections) {
        const source = nodes.find(node => node.id === connection.sourceId)!
        const target = nodes.find(node => node.id === connection.targetId)!
        for (const [point,node] of [[connection.start,source],[connection.end,target]] as const) {
          const art = nodeArtBounds(node)
          expect(point.x < art.left || point.x > art.right).toBe(true)
          expect(point.y).toBeGreaterThan(art.top)
          expect(point.y).toBeLessThan(art.bottom)
        }
        for (const point of connection.points) {
          expect(point.x).toBeGreaterThanOrEqual(camera.x)
          expect(point.x).toBeLessThanOrEqual(camera.x + camera.width)
          expect(point.y).toBeGreaterThanOrEqual(camera.y)
          expect(point.y).toBeLessThanOrEqual(camera.y + camera.height)
        }
        for (let index = 1; index < connection.points.length; index += 1) {
          const from = connection.points[index - 1]
          const to = connection.points[index]
          for (const node of nodes) for (const rect of nodeObstacles(node)) {
            const overlaps = from.y === to.y
              ? from.y > rect.top - 14 && from.y < rect.bottom + 14
                && Math.max(from.x,to.x) > rect.left - 14 && Math.min(from.x,to.x) < rect.right + 14
              : from.x > rect.left - 14 && from.x < rect.right + 14
                && Math.max(from.y,to.y) > rect.top - 14 && Math.min(from.y,to.y) < rect.bottom + 14
            expect(overlaps,`${scenario.id}: ${connection.id} crosses ${node.step.name}`).toBe(false)
          }
        }
      }
      const multiHop = graph.events.find(event => event.pathNodeIds.length > 2)
      if (multiHop) {
        const path = routeEventPath(multiHop.pathNodeIds,connections)
        expect(path.match(/M /g)).toHaveLength(multiHop.pathNodeIds.length - 1)
      }
    }
  })

  it('renders endpoint dots instead of arrowheads in network and sequence views', () => {
    const graph = createScenarioGraph(getScenario('inbound-gateway'))
    const props = {
      graph,activeIndex:0,eventStarted:true,discoveredNodeIds:graph.nodes.map(node => node.id),
      completedEventIndexes:[],nodeVisibility:new Map(),onSelectNode:()=>{},onSelectEvent:()=>{},
    }
    const network = renderToStaticMarkup(createElement(NetworkCanvas,{
      ...props,playing:false,progress:.5,visibleEdgeIds:graph.edges.map(edge => edge.id),
      completedNodeIds:[],edgeVisibility:new Map(),
    }))
    const sequence = renderToStaticMarkup(createElement(SequenceDiagram,props))
    for (const markup of [network,sequence]) {
      const markers = markup.match(/<marker\b[\s\S]*?<\/marker>/g) ?? []
      expect(markers.length).toBeGreaterThan(0)
      expect(markers.every(marker => marker.includes('<circle') && !marker.includes('<path'))).toBe(true)
      expect(markup).not.toContain('arrow-')
    }
  })
})

describe('shaded device illustrations', () => {
  it('keeps material references local to each device when repeated in one document', () => {
    const markup = renderToStaticMarkup(createElement('div',null,
      createElement(DeviceIllustration,{ kind:'mailServer' }),
      createElement(DeviceIllustration,{ kind:'mailServer' }),
      createElement(DeviceIllustration,{ kind:'computer' }),
    ))
    const devices = markup.match(/<svg[\s\S]*?<\/svg>/g) ?? []
    const allIds = [...markup.matchAll(/\bid="([^"]+)"/g)].map(match => match[1])

    expect(devices).toHaveLength(3)
    expect(new Set(allIds).size).toBe(allIds.length)
    for (const device of devices) {
      const ids = new Set([...device.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]))
      const references = [...device.matchAll(/url\(#([^)]+)\)/g)].map(match => match[1])
      expect(references.length).toBeGreaterThan(0)
      expect(references.every(reference => ids.has(reference))).toBe(true)
    }
  })
})

describe('scenario-specific isometric topology', () => {
  it('keeps an active exchange larger while preserving transit nodes and off-axis route clearance', () => {
    const graph = createScenarioGraph(getScenario('inbound-gateway'))
    const nodes = createTopologyLayout(graph)
    const event = graph.events[graph.events.length - 1]
    const focused = selectCameraNodes(nodes,event.pathNodeIds)
    const overview = fitCamera(nodes,2)
    const showcase = fitCamera(focused,2)
    expect(overview.width / showcase.width).toBeGreaterThan(1.5)
    expect(focused.map(node => node.id).sort()).toEqual([...event.pathNodeIds].sort())
    const transit = createScenarioGraph(getScenario('inbound-onprem'))
    const transitEvent = transit.events.find(candidate => candidate.pathNodeIds.length > 3)!
    const transitFocus = selectCameraNodes(createTopologyLayout(transit),transitEvent.pathNodeIds)
    expect(transitFocus).toHaveLength(transitEvent.pathNodeIds.length)
    const detour = { x:focused[0].x - 400,y:focused[0].y - 700 }
    const camera = fitCamera(focused,2,[detour])
    expect(detour.x - camera.x).toBeGreaterThanOrEqual(24 - 1e-6)
    expect(detour.y - camera.y).toBeGreaterThanOrEqual(24 - 1e-6)
  })

  it('never reveals undiscovered equipment just to frame a pending exchange', () => {
    const graph = createScenarioGraph(getScenario('inbound-gateway'))
    const visible = createTopologyLayout(graph).filter(node => node.id === graph.initialNodeId)
    const event = graph.events[graph.events.length - 1]
    expect(selectCameraNodes(visible,event.pathNodeIds)).toEqual(visible)
  })

  it('reveals only the current journey infrastructure and removes it when reset', () => {
    const graph = createScenarioGraph(getScenario('inbound-gateway'))
    const initialId = graph.routeNodeIds[0]
    const render = (discoveredNodeIds:string[],visibleEdgeIds:string[],eventStarted=false) => renderToStaticMarkup(createElement(NetworkCanvas,{
      graph,activeIndex:0,playing:false,progress:0,eventStarted,
      discoveredNodeIds,visibleEdgeIds,completedNodeIds:[],completedEventIndexes:[],
      nodeVisibility:new Map(),edgeVisibility:new Map(),onSelectNode:()=>{},onSelectEvent:()=>{},
    }))
    const initial = render([initialId],[])
    expect(initial.match(/data-topology-item="device"/g)).toHaveLength(1)
    expect(initial).not.toContain('data-topology-item="connection"')
    expect(initial).not.toContain('class="mail-packet"')
    const first = graph.events[0]
    const knownIds = [...new Set([initialId,...first.pathNodeIds])]
    const started = render(knownIds,first.edgeIds,true)
    expect(started.match(/data-topology-item="device"/g)).toHaveLength(knownIds.length)
    expect(started.match(/data-topology-item="connection"/g)).toHaveLength(first.edgeIds.length)
    expect(started).not.toContain('Public DNS resolver')
    expect(render([initialId],[]).match(/data-topology-item="device"/g)).toHaveLength(1)
  })

  it('projects coordinates onto the expected isometric axes', () => {
    expect(projectIsometric({ x:1,y:1 })).toEqual({ x:700,y:60 })
  })

  it('creates nodes and routed connections from the selected scenario graph', () => {
    const graph = createScenarioGraph(getScenario('inbound-gateway'))
    const nodes = createTopologyLayout(graph)
    const connections = routeTopology(graph,nodes)

    expect(nodes.map(node => node.id).sort()).toEqual(graph.nodes.map(node => node.id).sort())
    expect(connections.map(connection => connection.id).sort()).toEqual(graph.edges.map(edge => edge.id).sort())
    expect(connections.every(connection => connection.reversePath.length > 0)).toBe(true)
    expect(pointOnConnection(connections[0],0)).toEqual(connections[0].start)
    expect(pointOnConnection(connections[0],1)).toEqual(connections[0].end)
  })

  it('changes the infrastructure graph when the selected mail-flow route changes', () => {
    const direct = createScenarioGraph(getScenario('inbound-exo'))
    const gateway = createScenarioGraph(getScenario('inbound-gateway'))
    const hybrid = createScenarioGraph(getScenario('hybrid-exo-onprem'))

    expect(direct.nodes.some(node => node.step.kind === 'gateway')).toBe(false)
    expect(gateway.nodes.some(node => node.step.kind === 'gateway')).toBe(true)
    expect(hybrid.nodes.some(node => node.step.kind === 'exchangeServer')).toBe(true)
    expect(direct.edges.map(edge => edge.id)).not.toEqual(gateway.edges.map(edge => edge.id))
    expect(gateway.routeNodeIds).not.toEqual(hybrid.routeNodeIds)
  })

  it('lays out every scenario without overlapping device art or technical labels', () => {
    for (const scenario of scenarios) {
      const nodes = createTopologyLayout(createScenarioGraph(scenario))
      for (let first = 0; first < nodes.length; first += 1) {
        for (let second = first + 1; second < nodes.length; second += 1) {
          const a = nodes[first]
          const b = nodes[second]
          const separate = a.x + 120 <= b.x - 120
            || b.x + 120 <= a.x - 120
            || a.y + 90 <= b.y - 170
            || b.y + 90 <= a.y - 170
          expect(separate,`${scenario.name}: ${a.step.name} overlaps ${b.step.name}`).toBe(true)
        }
      }
    }
  })

  it('fits the entire topology and leaves space above devices for view controls', () => {
    const nodes = createTopologyLayout(createScenarioGraph(getScenario('inbound-gateway')))
    const camera = fitCamera(nodes,2.5)
    const topOfDevices = Math.min(...nodes.map(node => node.y - 168))

    expect(topOfDevices - camera.y).toBeGreaterThan(50)
    expect(camera.width).toBeGreaterThan(0)
  })
})

describe('directed mail-flow simulation events', () => {
  it('renders each recursive DNS query and response as its own directed event', () => {
    const graph = createScenarioGraph(getScenario('inbound-gateway'))
    const events = createDnsSimulation(graph)
    const directions = events.map(event =>
      `${event.source.step.kind}->${event.destination.step.kind}:${event.direction}`)

    expect(directions).toEqual([
      'mailServer->dns:request',
      'dns->rootDns:request',
      'rootDns->dns:response',
      'dns->tldDns:request',
      'tldDns->dns:response',
      'dns->authoritativeDns:request',
      'authoritativeDns->dns:response',
      'dns->mailServer:response',
      'mailServer->dns:request',
      'dns->mailServer:response',
      'mailServer->dns:request',
      'dns->mailServer:response',
    ])
    expect(events[1].command).toBe('Q: MX example.com')
    expect(events[2].command).toContain('Referral')
    expect(events[4].command).toContain(
      graph.nodes.find(node => node.step.kind === 'authoritativeDns')?.step.hostname,
    )
    expect(events[6].command).toContain('MX 10 gateway.example')
    expect(events[8].command).toBe('Q: A gateway.example')
    expect(events[9].command).toContain('192.0.2.45')
    expect(events[10].command).toBe('Q: AAAA gateway.example')
    expect(events.every(event => event.edgeIds.length > 0)).toBe(true)
  })

  it('omits delegation servers and emits only the resolver cache exchange for a cache hit', () => {
    const graph = createScenarioGraph(getScenario('inbound-gateway-cached'))
    const events = createDnsSimulation(graph)

    expect(graph.nodes.map(node => node.step.kind)).not.toContain('rootDns')
    expect(graph.nodes.map(node => node.step.kind)).not.toContain('tldDns')
    expect(graph.nodes.map(node => node.step.kind)).not.toContain('authoritativeDns')
    expect(events).toHaveLength(6)
    expect(events[0]).toMatchObject({ direction:'request',source:{ step:{ kind:'mailServer' } },destination:{ step:{ kind:'dns' } } })
    expect(events[1]).toMatchObject({ direction:'response',source:{ step:{ kind:'dns' } },destination:{ step:{ kind:'mailServer' } } })
    expect(events.filter(event => event.direction === 'request').map(event => event.command)).toEqual([
      'Q: MX example.com','Q: A gateway.example','Q: AAAA gateway.example',
    ])
  })

  it('starts inbound scenarios with only an external sender before any event runs', () => {
    const graph = createScenarioGraph(getScenario('inbound-exo'))

    expect(graph.nodes.find(node => node.id === graph.initialNodeId)?.step.kind).toBe('computer')
    expect(graph.events[0]).toMatchObject({
      type:'tcp-handshake',source:{ step:{ kind:'computer' } },destination:{ step:{ kind:'mailServer' } },
    })
    expect(graph.events[0].revealsNodeIds).toEqual([])
    expect(graph.events.find(event => event.id === 'dns-mx-answer')?.revealsNodeIds).toContain(graph.dnsTargetId)
  })

  it('places DNS resolution immediately before the SMTP hop that needs its MX result', () => {
    const graph = createScenarioGraph(getScenario('outbound-exo'))
    const firstTransportHop = graph.events.findIndex(event => event.id === 'smtp-1-ehlo')
    const dnsLookup = graph.events.findIndex(event => event.id === 'dns-mx-query')
    const resolvedTransportHop = graph.events.findIndex(event => event.id === 'smtp-2-ehlo')

    expect(firstTransportHop).toBeGreaterThanOrEqual(0)
    expect(firstTransportHop).toBeLessThan(dnsLookup)
    expect(dnsLookup).toBeLessThan(resolvedTransportHop)
  })

  it('generates discrete TCP, SMTP, TLS and server-response events for each SMTP hop', () => {
    const graph = createScenarioGraph(getScenario('inbound-gateway'))
    const events = graph.events
    const session = events.filter(event => event.id.startsWith('smtp-1-'))
    const commands = session.filter(event => event.type === 'smtp-command').map(event => event.command)

    expect(session.filter(event => event.type === 'tcp-handshake')).toHaveLength(3)
    expect(session.some(event => event.type === 'tls-handshake' && event.direction === 'request')).toBe(true)
    expect(commands).toEqual([
      'EHLO mx.sender.example.net',
      'STARTTLS',
      'EHLO mx.sender.example.net',
      'MAIL FROM:<sender@example.net>',
      'RCPT TO:<recipient@example.com>',
      'DATA',
      'QUIT',
    ])
    expect(session.some(event => event.command.startsWith('250 2.0.0 Message accepted'))).toBe(true)
    expect(session.filter(event => event.direction === 'response').length).toBeGreaterThan(0)
    expect(session[1].timestampMs).toBe(session[0].timestampMs + session[0].durationMs)
    const finished = session.findIndex(event => event.id.endsWith('tls-client-finished'))
    expect(session[finished + 1].command).toBe('EHLO mx.sender.example.net')
    expect(session[finished + 2].command).not.toContain('STARTTLS')
  })

  it('maps all panel events to their originating journey step and marks failed endpoints', () => {
    const scenario = getScenario('inbound-gateway')
    const failingSteps = scenario.steps.map((step,index) =>
      index === 1 ? { ...step,status:'failure' as const } : step)
    const graph = createScenarioGraph({ ...scenario,steps:failingSteps })
    const failedDnsEvent = graph.events.find(event =>
      event.protocol === 'DNS' && event.destination.step.kind === 'dns')

    expect(graph.events.length).toBeGreaterThan(scenario.steps.length)
    expect(graph.events.every(event => event.flowStepIndex >= 0 && event.flowStepIndex < scenario.steps.length)).toBe(true)
    expect(failedDnsEvent?.status).toBe('failure')
  })

  it('propagates a failed intermediate network device to packets routed through it', () => {
    const scenario = getScenario('inbound-onprem')
    const failingSteps = scenario.steps.map(step =>
      step.kind === 'firewall' ? { ...step,status:'failure' as const } : step)
    const events = createSmtpSimulation(createScenarioGraph({ ...scenario,steps:failingSteps }))
    const routedThroughFirewall = events.find(event => event.pathNodeIds.some(id =>
      id === failingSteps.find(step => step.kind === 'firewall')?.id))

    expect(routedThroughFirewall?.status).toBe('failure')
    expect(routedThroughFirewall?.failedNodeIds).toEqual([
      failingSteps.find(step => step.kind === 'firewall')?.id,
    ])
  })

  it('resolves each inbound recipient MX from the sending MTA before opening its relay session', () => {
    for (const scenario of scenarios.filter(item => item.category === 'Inbound' || item.category === 'Security')) {
      const graph = createScenarioGraph(scenario)
      const query = graph.events.find(event => event.id === 'dns-mx-query')
      const relay = graph.events.find(event => event.id === 'smtp-1-tcp-syn')
      expect(query?.source.step.kind,scenario.id).toBe('mailServer')
      expect(query?.command).toBe(`Q: MX ${scenario.recipientAddress.split('@')[1]}`)
      expect(graph.dnsTargetId).toBe(relay?.destinationId)
      expect(query?.index).toBeLessThan(relay?.index ?? -1)
      const addresses = graph.events.filter(event => /^dns-(a|aaaa)-answer$/.test(event.id))
      expect(addresses).toHaveLength(2)
      expect(addresses.every(event => event.index < (relay?.index ?? -1))).toBe(true)
    }
  })

  it('authenticates inbound client submission over TLS without using port 587 for MTA relay', () => {
    const events = createScenarioGraph(getScenario('inbound-exo')).events
    const finished = events.findIndex(event => event.id === 'submission-tls-client-finished')
    const auth = events.findIndex(event => event.id === 'submission-auth')
    const accepted = events.findIndex(event => event.id === 'submission-message-accepted')
    const lookup = events.findIndex(event => event.id === 'dns-mx-query')
    expect(events[0].command).toContain('port 587')
    expect(auth).toBeGreaterThan(finished)
    expect(accepted).toBeGreaterThan(auth)
    expect(lookup).toBeGreaterThan(accepted)
    expect(events.find(event => event.id === 'smtp-1-tcp-syn')?.command).toContain('port 25')
  })

  it('delivers locally before forwarding over a transport-only path to the configured destination', () => {
    const graph = createScenarioGraph(getScenario('forwarding'))
    const relay = graph.events.find(event => event.id === 'smtp-1-tcp-syn')
    expect(relay?.pathNodeIds.map(id => graph.nodes.find(node => node.id === id)?.role))
      .toEqual(['transport','transport'])
    expect(graph.events.find(event => event.id.startsWith('mailbox-delivery'))?.index)
      .toBeLessThan(relay?.index ?? -1)
    expect(graph.events.find(event => event.id === 'mailbox-forwarding')?.command)
      .toContain('forwarded@example.net')
    expect(graph.dnsDomain).toBe('example.net')
    expect(graph.events.find(event => event.id === 'smtp-1-rcpt-to')?.command)
      .toBe('RCPT TO:<forwarded@example.net>')
  })

  it('initiates recipient synchronization at the client and returns data from the mail service', () => {
    for (const scenario of scenarios) {
      const events = createScenarioGraph(scenario).events
      const requests = events.filter(event => event.id.startsWith('recipient-access') && event.direction === 'request')
      for (const request of requests) {
        expect(request.source.role).toBe('recipient')
        expect(request.destination.role).not.toBe('recipient')
        expect(events[request.index + 1]).toMatchObject({
          sourceId:request.destinationId,destinationId:request.sourceId,direction:'response',
        })
      }
    }
  })

  it('expands a distribution group and resolves a distinct shared mailbox before delivery', () => {
    const group = createScenarioGraph(getScenario('distribution-group'))
    const expansion = group.events.find(event => event.id === 'group-expansion')
    const delivery = group.events.find(event => event.id.startsWith('mailbox-delivery'))
    expect(expansion?.command).toContain('team@example.com -> member@example.com')
    expect(expansion?.index).toBeLessThan(delivery?.index ?? -1)
    expect(delivery?.destination.step.hostname).toBe('member@example.com')
    const shared = createScenarioGraph(getScenario('shared-mailbox'))
    expect(shared.events.some(event => event.id === 'shared-mailbox-resolution')).toBe(true)
    expect(shared.events.find(event => event.id.startsWith('mailbox-delivery'))?.destination.step.hostname)
      .toBe('shared@example.com')
  })

  it('evaluates SPF, DKIM and DMARC explicitly at EOP before recipient delivery', () => {
    const graph = createScenarioGraph(getScenario('authentication'))
    const checks = graph.events.filter(event => event.id.startsWith('auth-'))
    expect(checks.map(event => event.id)).toEqual(['auth-spf','auth-dkim','auth-dmarc'])
    expect(checks.every(event => event.type === 'processing' && event.source.step.kind === 'eop'
      && event.sourceId === event.destinationId)).toBe(true)
    expect(checks[0].index).toBeGreaterThan(graph.events.findIndex(event => event.id === 'smtp-1-message-data'))
    expect(checks[2].index).toBeLessThan(graph.events.findIndex(event => event.id === 'smtp-1-message-accepted'))
    expect(checks[2].index).toBeLessThan(graph.events.findIndex(event => event.id.startsWith('mailbox-delivery')))
    expect(checks[2].command).toContain('aligned SPF or DKIM')
  })

  it('allows aligned DKIM to satisfy DMARC when SPF fails, but blocks an unaligned sender', () => {
    const scenario = getScenario('authentication')
    if (!scenario.authentication) throw new Error('Authentication fixture is missing its policy')
    const spfFailure = {
      ...scenario,
      authentication:{ ...scenario.authentication,spfAuthorizedIps:[] },
    }
    const accepted = createScenarioGraph(spfFailure)
    expect(accepted.events.find(event => event.id === 'auth-spf')?.command).toContain('SPF: fail')
    expect(accepted.events.find(event => event.id === 'auth-dmarc')?.status).toBe('success')
    expect(accepted.events.some(event => event.id.startsWith('mailbox-delivery'))).toBe(true)
    const rejected = createScenarioGraph({
      ...spfFailure,
      authentication:{ ...spfFailure.authentication,fromAddress:'spoofed@example.org' },
    })
    expect(rejected.events.at(-1)).toMatchObject({ id:'smtp-1-policy-reject',status:'failure' })
    expect(rejected.events.at(-1)?.command).toContain('reject')
    expect(rejected.events.at(-1)?.command).toMatch(/^550 /)
    expect(rejected.events.some(event => event.id === 'smtp-1-message-accepted')).toBe(false)
    expect(rejected.events.some(event => event.id.startsWith('mailbox-delivery'))).toBe(false)
  })

  it.each(['none','quarantine'] as const)('honors DMARC p=%s without inventing an SMTP rejection', policy => {
    const scenario = getScenario('authentication')
    if (!scenario.authentication) throw new Error('Authentication fixture is missing its policy')
    const graph = createScenarioGraph({
      ...scenario,
      authentication:{ ...scenario.authentication,spfAuthorizedIps:[],dkimValid:false,dmarcPolicy:policy },
    })
    expect(graph.events.some(event => event.id === 'smtp-1-message-accepted')).toBe(true)
    expect(graph.events.some(event => event.id === 'smtp-1-policy-reject')).toBe(false)
    expect(graph.events.some(event => event.id.startsWith('mailbox-delivery'))).toBe(policy === 'none')
    if (policy === 'quarantine') {
      expect(graph.events.at(-1)).toMatchObject({ id:'smtp-1-quarantined',status:'failure' })
    }
  })

  it.each(['dns','gateway','firewall'] as const)('stops at a failed %s without successful downstream delivery', kind => {
    const scenario = getScenario(kind === 'firewall' ? 'inbound-onprem' : 'inbound-gateway')
    const failed = scenario.steps.find(step => step.kind === kind)
    if (!failed) throw new Error(`Failure fixture is missing ${kind}`)
    const graph = createScenarioGraph({
      ...scenario,steps:scenario.steps.map(step => step.id === failed.id ? { ...step,status:'failure' } : step),
    })
    expect(graph.events.at(-1)).toMatchObject({ status:'failure',failedNodeIds:[failed.id] })
    expect(graph.events.at(-1)?.info).toContain('delivery stopped')
    expect(graph.events.some(event => event.id.startsWith('mailbox-delivery'))).toBe(false)
    expect(graph.events.some(event => event.id === 'smtp-1-message-accepted')).toBe(false)
  })

  it('keeps every event route connected and prevents SMTP transit through mailbox resources', () => {
    for (const scenario of scenarios) {
      const graph = createScenarioGraph(scenario)
      for (const event of graph.events) {
        expect(event.edgeIds,`${scenario.id}: ${event.id}`).toHaveLength(event.pathNodeIds.length - 1)
        if (event.protocol === 'SMTP' || event.protocol === 'TCP' || event.protocol === 'TLS') {
          expect(event.pathNodeIds.slice(1,-1).every(id =>
            graph.nodes.find(node => node.id === id)?.role === 'network')).toBe(true)
        }
      }
    }
  })
})
