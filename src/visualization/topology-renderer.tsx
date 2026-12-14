import type { PointerEvent as ReactPointerEvent, RefObject, WheelEvent as ReactWheelEvent } from 'react'
import { PROTOCOL_COLORS, type SimulationEvent } from './simulation-types'
import type { CameraViewBox } from './camera-controller'
import { getHopProgress, routeEventPath, type RoutedConnection } from './connection-router'
import { DEVICE_COLORS, DeviceIllustration } from './device-illustrations'
import type { TopologyNode } from './isometric-projection'
import { PacketAnimation } from './packet-animation'
import { nodeAddress, nodeArtBounds, nodeLabelBounds, nodeLabelLines } from './node-geometry'
import type { ConnectionVisibility, InfrastructureVisibility } from './simulation-clock'

type Props = {
  camera:CameraViewBox
  nodes:TopologyNode[]
  connections:RoutedConnection[]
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
  events:readonly SimulationEvent[]
  svgRef:RefObject<SVGSVGElement | null>
  onSelectNode:(nodeId:string)=>void
  onSelectEvent:(index:number)=>void
  onPointerDown:(event:ReactPointerEvent<SVGSVGElement>)=>void
  onPointerMove:(event:ReactPointerEvent<SVGSVGElement>)=>void
  onPointerUp:(event:ReactPointerEvent<SVGSVGElement>)=>void
  onWheel:(event:ReactWheelEvent<SVGSVGElement>)=>void
}

