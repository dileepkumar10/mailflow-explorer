import { createDirectedEvent, stopAtFailure, type SimulationEvent } from './simulation-types'
import type { ScenarioGraphDefinition } from './scenario-graph'

function dnsEvent(
  graph:ScenarioGraphDefinition,
  id:string,
  sourceId:string,
  destinationId:string,
  type:'dns-query' | 'dns-referral' | 'dns-answer',
  direction:'request' | 'response',
  info:string,
  command:string,
  size:string,
  revealsNodeIds?:string[],
):SimulationEvent {
  const resolver = graph.nodes.find(node => node.id === graph.dnsNodeIds[0])
  return createDirectedEvent(graph,{
    id,sourceId,destinationId,
    protocol:'DNS',direction,type,info,command,size,durationMs:900,revealsNodeIds,
    flowStepIndex:resolver?.flowStepIndex,
  })
}

export function createDnsSimulation(graph:ScenarioGraphDefinition):SimulationEvent[] {
  if (graph.dnsMode === 'none') return []
  if (!graph.dnsRequesterId || !graph.dnsTargetId) {
    throw new Error(`DNS graph ${graph.scenarioId} has no configured sender or next mail hop`)
  }

  const [resolverId,rootId,tldId,authoritativeId] = graph.dnsNodeIds
  const dnsTarget = graph.nodes.find(node => node.id === graph.dnsTargetId)
  if (!dnsTarget) throw new Error(`DNS graph ${graph.scenarioId} references a missing MX target`)
  const topLevelDomain = graph.dnsDomain.split('.').slice(-1)[0] ?? 'test'
  const query = `Q: MX ${graph.dnsDomain}`
  const mxAnswer = `Answer: MX 10 ${dnsTarget.step.hostname} (illustrative)`
  const events:SimulationEvent[] = [
    dnsEvent(graph,'dns-mx-query',graph.dnsRequesterId,resolverId,'dns-query','request',
      `DNS query · MX ${graph.dnsDomain}`,query,'75 B'),
  ]

  if (graph.dnsMode === 'cached') {
    events.push(dnsEvent(graph,'dns-mx-cache-answer',resolverId,graph.dnsRequesterId,'dns-answer','response',
      'DNS answer · cached MX record',mxAnswer,'91 B',[graph.dnsTargetId]))
  } else {
    const authority = graph.nodes.find(node => node.id === authoritativeId)
    if (!rootId || !tldId || !authority) {
      throw new Error(`Uncached DNS graph ${graph.scenarioId} is missing delegation nodes`)
    }
    events.push(
    dnsEvent(graph,'dns-root-query',resolverId,rootId,'dns-query','request',
      `DNS query · root referral for ${graph.dnsDomain}`,query,'75 B'),
    dnsEvent(graph,'dns-root-referral',rootId,resolverId,'dns-referral','response',
      `DNS referral · .${topLevelDomain} TLD nameservers`,
      `Referral: .${topLevelDomain} NS (illustrative)`,'91 B'),
    dnsEvent(graph,'dns-tld-query',resolverId,tldId,'dns-query','request',
      `DNS query · TLD referral for ${graph.dnsDomain}`,query,'75 B'),
    dnsEvent(graph,'dns-tld-referral',tldId,resolverId,'dns-referral','response',
      `DNS referral · authoritative servers for ${graph.dnsDomain}`,
      `Referral: ${graph.dnsDomain} NS ${authority.step.hostname} (illustrative)`,'91 B'),
    dnsEvent(graph,'dns-authoritative-query',resolverId,authoritativeId,'dns-query','request',
      `DNS query · authoritative MX for ${graph.dnsDomain}`,query,'75 B'),
    dnsEvent(graph,'dns-authoritative-answer',authoritativeId,resolverId,'dns-answer','response',
      'DNS answer · authoritative MX record',mxAnswer,'91 B'),
    dnsEvent(graph,'dns-mx-answer',resolverId,graph.dnsRequesterId,'dns-answer','response',
      'DNS answer · MX record returned to sender',mxAnswer,'91 B',[graph.dnsTargetId]),
    )
  }
  const managed = dnsTarget.owner === 'microsoft'
  for (const record of ['A','AAAA'] as const) {
    const answer = managed ? `${record} Microsoft-managed address (not displayed)`
      : record === 'A' ? `A ${dnsTarget.step.publicIp}`
        : 'AAAA NOERROR / no IPv6 address in this example'
    events.push(
      dnsEvent(graph,`dns-${record.toLowerCase()}-query`,graph.dnsRequesterId,resolverId,'dns-query','request',
        `DNS query · ${record} ${dnsTarget.step.hostname}`,`Q: ${record} ${dnsTarget.step.hostname}`,'75 B'),
      dnsEvent(graph,`dns-${record.toLowerCase()}-answer`,resolverId,graph.dnsRequesterId,'dns-answer','response',
        `DNS ${record} answer · ${graph.dnsMode === 'cached' ? 'cache hit' : 'recursive address lookup summarized'}`,
        `Answer: ${answer} (illustrative)`,'91 B'),
    )
  }
  return stopAtFailure(events)
}
