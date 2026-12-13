import { DeviceIllustration } from './device-illustrations'
import type { SimulationEvent } from './simulation-types'
import type { ScenarioGraph } from './scenario-graph'
import type { InfrastructureVisibility } from './simulation-clock'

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
const TOP = 152
const ROW_GAP = 62

const markerColor = (protocol:SimulationEvent['protocol']) => ({
  DNS:'#b49aff',TCP:'#f6b85d',TLS:'#c497ff',SMTP:'#58c9ee',
  HTTPS:'#6eb8ff',Internal:'#56d6ad',IP:'#4fc6d7',
}[protocol])

export function SequenceDiagram({
  graph,activeIndex,discoveredNodeIds,completedEventIndexes,eventStarted,nodeVisibility,onSelectNode,onSelectEvent,
}:Props) {
  const discovered = new Set(discoveredNodeIds)
  const visibleNodes = graph.nodes.filter(node => discovered.has(node.id))
  const completed = new Set(completedEventIndexes)
  const visibleEvents = graph.events.filter((event,index) =>
    completed.has(index) || (index === activeIndex && eventStarted))
  const width = Math.max(720,(visibleNodes.length + 1) * LANE_GAP)
  const height = TOP + visibleEvents.length * ROW_GAP + 24
  const laneX = (index:number) => LANE_GAP * (index + .5)
  const laneById = new Map(visibleNodes.map((node,index) => [node.id,index]))
  const activeNodes = new Set(eventStarted ? graph.events[activeIndex]?.pathNodeIds ?? [] : [])

  return (
    <div className="sequence-canvas">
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
            <marker key={protocol} id={`sequence-arrow-${protocol.toLowerCase()}`}
              viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7"
              orient="auto-start-reverse">
              <path d="M0 0 10 5 0 10z" fill={markerColor(protocol)}/>
            </marker>
          ))}
        </defs>
        <rect width={width} height={height} fill="#091322"/>
        {visibleNodes.map((node,index) => {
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
              <text x={x} y="100" textAnchor="middle" className="sequence-lane-label">{node.step.name}</text>
              <text x={x} y="116" textAnchor="middle" className="sequence-lane-host">{node.step.hostname}</text>
              <path d={`M${x} 130V${height}`} className="sequence-lifeline"/>
            </g>
          )
        })}
        {visibleEvents.map((event,rowIndex) => {
          const sourceIndex = laneById.get(event.sourceId)
          const targetIndex = laneById.get(event.destinationId)
          if (sourceIndex === undefined || targetIndex === undefined) return null
          const sourceX = laneX(sourceIndex)
          const targetX = laneX(targetIndex)
          const rowY = TOP + rowIndex * ROW_GAP
          const isActive = event.index === activeIndex
            && (eventStarted || completed.has(activeIndex))
          const color = markerColor(event.protocol)
          const marker = `url(#sequence-arrow-${event.protocol.toLowerCase()})`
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
              <text x="12" y={rowY - 7} className="sequence-message-label">
                {event.time} · {event.protocol} · {event.info}
              </text>
              {sourceX !== targetX && (
                <path d={`M${sourceX} ${rowY + 9}H${targetX}`}
                  className={`sequence-message-line ${isActive ? 'active' : ''}`}
                  style={{ stroke:color }} markerEnd={marker}/>
              )}
              <text x={(sourceX + targetX) / 2} y={rowY + 25} textAnchor="middle"
                className="sequence-command-label">{event.command}</text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
