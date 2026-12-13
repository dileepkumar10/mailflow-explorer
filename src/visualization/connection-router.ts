import type { Point2D, TopologyNode } from './isometric-projection'
import type { ScenarioGraphDefinition, ScenarioGraphEdge } from './scenario-graph'

export type RoutedConnection = {
  id:string
  index:number
  sourceId:string
  targetId:string
  edge:ScenarioGraphEdge
  path:string
  reversePath:string
  start:Point2D
  control1:Point2D
  control2:Point2D
  end:Point2D
}

const format = (point:Point2D) => `${point.x.toFixed(1)} ${point.y.toFixed(1)}`

export function routeConnection(
  source:TopologyNode,
  target:TopologyNode,
  edge:ScenarioGraphEdge,
  index:number,
):RoutedConnection {
  const start = { x:source.x, y:source.y + 2 }
  const end = { x:target.x, y:target.y + 2 }
  const dx = end.x - start.x
  const dy = end.y - start.y
  const distance = Math.max(1,Math.hypot(dx,dy))
  const bend = Math.min(115,Math.max(42,distance * .16))
  const normal = { x:-dy / distance,y:dx / distance }
  const control1 = {
    x:start.x + dx * .32 + normal.x * bend,
    y:start.y + dy * .32 + normal.y * bend,
  }
  const control2 = {
    x:start.x + dx * .68 + normal.x * bend,
    y:start.y + dy * .68 + normal.y * bend,
  }
  const path = `M ${format(start)} C ${format(control1)}, ${format(control2)}, ${format(end)}`
  const reversePath = `M ${format(end)} C ${format(control2)}, ${format(control1)}, ${format(start)}`

  return {
    id:edge.id,index,sourceId:source.id,targetId:target.id,edge,path,reversePath,
    start,control1,control2,end,
  }
}

export function routeTopology(
  graph:ScenarioGraphDefinition,
  nodes:readonly TopologyNode[],
):RoutedConnection[] {
  const byId = new Map(nodes.map(node => [node.id,node]))
  return graph.edges.flatMap((edge,index) => {
    const source = byId.get(edge.sourceId)
    const target = byId.get(edge.targetId)
    return source && target ? [routeConnection(source,target,edge,index)] : []
  })
}

export function routeEventPath(
  nodeIds:readonly string[],
  connections:readonly RoutedConnection[],
):string {
  const segments = nodeIds.slice(0,-1).map((sourceId,index) => {
    const targetId = nodeIds[index + 1]
    const connection = connections.find(item =>
      (item.sourceId === sourceId && item.targetId === targetId)
      || (item.sourceId === targetId && item.targetId === sourceId))
    if (!connection) return ''
    const reverse = connection.sourceId !== sourceId
    const start = reverse ? connection.end : connection.start
    const end = reverse ? connection.start : connection.end
    const control1 = reverse ? connection.control2 : connection.control1
    const control2 = reverse ? connection.control1 : connection.control2
    return `C ${format(control1)}, ${format(control2)}, ${format(end)}`
  }).filter(Boolean)

  if (segments.length === 0) return ''
  const firstConnection = connections.find(item =>
    (item.sourceId === nodeIds[0] && item.targetId === nodeIds[1])
    || (item.sourceId === nodeIds[1] && item.targetId === nodeIds[0]))
  if (!firstConnection) return ''
  const start = firstConnection.sourceId === nodeIds[0] ? firstConnection.start : firstConnection.end
  return `M ${format(start)} ${segments.join(' ')}`
}

export function pointOnConnection(connection:RoutedConnection,t:number):Point2D {
  const progress = Math.min(1,Math.max(0,t))
  const reverse = 1 - progress
  const coefficientA = reverse * reverse * reverse
  const coefficientB = 3 * reverse * reverse * progress
  const coefficientC = 3 * reverse * progress * progress
  const coefficientD = progress * progress * progress
  return {
    x:coefficientA * connection.start.x + coefficientB * connection.control1.x
      + coefficientC * connection.control2.x + coefficientD * connection.end.x,
    y:coefficientA * connection.start.y + coefficientB * connection.control1.y
      + coefficientC * connection.control2.y + coefficientD * connection.end.y,
  }
}
