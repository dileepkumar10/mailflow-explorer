import type { Point2D, TopologyNode } from './isometric-projection'
import { TOPOLOGY_VIEWBOX } from './isometric-projection'

export type CameraViewBox = { x:number; y:number; width:number; height:number }

export const DEFAULT_CAMERA: CameraViewBox = {
  x:0,
  y:0,
  width:TOPOLOGY_VIEWBOX.width,
  height:TOPOLOGY_VIEWBOX.height,
}

const MIN_WIDTH = 420
const MAX_WIDTH = 2800

export function zoomCamera(camera:CameraViewBox, factor:number, anchor:Point2D):CameraViewBox {
  const width = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, camera.width * factor))
  const scale = width / camera.width
  const height = camera.height * scale

  return {
    x:anchor.x - (anchor.x - camera.x) * scale,
    y:anchor.y - (anchor.y - camera.y) * scale,
    width,
    height,
  }
}

export function panCamera(
  camera:CameraViewBox,
  deltaX:number,
  deltaY:number,
  viewportWidth:number,
  viewportHeight:number,
):CameraViewBox {
  return {
    ...camera,
    x:camera.x - deltaX * camera.width / viewportWidth,
    y:camera.y - deltaY * camera.height / viewportHeight,
  }
}

export function pointerToViewPoint(
  clientX:number,
  clientY:number,
  bounds:DOMRect,
  camera:CameraViewBox,
):Point2D {
  return {
    x:camera.x + (clientX - bounds.left) * camera.width / bounds.width,
    y:camera.y + (clientY - bounds.top) * camera.height / bounds.height,
  }
}

export function selectCameraNodes(nodes:readonly TopologyNode[],pathNodeIds:readonly string[]):TopologyNode[] {
  const active = new Set(pathNodeIds)
  const focused = nodes.filter(node => active.has(node.id))
  return focused.length > 0 ? focused : nodes.slice(0,1)
}

export function fitCamera(
  nodes:readonly TopologyNode[],aspectRatio:number,routePoints:readonly Point2D[] = [],
):CameraViewBox {
  if (nodes.length === 0) return DEFAULT_CAMERA
  const minX = Math.min(...nodes.map(node => node.x - 190),...routePoints.map(point => point.x - 24))
  const maxX = Math.max(...nodes.map(node => node.x + 190),...routePoints.map(point => point.x + 24))
  const minY = Math.min(...nodes.map(node => node.y - 250),...routePoints.map(point => point.y - 24))
  const maxY = Math.max(...nodes.map(node => node.y + 180),...routePoints.map(point => point.y + 24))
  let width = maxX - minX
  let height = maxY - minY

  if (width / height > aspectRatio) height = width / aspectRatio
  else width = height * aspectRatio

  return {
    x:(minX + maxX - width) / 2,
    y:(minY + maxY - height) / 2,
    width,
    height,
  }
}
