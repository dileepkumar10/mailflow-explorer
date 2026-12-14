import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Focus, Minus, Plus, Scan } from 'lucide-react'
import { Button, IconButton } from '@mui/material'
import {
  DEFAULT_CAMERA, fitCamera, panCamera, pointerToViewPoint, selectCameraNodes, zoomCamera,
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
  const [cameraMode,setCameraMode] = useState<'follow' | 'overview' | 'manual'>('follow')
  const modeRef = useRef(cameraMode)
  modeRef.current = cameraMode
  const discoveredKey = discoveredNodeIds.join('\u0000')
  const visibleNodes = useMemo(() => {
    const discovered = new Set(discoveredNodeIds)
    return nodes.filter(node => discovered.has(node.id))
  },[nodes,discoveredKey])
  const event = graph.events[activeIndex]
  const focusKey = [...(event?.pathNodeIds ?? [])].sort().join('\u0000')
  const focusNodes = useMemo(() =>
    selectCameraNodes(visibleNodes,event?.pathNodeIds ?? []),[visibleNodes,focusKey])
  const routeKey = event?.edgeIds.join('\u0000') ?? ''
  const focusPoints = useMemo(() => {
    const active = new Set(event?.edgeIds ?? [])
    return connections.filter(connection => active.has(connection.id)
      && discoveredNodeIds.includes(connection.sourceId) && discoveredNodeIds.includes(connection.targetId))
      .flatMap(connection => connection.points)
  },[connections,routeKey,discoveredKey])
  const cameraNodes = cameraMode === 'overview' ? visibleNodes : focusNodes
  const cameraPoints = cameraMode === 'overview' ? [] : focusPoints
  const nodesRef = useRef(cameraNodes)
  nodesRef.current = cameraNodes
  const pointsRef = useRef(cameraPoints)
  pointsRef.current = cameraPoints
  const svgRef = useRef<SVGSVGElement>(null)
  const drag = useRef<DragState>(null)
  const [camera,setCamera] = useState<CameraViewBox>(DEFAULT_CAMERA)
  const [isPanning,setIsPanning] = useState(false)
  const cameraRef = useRef(camera)
  const cameraAnimation = useRef(0)
  const previousVisibleCount = useRef(visibleNodes.length)

  const fit = useCallback((targetNodes=nodesRef.current,targetPoints=pointsRef.current) => {
    cancelAnimationFrame(cameraAnimation.current)
    const bounds = svgRef.current?.getBoundingClientRect()
    const aspect = bounds && bounds.height > 0
      ? bounds.width / bounds.height
      : DEFAULT_CAMERA.width / DEFAULT_CAMERA.height
    const next = fitCamera(targetNodes,aspect,targetPoints)
    cameraRef.current = next
    setCamera(next)
  },[])

  useLayoutEffect(() => {
    setCameraMode(mode => mode === 'manual' ? 'follow' : mode)
    fit()
  },[graph.scenarioId,fit])

  useEffect(() => {
    const shrinking = visibleNodes.length < previousVisibleCount.current
    previousVisibleCount.current = visibleNodes.length
    if (shrinking) {
      setCameraMode(mode => mode === 'manual' ? 'follow' : mode)
      fit()
      return
    }
    if (cameraMode === 'manual' || cameraNodes.length === 0) return
    const start = cameraRef.current
    const fits = cameraNodes.every(node =>
      node.x - 190 >= start.x && node.x + 190 <= start.x + start.width
      && node.y - 250 >= start.y && node.y + 180 <= start.y + start.height)
      && cameraPoints.every(point => point.x - 24 >= start.x && point.x + 24 <= start.x + start.width
        && point.y - 24 >= start.y && point.y + 24 <= start.y + start.height)
    if (fits) return
    const bounds = svgRef.current?.getBoundingClientRect()
    const aspect = bounds && bounds.height > 0
      ? bounds.width / bounds.height : DEFAULT_CAMERA.width / DEFAULT_CAMERA.height
    const target = fitCamera(cameraNodes,aspect,cameraPoints)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      cameraRef.current = target
      setCamera(target)
      return
    }
    let startedAt:number | undefined
    const animate = (time:number) => {
      if (startedAt === undefined) startedAt = time
      const progress = Math.min(1,(time - startedAt) / 260)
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
  },[cameraNodes,focusPoints,visibleNodes.length,cameraMode,fit])

  useEffect(() => {
    fit()
    const element = svgRef.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      if (modeRef.current !== 'manual') fit()
    })
    observer.observe(element)
    return () => observer.disconnect()
  },[fit])

  const handlePointerDown = (event:React.PointerEvent<SVGSVGElement>) => {
    if ((event.target as Element).closest('[data-topology-item]')) return
    cancelAnimationFrame(cameraAnimation.current)
    setCameraMode('manual')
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
    cancelAnimationFrame(cameraAnimation.current)
    setCameraMode('manual')
    const point = pointerToViewPoint(
      event.clientX,event.clientY,event.currentTarget.getBoundingClientRect(),camera,
    )
    const next = zoomCamera(cameraRef.current,event.deltaY < 0 ? .88 : 1.14,point)
    cameraRef.current = next
    setCamera(next)
  }

  const zoomAtCenter = (factor:number) => {
    cancelAnimationFrame(cameraAnimation.current)
    setCameraMode('manual')
    const anchor = { x:camera.x + camera.width / 2,y:camera.y + camera.height / 2 }
    const next = zoomCamera(cameraRef.current,factor,anchor)
    cameraRef.current = next
    setCamera(next)
  }

  return (
    <div className={`network-canvas ${isPanning ? 'is-panning' : ''}`} data-camera-mode={cameraMode}>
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
        <Button color="inherit" disableRipple className="camera-mode" aria-label="Follow active exchange"
          aria-pressed={cameraMode === 'follow'} title="Follow the active exchange with larger devices"
          onClick={() => { setCameraMode('follow'); fit(focusNodes,focusPoints) }}>
          <Focus size={14}/> Follow flow
        </Button>
        <Button color="inherit" disableRipple className="camera-mode" aria-label="Fit topology"
          aria-pressed={cameraMode === 'overview'} title="Overview: fit every discovered device"
          onClick={() => { setCameraMode('overview'); fit(visibleNodes,[]) }}>
          <Scan size={14}/> Overview
        </Button>
      </div>
    </div>
  )
}
