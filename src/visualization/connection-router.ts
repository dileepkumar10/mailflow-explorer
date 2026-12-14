import type { Point2D, TopologyNode } from './isometric-projection'
import type { ScenarioGraphDefinition, ScenarioGraphEdge } from './scenario-graph'
import { CONNECTION_CLEARANCE, nodeObstacles, nodePort, type Bounds, type PortSide } from './node-geometry'

export type RoutedConnection = {
  id:string
  index:number
  sourceId:string
  targetId:string
  edge:ScenarioGraphEdge
  path:string
  reversePath:string
  start:Point2D
  end:Point2D
  points:Point2D[]
}

const format = (point:Point2D) => `${point.x.toFixed(1)} ${point.y.toFixed(1)}`
const EPSILON = .001

function blocked(from:Point2D,to:Point2D,obstacles:readonly Bounds[]):boolean {
  return obstacles.some(rect => from.y === to.y
    ? from.y > rect.top + EPSILON && from.y < rect.bottom - EPSILON
      && Math.max(from.x,to.x) > rect.left + EPSILON && Math.min(from.x,to.x) < rect.right - EPSILON
    : from.x > rect.left + EPSILON && from.x < rect.right - EPSILON
      && Math.max(from.y,to.y) > rect.top + EPSILON && Math.min(from.y,to.y) < rect.bottom - EPSILON)
}

function routePorts(
  start:Point2D,end:Point2D,sourceSide:PortSide,targetSide:PortSide,obstacles:readonly Bounds[],
):Point2D[] | undefined {
  const xs = [...new Set([start.x,end.x,...obstacles.flatMap(rect => [rect.left,rect.right])])].sort((a,b) => a - b)
  const ys = [...new Set([start.y,end.y,...obstacles.flatMap(rect => [rect.top,rect.bottom])])].sort((a,b) => a - b)
  xs.unshift(xs[0] - 24)
  xs.push(xs[xs.length - 1] + 24)
  ys.unshift(ys[0] - 24)
  ys.push(ys[ys.length - 1] + 24)
  const width = xs.length
  const key = (x:number,y:number,direction:number) => (y * width + x) * 3 + direction
  const startKey = key(xs.indexOf(start.x),ys.indexOf(start.y),0)
  const costs = new Map<number,number>([[startKey,0]])
  const parents = new Map<number,number>()
  const open = [{ key:startKey,cost:0,score:Math.abs(end.x - start.x) + Math.abs(end.y - start.y) }]

  while (open.length > 0) {
    const current = open.shift()!
    if (current.cost !== costs.get(current.key)) continue
    const cell = Math.floor(current.key / 3)
    const direction = current.key % 3
    const x = cell % width
    const y = Math.floor(cell / width)
    const point = { x:xs[x],y:ys[y] }
    if (point.x === end.x && point.y === end.y) {
      const points:Point2D[] = []
      let cursor:number | undefined = current.key
      while (cursor !== undefined) {
        const index = Math.floor(cursor / 3)
        points.unshift({ x:xs[index % width],y:ys[Math.floor(index / width)] })
        cursor = parents.get(cursor)
      }
      return points.filter((point,index) => index === 0 || index === points.length - 1
        || !((points[index - 1].x === point.x && point.x === points[index + 1].x)
          || (points[index - 1].y === point.y && point.y === points[index + 1].y)))
    }
    for (const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]) {
      const nextX = x + dx
      const nextY = y + dy
      if (nextX < 0 || nextX >= width || nextY < 0 || nextY >= ys.length) continue
      if (current.key === startKey && (dy !== 0 || dx !== sourceSide)) continue
      const next = { x:xs[nextX],y:ys[nextY] }
      if (next.x === end.x && next.y === end.y && (dy !== 0 || dx !== -targetSide)) continue
      if (blocked(point,next,obstacles)) continue
      const nextDirection = dx === 0 ? 2 : 1
      const cost = current.cost + Math.abs(next.x - point.x) + Math.abs(next.y - point.y)
        + (direction !== 0 && direction !== nextDirection ? 20 : 0)
      const nextKey = key(nextX,nextY,nextDirection)
      if (cost >= (costs.get(nextKey) ?? Infinity)) continue
      costs.set(nextKey,cost)
      parents.set(nextKey,current.key)
      const entry = { key:nextKey,cost,score:cost + Math.abs(end.x - next.x) + Math.abs(end.y - next.y) }
      const insert = open.findIndex(candidate => candidate.score > entry.score)
      if (insert < 0) open.push(entry)
      else open.splice(insert,0,entry)
    }
  }
  return undefined
}

