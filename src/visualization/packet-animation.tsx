import { useLayoutEffect, useRef } from 'react'

type Props = { path:string; progress:number; color?:string }

export function PacketAnimation({ path,progress,color='#7ce3ff' }:Props) {
  const routeRef = useRef<SVGPathElement>(null)
  const packetRef = useRef<SVGGElement>(null)
  const lengthRef = useRef({ path:'',length:0 })

  useLayoutEffect(() => {
    const route = routeRef.current
    const packet = packetRef.current
    if (!route || !packet) return
    if (lengthRef.current.path !== path) {
      lengthRef.current = { path,length:route.getTotalLength() }
    }
    const distance = lengthRef.current.length * Math.max(0,Math.min(progress,1))
    const point = route.getPointAtLength(distance)
    const before = route.getPointAtLength(Math.max(0,distance - 2))
    const after = route.getPointAtLength(Math.min(lengthRef.current.length,distance + 2))
    const angle = Math.atan2(after.y - before.y,after.x - before.x) * 180 / Math.PI
    packet.setAttribute('transform',`translate(${point.x} ${point.y}) rotate(${angle})`)
    packet.setAttribute('opacity','1')
  },[path,progress])

  return (
    <g className="mail-packet">
      <path ref={routeRef} d={path} fill="none" stroke={color} strokeWidth="3"
        pathLength="100" strokeDasharray={`${Math.max(0,Math.min(progress,1)) * 100} 100`}
        strokeLinecap="round" opacity=".7" aria-hidden="true"/>
      <g ref={packetRef} opacity="0" data-packet-progress={progress}>
        <circle r="13" fill={color} opacity=".15"/>
        <rect x="-10" y="-7" width="20" height="14" rx="3" fill={color} stroke="#e5fbff" strokeWidth="1.2"/>
        <path d="m-7-4 7 5 7-5" fill="none" stroke="#092236" strokeWidth="1.5" strokeLinejoin="round"/>
        <circle cx="15" cy="0" r="2" fill={color}/>
      </g>
    </g>
  )
}
