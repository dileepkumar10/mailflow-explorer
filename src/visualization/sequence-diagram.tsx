import { useEffect, useRef } from 'react'
import { DeviceIllustration } from './device-illustrations'
import { PROTOCOL_COLORS } from './simulation-types'
import type { ScenarioGraph } from './scenario-graph'
import type { InfrastructureVisibility } from './simulation-clock'
import { nodeLabelLines } from './node-geometry'

type Props = {
  graph:ScenarioGraph
  activeIndex:number
  discoveredNodeIds:readonly string[]
  completedEventIndexes:readonly number[]
  eventStarted:boolean
  nodeVisibility:ReadonlyMap<string,InfrastructureVisibility>
  onSelectNode:(nodeId:string)=>void
  onSelectEvent:(index:number)=>void
}

const LANE_GAP = 174
const ROW_GAP = 82

export function SequenceDiagram({
  graph,activeIndex,discoveredNodeIds,completedEventIndexes,eventStarted,nodeVisibility,onSelectNode,onSelectEvent,
}:Props) {
  const discovered = new Set(discoveredNodeIds)
  const visibleNodes = graph.nodes.filter(node => discovered.has(node.id))
  const completed = new Set(completedEventIndexes)
  const visibleEvents = graph.events.filter((event,index) =>
    completed.has(index) || (index === activeIndex && eventStarted))
  const lanes = visibleNodes.map(node => ({
    node,nameLines:nodeLabelLines(node.step.name,20),hostLines:nodeLabelLines(node.step.hostname,22),
  }))
  const nameRows = Math.max(1,...lanes.map(lane => lane.nameLines.length))
  const hostRows = Math.max(1,...lanes.map(lane => lane.hostLines.length))
  const hostY = 100 + nameRows * 18 + 4
  const lifelineTop = hostY + (hostRows - 1) * 16 + 18
  const width = Math.max(720,(visibleNodes.length + 1) * LANE_GAP)
  let nextRowY = lifelineTop + 30
  const rows = visibleEvents.map(event => {
    const direction = event.sourceId === event.destinationId ? 'LOCAL' : event.direction.toUpperCase()
    const label = `${event.time} · ${event.protocol} · ${direction} · ${event.info}`
    const lines = nodeLabelLines(label,Math.floor((width - 32) / 7.5))
    const firstLineY = nextRowY - 7
    const rowY = nextRowY + (lines.length - 1) * 18
    nextRowY = rowY + ROW_GAP
    return { event,lines,firstLineY,rowY }
  })
  const height = nextRowY + 24
  const laneX = (index:number) => LANE_GAP * (index + .5)
  const laneById = new Map(visibleNodes.map((node,index) => [node.id,index]))
  const activeNodes = new Set(eventStarted ? graph.events[activeIndex]?.pathNodeIds ?? [] : [])
  const containerRef = useRef<HTMLDivElement>(null)
  const activeRow = visibleEvents.findIndex(event => event.index === activeIndex)
  const activeEvent = graph.events[activeIndex]
  const sourceLane = laneById.get(activeEvent?.sourceId)
  const targetLane = laneById.get(activeEvent?.destinationId)
  useEffect(() => {
    const container = containerRef.current
    if (!container || activeRow < 0 || sourceLane === undefined || targetLane === undefined) return
    const y = rows[activeRow].rowY
    if (y < container.scrollTop + 28 || y + 40 > container.scrollTop + container.clientHeight) {
      container.scrollTop = Math.max(0,y - container.clientHeight / 2)
    }
    const x = (laneX(sourceLane) + laneX(targetLane)) / 2
    if (x < container.scrollLeft + 40 || x > container.scrollLeft + container.clientWidth - 40) {
      container.scrollLeft = Math.max(0,x - container.clientWidth / 2)
    }
  },[activeIndex,activeRow,sourceLane,targetLane,lifelineTop,width])

  return (
    <div className="sequence-canvas" ref={containerRef}>
      <svg
        className="sequence-svg"
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="application"
        aria-label="Chronological mail-flow sequence diagram"
      >
        <defs>
          {(['DNS','TCP','TLS','SMTP','HTTPS','Internal','IP'] as const).map(protocol => (
            <marker key={protocol} id={`sequence-dot-${protocol.toLowerCase()}`}
              viewBox="0 0 10 10" refX="5" refY="5" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse">
              <circle cx="5" cy="5" r="3.5" fill={PROTOCOL_COLORS[protocol]}/>
            </marker>
          ))}
        </defs>
        <rect width={width} height={height} fill="#111425"/>
        {lanes.map(({ node,nameLines,hostLines },index) => {
          const x = laneX(index)
          const current = activeNodes.has(node.id)
          const state = nodeVisibility.get(node.id) ?? 'visible'
          return (
            <g key={node.id} className={`sequence-lane node-state-${state} ${current ? 'current' : ''}`}
              data-node-state={state}
              role="button" tabIndex={0} aria-label={`Select ${node.step.name}`}
              onClick={() => onSelectNode(node.id)}
              onKeyDown={event => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onSelectNode(node.id)
                }
              }}>
              <DeviceIllustration kind={node.step.kind} x={x - 37} y={28} width={74} height={56}/>
              <text x={x} y="100" textAnchor="middle" className="sequence-lane-label">
                <title>{node.step.name}</title>
                {nameLines.map((line,lineIndex) => <tspan key={lineIndex} x={x}
                  dy={lineIndex === 0 ? 0 : 18}>{line}</tspan>)}
              </text>
              <text x={x} y={hostY} textAnchor="middle" className="sequence-lane-host">
                <title>{node.step.hostname}</title>
                {hostLines.map((line,lineIndex) => <tspan key={lineIndex} x={x}
                  dy={lineIndex === 0 ? 0 : 16}>{line}</tspan>)}
              </text>
              <path d={`M${x} ${lifelineTop}V${height}`} className="sequence-lifeline"/>
            </g>
          )
        })}
        {rows.map(({ event,lines,firstLineY,rowY }) => {
          const sourceIndex = laneById.get(event.sourceId)
          const targetIndex = laneById.get(event.destinationId)
          if (sourceIndex === undefined || targetIndex === undefined) return null
          const sourceX = laneX(sourceIndex)
          const targetX = laneX(targetIndex)
          const isActive = event.index === activeIndex
            && (eventStarted || completed.has(activeIndex))
          const color = PROTOCOL_COLORS[event.protocol]
          const marker = `url(#sequence-dot-${event.protocol.toLowerCase()})`
          const command = event.command.length > 96 ? `${event.command.slice(0,93)}...` : event.command
          const halfWidth = Math.min(width / 2 - 12,command.length * 3.4)
          const textX = Math.max(halfWidth + 12,Math.min(width - halfWidth - 12,(sourceX + targetX) / 2))
          return (
            <g key={event.id} className={`sequence-event ${isActive ? 'active' : ''}`}
              role="button" tabIndex={0} aria-label={`Select event ${event.index + 1}: ${event.info}`}
              onClick={() => onSelectEvent(event.index)}
              onKeyDown={keyboardEvent => {
                if (keyboardEvent.key === 'Enter' || keyboardEvent.key === ' ') {
                  keyboardEvent.preventDefault()
                  onSelectEvent(event.index)
                }
              }}>
              <text x="16" y={firstLineY} className="sequence-message-label">
                {lines.map((line,lineIndex) => <tspan key={lineIndex} x="16"
                  dy={lineIndex === 0 ? 0 : 18}>{line}</tspan>)}
              </text>
              {(
                <path d={sourceX === targetX
                  ? `M${sourceX} ${rowY + 1}h28v16h-28`
                  : `M${sourceX} ${rowY + 9}H${targetX}`}
                  className={`sequence-message-line ${isActive ? 'active' : ''}`}
                  style={{ stroke:color }} markerEnd={marker}/>
              )}
              <text x={textX} y={rowY + 34} textAnchor="middle"
                className="sequence-command-label"><title>{event.command}</title>{command}</text>
              <path d={`M12 ${rowY + 54}H${width - 12}`} className="sequence-row-divider"/>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
