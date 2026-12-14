import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity, ArrowLeft, ArrowRight, Check, ChevronDown, ChevronRight,
  Expand, Globe2, Mail, Moon, Play, RotateCcw, Search, Server,
  Pause, Shield, Sun, Terminal,
} from 'lucide-react'
import {
  Button, CssBaseline, IconButton, MenuItem, Select, Table, TableBody,
  TableCell, TableHead, TableRow, TextField, ThemeProvider,
} from '@mui/material'
import { createTheme } from '@mui/material/styles'
import { getScenario, scenarioCategories, scenarios, type FlowStep } from './workspaceData'
import { DeviceIllustration } from './visualization/device-illustrations'
import { NetworkCanvas } from './visualization/network-canvas'
import { SequenceDiagram } from './visualization/sequence-diagram'
import { createScenarioGraph } from './visualization/scenario-graph'
import { useSimulationClock } from './visualization/simulation-clock'
import { FlowActivity } from './visualization/flow-activity'
import { PROTOCOL_OSI_LAYERS } from './visualization/simulation-types'
import { OsiLayerIndicator } from './visualization/osi-layer-indicator'

const flowAddress = (step:FlowStep) =>
  step.availabilityRole && step.zone.startsWith('Microsoft Cloud - ')
    ? `${step.hostname} (${step.zone.slice('Microsoft Cloud - '.length)})`
    : step.publicIp === 'Managed service; not shown' || step.publicIp === 'Not applicable'
    ? step.hostname
    : step.publicIp

