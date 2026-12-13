import { describe, expect, it } from 'vitest'
import { scenarios } from './data'

describe('mail-flow scenarios', () => {
  it('contains the four required primary flows', () => {
    expect(scenarios.map(s => s.id)).toEqual(
      expect.arrayContaining(['inbound', 'outbound', 'internal', 'hybrid-out']),
    )
  })

  it('uses unique step ids within every scenario', () => {
    for (const scenario of scenarios) {
      const ids = scenario.steps.map(step => step.id)
      expect(new Set(ids).size).toBe(ids.length)
    }
  })

  it('defines a final delivery step for inbound mail', () => {
    const inbound = scenarios.find(s => s.id === 'inbound')
    expect(inbound?.steps.at(-1)?.type).toBe('mailbox')
  })
})
