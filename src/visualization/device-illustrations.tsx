import { memo, useId } from 'react'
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

export const DeviceIllustration = memo(function DeviceIllustration({ kind,x,y,width,height,className }:Props) {
  const color = DEVICE_COLORS[kind]
  const id = `device-${useId().replace(/:/g,'')}`
  const material = (name:string) => `url(#${id}-${name})`
  const edge = { stroke:'#53657b',strokeWidth:.8,strokeLinejoin:'round' as const }
  const detail = { fill:'none',stroke:'#9cadc1',strokeWidth:.8,strokeLinecap:'round' as const,strokeLinejoin:'round' as const }
  let drawing

  switch (kind) {
    case 'computer':
    case 'recipient':
    case 'laptop':
    case 'outlookDesktop':
      drawing = kind === 'laptop' || kind === 'outlookDesktop'
        ? <g {...edge}>
            <path d="m27 13 51-8 5 40-51 10z" fill={material('side')}/>
            <path d="m30 14 46-7 4 36-46 9z" fill="#192638"/>
            <path d="m34 18 38-6 3 26-38 7z" fill={material('screen')}/>
            <path d="m35 19 36-5-32 26z" fill="#d2f3ff" opacity=".12" stroke="none"/>
            <path d="m32 55 51-10 23 14-52 15-38-12v-3z" fill={material('side')}/>
            <path d="m32 52 50-9 24 16-52 12-38-12z" fill={material('metal')}/>
            <path d="m39 54 38-7 16 10-39 9-24-8z" fill="#233247"/>
            <path d="m43 54 31-6m-36 10 43-9m-36 12 43-9m-35-2 12 10m-3-12 12 10m-3-12 12 10" {...detail} stroke="#52657b"/>
            <path d="m50 65 12-3 8 3-13 3z" fill="#8496ac" stroke="#667b93"/>
            {kind === 'outlookDesktop' && <g stroke="#c9f3ff" strokeWidth="1.2"><path d="m45 25 19-3 1 14-19 4z" fill="#137ac0"/><path d="m46 26 10 5 8-8" fill="none"/></g>}
          </g>
        : <g {...edge}>
            <path d="m18 13 52-7 3 43-53 9-3-3z" fill={material('metal')}/>
            <path d="m21 16 47-6 2 36-47 8z" fill="#142132" stroke="#101c2a"/>
            <path d="m25 20 39-5 2 27-40 7z" fill={material('screen')} stroke="#426681"/>
            <path d="m26 21 37-5-35 29z" fill="#d2f3ff" opacity=".12" stroke="none"/>
            <path d="m40 55 11-2 1 10-11 3z" fill={material('side')}/>
            <path d="m30 66 18-5 17 5-19 5-17-3z" fill={material('metal')}/>
            <path d="m78 28 17-5 11 5-18 5z" fill={material('metal')}/>
            <path d="m78 28 10 5v38l-10-5z" fill={material('side')}/>
            <path d="m88 33 18-5v37l-18 6z" fill={material('front')}/>
            <path d="m91 37 11-3v4l-11 3zm0 8 11-3" fill="#0b1420" stroke="#64758a"/>
            {[0,1,2,3].map(row => <path key={row} d={`m91 ${51+row*3} 11-3`} stroke="#101b29" strokeWidth="1.4"/>)}
            <circle cx="97" cy="43" r="1.3" fill={color} stroke="none"/>
            <path d="m22 74 40-8 16 7-41 10-17-6z" fill={material('metal')}/>
            <path d="m27 74 33-6 10 5-34 7z" fill="#243347"/>
            <path d="m29 75 33-6m-26 8 32-6m-23 0 7 5m2-7 7 5" {...detail} stroke="#71839a"/>
            <ellipse cx="83" cy="76" rx="5" ry="3" fill={material('metal')} transform="rotate(-16 83 76)"/>
            <path d="m82 74 2 3" stroke="#455b73"/>
            {kind === 'recipient'
              ? <path d="m34 32 7 5 13-13" fill="none" stroke="#9dffe2" strokeWidth="2.5"/>
              : <g fill="#b9e8ff" stroke="none" opacity=".75"><path d="m30 26 16-2v2l-16 2zm0 5 25-4v1l-25 4zm0 5 20-3v1l-20 3z"/></g>}
          </g>
      break
    case 'router':
    case 'switch':
      drawing = <g {...edge}>
        {kind === 'router' && <g stroke="#90a5ba" strokeWidth="3.5" strokeLinecap="round"><path d="M37 38V12m40 17V6"/><path d="M37 36V14m40 13V8" stroke="#243449" strokeWidth="1.5"/></g>}
        <path d="m17 39 51-17 39 18-52 19z" fill={material('metal')}/>
        <path d="m17 39 38 20v17L17 56z" fill={material('side')}/>
        <path d="m107 40-52 19v17l52-19z" fill={material('front')}/>
        <path d="m20 43 31 16v5L20 48z" fill="#243448" stroke="none"/>
        {[0,1,2,3,4,5].map(index => <path key={index} d={`m${23+index*4} ${49+index*2}v5`} stroke="#0c1622" strokeWidth="1.5"/>)}
        {[0,1,2,3,4,5].map(index => <g key={index}>
          <path d={`m${60+index*7} ${60-index*2.5} 5-1.8v6l-5 1.8z`} fill="#0a1421" stroke="#7b8fa6" strokeWidth=".6"/>
          <path d={`m${61+index*7} ${65-index*2.5} 3-1`} stroke="#c49f61" strokeWidth="1.2"/>
          <circle cx={62+index*7} cy={69-index*2.5} r=".8" fill={index === 4 ? '#f0ba61' : '#68e6b5'} stroke="none"/>
        </g>)}
        <path d="m34 39 27-9 12 6-27 9z" fill={color} opacity=".2" stroke="none"/>
        <path d="m46 37 10-3m-7 0 7 0-3 3m7 1-10 3m3-3-3 3h7" fill="none" stroke={color} strokeWidth="1.2"/>
        <path d="m20 55 30 16m8 2 46-16" stroke="#7d91a8" strokeOpacity=".4"/>
      </g>
      break
    case 'firewall':
    case 'gateway':
    case 'proofpointGateway':
    case 'mimecastGateway':
    case 'ciscoGateway':
      drawing = <g {...edge}>
        <path d="m17 34 52-15 36 17-52 17z" fill={material('metal')}/>
        <path d="m17 34 36 19v24L17 58z" fill={material('side')}/>
        <path d="m105 36-52 17v24l52-19z" fill={material('front')}/>
        <path d="m19 36 32 17v4L19 40zm36 19 48-16v4L55 59z" fill={color} stroke="none"/>
        {[0,1,2,3,4].map(index => <path key={index} d={`m${24+index*5} ${45+index*2.5}v8`} stroke="#0a1420" strokeWidth="2"/>)}
        <path d="m60 61 19-6v9l-19 6z" fill="#0c2130" stroke="#6c8198"/>
        <path d="m63 62 12-4m-12 7 8-2" stroke={color} strokeWidth="1.1"/>
        {[0,1].map(index => <g key={index}><path d={`m${84+index*8} ${54-index*2.5} 5-1.6v7l-5 1.6z`} fill="#101b27" stroke="#8a9ab0"/><circle cx={86+index*8} cy={65-index*2.5} r="1" fill="#78e0b0" stroke="none"/></g>)}
        <path d="m69 13 15-7 16 8v14c0 10-8 18-16 23-8-5-15-12-15-22z" fill={material('accent')} stroke={color} strokeWidth="1.2"/>
        <path d="m73 16 11-5 12 6v11c0 7-6 14-12 18-6-4-11-10-11-18z" fill="#142437" stroke="#d8e6f4" strokeOpacity=".5"/>
        {kind === 'firewall'
          ? <g fill={color} stroke="none"><path d="M77 21h6v4h-6zm8 0h6v4h-6zm-8 6h10v4H77zm12 0h3v4h-3zm-11 6h5v4h-5zm7 0h5v4h-5z"/></g>
          : <g fill="none" stroke="#ffdda5" strokeWidth="1.4"><path d="M77 22h15v12H77z"/><path d="m77 22 7 6 8-6"/></g>}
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
      drawing = <g {...edge}>
        <path d="m27 17 36-12 42 17-36 13z" fill={material('metal')}/>
        <path d="m27 17 42 18v51L27 68z" fill={material('side')}/>
        <path d="m105 22-36 13v51l36-14z" fill={material('front')}/>
        <path d="m31 24 33 14v40L31 64z" fill="#152233" stroke="#61768d"/>
        {[0,1,2,3,4,5].map(row => <path key={row} d={`m35 ${30+row*5} 25 11`} stroke="#080f18" strokeWidth="2"/>)}
        <path d="m72 37 30-11v43L72 81z" fill="#101a28" stroke="#8c9cb0"/>
        {[0,1,2].map(row => <g key={row}>
          <path d={`m75 ${40+row*13} 24-9v10l-24 9z`} fill={material('bay')} stroke="#536b83"/>
          <path d={`m78 ${42+row*13}v5m18 ${-12}v5`} stroke="#a1b1c2" strokeWidth="1.5"/>
          {[0,1,2].map(vent => <path key={vent} d={`m82 ${41+row*13+vent*2} 8-3`} stroke="#101b29" strokeWidth="1.1"/>)}
          <circle cx="94" cy={39+row*13} r="1" fill={row === 1 ? '#75e3b2' : color} stroke="none"/>
        </g>)}
        <path d="m29 18 38 16m4 0 32-11" stroke="#c3d1df" strokeOpacity=".65"/>
        <path d="m29 66 38 16v4L29 70zm42 16 32-12v4L71 86z" fill="#0a1320" stroke="none"/>
        <g transform="translate(34 37) skewY(24)">
          <rect width="25" height="16" rx="2" fill="#101a2b" stroke={color} strokeWidth=".7"/>
          <text x="12.5" y="10.5" fill={color} stroke="none" textAnchor="middle" fontFamily="Segoe UI, sans-serif" fontSize="5.5" fontWeight="700">
            {({dns:'DNS',rootDns:'ROOT',tldDns:'TLD',authoritativeDns:'AUTH',mailServer:'SMTP',serverRack:'RACK',exchangeServer:'EXCH',edgeTransport:'EDGE'} as const)[kind]}
          </text>
        </g>
        <circle cx="61" cy="72" r="1.4" fill="#7af0c1" stroke="none"/>
      </g>
      break
    case 'internetCloud':
    case 'cloud':
    case 'exchangeOnline':
    case 'eop':
      drawing = <g {...edge}>
        <path d="M31 65h61a18 18 0 0 0 3-36 27 27 0 0 0-51-6 21 21 0 0 0-13 42Z" fill={material('side')} stroke="#566f8c"/>
        <path d="M27 59h61a18 18 0 0 0 3-36 27 27 0 0 0-51-6 21 21 0 0 0-13 42Z" fill={material('cloud')} stroke="#b7cde4" strokeWidth="1.2"/>
        <path d="M18 37c0-9 10-16 21-13 5-18 31-22 42-5" fill="none" stroke="#f4faff" strokeWidth="1.5" strokeOpacity=".7"/>
        {kind === 'internetCloud'
          ? <g fill="none" stroke="#236190" strokeWidth="1.3"><circle cx="62" cy="37" r="15" fill="#86c7eb" fillOpacity=".4"/><path d="M47 37h30m-15-15a22 22 0 0 1 0 30m0-30a22 22 0 0 0 0 30m-12-20c8 5 16 5 24 0m-24 10c8-5 16-5 24 0"/></g>
          : kind === 'eop'
            ? <g><path d="m61 25 16 6v13c0 10-8 18-16 23-8-5-16-13-16-23V31z" fill={material('accent')} stroke="#e0d5ff" strokeWidth="1.2"/><path d="m61 30 12 4v10c0 7-6 14-12 18-6-4-12-11-12-18V34z" fill="#35315c" stroke="none"/><path d="m54 43 5 5 11-12" fill="none" stroke="#d2c4ff" strokeWidth="2.5"/></g>
            : <g><rect x="44" y="34" width="36" height="28" rx="3" fill={material('front')} stroke="#547b9f"/><path d="M48 40h28v8H48zm0 11h28v7H48z" fill="#213954" stroke="#7e9fbd"/><path d="M51 43h15m-15 11h15" stroke="#93b9db"/><circle cx="72" cy="44" r="1.4" fill="#79ecc2" stroke="none"/><circle cx="72" cy="55" r="1.4" fill="#79ecc2" stroke="none"/></g>}
      </g>
      break
    case 'mailbox':
      drawing = <g {...edge}>
        <path d="m23 24 40-13 38 17-40 15z" fill={material('metal')}/>
        <path d="m23 24 38 19v39L23 63z" fill={material('side')}/>
        <path d="m101 28-40 15v39l40-16z" fill={material('front')}/>
        <path d="m27 31 29 14v29L27 60z" fill="#182838"/>
        <ellipse cx="41" cy="52" rx="10" ry="13" fill="#0c1824" stroke="#42586e" transform="rotate(-24 41 52)"/>
        <path d="m34 46 14 14m-14-11 11 13m-8-17 12 12m-16-4 9-10" stroke="#344b60" strokeWidth="1.5"/>
        {[0,1,2,3].map(index => <g key={index}>
          <path d={`m${66+index*8} ${45-index*3} 6-2v29l-6 2z`} fill={material('bay')} stroke="#71869c"/>
          <path d={`m${68+index*8} ${49-index*3}v18`} stroke="#132334" strokeWidth="2"/>
          <circle cx={69+index*8} cy={70-index*3} r="1" fill={color} stroke="none"/>
        </g>)}
        <path d="m42 23 14-5 15 7-15 5z" fill={color} opacity=".25" stroke="none"/>
        <path d="m45 23 11 5 12-4m-12-3v7" fill="none" stroke={color} strokeWidth="1.1"/>
      </g>
      break
  }

  return (
    <svg x={x} y={y} width={width} height={height} viewBox="0 0 120 90" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-metal`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#d0dbe6"/><stop offset=".45" stopColor="#8fa2b8"/><stop offset="1" stopColor="#52677f"/>
        </linearGradient>
        <linearGradient id={`${id}-side`} x1="0" y1="0" x2="1" y2=".6">
          <stop stopColor="#53677e"/><stop offset=".5" stopColor="#2b3c51"/><stop offset="1" stopColor="#172537"/>
        </linearGradient>
        <linearGradient id={`${id}-front`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#658098"/><stop offset=".35" stopColor="#354a62"/><stop offset="1" stopColor="#1c2b3e"/>
        </linearGradient>
        <linearGradient id={`${id}-bay`} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#72869c"/><stop offset=".45" stopColor="#344960"/><stop offset="1" stopColor="#25374d"/>
        </linearGradient>
        <linearGradient id={`${id}-screen`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#102d4b"/><stop offset=".55" stopColor="#125d88"/><stop offset="1" stopColor={color}/>
        </linearGradient>
        <linearGradient id={`${id}-accent`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor={color}/><stop offset="1" stopColor="#26394f"/>
        </linearGradient>
        <linearGradient id={`${id}-cloud`} x1=".2" y1="0" x2=".8" y2="1">
          <stop stopColor="#eff7ff"/><stop offset=".45" stopColor="#b0c9e2"/><stop offset="1" stopColor="#6084ad"/>
        </linearGradient>
      </defs>
      {drawing}
    </svg>
  )
})