export function TopologyRenderer({
  camera,nodes,connections,activeIndex,playing,progress,eventStarted,
  discoveredNodeIds,visibleEdgeIds,activeNodeId,activeEdgeId,completedNodeIds,
  completedEventIndexes,nodeVisibility,edgeVisibility,events,svgRef,
  onSelectNode,onSelectEvent,onPointerDown,onPointerMove,onPointerUp,onWheel,
}:Props) {
  const activeEvent = events[activeIndex]
  const activeEventIsComplete = completedEventIndexes.includes(activeIndex)
  const eventSelected = eventStarted || activeEventIsComplete
  const activeEdges = new Set(eventSelected ? activeEvent?.edgeIds ?? [] : [])
  const discovered = new Set(discoveredNodeIds)
  const visibleEdges = new Set(visibleEdgeIds)
  const renderedNodes = nodes.filter(node => discovered.has(node.id))
  const renderedConnections = connections.filter(connection =>
    visibleEdges.has(connection.id) && discovered.has(connection.sourceId) && discovered.has(connection.targetId))
  const completedNodes = new Set(completedNodeIds)
  const hop = getHopProgress(progress,activeEvent?.edgeIds.length ?? 0)
  const packetPath = eventSelected && activeEvent && hop.index >= 0
    ? routeEventPath(activeEvent.pathNodeIds.slice(hop.index,hop.index + 2),connections) : ''
  const activeColor = activeEvent ? PROTOCOL_COLORS[activeEvent.protocol] : '#66dcff'
  const localNode = eventSelected && activeEvent?.sourceId === activeEvent?.destinationId
    ? renderedNodes.find(node => node.id === activeEvent?.sourceId) : undefined

  const selectConnectionEvent = (connectionId:string) => {
    let nearestIndex = -1
    let nearestDistance = Number.POSITIVE_INFINITY
    events.forEach((event,index) => {
      if (!event.edgeIds.includes(connectionId)) return
      const distance = Math.abs(index - activeIndex)
      if (distance < nearestDistance) {
        nearestDistance = distance
        nearestIndex = index
      }
    })
    if (nearestIndex >= 0) onSelectEvent(nearestIndex)
  }

  return (
    <svg
      ref={svgRef}
      className="topology-svg"
      viewBox={`${camera.x} ${camera.y} ${camera.width} ${camera.height}`}
      preserveAspectRatio="xMidYMid meet"
      role="application"
      aria-label="Interactive isometric mail-flow topology"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerUp}
      onWheel={onWheel}
    >
      <defs>
        <pattern id="mailflow-isometric-grid" width="104" height="52" patternUnits="userSpaceOnUse">
          <path d="M-52 26 0 0 52 26 104 0 156 26M-52 26 0 52 52 26 104 52 156 26"
            fill="none" stroke="#465a87" strokeOpacity=".22" strokeWidth="1" vectorEffect="non-scaling-stroke"/>
        </pattern>
        <linearGradient id="topology-backdrop" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#131e34"/>
          <stop offset="1" stopColor="#090e1c"/>
        </linearGradient>
        <radialGradient id="topology-vignette" cx=".52" cy=".4" r=".7">
          <stop offset="0" stopColor="#5968ac" stopOpacity=".2"/>
          <stop offset="1" stopColor="#080d1a" stopOpacity=".5"/>
        </radialGradient>
        <linearGradient id="topology-plinth" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#354665"/>
          <stop offset="1" stopColor="#142139"/>
        </linearGradient>
        <linearGradient id="topology-plinth-side" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1c2b43"/>
          <stop offset="1" stopColor="#0b1325"/>
        </linearGradient>
        <linearGradient id="topology-caption" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#18233a"/>
          <stop offset="1" stopColor="#10192b"/>
        </linearGradient>
        <marker id="topology-dot-active" viewBox="0 0 10 10" refX="5" refY="5"
          markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse">
          <circle cx="5" cy="5" r="3.5" fill={activeColor}/>
        </marker>
      </defs>
      <rect x={camera.x} y={camera.y} width={camera.width} height={camera.height} fill="url(#topology-backdrop)"/>
      <rect x={camera.x} y={camera.y} width={camera.width} height={camera.height} fill="url(#mailflow-isometric-grid)"/>
      <rect x={camera.x} y={camera.y} width={camera.width} height={camera.height} fill="url(#topology-vignette)"/>

      <g className="topology-connections">
        {renderedConnections.map(connection => {
          const inCurrentEvent = activeEdges.has(connection.id)
          const active = inCurrentEvent && (connection.id === activeEdgeId
            || connection.id === activeEvent?.edgeIds[hop.index])
          const sourcePosition = activeEvent?.pathNodeIds.indexOf(connection.sourceId) ?? -1
          const targetPosition = activeEvent?.pathNodeIds.indexOf(connection.targetId) ?? -1
          const reverse = inCurrentEvent && sourcePosition > targetPosition
          const path = reverse ? connection.reversePath : connection.path
          const state = edgeVisibility.get(connection.id) ?? 'visible'
          const color = inCurrentEvent ? activeColor : '#646b9e'
          return (
            <g key={connection.id}
              className={`connection-state-${state} ${inCurrentEvent ? 'connection-in-event' : ''} ${active && playing ? 'connection-active' : active ? 'connection-selected' : ''} ${inCurrentEvent && activeEvent ? `protocol-${activeEvent.protocol.toLowerCase()} direction-${activeEvent.direction}` : ''}`}
              data-connection-state={state}>
              <path d={path} markerEnd={inCurrentEvent ? 'url(#topology-dot-active)' : undefined}
                className={`connection-path connection-${connection.edge.protocol.toLowerCase()}`}
                style={{ '--connection-color':color } as React.CSSProperties}/>
              <path
                d={path}
                className="connection-hit-area"
                data-topology-item="connection"
                role="button"
                tabIndex={0}
                aria-label={`Select communication path ${connection.sourceId} to ${connection.targetId}`}
                onClick={() => selectConnectionEvent(connection.id)}
                onKeyDown={keyboardEvent => {
                  if (keyboardEvent.key === 'Enter' || keyboardEvent.key === ' ') {
                    keyboardEvent.preventDefault()
                    selectConnectionEvent(connection.id)
                  }
                }}
              />
            </g>
          )
        })}
      </g>

      {localNode && <g className={`local-processing ${playing ? 'is-playing' : ''}`}
        transform={`translate(${localNode.x} ${localNode.y})`} aria-label="Local processing activity">
        <ellipse rx="76" ry="25" fill="none" stroke={activeColor} strokeOpacity=".2" strokeWidth="5"/>
        <ellipse rx="76" ry="25" fill="none" stroke={activeColor} strokeWidth="3"
          pathLength="100" strokeDasharray={`${Math.max(0,Math.min(progress,1)) * 100} 100`}/>
      </g>}
      <g className="topology-devices">
        {renderedNodes.map(node => {
          const state = nodeVisibility.get(node.id) ?? 'visible'
          const active = node.id === activeNodeId
          const complete = !active && completedNodes.has(node.id)
          const sending = eventSelected && node.id === activeEvent?.sourceId
          const receiving = eventSelected && node.id === activeEvent?.destinationId
          const color = active ? activeColor : complete ? '#56d6ad' : DEVICE_COLORS[node.step.kind]
          const address = nodeAddress(node)
          const nameLines = nodeLabelLines(node.step.name)
          const bounds = nodeArtBounds(node)
          const caption = nodeLabelBounds(node)
          const ports = new Map(renderedConnections
            .filter(connection => connection.sourceId === node.id || connection.targetId === node.id)
            .map(connection => {
              const port = connection.sourceId === node.id ? connection.start : connection.end
              return [port.x,port] as const
            }))
          return (
            <g
              key={node.id}
              transform={`translate(${node.x.toFixed(1)} ${node.y.toFixed(1)})`}
              className={`topology-device node-state-${state} ${active ? 'active' : ''} ${complete ? 'complete' : ''} ${sending ? 'is-source' : ''} ${receiving ? 'is-destination' : ''}`}
              data-node-state={state}
              style={{ '--device-color':color } as React.CSSProperties}
              data-topology-item="device"
              role="button"
              tabIndex={0}
              aria-label={`${node.step.name}, ${node.step.hostname}, ${address}, ${node.owner.replace('-', ' ')} managed`}
              onClick={() => onSelectNode(node.id)}
              onKeyDown={keyboardEvent => {
                if (keyboardEvent.key === 'Enter' || keyboardEvent.key === ' ') {
                  keyboardEvent.preventDefault()
                  onSelectNode(node.id)
                }
              }}
            >
              <title>{`${node.step.name}\n${node.step.hostname}\n${address}`}</title>
              <ellipse className="device-aura" cx="0" cy="-22" rx="104" ry="42"/>
              <ellipse className="device-shadow" cx="0" cy="-2" rx="72" ry="19"/>
              <path className="device-plinth-side" d="m-74-15 74 25 74-25v7L0 17-74-8z"/>
              <path className="device-ground" d="m-74-15 74-25 74 25-74 25z"/>
              {[...ports.values()].map(port => <g key={port.x} className="device-port" aria-hidden="true">
                <path d={`M ${port.x - node.x} ${port.y - node.y} H ${(port.x < node.x ? bounds.left : bounds.right) - node.x}`}/>
                <circle cx={port.x - node.x} cy={port.y - node.y} r="2.5"/>
              </g>)}
              <DeviceIllustration className="topology-equipment" kind={node.step.kind} x={-84} y={-140} width={168} height={140}/>
              {(sending || receiving) && <g className="device-activity-badge" aria-hidden="true">
                <rect x="-48" y="-168" width="96" height="19" rx="5" fill="#16182b" stroke={activeColor}/>
                <text x="0" y="-155" textAnchor="middle" fill={activeColor}>
                  {sending && receiving ? activeEventIsComplete ? 'PROCESSED' : 'PROCESSING'
                    : sending ? activeEventIsComplete ? 'SENT' : 'SENDING'
                      : activeEventIsComplete ? 'RECEIVED' : 'RECEIVING'}
                </text>
              </g>}
              <rect className="device-caption" x={caption.left - node.x} y={caption.top - node.y}
                width={caption.right - caption.left} height={caption.bottom - caption.top} rx="8"/>
              <text x="0" y="26" textAnchor="middle" className="device-label">
                {nameLines.map((line,index) => <tspan key={index} x="0" dy={index === 0 ? 0 : 24}>{line}</tspan>)}
              </text>
              <text x="0" y={nameLines.length * 24 + 32} textAnchor="middle" className="device-ip">
                {address}
              </text>
            </g>
          )
        })}
      </g>
      {activeEvent && packetPath && <PacketAnimation key={activeEvent.id} path={packetPath}
        progress={hop.progress} color={activeColor}/>}
    </svg>
  )
}
