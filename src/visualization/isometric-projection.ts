import type { ScenarioGraphDefinition, ScenarioGraphNode } from './scenario-graph'

export type Point2D = { x:number; y:number }
export type IsoPoint = { x:number; y:number; z?:number }
export type TopologyNode = ScenarioGraphNode & { index:number; x:number; y:number }

export const TOPOLOGY_VIEWBOX = { width:1400, height:560 }

const COS_30 = Math.sqrt(3) / 2
const SIN_30 = 0.5
const UNIT = 60
const ORIGIN = { x:700, y:0 }

export function projectIsometric(point:IsoPoint):Point2D {
  return {
    x:ORIGIN.x + (point.x - point.y) * COS_30 * UNIT,
    y:ORIGIN.y + (point.x + point.y) * SIN_30 * UNIT - (point.z ?? 0),
  }
}

function unprojectIsometric(point:Point2D):IsoPoint {
  const horizontal = (point.x - ORIGIN.x) / (COS_30 * UNIT)
  const vertical = (point.y - ORIGIN.y) / (SIN_30 * UNIT)
  return {
    x:(horizontal + vertical) / 2,
    y:(vertical - horizontal) / 2,
  }
}

function boxesOverlap(first:Point2D,second:Point2D):boolean {
  return !(first.x + 80 <= second.x - 80
    || second.x + 80 <= first.x - 80
    || first.y + 76 <= second.y - 112
    || second.y + 76 <= first.y - 112)
}

function zoneLane(zone:string):number {
  if (zone === 'Third-Party Security') return -104
  if (zone === 'Network Perimeter') return -52
  if (zone === 'Microsoft Cloud') return 66
  if (zone === 'On-Premises Data Center') return 34
  if (zone === 'Recipient') return 112
  return 0
}

export function createTopologyLayout(graph:ScenarioGraphDefinition):TopologyNode[] {
  const positions = new Map<string,Point2D>()
  const routeNodes = graph.routeNodeIds
    .map(id => graph.nodes.find(node => node.id === id))
    .filter((node):node is ScenarioGraphNode => node !== undefined)
  const placed:Point2D[] = []

  routeNodes.forEach((node,index) => {
    const laneOffset = zoneLane(node.step.zone) + (index % 2 === 0 ? -24 : 24)
    const projected = projectIsometric({
      x:.1 + index * 2.16 + laneOffset / 60,
      y:9.9 - index * 2.16 + laneOffset / 60,
    })
    positions.set(node.id,projected)
    placed.push(projected)
  })

  const anchor = graph.dnsAnchorId ? positions.get(graph.dnsAnchorId) : undefined
  graph.dnsNodeIds.forEach((id,index) => {
    const node = graph.nodes.find(candidate => candidate.id === id)
    if (!node || !anchor) return
    const intended = index === 0
      ? { x:anchor.x,y:anchor.y - 235 }
      : index === 1
        ? { x:anchor.x - 210,y:anchor.y - 360 }
        : index === 2
          ? { x:anchor.x,y:anchor.y - 470 }
          : { x:anchor.x + 210,y:anchor.y - 360 }
    let projected = projectIsometric(unprojectIsometric(intended))
    let attempts = 0
    while (placed.some(existing => boxesOverlap(projected,existing)) && attempts < graph.nodes.length) {
      projected = { ...projected,y:projected.y - 175 }
      attempts += 1
    }
    positions.set(node.id,projected)
    placed.push(projected)
  })

  return graph.nodes.flatMap((node,index) => {
    const position = positions.get(node.id)
    return position ? [{ ...node,index,...position }] : []
  })
}
