import { describe, expect, it } from 'vitest'
import { getScenario, scenarioCategories, scenarios } from './workspaceData'

describe('MailFlow workspace scenarios', () => {
  it('covers the requested scenario categories and route types', () => {
    expect(scenarioCategories).toEqual(['Inbound', 'Outbound', 'Internal', 'Hybrid', 'Security'])
    expect(scenarios).toHaveLength(22)
    expect(scenarios.some(scenario => scenario.steps.some(step => step.kind === 'gateway'))).toBe(true)
    expect(scenarios.some(scenario => scenario.steps.some(step => step.kind === 'exchangeServer'))).toBe(true)
    expect(scenarios.some(scenario => scenario.steps.some(step => step.kind === 'internetCloud'))).toBe(true)
  })

  it('keeps the default inbound gateway journey focused on the seven mail-flow stages', () => {
    expect(getScenario('inbound-gateway').steps.map(step => step.kind)).toEqual([
      'computer', 'dns', 'mailServer', 'gateway', 'eop', 'exchangeOnline', 'mailbox',
    ])
  })

  it('uses unique step identifiers within each scenario', () => {
    for (const scenario of scenarios) {
      const ids = scenario.steps.map(step => step.id)
      expect(new Set(ids).size).toBe(ids.length)
    }
  })

  it('does not present a Microsoft-managed service as a customer server IP', () => {
    const cloudSteps = scenarios.flatMap(scenario => scenario.steps)
      .filter(step => step.kind === 'exchangeOnline' || step.kind === 'eop')
    expect(cloudSteps.length).toBeGreaterThan(0)
    expect(cloudSteps.every(step => step.publicIp === 'Managed service; not shown')).toBe(true)
  })

  it('uses only documentation-range public IPs in illustrative infrastructure data', () => {
    const exampleIps = scenarios.flatMap(scenario => scenario.steps)
      .map(step => step.publicIp)
      .filter(ip => /^\d/.test(ip))
    expect(exampleIps.length).toBeGreaterThan(0)
    expect(exampleIps.every(ip => /^(192\.0\.2|198\.51\.100|203\.0\.113)\./.test(ip))).toBe(true)
  })

  it('uses RFC 1918 addresses for example private IP fields', () => {
    const privateIps = scenarios.flatMap(scenario => scenario.steps)
      .map(step => step.privateIp)
      .filter(ip => /^\d/.test(ip))
    expect(privateIps.length).toBeGreaterThan(0)
    expect(privateIps.every(ip => /^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/.test(ip))).toBe(true)
  })
})
