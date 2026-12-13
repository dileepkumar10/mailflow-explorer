import { useLayoutEffect, useRef } from 'react'

type Props = { path:string; progress:number; color?:string }

export function PacketAnimation({ path,progress,color='#7ce3ff' }:Props) {
  const routeRef = useRef<SVGPathElement>(null)
  const packetRef = useRef<SVGCircleElement>(null)

  useLayoutEffect(() => {
    const route = routeRef.current
    const packet = packetRef.current
    if (!route || !packet) return
    const point = route.getPointAtLength(route.getTotalLength() * Math.max(0,Math.min(progress,1)))
    packet.setAttribute('cx',String(point.x))
    packet.setAttribute('cy',String(point.y))
  },[path,progress])

  return (
    <g className="mail-packet">
      <path ref={routeRef} d={path} fill="none" stroke="none" aria-hidden="true"/>
      <circle ref={packetRef} r="7" fill={color} stroke="#e5fbff" strokeWidth="1.5"/>
    </g>
  )
}
