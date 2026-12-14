import type { TopologyNode } from './isometric-projection'

export type Bounds = { left:number; right:number; top:number; bottom:number }
export type PortSide = -1 | 1
export const CONNECTION_CLEARANCE = 22

export function nodeLabelLines(name:string,maxCharacters=18):string[] {
  if (!Number.isInteger(maxCharacters) || maxCharacters < 1) throw new RangeError('Label width must be a positive integer')
  const lines:string[] = []
  for (const word of name.trim().split(/\s+/)) {
    for (let offset = 0; offset < Math.max(1,word.length); offset += maxCharacters) {
      const part = word.slice(offset,offset + maxCharacters)
      const last = lines.length - 1
      if (last >= 0 && `${lines[last]} ${part}`.length <= maxCharacters) lines[last] += ` ${part}`
      else lines.push(part)
    }
  }
  return lines
}

export function nodeAddress(node:TopologyNode):string {
  return node.step.publicIp === 'Not applicable' ? 'Logical service'
    : node.step.publicIp === 'Managed service; not shown' ? 'Managed service' : node.step.publicIp
}

export function nodeArtBounds(node:TopologyNode):Bounds {
  const rack = ['mailServer','dns','rootDns','tldDns','authoritativeDns','serverRack','exchangeServer','edgeTransport'].includes(node.step.kind)
  const cloud = ['internetCloud','cloud','exchangeOnline','eop'].includes(node.step.kind)
  return {
    left:node.x - (rack ? 50 : cloud ? 82 : 66),
    right:node.x + (cloud ? 80 : 70),
    top:node.y - 136,bottom:node.y - 8,
  }
}

export function nodeLabelBounds(node:TopologyNode):Bounds {
  const lines = nodeLabelLines(node.step.name)
  // Match the topology's 20px name, 17px address, and 24px line spacing.
  const halfWidth = Math.max(...lines.map(line => line.length * 6.4),nodeAddress(node).length * 5.4) + 4
  return {
    left:node.x - halfWidth,right:node.x + halfWidth,
    top:node.y + 6,bottom:node.y + lines.length * 24 + 38,
  }
}

export function nodeObstacles(node:TopologyNode):Bounds[] {
  return [
    nodeArtBounds(node),nodeLabelBounds(node),
    { left:node.x - 78,right:node.x + 78,top:node.y - 40,bottom:node.y + 18 },
    { left:node.x - 52,right:node.x + 52,top:node.y - 174,bottom:node.y - 146 },
  ]
}

export function nodePort(node:TopologyNode,side:PortSide) {
  const bounds = nodeArtBounds(node)
  const cloud = ['internetCloud','cloud','exchangeOnline','eop'].includes(node.step.kind)
  return {
    x:(side === -1 ? bounds.left : bounds.right) + side * CONNECTION_CLEARANCE,
    y:node.y - (cloud ? 80 : 64),
  }
}
