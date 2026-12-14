import { describe, expect, it } from 'vitest'
import { getScenario, scenarios } from '../workspaceData'
import { createScenarioGraph } from './scenario-graph'
import { routeEventPath, routeTopology } from './connection-router'
import { createTopologyLayout } from './isometric-projection'

describe('Free/Busy availability architecture', () => {
  it('covers all requested deployments without creating SMTP delivery events or MX lookups', () => {
    const availability = scenarios.filter(scenario => scenario.freeBusy)
    expect(availability.map(scenario => scenario.freeBusy?.mode).sort()).toEqual([
      'cross-organization','hybrid-to-online','hybrid-to-onprem','internal',
    ])
    for (const scenario of availability) {
      const graph = createScenarioGraph(scenario)
      const connections = routeTopology(graph,createTopologyLayout(graph))
      expect(graph.mailRouteIds).toEqual([])
      expect(graph.dnsMode).toBe('none')
      expect(graph.edges.some(edge => edge.protocol === 'SMTP')).toBe(false)
      expect(graph.events.every(event => ['HTTPS','Internal'].includes(event.protocol))).toBe(true)
      expect(graph.events[0].sourceId).toBe(graph.initialNodeId)
      expect(graph.events.at(-1)).toMatchObject({
        id:'availability-client-response',destinationId:graph.initialNodeId,direction:'response',
      })
      let elapsed = 0
      graph.events.forEach((event,index) => {
        expect(event.index).toBe(index)
        expect(event.timestampMs).toBe(elapsed)
        elapsed += event.durationMs
        if (event.sourceId !== event.destinationId) {
          expect(routeEventPath(event.pathNodeIds,connections)).not.toBe('')
          expect(event.edgeIds).toHaveLength(event.pathNodeIds.length - 1)
        }
      })
    }
  })

  it('keeps same-tenant availability local to Exchange and honors calendar permissions without an external relationship', () => {
    const scenario = getScenario('freebusy-internal')
    const graph = createScenarioGraph({ ...scenario,freeBusy:{ ...scenario.freeBusy!,sharingEnabled:false } })
    expect(graph.nodes.some(node => node.step.availabilityRole === 'target' || node.step.availabilityRole === 'identity')).toBe(false)
    expect(graph.events.some(event => event.id === 'availability-discovery-request')).toBe(false)
    expect(graph.events.at(-1)?.id).toBe('availability-client-response')
  })

  it('uses the dedicated app and Graph only in the supported on-premises-to-cloud example', () => {
    const graph = createScenarioGraph(getScenario('freebusy-onprem-online'))
    const token = graph.events.find(event => event.id === 'availability-token-request')!
    const query = graph.events.find(event => event.id === 'availability-graph-request')!
    expect(token.source.step.availabilityRole).toBe('source')
    expect(token.destination.step.hostname).toBe('login.microsoftonline.com')
    expect(token.pathNodeIds.map(id => graph.nodes.find(node => node.id === id)?.step.availabilityRole)).toEqual(['source','perimeter','identity'])
    expect(query.destination.step.hostname).toBe('graph.microsoft.com')
    expect(token.index).toBeLessThan(query.index)
    expect(graph.scenario.freeBusy?.prerequisites.join(' ')).toContain('May 2026')
    expect(graph.nodes.find(node => node.step.availabilityRole === 'source')?.owner).toBe('customer')
    expect(graph.nodes.find(node => node.step.availabilityRole === 'target')?.owner).toBe('microsoft')
  })

  it('discovers and queries on-premises availability through HTTPS, without reversing the dedicated app flow', () => {
    const graph = createScenarioGraph(getScenario('freebusy-online-onprem'))
    const discovery = graph.events.find(event => event.id === 'availability-discovery-request')!
    const query = graph.events.find(event => event.id === 'availability-remote-request')!
    expect(discovery.command).toContain('/autodiscover/autodiscover.svc')
    expect(query.command).toContain('https://mail.example.com/EWS/Exchange.asmx')
    expect(query.pathNodeIds.map(id => graph.nodes.find(node => node.id === id)?.step.availabilityRole)).toEqual(['source','perimeter','target'])
    expect(graph.events.some(event => event.id === 'availability-token-request' || event.id === 'availability-graph-request')).toBe(false)
    expect(graph.nodes.find(node => node.step.availabilityRole === 'calendar')?.owner).toBe('customer')
  })

  it('enforces remote sharing and returns busy slots without exposing appointment details', () => {
    const graph = createScenarioGraph(getScenario('freebusy-cross-organization'))
    const response = graph.events.find(event => event.id === 'availability-remote-response')!
    expect(response.source.step.zone).toBe('Microsoft Cloud - Tenant B')
    expect(response.destination.step.zone).toBe('Microsoft Cloud - Tenant A')
    expect(response.command).toContain('"availabilityView": "0022"')
    expect(response.command).not.toMatch(/"subject"|"location"|"body"/)
    expect(graph.events.findIndex(event => event.id === 'availability-authorization'))
      .toBeLessThan(graph.events.findIndex(event => event.id === 'availability-calendar-request'))
  })

  it.each(['sharing-disabled','no-access','calendar-hidden','network-failure'])('stops %s before calendar data or a successful result is returned', reason => {
    const original = getScenario('freebusy-onprem-online')
    const scenario = {
      ...original,
      steps:original.steps.map(step => reason === 'network-failure' && step.availabilityRole === 'perimeter'
        ? { ...step,status:'failure' as const } : step),
      freeBusy:{
        ...original.freeBusy!,
        sharingEnabled:reason !== 'sharing-disabled',
        calendarVisible:reason !== 'calendar-hidden',
        accessLevel:reason === 'no-access' ? 'None' as const : 'AvailabilityOnly' as const,
      },
    }
    const graph = createScenarioGraph(scenario)
    expect(graph.events.at(-1)?.status).toBe('failure')
    expect(graph.events.some(event => event.id === 'availability-calendar-request' || event.id === 'availability-client-response')).toBe(false)
    expect(graph.events.at(-1)?.info).toContain('lookup stopped')
    expect(graph.events.map(event => event.command).join('\n')).not.toContain('"availabilityView"')
  })
})
