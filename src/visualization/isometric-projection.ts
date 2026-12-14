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
  return !(first.x + 120 <= second.x - 120
    || second.x + 120 <= first.x - 120
    || first.y + 90 <= second.y - 170
    || second.y + 90 <= first.y - 170)
}

export function createTopologyLayout(graph:ScenarioGraphDefinition):TopologyNode[] {
  const positions = new Map<string,Point2D>()
  const routeNodes = graph.routeNodeIds
    .map(id => graph.nodes.find(node => node.id === id))
    .filter((node):node is ScenarioGraphNode => node !== undefined)
  const placed:Point2D[] = []

  routeNodes.forEach((node,index) => {
    const projected = projectIsometric(unprojectIsometric({
      x:140 + index * 250,
      y:620 - index * 70 - (index % 2) * 70,
    }))
    positions.set(node.id,projected)
    placed.push(projected)
  })

  const anchor = graph.dnsAnchorId ? positions.get(graph.dnsAnchorId) : undefined
  graph.dnsNodeIds.forEach((id,index) => {
    const node = graph.nodes.find(candidate => candidate.id === id)
    if (!node || !anchor) return
    const intended = index === 0
      ? { x:anchor.x + 250,y:anchor.y - 280 }
      : { x:anchor.x + (index - 1) * 250,y:anchor.y - 540 }
    let projected = projectIsometric(unprojectIsometric(intended))
    let attempts = 0
    while (placed.some(existing => boxesOverlap(projected,existing)) && attempts < graph.nodes.length) {
      projected = { ...projected,y:projected.y - 270 }
      attempts += 1
    }
    positions.set(node.id,projected)
    placed.push(projected)
  })

  for (const branch of graph.branches ?? []) {
    const parent = positions.get(branch.anchorId)
    if (!parent) throw new Error(`Missing branch anchor ${branch.anchorId} in ${graph.scenarioId}`)
    const point = { x:parent.x,y:parent.y - 300 }
    while (placed.some(existing => boxesOverlap(point,existing))) point.y -= 270
    positions.set(branch.nodeId,point)
    placed.push(point)
  }

  return graph.nodes.flatMap((node,index) => {
    const position = positions.get(node.id)
    return position ? [{ ...node,index,...position }] : []
  })
}
