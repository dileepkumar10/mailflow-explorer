import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Minus, Plus, Scan } from 'lucide-react'
import { IconButton } from '@mui/material'
import {
  DEFAULT_CAMERA, fitCamera, panCamera, pointerToViewPoint, zoomCamera,
  type CameraViewBox,
} from './camera-controller'
import { routeTopology } from './connection-router'
import { createTopologyLayout } from './isometric-projection'
import { TopologyRenderer } from './topology-renderer'
import type { ScenarioGraph } from './scenario-graph'
import type { ConnectionVisibility, InfrastructureVisibility } from './simulation-clock'

type Props = {
  graph:ScenarioGraph
  activeIndex:number
  playing:boolean
  progress:number
  eventStarted:boolean
  discoveredNodeIds:readonly string[]
  visibleEdgeIds:readonly string[]
  activeNodeId?:string
  activeEdgeId?:string
  completedNodeIds:readonly string[]
  completedEventIndexes:readonly number[]
  nodeVisibility:ReadonlyMap<string,InfrastructureVisibility>
  edgeVisibility:ReadonlyMap<string,ConnectionVisibility>
  onSelectNode:(nodeId:string)=>void
  onSelectEvent:(index:number)=>void
}

type DragState = { pointerId:number; x:number; y:number } | null

