import type { EquipmentKind } from '../workspaceData'

export const DEVICE_COLORS:Record<EquipmentKind,string> = {
  computer:'#56b9f4', laptop:'#56b9f4', outlookDesktop:'#56b9f4', recipient:'#55d6b1',
  mailServer:'#73a7ff', dns:'#a78bfa', rootDns:'#9d8bff', tldDns:'#b191ff', authoritativeDns:'#c099ff',
  router:'#4fc6d7', switch:'#4fc6d7', firewall:'#fb7185', gateway:'#f5ad55',
  proofpointGateway:'#f4ad62', mimecastGateway:'#e9a365', ciscoGateway:'#f08c62',
  serverRack:'#64a9ea', exchangeServer:'#64a9ea', edgeTransport:'#7bb9e9',
  internetCloud:'#6f96ff', cloud:'#8ab4ff', exchangeOnline:'#6da7ff', eop:'#b493ff',
  mailbox:'#55d6b1',
}

type Props = {
  kind:EquipmentKind
  x?:number
  y?:number
  width?:number
  height?:number
  className?:string
}

export function DeviceIllustration({ kind, x, y, width, height, className }:Props) {
  const color = DEVICE_COLORS[kind]
  const line = { fill:'none', stroke:color, strokeWidth:1.7, strokeLinecap:'round' as const, strokeLinejoin:'round' as const }

  let drawing
  switch (kind) {
    case 'computer':
    case 'recipient':
    case 'laptop':
    case 'outlookDesktop':
      drawing = kind === 'laptop' || kind === 'outlookDesktop'
        ? <g {...line}>
            <path d="m28 12 49-7 5 38-50 9z" fill={color} fillOpacity=".08"/>
            <path d="m34 17 38-5 3 26-38 6zM32 52l50-9 22 15-51 12-37-11z"/>
            <path d="m42 54 28-5 13 8-29 6zM50 57l23-4m-17 7 23-5m-31 0 5 3"/>
            {kind === 'outlookDesktop' && <path d="m51 24 13 4v9l-13 6-13-6v-9zM44 32l7 4 7-4"/>}
          </g>
        : <g {...line}>
            <path d="m18 13 52-7 2 43-53 8z" fill={color} fillOpacity=".08"/>
            <path d="m24 18 40-5 2 30-40 6zM44 57l19-3 13 9-30 6-29-8 12-4m15 0v9m-15-9 29 8"/>
            <path d="m78 28 23-3v37l-23 4zM83 34l13-2m-13 8 13-2m-13 8 13-2m-7 9h1"/>
            {kind === 'recipient' && <path d="m29 29 11 8 11-11m-21 7 10 8 11-8"/>}
          </g>
      break
    case 'router':
      drawing = <g {...line}>
        <path d="m22 39 48-15 36 17-49 17z" fill={color} fillOpacity=".1"/>
        <path d="m22 39 35 19v20L22 59zm84 2L57 58v20l49-17z"/>
        <path d="m30 43 48-15m-38 24 34-11m-23 17v6m10-10v6m10-10v6m-36-44v25m22-32v24"/>
        <path d="m33 20 7-7 7 7m8-6 7-7 7 7"/>
      </g>
      break
    case 'switch':
      drawing = <g {...line}>
        <path d="m18 40 48-20 38 18-49 21z" fill={color} fillOpacity=".1"/>
        <path d="m18 40 37 19v16L18 56zm86-2L55 59v16l49-19z"/>
        {[31,42,53,64,75].map((cx,index)=><circle key={cx} cx={cx} cy={38-index*1.5} r="1.7" fill={color}/>)}
      </g>
      break
    case 'firewall':
      drawing = <g {...line}>
        <path d="m21 25 51-9 29 15-52 10z" fill={color} fillOpacity=".08"/>
        <path d="m21 25 28 16v34L21 59zm80 6L49 41v34l52-19z"/>
        <path d="m26 39 19 11m-19 1 19 11m12-18 17 10m-17 1 17 10m-17-23v10m28-15v10m-28 2v10m28-15v10m-45-4 17 10"/>
        <path d="m53 15 13-8 13 5-13 8z"/>
      </g>
      break
    case 'gateway':
    case 'proofpointGateway':
    case 'mimecastGateway':
    case 'ciscoGateway':
      drawing = <g {...line}>
        <path d="m17 31 52-12 36 17-52 13z" fill={color} fillOpacity=".1"/>
        <path d="m17 31 36 18v27L17 58zm88 5L53 49v27l52-18z"/>
        <path d="m25 37 25 12v18L25 55zm35 16 21-5v12l-21 5z"/>
        <circle cx="92" cy="50" r="2" fill={color}/>
        <path d="m81 15 11-5 11 5v8c0 8-6 13-11 16-5-3-11-8-11-16z"/>
        {kind === 'proofpointGateway' && <path d="m87 23 4 4 7-8"/>}
        {kind === 'mimecastGateway' && <path d="m87 20 10 10m0-10L87 30"/>}
        {kind === 'ciscoGateway' && <path d="M85 22h13m-13 4h13m-13 4h13"/>}
      </g>
      break
    case 'mailServer':
    case 'dns':
    case 'rootDns':
    case 'tldDns':
    case 'authoritativeDns':
    case 'serverRack':
    case 'exchangeServer':
    case 'edgeTransport':
      drawing = <g {...line}>
        <path d="m29 17 35-12 42 17-36 13z" fill={color} fillOpacity=".12"/>
        <path d="m29 17 41 18v51L29 68zM106 22 70 35v51l36-14z"/>
        {[0,1,2].map((row)=><g key={row}>
          <path d={`m35 ${27+row*14} 32 14v10L35 ${37+row*14}z`}/>
          <path d={`m76 ${40+row*14} 25-9v10l-25 9z`}/>
          <circle cx="93" cy={39+row*14} r="1.7" fill={color}/>
        </g>)}
        {kind === 'dns' && <g><circle cx="87" cy="28" r="7"/><path d="M80 28h14m-7-7a13 13 0 0 1 0 14m0-14a13 13 0 0 0 0 14"/></g>}
        {kind === 'rootDns' && <g><path d="m82 25 7-7 7 7-7 7z"/><path d="M83 36h12"/></g>}
        {kind === 'tldDns' && <g><circle cx="89" cy="27" r="7"/><path d="M82 27h14m-7-7a13 13 0 0 1 0 14m-6-3 6 3 6-3"/></g>}
        {kind === 'authoritativeDns' && <g><path d="M82 23h12v10H82zM85 20h6v3m-6 13h7"/></g>}
        {kind === 'mailServer' && <path d="m80 19 9 6 9-6m-18 0h18v13H80z"/>}
        {kind === 'exchangeServer' && <path d="m80 19 9 6 9-6m-18 0h18v13H80zM84 55l5 4 6-8"/>}
        {kind === 'edgeTransport' && <path d="m79 24 6 5 7-5m-13 9 6-5 7 5"/>}
      </g>
      break
    case 'internetCloud':
    case 'cloud':
    case 'exchangeOnline':
    case 'eop':
      drawing = <g {...line}>
        <path d="M30 59h60a18 18 0 0 0 1-36 27 27 0 0 0-51-5 21 21 0 0 0-10 41Z" fill={color} fillOpacity=".08"/>
        {kind === 'internetCloud'
          ? <g><circle cx="62" cy="40" r="15"/><path d="M47 40h30m-15-15a22 22 0 0 1 0 30m0-30a22 22 0 0 0 0 30m-12-20c8 5 16 5 24 0m-24 10c8-5 16-5 24 0"/></g>
          : kind === 'eop'
            ? <g><path d="m61 26 15 6v12c0 10-7 17-15 22-8-5-15-12-15-22V32z"/><path d="m54 43 5 5 10-12"/></g>
            : <g><path d="M48 43h27v16H48zM52 38h19v5H52z"/><path d="M54 48h15m-15 5h15m-37 5 7-5 7 5m-7-5v12"/></g>}
      </g>
      break
    case 'mailbox':
      drawing = <g {...line}>
        <path d="m21 36 47-16 34 15-48 18z" fill={color} fillOpacity=".1"/>
        <path d="m21 36 33 17v30L21 64zm81-1L54 53v30l48-17z"/>
        <path d="m26 42 28 16 43-16m-43 16v23m-25-49 47-16 34 15"/>
        <path d="M43 27v-8a8 8 0 0 1 8-8h23a8 8 0 0 1 8 8v3"/>
      </g>
      break
  }

  return <svg x={x} y={y} width={width} height={height} viewBox="0 0 120 90" className={className} aria-hidden="true">{drawing}</svg>
}
