import { useCallback, useEffect, useState } from 'react'
import type { SimulationEvent } from './simulation-types'

export type SimulationStatus = 'ready' | 'playing' | 'paused' | 'completed'
export type InfrastructureVisibility = 'undiscovered' | 'appearing' | 'visible' | 'active' | 'completed' | 'failed'
export type ConnectionVisibility = 'hidden' | 'appearing' | 'active' | 'completed' | 'failed'

type ClockState = {
  key:string
  currentEventIndex:number
  animationProgress:number
  completedEventIndexes:number[]
  simulationStatus:SimulationStatus
  eventStarted:boolean
  singleStep:boolean
}

function initialState(key:string):ClockState {
  return {
    key,currentEventIndex:0,animationProgress:0,completedEventIndexes:[],
    simulationStatus:'ready',eventStarted:false,singleStep:false,
  }
}

export function useSimulationClock(
  events:readonly SimulationEvent[],
  initialNodeId:string,
  scenarioKey:string,
  allNodeIds:readonly string[],
  allEdgeIds:readonly string[],
) {
  const [state,setState] = useState(() => initialState(scenarioKey))
  const [speed,setSpeedState] = useState(1)
  const run = state.key === scenarioKey ? state : initialState(scenarioKey)
  const currentEventIndex = Math.max(0,Math.min(run.currentEventIndex,Math.max(events.length - 1,0)))
  const activeEvent = events[currentEventIndex]
  const completedIndexes = new Set(run.completedEventIndexes)
  const completedEvents = run.completedEventIndexes
    .map(index => events[index])
    .filter((event):event is SimulationEvent => event !== undefined)
  const discovered = new Set<string>([initialNodeId])
  const visibleEdges = new Set<string>()
  const completedNodes = new Set<string>()
  const failedNodes = new Set<string>()
  const failedEdges = new Set<string>()

  for (const event of completedEvents) {
    for (const nodeId of [...event.pathNodeIds,...event.revealsNodeIds]) {
      discovered.add(nodeId)
      completedNodes.add(nodeId)
    }
    for (const edgeId of event.edgeIds) {
      visibleEdges.add(edgeId)
      if (event.status === 'failure') failedEdges.add(edgeId)
    }
    if (event.status === 'failure') {
      failedNodes.add(event.sourceId)
      failedNodes.add(event.destinationId)
    }
  }

  const historicalDiscovered = new Set(discovered)
  const historicalVisibleEdges = new Set(visibleEdges)
  const eventIsInProgress = run.eventStarted
    && (run.simulationStatus === 'playing' || run.simulationStatus === 'paused')
    && !completedIndexes.has(currentEventIndex)
  if (eventIsInProgress && activeEvent) {
    for (const nodeId of activeEvent.pathNodeIds) discovered.add(nodeId)
    for (const edgeId of activeEvent.edgeIds) visibleEdges.add(edgeId)
    if (activeEvent.status === 'failure') {
      failedNodes.add(activeEvent.sourceId)
      failedNodes.add(activeEvent.destinationId)
      for (const edgeId of activeEvent.edgeIds) failedEdges.add(edgeId)
    }
  }

  const activeNodeId = eventIsInProgress && activeEvent
    ? run.animationProgress < .85 ? activeEvent.sourceId : activeEvent.destinationId
    : undefined
  const currentEdgeIndex = activeEvent?.edgeIds.length
    ? Math.min(activeEvent.edgeIds.length - 1,Math.floor(run.animationProgress * activeEvent.edgeIds.length))
    : -1
  const activeEdgeId = eventIsInProgress && activeEvent && currentEdgeIndex >= 0
    ? activeEvent.edgeIds[currentEdgeIndex]
    : undefined
  const discoveredNodeIds = [...discovered]
  const completedNodeIds = [...completedNodes]
  const visibleEdgeIds = [...visibleEdges]
  const nodeVisibility = new Map<string,InfrastructureVisibility>()

  const edgeVisibility = new Map<string,ConnectionVisibility>()
  for (const edgeId of allEdgeIds) {
    if (!visibleEdges.has(edgeId)) {
      edgeVisibility.set(edgeId,'hidden')
      continue
    }
    const active = eventIsInProgress && activeEdgeId === edgeId
    const appears = eventIsInProgress && activeEvent?.edgeIds.includes(edgeId)
      && !historicalVisibleEdges.has(edgeId)
    edgeVisibility.set(edgeId,failedEdges.has(edgeId) ? 'failed'
      : active ? 'active'
        : appears ? 'appearing' : 'completed')
  }

  for (const nodeId of allNodeIds) {
    if (nodeVisibility.has(nodeId)) continue
    nodeVisibility.set(nodeId,'undiscovered')
  }
  for (const nodeId of discoveredNodeIds) {
    const active = eventIsInProgress && activeNodeId === nodeId
    const appears = eventIsInProgress && activeEvent?.pathNodeIds.includes(nodeId)
      && !historicalDiscovered.has(nodeId)
    nodeVisibility.set(nodeId,failedNodes.has(nodeId) ? 'failed'
      : active ? 'active'
        : appears ? 'appearing'
          : completedNodes.has(nodeId) ? 'completed' : 'visible')
  }

  const simulationTimestamp = activeEvent
    ? activeEvent.timestampMs + activeEvent.durationMs * run.animationProgress
    : 0

  const update = useCallback((change:(current:ClockState)=>ClockState) => {
    setState(current => change(current.key === scenarioKey ? current : initialState(scenarioKey)))
  },[scenarioKey])

  useEffect(() => {
    if (run.simulationStatus !== 'playing' || !run.eventStarted || !activeEvent) return
    let frame = 0
    let previousTimestamp:number | undefined
    let progress = run.animationProgress
    const tick = (timestamp:number) => {
      if (previousTimestamp === undefined) previousTimestamp = timestamp
      const elapsed = timestamp - previousTimestamp
      previousTimestamp = timestamp
      progress = Math.min(1,progress + elapsed * speed / Math.max(activeEvent.durationMs,1))
      update(current => {
        if (current.simulationStatus !== 'playing' || !current.eventStarted) return current
        if (progress < 1) return { ...current,animationProgress:progress }
        const completedEventIndexes = current.completedEventIndexes.includes(current.currentEventIndex)
          ? current.completedEventIndexes
          : [...current.completedEventIndexes,current.currentEventIndex]
        if (current.singleStep) {
          return {
            ...current,animationProgress:1,completedEventIndexes,
            simulationStatus:'ready',eventStarted:false,singleStep:false,
          }
        }
        if (current.currentEventIndex >= events.length - 1) {
          return {
            ...current,animationProgress:1,completedEventIndexes,
            simulationStatus:'completed',eventStarted:false,
          }
        }
        return {
          ...current,currentEventIndex:current.currentEventIndex + 1,
          animationProgress:0,completedEventIndexes,eventStarted:true,
        }
      })
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  },[activeEvent,events.length,run.eventStarted,run.simulationStatus,scenarioKey,speed,update])

  const seek = useCallback((index:number) => {
    const target = Math.max(0,Math.min(index,events.length - 1))
    update(current => ({
      ...current,currentEventIndex:target,animationProgress:0,
      completedEventIndexes:Array.from({ length:target },(_,eventIndex) => eventIndex),
      simulationStatus:'paused',eventStarted:events.length > 0,singleStep:false,
    }))
  },[events.length,update])

  const seekEvent = useCallback((id:string) => {
    const index = events.findIndex(event => event.id === id)
    if (index >= 0) seek(index)
  },[events,seek])

  const togglePlayback = useCallback(() => {
    if (run.simulationStatus === 'playing') {
      update(current => ({ ...current,simulationStatus:'paused',singleStep:false }))
      return
    }
    update(current => {
      if (events.length === 0) return current
      if (current.simulationStatus === 'completed') return {
        ...initialState(scenarioKey),simulationStatus:'playing',eventStarted:true,
      }
      const nextIndex = current.completedEventIndexes.includes(current.currentEventIndex)
        ? Math.min(current.currentEventIndex + 1,events.length - 1)
        : current.currentEventIndex
      return {
        ...current,currentEventIndex:nextIndex,
        animationProgress:nextIndex === current.currentEventIndex ? current.animationProgress : 0,
        simulationStatus:'playing',eventStarted:true,singleStep:false,
      }
    })
  },[events.length,run.simulationStatus,scenarioKey,update])

  const stepForward = useCallback(() => {
    update(current => {
      if (events.length === 0) return current
      const wasCompleted = current.completedEventIndexes.includes(current.currentEventIndex)
      const nextIndex = wasCompleted ? Math.min(current.currentEventIndex + 1,events.length - 1) : current.currentEventIndex
      if (wasCompleted && nextIndex === current.currentEventIndex) return current
      return {
        ...current,currentEventIndex:nextIndex,
        animationProgress:wasCompleted ? 0 : current.animationProgress,
        simulationStatus:'playing',eventStarted:true,singleStep:true,
      }
    })
  },[events.length,update])

  const nextEvent = useCallback(() => {
    update(current => {
      if (events.length === 0) return current
      const nextIndex = Math.min(current.currentEventIndex + 1,events.length - 1)
      return {
        ...current,currentEventIndex:nextIndex,animationProgress:0,
        completedEventIndexes:Array.from({ length:nextIndex },(_,eventIndex) => eventIndex),
        simulationStatus:'ready',eventStarted:false,singleStep:false,
      }
    })
  },[events.length,update])

  const stepBackward = useCallback(() => {
    update(current => {
      const previousIndex = Math.max(current.currentEventIndex - 1,0)
      return {
        ...current,currentEventIndex:previousIndex,
        completedEventIndexes:Array.from({ length:previousIndex + 1 },(_,eventIndex) => eventIndex),
        animationProgress:1,
        simulationStatus:'ready',
        eventStarted:false,singleStep:false,
      }
    })
  },[update])

  const reset = useCallback(() => {
    update(() => initialState(scenarioKey))
  },[scenarioKey,update])

  const setSpeed = useCallback((value:number) => {
    const nextSpeed = Math.max(.5,Math.min(4,value))
    setSpeedState(nextSpeed)
  },[])

  return {
    events,
    currentEventIndex,
    activeEvent,
    isPlaying:run.simulationStatus === 'playing',
    speed,
    seek,
    seekEvent,
    togglePlayback,
    stepForward,
    stepBackward,
    nextEvent,
    reset,
    setSpeed,
    discoveredNodeIds,
    activeNodeId,
    completedNodeIds,
    visibleEdgeIds,
    activeEdgeId,
    animationProgress:run.animationProgress,
    simulationStatus:run.simulationStatus,
    eventStarted:run.eventStarted,
    completedEventIndexes:run.completedEventIndexes,
    nodeVisibility,
    edgeVisibility,
    simulationTimestamp,
  }
}
