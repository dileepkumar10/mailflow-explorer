import type { CSSProperties } from 'react'
import { ArrowRight, Cpu } from 'lucide-react'
import { PROTOCOL_COLORS, PROTOCOL_OSI_LAYERS, type SimulationEvent } from './simulation-types'
import type { SimulationStatus } from './simulation-clock'

type Props = {
  event:SimulationEvent
  total:number
  progress:number
  status:SimulationStatus
  started:boolean
  completed:boolean
}

export function FlowActivity({ event,total,progress,status,started,completed }:Props) {
  const local = event.sourceId === event.destinationId
  const direction = local ? 'LOCAL PROCESSING' : event.direction.toUpperCase()
  const phase = status === 'failed' ? 'Flow stopped'
    : status === 'completed' ? 'Flow complete'
      : completed ? 'Event complete'
        : status === 'playing' ? local ? 'Processing' : 'In flight'
          : started ? 'Paused' : 'Ready to send'
  const percent = Math.round(Math.max(0,Math.min(progress,1)) * 100)
  const layer = PROTOCOL_OSI_LAYERS[event.protocol]

  return (
    <section className={`flow-activity direction-${local ? 'local' : event.direction}`}
      aria-label="Current exchange" data-event-id={event.id} data-direction={local ? 'local' : event.direction}
      style={{ '--event-color':PROTOCOL_COLORS[event.protocol] } as CSSProperties}>
      <div className="activity-heading" role="status" aria-live="polite" aria-atomic="true">
        <span className="activity-protocol">{event.protocol}</span>
        <strong className="activity-direction">{direction}</strong>
        <span className="activity-osi" title={layer.description}
          aria-label={`OSI layer: ${layer.name} (Layer ${layer.number})`}>
          <span>OSI LAYER</span><strong>{layer.name}</strong><small>L{layer.number}</small>
        </span>
        <span className={`activity-phase ${status}`}>{phase}</span>
        <span className="activity-count">{event.index + 1} / {total}</span>
      </div>
      <div className="activity-route">
        <div><span>{local ? 'PROCESSING ON' : 'FROM'}</span><strong>{event.source.step.name}</strong><small>{event.source.step.hostname}</small></div>
        {local ? <Cpu size={21} aria-hidden="true"/> : <>
          <ArrowRight size={24} aria-label="to"/>
          <div><span>TO</span><strong>{event.destination.step.name}</strong><small>{event.destination.step.hostname}</small></div>
        </>}
      </div>
      <div className="activity-command"><span>{event.info}</span><code>{event.command}</code></div>
      <div className="activity-progress" role="progressbar" aria-label="Current event progress"
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
        <span style={{ width:`${percent}%` }}/>
      </div>
    </section>
  )
}