export function NetworkCanvas({
  graph,activeIndex,playing,progress,eventStarted,discoveredNodeIds,visibleEdgeIds,
  activeNodeId,activeEdgeId,completedNodeIds,completedEventIndexes,nodeVisibility,edgeVisibility,
  onSelectNode,onSelectEvent,
}:Props) {
  const nodes = useMemo(() => createTopologyLayout(graph),[graph])
  const connections = useMemo(() => routeTopology(graph,nodes),[graph,nodes])
  const discoveredKey = discoveredNodeIds.join('\u0000')
  const visibleNodes = useMemo(() => {
    const discovered = new Set(discoveredNodeIds)
    return nodes.filter(node => discovered.has(node.id))
  },[discoveredKey,nodes])
  const visibleNodesRef = useRef(visibleNodes)
  visibleNodesRef.current = visibleNodes
  const svgRef = useRef<SVGSVGElement>(null)
  const drag = useRef<DragState>(null)
  const [camera,setCamera] = useState<CameraViewBox>(DEFAULT_CAMERA)
  const [isPanning,setIsPanning] = useState(false)
  const cameraRef = useRef(camera)
  const cameraAnimation = useRef(0)
  const userAdjustedCamera = useRef(false)

  useEffect(() => { cameraRef.current = camera },[camera])

  const fit = useCallback(() => {
    const bounds = svgRef.current?.getBoundingClientRect()
    const aspect = bounds && bounds.height > 0
      ? bounds.width / bounds.height
      : DEFAULT_CAMERA.width / DEFAULT_CAMERA.height
    setCamera(fitCamera(visibleNodesRef.current,aspect))
  },[])

  useEffect(() => {
    userAdjustedCamera.current = false
    cameraRef.current = DEFAULT_CAMERA
    setCamera(DEFAULT_CAMERA)
  },[graph.scenarioId])

  useEffect(() => {
    if (userAdjustedCamera.current || visibleNodes.length === 0) return
    const bounds = svgRef.current?.getBoundingClientRect()
    const aspect = bounds && bounds.height > 0
      ? bounds.width / bounds.height
      : DEFAULT_CAMERA.width / DEFAULT_CAMERA.height
    const target = fitCamera(visibleNodes,aspect)
    const start = cameraRef.current
    cancelAnimationFrame(cameraAnimation.current)
    let startTime:number | undefined
    const animate = (time:number) => {
      if (startTime === undefined) startTime = time
      const progress = Math.min(1,(time - startTime) / 260)
      const eased = 1 - (1 - progress) ** 3
      const next = {
        x:start.x + (target.x - start.x) * eased,
        y:start.y + (target.y - start.y) * eased,
        width:start.width + (target.width - start.width) * eased,
        height:start.height + (target.height - start.height) * eased,
      }
      cameraRef.current = next
      setCamera(next)
      if (progress < 1) cameraAnimation.current = requestAnimationFrame(animate)
    }
    cameraAnimation.current = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(cameraAnimation.current)
  },[discoveredKey,visibleNodes])

  useEffect(() => {
    fit()
    const element = svgRef.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(fit)
    observer.observe(element)
    return () => observer.disconnect()
  },[fit])

  const handlePointerDown = (event:React.PointerEvent<SVGSVGElement>) => {
    if ((event.target as Element).closest('[data-topology-item]')) return
    userAdjustedCamera.current = true
    cancelAnimationFrame(cameraAnimation.current)
    drag.current = { pointerId:event.pointerId,x:event.clientX,y:event.clientY }
    event.currentTarget.setPointerCapture(event.pointerId)
    setIsPanning(true)
  }

  const handlePointerMove = (event:React.PointerEvent<SVGSVGElement>) => {
    if (!drag.current || drag.current.pointerId !== event.pointerId) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const next = panCamera(
      cameraRef.current,event.clientX - drag.current!.x,event.clientY - drag.current!.y,bounds.width,bounds.height,
    )
    cameraRef.current = next
    setCamera(next)
    drag.current = { ...drag.current,x:event.clientX,y:event.clientY }
  }

  const handlePointerUp = (event:React.PointerEvent<SVGSVGElement>) => {
    if (!drag.current || drag.current.pointerId !== event.pointerId) return
    drag.current = null
    setIsPanning(false)
  }

  const handleWheel = (event:React.WheelEvent<SVGSVGElement>) => {
    event.preventDefault()
    userAdjustedCamera.current = true
    cancelAnimationFrame(cameraAnimation.current)
    const point = pointerToViewPoint(
      event.clientX,event.clientY,event.currentTarget.getBoundingClientRect(),camera,
    )
    const next = zoomCamera(cameraRef.current,event.deltaY < 0 ? .88 : 1.14,point)
    cameraRef.current = next
    setCamera(next)
  }

  const zoomAtCenter = (factor:number) => {
    userAdjustedCamera.current = true
    cancelAnimationFrame(cameraAnimation.current)
    const anchor = { x:camera.x + camera.width / 2,y:camera.y + camera.height / 2 }
    const next = zoomCamera(cameraRef.current,factor,anchor)
    cameraRef.current = next
    setCamera(next)
  }

  return (
    <div className={`network-canvas ${isPanning ? 'is-panning' : ''}`}>
      <TopologyRenderer
        camera={camera}
        nodes={nodes}
        connections={connections}
        events={graph.events}
        activeIndex={activeIndex}
        playing={playing}
        progress={progress}
        eventStarted={eventStarted}
        discoveredNodeIds={discoveredNodeIds}
        visibleEdgeIds={visibleEdgeIds}
        activeNodeId={activeNodeId}
        activeEdgeId={activeEdgeId}
        completedNodeIds={completedNodeIds}
        completedEventIndexes={completedEventIndexes}
        nodeVisibility={nodeVisibility}
        edgeVisibility={edgeVisibility}
        svgRef={svgRef}
        onSelectNode={onSelectNode}
        onSelectEvent={onSelectEvent}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
      />
      <div className="topology-controls" aria-label="Topology camera controls">
        <IconButton color="inherit" disableRipple aria-label="Zoom in" title="Zoom in" onClick={() => zoomAtCenter(.82)}><Plus size={15}/></IconButton>
        <IconButton color="inherit" disableRipple aria-label="Zoom out" title="Zoom out" onClick={() => zoomAtCenter(1.22)}><Minus size={15}/></IconButton>
        <IconButton color="inherit" disableRipple aria-label="Fit topology" title="Fit topology" onClick={fit}><Scan size={14}/></IconButton>
      </div>
    </div>
  )
}
