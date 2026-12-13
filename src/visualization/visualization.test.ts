import { describe, expect, it } from 'vitest'
import { getScenario, scenarios } from '../workspaceData'
import { pointOnConnection, routeTopology } from './connection-router'
import { fitCamera } from './camera-controller'
import { createTopologyLayout, projectIsometric } from './isometric-projection'
import { createScenarioGraph } from './scenario-graph'
import { createDnsSimulation } from './dns-simulation'
import { createSmtpSimulation } from './smtp-simulation'

describe('scenario-specific isometric topology', () => {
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
          const separate = a.x + 80 <= b.x - 80
            || b.x + 80 <= a.x - 80
            || a.y + 76 <= b.y - 112
            || b.y + 76 <= a.y - 112
          expect(separate,`${scenario.name}: ${a.step.name} overlaps ${b.step.name}`).toBe(true)
        }
      }
    }
  })

  it('fits the entire topology and leaves space above devices for view controls', () => {
    const nodes = createTopologyLayout(createScenarioGraph(getScenario('inbound-gateway')))
    const camera = fitCamera(nodes,2.5)
    const topOfDevices = Math.min(...nodes.map(node => node.y - 112))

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
      'computer->dns:request',
      'dns->rootDns:request',
      'rootDns->dns:response',
      'dns->tldDns:request',
      'tldDns->dns:response',
      'dns->authoritativeDns:request',
      'authoritativeDns->dns:response',
      'dns->computer:response',
    ])
    expect(events[1].command).toBe('Q: MX example.com')
    expect(events[2].command).toContain('Referral')
    expect(events[6].command).toContain('MX 10 mx.sender.example.net')
    expect(events.every(event => event.edgeIds.length > 0)).toBe(true)
  })

  it('omits delegation servers and emits only the resolver cache exchange for a cache hit', () => {
    const graph = createScenarioGraph(getScenario('inbound-gateway-cached'))
    const events = createDnsSimulation(graph)

    expect(graph.nodes.map(node => node.step.kind)).not.toContain('rootDns')
    expect(graph.nodes.map(node => node.step.kind)).not.toContain('tldDns')
    expect(graph.nodes.map(node => node.step.kind)).not.toContain('authoritativeDns')
    expect(events).toHaveLength(2)
    expect(events[0]).toMatchObject({ direction:'request',source:{ step:{ kind:'computer' } },destination:{ step:{ kind:'dns' } } })
    expect(events[1]).toMatchObject({ direction:'response',source:{ step:{ kind:'dns' } },destination:{ step:{ kind:'computer' } } })
  })

  it('starts inbound scenarios with only an external sender before any event runs', () => {
    const graph = createScenarioGraph(getScenario('inbound-exo'))

    expect(graph.nodes.find(node => node.id === graph.initialNodeId)?.step.kind).toBe('computer')
    expect(graph.events[0]).toMatchObject({
      type:'dns-query',source:{ step:{ kind:'computer' } },destination:{ step:{ kind:'dns' } },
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
      'MAIL FROM:<sender@example.test>',
      'RCPT TO:<recipient@example.test>',
      'DATA',
      'QUIT',
    ])
    expect(session.some(event => event.command.startsWith('250 2.0.0 Message accepted'))).toBe(true)
    expect(session.filter(event => event.direction === 'response').length).toBeGreaterThan(0)
    expect(session[1].timestampMs).toBe(session[0].timestampMs + session[0].durationMs)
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
  })
})