function roundedPath(points:readonly Point2D[]):string {
  let path = `M ${format(points[0])}`
  for (let index = 1; index < points.length - 1; index += 1) {
    const previous = points[index - 1]
    const corner = points[index]
    const next = points[index + 1]
    const before = Math.hypot(corner.x - previous.x,corner.y - previous.y)
    const after = Math.hypot(next.x - corner.x,next.y - corner.y)
    const radius = Math.min(6,before / 2,after / 2)
    const entry = { x:corner.x + (previous.x - corner.x) * radius / before,y:corner.y + (previous.y - corner.y) * radius / before }
    const exit = { x:corner.x + (next.x - corner.x) * radius / after,y:corner.y + (next.y - corner.y) * radius / after }
    path += ` L ${format(entry)} Q ${format(corner)} ${format(exit)}`
  }
  return `${path} L ${format(points[points.length - 1])}`
}

export function routeConnection(
  source:TopologyNode,target:TopologyNode,edge:ScenarioGraphEdge,index:number,
  nodes:readonly TopologyNode[] = [source,target],
):RoutedConnection {
  const obstacles = nodes.flatMap(node => nodeObstacles(node).map(rect => ({
    left:rect.left - CONNECTION_CLEARANCE,right:rect.right + CONNECTION_CLEARANCE,
    top:rect.top - CONNECTION_CLEARANCE,bottom:rect.bottom + CONNECTION_CLEARANCE,
  })))
  const sourceSide:PortSide = target.x >= source.x ? 1 : -1
  const targetSide:PortSide = target.x === source.x ? sourceSide : sourceSide === 1 ? -1 : 1
  const sides:PortSide[] = [sourceSide,sourceSide === 1 ? -1 : 1]
  const targets:PortSide[] = [targetSide,targetSide === 1 ? -1 : 1]
  for (const from of sides) for (const to of targets) {
    const start = nodePort(source,from)
    const end = nodePort(target,to)
    const points = routePorts(start,end,from,to,obstacles)
    if (points) return {
      id:edge.id,index,sourceId:source.id,targetId:target.id,edge,start,end,points,
      path:roundedPath(points),reversePath:roundedPath([...points].reverse()),
    }
  }
  throw new Error(`No label-safe connection from ${source.id} to ${target.id}`)
}

export function routeTopology(graph:ScenarioGraphDefinition,nodes:readonly TopologyNode[]):RoutedConnection[] {
  const byId = new Map(nodes.map(node => [node.id,node]))
  return graph.edges.map((edge,index) => {
    const source = byId.get(edge.sourceId)
    const target = byId.get(edge.targetId)
    if (!source || !target) throw new Error(`Missing visual endpoint for connection ${edge.id}`)
    return routeConnection(source,target,edge,index,nodes)
  })
}

export function routeEventPath(nodeIds:readonly string[],connections:readonly RoutedConnection[]):string {
  return nodeIds.slice(0,-1).map((sourceId,index) => {
    const targetId = nodeIds[index + 1]
    const connection = connections.find(item =>
      (item.sourceId === sourceId && item.targetId === targetId)
      || (item.sourceId === targetId && item.targetId === sourceId))
    if (!connection) throw new Error(`Missing visual connection from ${sourceId} to ${targetId}`)
    return connection.sourceId === sourceId ? connection.path : connection.reversePath
  }).join(' ')
}

export function getHopProgress(progress:number,hopCount:number):{ index:number; progress:number } {
  if (hopCount === 0) return { index:-1,progress:0 }
  const scaled = Math.max(0,Math.min(progress,1)) * hopCount
  const index = Math.min(hopCount - 1,Math.floor(scaled))
  return { index,progress:scaled - index }
}

export function pointOnConnection(connection:RoutedConnection,t:number):Point2D {
  const segments = connection.points.slice(1).map((point,index) =>
    Math.hypot(point.x - connection.points[index].x,point.y - connection.points[index].y))
  let distance = Math.max(0,Math.min(t,1)) * segments.reduce((sum,length) => sum + length,0)
  for (let index = 0; index < segments.length; index += 1) {
    if (distance <= segments[index]) {
      const from = connection.points[index]
      const to = connection.points[index + 1]
      const progress = distance / segments[index]
      return { x:from.x + (to.x - from.x) * progress,y:from.y + (to.y - from.y) * progress }
    }
    distance -= segments[index]
  }
  return connection.end
}
