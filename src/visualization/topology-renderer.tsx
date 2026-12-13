import type { PointerEvent as ReactPointerEvent, RefObject, WheelEvent as ReactWheelEvent } from 'react'
import type { SimulationEvent } from './simulation-types'
import type { CameraViewBox } from './camera-controller'
import { routeEventPath, type RoutedConnection } from './connection-router'
import { DEVICE_COLORS, DeviceIllustration } from './device-illustrations'
import type { TopologyNode } from './isometric-projection'
import { PacketAnimation } from './packet-animation'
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

const labelLength = (text:string,max:number) => Math.min(max,Math.max(42,text.length * 7))
const eventColor = (protocol:SimulationEvent['protocol']) => ({
  DNS:'#b49aff',TCP:'#f6b85d',TLS:'#c497ff',SMTP:'#66dcff',
  HTTPS:'#6eb8ff',Internal:'#56d6ad',IP:'#4fc6d7',
}[protocol])

export function TopologyRenderer({
  camera,nodes,connections,activeIndex,playing,progress,eventStarted,
  discoveredNodeIds,visibleEdgeIds,activeNodeId,activeEdgeId,completedNodeIds,
  completedEventIndexes,nodeVisibility,edgeVisibility,events,svgRef,
  onSelectNode,onSelectEvent,onPointerDown,onPointerMove,onPointerUp,onWheel,
}:Props) {
  const activeEvent = events[activeIndex]
  const activeEventIsComplete = completedEventIndexes.includes(activeIndex)
  const eventAnimating = eventStarted && !activeEventIsComplete
  const activeEdges = new Set(eventAnimating ? activeEvent?.edgeIds ?? [] : [])
  const discovered = new Set(discoveredNodeIds)
  const visibleEdges = new Set(visibleEdgeIds)
  const completedNodes = new Set(completedNodeIds)
  const renderedNodes = nodes.filter(node => discovered.has(node.id))
  const renderedConnections = connections.filter(connection => visibleEdges.has(connection.id))
  const packetPath = eventAnimating && activeEvent ? routeEventPath(activeEvent.pathNodeIds,connections) : ''
  const activeColor = activeEvent ? eventColor(activeEvent.protocol) : '#66dcff'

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
          <path d="M-52 26 0 0 52 26 104 0 156 26M-52 26 0 52 52 26 104 52 156 26M0 0v52M52 0v52M104 0v52"
            fill="none" stroke="#31517b" strokeOpacity=".38" strokeWidth="1"/>
        </pattern>
        <radialGradient id="topology-vignette">
          <stop offset="0" stopColor="#162846" stopOpacity=".4"/>
          <stop offset="1" stopColor="#07101d" stopOpacity=".08"/>
        </radialGradient>
        <filter id="packet-glow" x="-300%" y="-300%" width="700%" height="700%">
          <feGaussianBlur stdDeviation="5" result="blur"/>
          <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
        <marker id="topology-arrow-default" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M0 0 10 5 0 10z" fill="#6882a5"/>
        </marker>
        {(['dns','active','complete','tcp','tls','smtp','service'] as const).map((name,index) => {
          const color = ['#b49aff',activeColor,'#56d6ad','#f6b85d','#c497ff','#66dcff','#56d6ad'][index]
          return (
            <marker key={name} id={`topology-arrow-${name}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M0 0 10 5 0 10z" fill={color}/>
            </marker>
          )
        })}
      </defs>
      <rect x={camera.x} y={camera.y} width={camera.width} height={camera.height} fill="#091322"/>
      <rect x={camera.x} y={camera.y} width={camera.width} height={camera.height} fill="url(#mailflow-isometric-grid)"/>
      <rect x={camera.x} y={camera.y} width={camera.width} height={camera.height} fill="url(#topology-vignette)"/>

      <g className="topology-connections">
        {renderedConnections.map(connection => {
          const inCurrentEvent = activeEdges.has(connection.id)
          const active = eventAnimating && connection.id === activeEdgeId
          const complete = !inCurrentEvent && events.some((event,index) =>
            completedEventIndexes.includes(index) && event.edgeIds.includes(connection.id))
          const sourcePosition = activeEvent?.pathNodeIds.indexOf(connection.sourceId) ?? -1
          const targetPosition = activeEvent?.pathNodeIds.indexOf(connection.targetId) ?? -1
          const reverse = inCurrentEvent && sourcePosition > targetPosition
          const path = reverse ? connection.reversePath : connection.path
          const state = edgeVisibility.get(connection.id) ?? 'visible'
          const color = active ? activeColor : complete ? '#56d6ad'
            : connection.edge.type === 'dns' ? '#b49aff' : '#6882a5'
          const marker = active
            ? activeEvent?.protocol === 'DNS' ? 'topology-arrow-dns'
              : activeEvent?.protocol === 'TCP' ? 'topology-arrow-tcp'
                : activeEvent?.protocol === 'TLS' ? 'topology-arrow-tls'
                  : activeEvent?.protocol === 'SMTP' ? 'topology-arrow-smtp'
                    : 'topology-arrow-service'
            : complete ? 'topology-arrow-complete'
              : connection.edge.type === 'dns' ? 'topology-arrow-dns' : 'topology-arrow-default'
          return (
            <g key={connection.id}
              className={`connection-state-${state} ${active && playing ? 'connection-active' : active ? 'connection-selected' : ''} ${active && activeEvent ? `protocol-${activeEvent.protocol.toLowerCase()} direction-${activeEvent.direction}` : ''}`}
              data-connection-state={state}>
              <path d={path} markerEnd={`url(#${marker})`}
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
        {activeEvent && packetPath && eventAnimating && (
          <g filter="url(#packet-glow)">
            <PacketAnimation key={activeEvent.id} path={packetPath}
              progress={progress} color={activeColor}/>
          </g>
        )}
      </g>

      <g className="topology-devices">
        {renderedNodes.map(node => {
          const state = nodeVisibility.get(node.id) ?? 'visible'
          const active = node.id === activeNodeId
          const complete = !active && completedNodes.has(node.id)
          const color = active ? activeColor : complete ? '#56d6ad' : DEVICE_COLORS[node.step.kind]
          const address = node.step.publicIp === 'Not applicable'
            || node.step.publicIp === 'Managed service; not shown'
            ? node.step.hostname
            : node.step.publicIp
          return (
            <g
              key={node.id}
              transform={`translate(${node.x.toFixed(1)} ${node.y.toFixed(1)})`}
              className={`topology-device node-state-${state} ${active ? 'active' : ''} ${complete ? 'complete' : ''}`}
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
              <path className="device-ground" d="m-74 0 74-25 74 25-74 25z"/>
              <ellipse className="device-shadow" cx="0" cy="3" rx="45" ry="11"/>
              <DeviceIllustration kind={node.step.kind} x={-72} y={-112} width={144} height={108}/>
              <circle cx="61" cy="-98" r="4" fill={color} className="device-status"/>
              <text x="0" y="24" textAnchor="middle" className="device-label"
                textLength={labelLength(node.step.name,160)} lengthAdjust="spacingAndGlyphs">
                {node.step.name}
              </text>
              <text x="0" y="42" textAnchor="middle" className="device-host"
                textLength={labelLength(node.step.hostname,165)} lengthAdjust="spacingAndGlyphs">
                {node.step.hostname}
              </text>
              <text x="0" y="56" textAnchor="middle" className="device-ip"
                textLength={labelLength(address,165)} lengthAdjust="spacingAndGlyphs">
                {address}
              </text>
              <text x="0" y="70" textAnchor="middle" className={`device-owner owner-${node.owner}`}>
                {node.owner.replace('-', ' ').toUpperCase()}
              </text>
            </g>
          )
        })}
      </g>
    </svg>
  )
}
