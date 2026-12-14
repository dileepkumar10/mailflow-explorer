import { PROTOCOL_OSI_LAYERS, type SimulationProtocol } from './simulation-types'

const LAYER_NAMES = ['Physical','Data Link','Network','Transport','Session','Presentation','Application']

export function OsiLayerIndicator({ protocol }:{ protocol:SimulationProtocol }) {
  const active = PROTOCOL_OSI_LAYERS[protocol]
  return (
    <section className="osi-layer-indicator" aria-label={`OSI layer: ${active.name} (Layer ${active.number})`}
      title={active.description}>
      <div className="osi-layer-heading">
        <span>OSI LAYER</span>
        <strong aria-live="polite" aria-atomic="true">{active.name}</strong>
      </div>
      <ol aria-label="OSI layers">
        {LAYER_NAMES.map((name,index) => <li key={name}
          aria-label={`Layer ${index + 1}: ${name}`}
          aria-current={index + 1 === active.number ? 'true' : undefined}
          title={`Layer ${index + 1}: ${name}`}>
          {index + 1}
        </li>)}
      </ol>
    </section>
  )
}