function App() {
  const [scenarioId, setScenarioId] = useState('inbound-gateway')
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | typeof scenarioCategories[number]>('ALL')
  const [query, setQuery] = useState('')
  const [view, setView] = useState<'network' | 'sequence'>('network')
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')
  const [overrides, setOverrides] = useState<Record<string, Partial<FlowStep>>>({})
  const [fullscreenError, setFullscreenError] = useState('')
  const canvasRef = useRef<HTMLDivElement>(null)
  const packetTableRef = useRef<HTMLDivElement>(null)
  const [selectedNodeId,setSelectedNodeId] = useState<string | null>(null)
  const muiTheme = useMemo(() => createTheme({
    palette: {
      mode: theme,
      primary: { main: '#5ab7f5' },
      background: {
        default: theme === 'dark' ? '#080d16' : '#edf2f8',
        paper: theme === 'dark' ? '#0d1420' : '#ffffff',
      },
      text: {
        primary: theme === 'dark' ? '#e5edf8' : '#142236',
        secondary: theme === 'dark' ? '#8290a4' : '#65748a',
      },
      divider: theme === 'dark' ? '#202c3d' : '#d8e0ea',
    },
    typography: { fontFamily: 'Inter, "Segoe UI", system-ui, sans-serif' },
    components: {
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: { root: { minWidth: 0, textTransform: 'none', borderRadius: 4 } },
      },
      MuiIconButton: { styleOverrides: { root: { padding: 0, color: 'inherit' } } },
      MuiMenuItem: { styleOverrides: { root: { fontSize: 13 } } },
      MuiTableCell: { styleOverrides: { root: { borderColor: theme === 'dark' ? '#202c3d' : '#d8e0ea' } } },
    },
  }), [theme])
  const scenario = getScenario(scenarioId)
  const steps = useMemo(() => scenario.steps.map(step => ({ ...step, ...overrides[step.id] })), [scenarioId,overrides])
  const graph = useMemo(() => createScenarioGraph({ ...scenario,steps }),[scenario,steps])
  const simulationKey = useMemo(() => JSON.stringify([scenarioId,steps]),[scenarioId,steps])
  const simulation = useSimulationClock(
    graph.events,
    graph.initialNodeId,
    simulationKey,
    graph.nodes.map(node => node.id),
    graph.edges.map(edge => edge.id),
  )
  const { events, currentEventIndex:activeStep, isPlaying:running, speed } = simulation
  const activeEvent = events[activeStep]
  const activeLayer = activeEvent ? PROTOCOL_OSI_LAYERS[activeEvent.protocol] : undefined
  const activeEventComplete = simulation.completedEventIndexes.includes(activeStep)
  const revealedNodeId = activeEventComplete ? activeEvent?.revealsNodeIds[0] : undefined
  const currentNode = graph.nodes.find(node => node.id === selectedNodeId)
    ?? graph.nodes.find(node => node.id === simulation.activeNodeId)
    ?? (revealedNodeId ? graph.nodes.find(node => node.id === revealedNodeId) : undefined)
    ?? graph.nodes.find(node => node.id === activeEvent?.destinationId
      && (simulation.eventStarted || activeEventComplete))
    ?? graph.nodes.find(node => node.id === graph.initialNodeId)
    ?? graph.nodes[0]
  const current = currentNode.step
  const activeFlowStep = simulation.eventStarted
    ? activeEvent?.flowStepIndex ?? currentNode.flowStepIndex
    : currentNode.flowStepIndex
  const completedFlowSteps = new Set(steps.flatMap((_,index) => {
    const relatedEvents = events.filter(event => event.flowStepIndex === index)
    return relatedEvents.length > 0
      && relatedEvents.every(event => simulation.completedEventIndexes.includes(event.index))
      ? [index]
      : []
  }))
  const isScenarioStep = steps.some(step => step.id === current.id)
  const terminal = simulation.simulationStatus === 'completed' || simulation.simulationStatus === 'failed'
  const next = terminal ? undefined : !activeEventComplete && activeEvent
    ? activeEvent.destination.step
    : scenario.freeBusy ? events[activeStep + 1]?.destination.step : steps[activeFlowStep + 1]
  const previous = scenario.freeBusy ? activeEvent?.source.step : steps[activeFlowStep - 1]

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    const container = packetTableRef.current
    const row = container?.querySelector('[aria-current="step"]')
    if (!container || !row) return
    const bounds = container.getBoundingClientRect()
    const rowBounds = row.getBoundingClientRect()
    const headerHeight = container.querySelector('thead')?.getBoundingClientRect().height ?? 0
    if (rowBounds.top < bounds.top + headerHeight || rowBounds.bottom > bounds.bottom) {
      container.scrollTop += rowBounds.top - bounds.top - headerHeight - 8
    }
  },[activeStep,scenarioId])

  const changeScenario = (id: string) => {
    setSelectedNodeId(null)
    setScenarioId(id)
    simulation.reset()
  }

  const selectEvent = useCallback((index:number) => {
    setSelectedNodeId(null)
    simulation.seek(index)
  },[simulation.seek])

  const selectStep = (index:number) => {
    const nodeId = steps[index]?.id
    if (!nodeId) return
    const eventIndex = events.findIndex(event => event.destinationId === nodeId)
    const relatedEventIndex = eventIndex >= 0
      ? eventIndex
      : events.findIndex(event => event.sourceId === nodeId || event.pathNodeIds.includes(nodeId))
    if (relatedEventIndex >= 0) selectEvent(relatedEventIndex)
  }

  const selectNode = (nodeId:string) => {
    setSelectedNodeId(nodeId)
  }

  const stepForward = () => {
    setSelectedNodeId(null)
    simulation.stepForward()
  }

  const stepBackward = () => {
    setSelectedNodeId(null)
    simulation.stepBackward()
  }

  const nextEvent = () => {
    setSelectedNodeId(null)
    simulation.nextEvent()
  }

  const resetSimulation = () => {
    setSelectedNodeId(null)
    simulation.reset()
  }

  const togglePlayback = () => {
    setSelectedNodeId(null)
    simulation.togglePlayback()
  }

  const updateCurrent = (key: 'hostname' | 'publicIp', value: string) => {
    setOverrides(values => ({
      ...values,
      [current.id]: { ...values[current.id], [key]:value },
    }))
  }

  const filteredCategories = scenarioCategories.filter(category => selectedCategory === 'ALL' || selectedCategory === category).map(category => ({
    category,
    items:scenarios.filter(item => item.category === category && (
      item.name.toLowerCase().includes(query.toLowerCase())
      || item.steps.some(step => `${step.name} ${step.hostname} ${step.zone}`.toLowerCase().includes(query.toLowerCase()))
    )),
  })).filter(group => group.items.length > 0)

  const toggleFullscreen = () => {
    setFullscreenError('')
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(error => setFullscreenError(String(error)))
    } else if (canvasRef.current) {
      void canvasRef.current.requestFullscreen().catch(error => setFullscreenError(String(error)))
    }
  }

  const packetTable = useMemo(() => (
    <Table className="packet-table" size="small" stickyHeader aria-label="Packet flow events">
      <TableHead><TableRow><TableCell>NO.</TableCell><TableCell>TIME</TableCell><TableCell>SOURCE IP / HOST</TableCell><TableCell>DESTINATION IP / HOST</TableCell><TableCell>PROTOCOL</TableCell><TableCell>DIRECTION</TableCell><TableCell>EVENT DESCRIPTION</TableCell><TableCell>SIZE</TableCell><TableCell>STATUS</TableCell></TableRow></TableHead>
      <TableBody>{events.map(event => {
        const complete = simulation.completedEventIndexes.includes(event.index)
        const active = event.index === activeStep
        const status = complete ? event.status : active && simulation.eventStarted ? running ? 'in progress' : 'paused' : 'pending'
        return (
          <TableRow key={event.id} className={`${active ? 'active' : ''} ${complete ? 'complete' : ''}`}
            hover tabIndex={0} aria-current={active ? 'step' : undefined}
            onClick={() => selectEvent(event.index)}
            onKeyDown={keyboardEvent => {
              if (keyboardEvent.key === 'Enter' || keyboardEvent.key === ' ') {
                keyboardEvent.preventDefault()
                selectEvent(event.index)
              }
            }}>
            <TableCell><span className="packet-index">{String(event.index + 1).padStart(2,'0')}</span></TableCell>
            <TableCell className="mono">{event.time}</TableCell><TableCell className="mono">{flowAddress(event.source.step)}</TableCell><TableCell className="mono">{flowAddress(event.destination.step)}</TableCell>
            <TableCell><span className={`protocol-chip ${event.protocol.toLowerCase()}`}>{event.protocol}</span></TableCell>
            <TableCell><span className={`event-direction ${event.direction}`}>{event.sourceId === event.destinationId ? 'LOCAL' : event.direction.toUpperCase()}</span></TableCell>
            <TableCell>{event.info}</TableCell>
            <TableCell className="mono">{event.size}</TableCell><TableCell><span className={`trace-status ${complete ? event.status : 'pending'}`}>{status}</span></TableCell>
          </TableRow>
        )
      })}</TableBody>
    </Table>
  ),[events,activeStep,simulation.completedEventIndexes,simulation.eventStarted,running,selectEvent])

  return (
    <ThemeProvider theme={muiTheme}>
    <CssBaseline/>
    <div className="mailflow-workspace">
      <header className="workspace-header">
        <div className="workspace-brand"><span className="brand-symbol"><Mail size={18}/></span><strong>MAILFLOW <b>EXPLORER</b></strong></div>
        <nav className="workspace-nav" aria-label="Workspace navigation">
          <Button color="inherit" disableRipple className="selected">Explorer</Button>
          <Button color="inherit" disableRipple onClick={() => setView('sequence')}>Protocol sequence</Button>
          <Button color="inherit" disableRipple onClick={() => changeScenario('hybrid-exo-onprem')}>Hybrid</Button>
          <Button color="inherit" disableRipple onClick={() => changeScenario('eop-inspection')}>Security</Button>
          <Button color="inherit" disableRipple onClick={() => {
            setSelectedCategory('Free/Busy')
            changeScenario('freebusy-internal')
          }}>Free/Busy</Button>
        </nav>
        <div className="workspace-actions">
          <div className="infra-search"><Search size={14}/><TextField variant="standard" fullWidth placeholder="Search scenarios or hosts" value={query} slotProps={{ htmlInput: { 'aria-label': 'Search scenarios' }, input: { disableUnderline: true } }} onChange={event => setQuery(event.target.value)}/></div>
          <IconButton disableRipple className="square-action" aria-label="Toggle theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? <Sun size={16}/> : <Moon size={16}/>}</IconButton>
          <IconButton disableRipple className="square-action" aria-label="Fullscreen topology" onClick={toggleFullscreen}><Expand size={16}/></IconButton>
        </div>
      </header>

      <aside className="scenario-explorer">
        <div className="scenario-heading">
          <div className="section-kicker">EMAIL ARCHITECTURE LIBRARY</div>
          <h1>Email infrastructure</h1>
          <p>Choose a route to explore its infrastructure.</p>
        </div>
        <div className="category-tabs" role="tablist" aria-label="Scenario categories">
          {(['ALL', ...scenarioCategories] as const).map(category => (
            <Button color="inherit" disableRipple key={category} role="tab" aria-selected={selectedCategory === category} className={selectedCategory === category ? 'active' : ''} onClick={() => setSelectedCategory(category)}>
              {category}
            </Button>
          ))}
        </div>
        <div className="scenario-groups">
          {filteredCategories.map(group => (
            <details className="scenario-category" key={group.category} open>
              <summary><span>{group.category}</span><b>{group.items.length}</b><ChevronDown size={13}/></summary>
              <div className="scenario-list">
                {group.items.map(item => (
                  <div key={item.id} className="scenario-entry">
                    <Button color="inherit" disableRipple className={scenarioId === item.id ? 'chosen' : ''} onClick={() => changeScenario(item.id)}>
                      <span className="scenario-dot"/>
                      <span>{item.name}</span>
                      <ChevronRight className={scenarioId === item.id ? 'expanded' : ''} size={11}/>
                    </Button>
                    {scenarioId === item.id && (
                      <div className="scenario-steps">
                        {steps.map((step,index) => (
                          <Button color="inherit" disableRipple key={step.id} className={index === activeFlowStep ? 'active' : completedFlowSteps.has(index) ? 'complete' : ''} onClick={() => selectStep(index)}>
                            <span>{completedFlowSteps.has(index) ? <Check size={9}/> : String(index + 1).padStart(2,'0')}</span>
                            <span>{step.name}</span>
                          </Button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </details>
          ))}
          {filteredCategories.length === 0 && <p className="empty-search">No scenarios match “{query}”.</p>}
        </div>
        <div className="simulation-note"><span/> Simulation data · documentation IPs only</div>
      </aside>

      <main className="topology-panel">
        <div className="topology-toolbar">
          <div className="scenario-summary">
            <div className="scenario-title"><span className="section-kicker">{scenario.category.toUpperCase()} SCENARIO</span><h2>{scenario.name}</h2></div>
            <p className="scenario-description">{scenario.description}</p>
          </div>
          {activeEvent && <OsiLayerIndicator protocol={activeEvent.protocol}/>}
        </div>
        <div className="zone-key">
          {[...new Set(steps.map(step => step.zone))].map(zone => <span key={zone}><i/>{zone}</span>)}
        </div>
        <div className={`topology-canvas view-${view}`} ref={canvasRef}>
          <div className="canvas-heading">
          <div className="canvas-view-switch" role="tablist" aria-label="Topology view">
            <Button color="inherit" disableRipple role="tab" aria-selected={view === 'network'} className={view === 'network' ? 'active' : ''} onClick={() => setView('network')}><Globe2 size={12}/> NETWORK</Button>
            <Button color="inherit" disableRipple role="tab" aria-selected={view === 'sequence'} className={view === 'sequence' ? 'active' : ''} onClick={() => setView('sequence')}><Activity size={12}/> SEQUENCE</Button>
          </div>
          <div className="canvas-watermark"><span>ILLUSTRATIVE SIMULATION</span><span>NO LIVE TENANT DATA</span></div>
          <div className="canvas-playback" aria-label="Fullscreen playback">
            <Button color="inherit" disableRipple aria-label={running ? 'Pause fullscreen simulation' : 'Play fullscreen simulation'} onClick={togglePlayback}>{running ? <Pause size={15}/> : <Play size={15}/>}</Button>
            <Button color="inherit" disableRipple aria-label="Step fullscreen simulation" disabled={activeStep === events.length - 1 && activeEventComplete} onClick={stepForward}><ArrowRight size={15}/>STEP</Button>
            <Button color="inherit" disableRipple aria-label="Reset fullscreen simulation" onClick={resetSimulation}><RotateCcw size={15}/></Button>
            <Button color="inherit" disableRipple aria-label="Exit fullscreen" onClick={toggleFullscreen}><Expand size={15}/></Button>
          </div>
          </div>
          {activeEvent && <FlowActivity event={activeEvent} total={events.length}
            progress={simulation.animationProgress} status={simulation.simulationStatus}
            started={simulation.eventStarted} completed={activeEventComplete}/>}
          {view === 'network'
            ? <NetworkCanvas
                graph={graph}
                activeIndex={activeStep}
                playing={running}
                progress={simulation.animationProgress}
                eventStarted={simulation.eventStarted}
                discoveredNodeIds={simulation.discoveredNodeIds}
                visibleEdgeIds={simulation.visibleEdgeIds}
                activeNodeId={simulation.activeNodeId}
                activeEdgeId={simulation.activeEdgeId}
                completedNodeIds={simulation.completedNodeIds}
                completedEventIndexes={simulation.completedEventIndexes}
                nodeVisibility={simulation.nodeVisibility}
                edgeVisibility={simulation.edgeVisibility}
                onSelectNode={selectNode}
                onSelectEvent={selectEvent}
              />
            : <SequenceDiagram
                graph={graph}
                activeIndex={activeStep}
                discoveredNodeIds={simulation.discoveredNodeIds}
                completedEventIndexes={simulation.completedEventIndexes}
                eventStarted={simulation.eventStarted}
                nodeVisibility={simulation.nodeVisibility}
                onSelectNode={selectNode}
                onSelectEvent={selectEvent}
              />}
        </div>
        {fullscreenError && <p className="fullscreen-error">{fullscreenError}</p>}
      </main>

      <aside className="step-details">
        <div className="details-heading"><div><span className="section-kicker">EVENT {activeStep + 1} OF {events.length}</span><h2>Step details</h2></div><span className={`detail-state ${activeEvent?.status ?? current.status}`}>{activeEvent?.status ?? current.status}</span></div>
        <div className="selected-equipment">
          <div className="selected-art"><DeviceIllustration kind={current.kind}/></div>
          <div><h3>{current.name}</h3><span>{current.zone} · {current.subtitle}</span></div>
        </div>
        <p className="step-description">{current.description}</p>
        {scenario.freeBusy && <div className="detail-section architecture-notes">
          <div className="detail-section-title"><Activity size={13}/> FREE/BUSY ARCHITECTURE</div>
          <div className="detail-pair"><div><span>Requester</span><b>{scenario.senderAddress}</b></div></div>
          <div className="detail-pair"><div><span>Attendee</span><b>{scenario.recipientAddress}</b></div></div>
          <div className="detail-pair"><div><span>Maximum sharing level</span><b>{scenario.freeBusy.accessLevel}</b></div></div>
          <p>Calendar lookup only: no SMTP mail, invitation, or message delivery. All availability values are illustrative.</p>
          <ul>{scenario.freeBusy.prerequisites.map(note => <li key={note}>{note}</li>)}</ul>
          <span>Microsoft documentation</span>
          {scenario.freeBusy.sources.map(source => <a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a>)}
        </div>}
        <div className="detail-section">
          <div className="detail-section-title"><Server size={13}/> INFRASTRUCTURE</div>
          <label className="detail-input">HOSTNAME / FQDN<TextField size="small" fullWidth value={current.hostname} disabled={!isScenarioStep} slotProps={{ htmlInput: { 'aria-label': 'Hostname / FQDN' } }} onChange={event => updateCurrent('hostname',event.target.value)}/></label>
          <label className="detail-input">PUBLIC / EXAMPLE IP<TextField size="small" fullWidth value={current.publicIp} disabled={!isScenarioStep} slotProps={{ htmlInput: { 'aria-label': 'Public / example IP' } }} onChange={event => updateCurrent('publicIp',event.target.value)}/></label>
          <div className="detail-pair"><div><span>Private IP</span><b>{current.privateIp}</b></div><div><span>Zone</span><b>{current.zone}</b></div></div>
        </div>
        <div className="detail-section">
          <div className="detail-section-title"><Shield size={13}/> TRANSPORT & SECURITY</div>
          <div className="detail-pair"><div><span>Protocol</span><b>{current.protocol}</b></div><div><span>Port</span><b>{current.port}</b></div></div>
          <div className="detail-pair"><div><span>TLS</span><b>{current.tls}</b></div></div>
          <div className="detail-pair"><div><span>Certificate</span><b>{current.certificate}</b></div></div>
        </div>
        <div className="detail-section action-detail">
          <div className="detail-section-title"><Terminal size={13}/> {scenario.freeBusy ? 'AVAILABILITY PROCESSING' : 'MESSAGE PROCESSING'}</div>
          {activeEvent && activeLayer && <div className="detail-pair" title={activeLayer.description}>
            <div><span>OSI layer</span><b>{activeLayer.name}</b></div>
            <div><span>Active protocol</span><b>{activeEvent.protocol} / L{activeLayer.number}</b></div>
          </div>}
          <div><span>Processing action</span><p>{current.action}</p></div>
          <div><span>Active {activeEvent?.protocol ?? current.protocol} {activeEvent?.direction ?? 'event'}</span><code>{activeEvent?.command ?? current.response}</code></div>
          <div><span>Communication</span><p>{activeEvent?.source.step.name ?? current.name} → {activeEvent?.destination.step.name ?? current.name}</p></div>
          <div className="route-summary"><span>INCOMING</span><b>{previous?.name ?? 'Originating sender'}</b><ChevronRight size={12}/><span>OUTGOING</span><b>{next?.name ?? 'Final destination'}</b></div>
        </div>
        <div className="next-hop"><span>NEXT HOP</span><strong>{next?.name ?? 'End of journey'}</strong></div>
      </aside>

      <section className="packet-flow">
        <div className="packet-heading">
          <div><span className="section-kicker">SYNCHRONIZED SIMULATION TRACE</span><h2>{scenario.freeBusy ? 'Availability flow' : 'Packet flow'}</h2></div>
          <div className="simulation-controls">
            <div className="current-hop"><span className="hop-pulse"/><span>{(simulation.simulationTimestamp / 1000).toFixed(3)}s · EVENT {activeStep + 1}/{events.length} · {simulation.simulationStatus.toUpperCase()}</span></div>
            <div className="playback-buttons">
              <IconButton disableRipple aria-label="Previous event" disabled={activeStep === 0} onClick={stepBackward}><ArrowLeft size={13}/></IconButton>
              <Button color="inherit" disableRipple className="playback-main" aria-label={running ? 'Pause simulation' : 'Play simulation'} onClick={togglePlayback}>{running ? <Pause size={13}/> : <Play size={13} fill="currentColor"/>}{running ? 'PAUSE' : 'PLAY'}</Button>
              <Button color="inherit" disableRipple aria-label="Execute one event" disabled={activeStep === events.length - 1 && simulation.completedEventIndexes.includes(activeStep)} onClick={stepForward}>STEP <ArrowRight size={12}/></Button>
              <Button color="inherit" disableRipple aria-label="Next event" disabled={activeStep === events.length - 1} onClick={nextEvent}>NEXT</Button>
              <IconButton disableRipple aria-label="Reset simulation" onClick={resetSimulation}><RotateCcw size={12}/></IconButton>
            </div>
            <div className="speed-control"><span>SPEED</span><Select size="small" value={speed} inputProps={{ 'aria-label': 'Simulation speed' }} onChange={event => simulation.setSpeed(Number(event.target.value))}><MenuItem value={.5}>0.5×</MenuItem><MenuItem value={1}>1×</MenuItem><MenuItem value={2}>2×</MenuItem><MenuItem value={4}>4×</MenuItem></Select></div>
          </div>
          <span className="trace-note"><span/> Illustrative events · not measured production telemetry</span>
        </div>
        <div className="packet-table-wrap" ref={packetTableRef}>
          {packetTable}
        </div>
      </section>
    </div>
    </ThemeProvider>
  )
}

export default App
