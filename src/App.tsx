import { evidenceAnswer } from './lib/evidence-answer'
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, Clock3, Compass, Eye, EyeOff, KeyRound, LogOut, Mail, Search, ShieldCheck, Sparkles, X } from 'lucide-react'
import type { Session } from '@supabase/supabase-js'
import { ForecastPanel } from './ForecastPanel'
import { GrowthOperatorPanel } from './GrowthOperatorPanel'
import { TokenEfficiencyPanel } from './TokenEfficiencyPanel'
import { PlasmaPortal, type ExperienceMode, type PlasmaMode } from './PlasmaPortal'
import { AmbientFish } from './AmbientFish'
import { ZCompanion } from './ZCompanion'
import { PerceptionVision } from './PerceptionVision'
import { EvidenceRelationshipPanel } from './EvidenceRelationshipPanel'
import './auth-refinement.css'
import { WebSearchResults } from './WebSearchResults'
import { fetchGuestWebResults } from './lib/guest-web-search-client'
import type { WebSearchPage } from './lib/web-search-contract'
import { resolveForecastInput, resolveFrontDoorInput } from './lib/front-door-intake'
import { validateEmailPassword } from './lib/auth-input'
import {
  attachKalshiMarketSignal,
  backendConfigured,
  createForecast,
  getAuthCapabilities,
  getForecastCalibration,
  getLatestForecast,
  getLatestProjectWorld,
  getPendingPerceptionGitHubSelfTest,
  getProjectLedgers,
  getProjectWorld,
  getSession,
  requestEmailSignIn,
  registerPasskey,
  resolveForecast,
  resumeObjective,
  signInWithOAuthProvider,
  signInWithPasskey,
  signInWithPassword,
  signUpWithPassword,
  runAutonomousForecast,
  denyPerceptionGitHubSelfTest,
  executePerceptionGitHubSelfTest,
  preparePerceptionGitHubSelfTest,
  previewIntentShadow,
  signOut,
  submitObjective,
  supabase,
  type Forecast,
  type AuthCapabilities,
  type ForecastCalibration,
  type GitHubOperatorSelfTestPlan,
  type IntentShadowPreview,
  type ObjectiveRuntimeResult,
  type ProjectLedgers,
  type ProjectWorld,
} from './lib/perception-backend'

const PENDING_OBJECTIVE_KEY = 'perception:pending-objective:v2'
const PENDING_TTL_MS = 30 * 60 * 1000
const INTENT_SHADOW_DEBOUNCE_MS = 320
const INTENT_SHADOW_MIN_CHARS = 6
const targetStages = [
  'UNDERSTOOD',
  'PROJECT WORLD CREATED',
  'REALITY ROUTE CREATED',
  'CAPABILITY ROUTED',
  'ACTION STARTED',
  'RESULT VERIFIED',
  'PROJECT WORLD UPDATED',
]

const experienceModes: Array<{
  id: Exclude<ExperienceMode, 'forecast'>
  label: string
  invitation: string
  placeholder: string
  action: string
}> = [
  { id: 'discover', label: 'DISCOVER', invitation: 'FIND THE POSSIBILITY', placeholder: "I don't know where to begin...", action: 'DISCOVER' },
  { id: 'perceive', label: 'PERCEIVE', invitation: 'THE FRONT DOOR TO IMAGINATION', placeholder: 'I have an idea...', action: 'PERCEIVE IT' },
  { id: 'search', label: 'SEARCH', invitation: 'FIND WHAT IS TRUE AND USEFUL', placeholder: "I'm looking for...", action: 'SEARCH' },
]

const forecastExperience = {
  id: 'forecast' as const,
  label: 'FORECAST',
  invitation: 'MAP WHAT IS MOST LIKELY NEXT',
  placeholder: 'Will this happen by the resolution date?',
  action: 'FORECAST',
}

const starterActions: Array<{ label: string; mode: ExperienceMode; prompt: string }> = [
  { label: 'Plan something', mode: 'perceive', prompt: 'Help me plan ' },
  { label: 'Research something', mode: 'search', prompt: 'Research ' },
  { label: 'Build something', mode: 'perceive', prompt: 'Help me build ' },
  { label: 'Solve a problem', mode: 'perceive', prompt: 'Help me solve ' },
  { label: 'Forecast an outcome', mode: 'forecast', prompt: 'Will ' },
]

function delay(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function defaultForecastDeadline() {
  const date = new Date()
  date.setDate(date.getDate() + 30)
  return date.toISOString().slice(0, 10)
}

type AuthMode = 'signin' | 'signup' | 'magic'

type PendingObjective = {
  statement: string
  savedAt: number
  mode: ExperienceMode
  deadline?: string
}

function savePendingObjective(statement: string, mode: ExperienceMode, deadline?: string) {
  localStorage.setItem(PENDING_OBJECTIVE_KEY, JSON.stringify({ statement, mode, deadline, savedAt: Date.now() }))
}

function readPendingObjective(): PendingObjective | null {
  try {
    const raw = localStorage.getItem(PENDING_OBJECTIVE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<PendingObjective>
    if (!parsed.statement || !parsed.savedAt || Date.now() - parsed.savedAt > PENDING_TTL_MS) {
      localStorage.removeItem(PENDING_OBJECTIVE_KEY)
      return null
    }
    return {
      statement: parsed.statement,
      savedAt: parsed.savedAt,
      mode: parsed.mode || 'perceive',
      deadline: parsed.deadline,
    }
  } catch {
    localStorage.removeItem(PENDING_OBJECTIVE_KEY)
    return null
  }
}

function clearPendingObjective() {
  localStorage.removeItem(PENDING_OBJECTIVE_KEY)
}

function inferCompletedStages(world: ProjectWorld | null, runtimeResult: ObjectiveRuntimeResult | null) {
  const completed = new Set(runtimeResult?.stages ?? [])
  if (!world) return completed
  if (world.objectives.length) completed.add('UNDERSTOOD')
  if (world.project?.id) completed.add('PROJECT WORLD CREATED')
  if (world.routes.length) completed.add('REALITY ROUTE CREATED')
  if (world.events.some((event) => event.event_type === 'capability.routed')) completed.add('CAPABILITY ROUTED')
  if (world.worker_runs.length) completed.add('ACTION STARTED')
  if (world.verifications.some((verification) => verification.passed)) completed.add('RESULT VERIFIED')
  if (world.events.some((event) => event.event_type === 'project_world.updated')) completed.add('PROJECT WORLD UPDATED')
  return completed
}

function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [world, setWorld] = useState<ProjectWorld | null>(null)
  const [ledgers, setLedgers] = useState<ProjectLedgers | null>(null)
  const [runtimeResult, setRuntimeResult] = useState<ObjectiveRuntimeResult | null>(null)
  const [guestSearchResults, setGuestSearchResults] = useState<WebSearchPage | null>(null)
  const [forecast, setForecast] = useState<Forecast | null>(null)
  const [calibration, setCalibration] = useState<ForecastCalibration | null>(null)
  const [forecastDeadline, setForecastDeadline] = useState(defaultForecastDeadline)
  // Generic starter prompts from public editorial pages never auto-submit.
  const [input, setInput] = useState(() =>
    new URLSearchParams(window.location.search).get('idea')?.slice(0, 500) ?? ''
  )
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authMode, setAuthMode] = useState<AuthMode>('magic')
  const [authOpen, setAuthOpen] = useState(false)
  const [zOpen, setZOpen] = useState(false)
  const [authSent, setAuthSent] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [resolvingForecast, setResolvingForecast] = useState(false)
  const [attachingMarket, setAttachingMarket] = useState(false)
  const [runningIntelligence, setRunningIntelligence] = useState(false)
  const [runningOperatorTest, setRunningOperatorTest] = useState(false)
  const [continuingRoute, setContinuingRoute] = useState(false)
  const [refreshingSavedWork, setRefreshingSavedWork] = useState(false)
  const [savedWorkCheckedAt, setSavedWorkCheckedAt] = useState<string | null>(null)
  const [savedWorkError, setSavedWorkError] = useState('')
  const [operatorPlan, setOperatorPlan] = useState<GitHubOperatorSelfTestPlan | null>(null)
  const [registeringPasskey, setRegisteringPasskey] = useState(false)
  const [marketNote, setMarketNote] = useState('')
  const [intelligenceNote, setIntelligenceNote] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [authCapabilities, setAuthCapabilities] = useState<AuthCapabilities>({ anonymous: false, google: false, apple: false, passkey: false })
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [experienceMode, setExperienceMode] = useState<ExperienceMode>(() => {
    const mode = new URLSearchParams(window.location.search).get('mode')
    return mode === 'discover' || mode === 'perceive' || mode === 'search' || mode === 'forecast' ? mode : 'search'
  })
  const [portalMode, setPortalMode] = useState<PlasmaMode>('idle')
  const [typingEnergy, setTypingEnergy] = useState(0)
  const [spectacleMode, setSpectacleMode] = useState(() =>
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('watch') === '1')
  const [resultDepth, setResultDepth] = useState<'summary' | 'depth'>('summary')
  const [showEvidence, setShowEvidence] = useState(false)
  const [showSystem, setShowSystem] = useState(false)
  const resumeInFlight = useRef(false)
  const typingTimer = useRef<number | null>(null)
  const intentShadowTimer = useRef<number | null>(null)
  const intentShadowAbort = useRef<AbortController | null>(null)
  const intentShadowGeneration = useRef(0)
  const intentShadowRef = useRef<{ text: string; mode: ExperienceMode; preview: IntentShadowPreview } | null>(null)
  const authHydratedUserRef = useRef<string | null>(null)
  const authDialogRef = useRef<HTMLElement | null>(null)
  const authBusyRef = useRef(false)

  const completedStages = useMemo(() => inferCompletedStages(world, runtimeResult), [world, runtimeResult])
  const activeExperience =
    experienceMode === 'forecast'
      ? forecastExperience
      : experienceModes.find((mode) => mode.id === experienceMode) ?? experienceModes[1]
  const latestObjective = world?.objectives.at(-1) ?? null
  const answer = useMemo(() => world && latestObjective ? evidenceAnswer(world, latestObjective.statement) : null, [world, latestObjective])
  const canContinueObjective = Boolean(latestObjective && !['realized', 'superseded'].includes(latestObjective.status || ''))
  const verifiedEvidenceCount = world?.verifications.reduce((sum, verification) => sum + (verification.evidence?.length ?? 0), 0) ?? 0
  const activeForecast = forecast && world && forecast.project_id === world.project.id ? forecast : null

  const loadLatestWorld = useCallback(async () => {
    const [latest, pendingApproval] = await Promise.all([
      getLatestProjectWorld(),
      getPendingPerceptionGitHubSelfTest(),
    ])
    setWorld(latest)
    setLedgers(latest ? await getProjectLedgers(latest.project.id) : null)
    setOperatorPlan(pendingApproval)
  }, [])

  const refreshSavedWork = useCallback(async () => {
    if (!session || !world || refreshingSavedWork || busy) return
    setRefreshingSavedWork(true)
    setSavedWorkError('')
    try {
      // Read-only refresh through existing authenticated Project World RPCs.
      // This does not dispatch a worker, grant permission, or imply completion.
      const [updatedWorld, updatedLedgers] = await Promise.all([
        getProjectWorld(world.project.id),
        getProjectLedgers(world.project.id),
      ])
      setWorld(updatedWorld)
      setLedgers(updatedLedgers)
      setSavedWorkCheckedAt(new Date().toISOString())
    } catch (cause) {
      setSavedWorkError(cause instanceof Error ? cause.message : 'Could not refresh saved work.')
    } finally {
      setRefreshingSavedWork(false)
    }
  }, [session, world, refreshingSavedWork, busy])

  const loadForecastState = useCallback(async () => {
    try {
      const [latestForecast, nextCalibration] = await Promise.all([getLatestForecast(), getForecastCalibration()])
      setForecast(latestForecast)
      setCalibration(nextCalibration)
    } catch (cause) {
      console.warn('Perception forecast state is not available yet.', cause)
    }
  }, [])

  const processObjective = useCallback(async (statement: string) => {
    if (resumeInFlight.current) return
    resumeInFlight.current = true
    setBusy(true)
    setError('')
    setNotice('')
    setPortalMode('charging')

    try {
      const preparedShadow = intentShadowRef.current
      const shadowStillMatches = Boolean(
        preparedShadow
        && statement.startsWith(preparedShadow.text.trim())
      )
      const candidateScenarioIds = shadowStillMatches
        ? Array.from(new Set(
            preparedShadow!.preview.candidates.flatMap((candidate) => [
              ...candidate.scenarios.map((scenario) => scenario.id),
              ...(candidate.learning_candidates ?? []).map((learning) => learning.scenario_id),
            ]),
          )).slice(0, 6)
        : []

      const request = submitObjective(statement, candidateScenarioIds.length ? {
        source: 'intent_shadow_v0_8',
        prepared_at: preparedShadow?.preview.prepared_at,
        candidate_scenario_ids: candidateScenarioIds,
      } : undefined)
      await delay(280)
      setPortalMode('absorbing')
      const result = await request
      if (!result.ok || !result.project_id) throw new Error(result.stage || 'Perception could not verify the first action.')
      const [nextWorld, nextLedgers] = await Promise.all([
        getProjectWorld(result.project_id),
        getProjectLedgers(result.project_id),
      ])
      setRuntimeResult(result)
      setWorld(nextWorld)
      setLedgers(nextLedgers)
      setResultDepth('summary')
      setShowEvidence(false)
      setShowSystem(false)
      clearPendingObjective()
      setInput('')
      setPortalMode('transitioning')
      await delay(620)
      setPortalMode('idle')
      setNotice('Perception verified the first bounded action and updated Project World.')
      window.setTimeout(() => document.getElementById('project-world')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
    } catch (cause) {
      setPortalMode('focused')
      setError(cause instanceof Error ? cause.message : 'Perception could not process this objective.')
    } finally {
      resumeInFlight.current = false
      setBusy(false)
    }
  }, [])

  const handleContinueRoute = useCallback(async () => {
    if (!world || busy || continuingRoute) return
    const objective = world.objectives.at(-1)
    if (!objective?.id) {
      setError('No objective is available to continue.')
      return
    }

    setContinuingRoute(true)
    setBusy(true)
    setError('')
    setNotice('')
    setPortalMode('charging')

    try {
      const request = resumeObjective(world.project.id, objective.id)
      await delay(220)
      setPortalMode('absorbing')
      const result = await request
      if (!result.ok || !result.project_id) throw new Error(result.stage || 'Perception could not continue this route.')

      const [nextWorld, nextLedgers] = await Promise.all([
        getProjectWorld(result.project_id),
        getProjectLedgers(result.project_id),
      ])
      setRuntimeResult(result)
      setWorld(nextWorld)
      setLedgers(nextLedgers)
      setPortalMode('transitioning')
      await delay(420)
      setPortalMode('idle')

      const execution = result.local_executions?.at(-1)
      const phase = execution && typeof execution.phase === 'string' ? execution.phase : null
      if (phase === 'in_progress') {
        setNotice('This route already has an active leased worker. Perception did not start a duplicate.')
      } else if (phase === 'retry_wait') {
        setNotice('The previous attempt is inside its bounded retry window. Perception did not duplicate the work.')
      } else if (phase === 'retry_exhausted') {
        setNotice('This route reached its bounded retry limit. The failure remains explicit in Project World.')
      } else {
        setNotice('Perception continued the existing Project World and verified the next bounded work it could safely complete.')
      }
    } catch (cause) {
      setPortalMode('focused')
      setError(cause instanceof Error ? cause.message : 'Perception could not continue this route.')
    } finally {
      setContinuingRoute(false)
      setBusy(false)
    }
  }, [busy, continuingRoute, world])

  const processForecast = useCallback(async (question: string, deadline: string) => {
    if (resumeInFlight.current) return
    const forecastIntake = resolveForecastInput(question, deadline)
    if (forecastIntake.kind === 'ignore') return
    if (forecastIntake.kind === 'conversation') {
      setError('')
      setNotice(forecastIntake.message)
      setPortalMode('focused')
      return
    }
    if (!forecastIntake.deadline) {
      setError('Choose a resolution date for this forecast.')
      return
    }
    const resolvedQuestion = forecastIntake.question
    const deadlineDate = new Date(`${forecastIntake.deadline}T23:59:59`)
    if (Number.isNaN(deadlineDate.getTime()) || deadlineDate.getTime() <= Date.now()) {
      setError('Forecast resolution date must be in the future.')
      return
    }

    resumeInFlight.current = true
    setBusy(true)
    setError('')
    setNotice('')
    setMarketNote('')
    setIntelligenceNote('')
    setPortalMode('charging')

    try {
      const request = createForecast(resolvedQuestion, deadlineDate.toISOString(), 0.5)
      await delay(280)
      setPortalMode('absorbing')
      const result = await request
      if (!result.ok || !result.project_id) throw new Error('Perception could not open this forecast.')

      const [nextWorld, nextCalibration, nextLedgers] = await Promise.all([
        getProjectWorld(result.project_id),
        getForecastCalibration(),
        getProjectLedgers(result.project_id),
      ])
      setRuntimeResult(null)
      setForecast(result.forecast)
      setCalibration(nextCalibration)
      setWorld(nextWorld)
      setLedgers(nextLedgers)
      setResultDepth('summary')
      setShowEvidence(false)
      setShowSystem(false)
      clearPendingObjective()
      setInput('')
      setPortalMode('transitioning')
      await delay(620)
      setPortalMode('idle')
      setNotice('Forecast opened. Run autonomous intelligence to find independent signals.')
      window.setTimeout(() => document.getElementById('forecast-result')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
    } catch (cause) {
      setPortalMode('focused')
      setError(cause instanceof Error ? cause.message : 'Perception could not create this forecast.')
    } finally {
      resumeInFlight.current = false
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    if (!backendConfigured || !supabase) {
      setLoading(false)
      return
    }

    let active = true
    const acceptSession = (nextSession: Session | null) => {
      if (!active) return
      setSession(nextSession)
      if (!nextSession) {
        authHydratedUserRef.current = null
        return
      }
      setAuthOpen(false)
      setAuthSent(false)
    }

    const hydrateSession = async (nextSession: Session) => {
      if (!active) return
      const hydrationKey = `${nextSession.user.id}:${nextSession.user.is_anonymous ? 'anonymous' : 'permanent'}`
      if (authHydratedUserRef.current === hydrationKey) return
      authHydratedUserRef.current = hydrationKey

      try {
        const pending = readPendingObjective()
        if (pending) {
          setExperienceMode(pending.mode)
          if (pending.mode === 'forecast') await processForecast(pending.statement, pending.deadline || defaultForecastDeadline())
          else await processObjective(pending.statement)
        } else {
          await Promise.all([loadLatestWorld(), loadForecastState()])
        }
      } catch (cause) {
        authHydratedUserRef.current = null
        throw cause
      }
    }

    void getAuthCapabilities().then(setAuthCapabilities).catch(() => undefined)

    getSession()
      .then(async (nextSession) => {
        acceptSession(nextSession)
        if (nextSession) await hydrateSession(nextSession)
      })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not restore the Perception session.') })
      .finally(() => { if (active) setLoading(false) })

    const { data: authListener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return
      acceptSession(nextSession)

      // Supabase documents that awaiting async Supabase calls directly inside
      // onAuthStateChange can deadlock the client. Defer post-auth hydration
      // until after the auth callback returns.
      if (event === 'SIGNED_IN' && nextSession) {
        window.setTimeout(() => {
          if (!active) return
          void hydrateSession(nextSession).catch((cause) => {
            if (active) setError(cause instanceof Error ? cause.message : 'Could not continue the Perception session.')
          })
        }, 0)
      }
    })

    return () => {
      active = false
      authListener.subscription.unsubscribe()
    }
  }, [loadForecastState, loadLatestWorld, processForecast, processObjective])

  useEffect(() => () => {
    if (typingTimer.current) window.clearTimeout(typingTimer.current)
    if (intentShadowTimer.current) window.clearTimeout(intentShadowTimer.current)
    intentShadowAbort.current?.abort()
  }, [])

  // Dedicated viewing mode is opt-in: the core becomes an experience without
  // hiding the return control. Escape always restores the working search UI.
  useEffect(() => {
    if (!spectacleMode) return
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSpectacleMode(false)
    }
    window.addEventListener('keydown', onEscape)
    return () => window.removeEventListener('keydown', onEscape)
  }, [spectacleMode])

  // A direct link to the visual makes Perception's signature effect shareable.
  // Preserve auth=return, existing search parameters, and hash fragments.
  useEffect(() => {
    const nextUrl = new URL(window.location.href)
    if (spectacleMode) nextUrl.searchParams.set('watch', '1')
    else nextUrl.searchParams.delete('watch')
    if (nextUrl.href !== window.location.href) {
      window.history.replaceState(window.history.state, '', nextUrl.href)
    }
  }, [spectacleMode])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const statement = input.trim()
    if (!statement || busy) return
    if (intentShadowTimer.current) window.clearTimeout(intentShadowTimer.current)
    intentShadowAbort.current?.abort()
    intentShadowAbort.current = null
    intentShadowGeneration.current += 1

    // Ordinary web SEARCH is the default: no sign-in, Project World or AI job.
    // A separate, explicitly clicked action may start deeper PERCEPTION work.
    if (experienceMode === 'search') {
      setBusy(true)
      setError('')
      setNotice('')
      // Keep the previous clearly labeled results during a repeat search.
      setPortalMode('charging')
      try {
        const nextResults = await fetchGuestWebResults(statement)
        setGuestSearchResults(nextResults)
        setPortalMode('idle')
        // The existing portal compacts into the results toolbar; do not scroll past it.
        window.scrollTo({ top: 0, behavior: 'instant' })
      } catch (cause) {
        setPortalMode('focused')
        setError(cause instanceof Error ? cause.message : 'Web search is temporarily unavailable.')
      } finally {
        setBusy(false)
      }
      return
    }

    const frontDoor = resolveFrontDoorInput(statement)
    if (frontDoor.kind === 'ignore') return
    if (frontDoor.kind === 'conversation') {
      setError('')
      setNotice(frontDoor.message)
      setPortalMode('focused')
      return
    }

    if (experienceMode === 'forecast') {
      const forecastIntake = resolveForecastInput(statement, forecastDeadline)
      if (forecastIntake.kind !== 'forecast') {
        if (forecastIntake.kind === 'conversation') {
          setError('')
          setNotice(forecastIntake.message)
          setPortalMode('focused')
        }
        return
      }
    }

    if (!session) {
      savePendingObjective(frontDoor.statement, experienceMode, experienceMode === 'forecast' ? forecastDeadline : undefined)
      setError('')
      setNotice('Use your email to continue and keep your work across devices.')
      setAuthMode('magic')
      setPortalMode('auth')
      setAuthOpen(true)
      return
    }

    if (experienceMode === 'forecast') {
      await processForecast(frontDoor.statement, forecastDeadline)
      return
    }
    await processObjective(frontDoor.statement)
  }

  const requestSignIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const address = String(new FormData(event.currentTarget).get('email') ?? email).trim()
    if (!address || authBusy) return
    setEmail(address)
    setAuthBusy(true)
    setError('')
    try {
      await requestEmailSignIn(address)
      setAuthSent(true)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not send the sign-in link.')
    } finally {
      setAuthBusy(false)
    }
  }

  const handleOAuthSignIn = async (provider: 'google' | 'apple') => {
    if (authBusy) return
    setAuthBusy(true)
    setError('')
    try {
      await signInWithOAuthProvider(provider)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Could not continue with ${provider}.`)
      setAuthBusy(false)
    }
  }

  const handlePasskeySignIn = async () => {
    if (authBusy) return
    setAuthBusy(true)
    setError('')
    try {
      await signInWithPasskey()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Passkey sign-in is not available yet.')
    } finally {
      setAuthBusy(false)
    }
  }

  const handleRegisterPasskey = async () => {
    if (registeringPasskey) return
    setRegisteringPasskey(true)
    setError('')
    setNotice('')
    try {
      await registerPasskey()
      setNotice('Passkey enabled. Next time, you can sign in with Face ID, Touch ID, your device PIN, or a security key.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Perception could not register a passkey on this device.')
    } finally {
      setRegisteringPasskey(false)
    }
  }

  const handlePasswordAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (authBusy) return

    // Read the DOM form values rather than relying only on React state.
    // iOS/Safari password autofill can visibly populate a controlled input
    // before React receives an onChange event.
    const formData = new FormData(event.currentTarget)
    const address = String(formData.get('email') ?? email).trim()
    const submittedPassword = String(formData.get('password') ?? password)

    if (!address) {
      setError('Enter your email address.')
      return
    }
    const passwordError = validateEmailPassword(submittedPassword, authMode === 'signup' ? 'signup' : 'signin')
    if (passwordError) {
      setError(passwordError)
      return
    }

    setEmail(address)
    setPassword(submittedPassword)
    setAuthBusy(true)
    setError('')
    setNotice(authMode === 'signup' ? 'Creating your Perception account…' : 'Signing you in…')

    try {
      if (authMode === 'signup') {
        const result = await signUpWithPassword(address, submittedPassword)
        if (result.requiresEmailConfirmation) {
          setAuthSent(true)
          setNotice('Check your email once to confirm this account. After that, use your password or passkey.')
        }
      } else {
        await signInWithPassword(address, submittedPassword)
      }
    } catch (cause) {
      setNotice('')
      setError(cause instanceof Error ? cause.message : 'Could not authenticate this account.')
    } finally {
      setAuthBusy(false)
    }
  }

  const handleRunIntelligence = async () => {
    if (!forecast || forecast.status !== 'open' || runningIntelligence) return
    setRunningIntelligence(true)
    setError('')
    setIntelligenceNote('')
    try {
      const result = await runAutonomousForecast(forecast.id)
      const nextWorld = await getProjectWorld(forecast.project_id)
      setForecast(result.forecast)
      setWorld(nextWorld)
      const providers = result.markets.map((market) => market.provider).join(' + ')
      const pieces = [
        result.markets.length ? `${result.markets.length} market signal${result.markets.length === 1 ? '' : 's'} (${providers})` : 'no confident market match',
        `${result.news.recorded} recent evidence item${result.news.recorded === 1 ? '' : 's'}`,
        result.base_rate ? `internal base rate from ${result.base_rate.matched_forecasts} resolved analogs` : 'base-rate abstention',
      ]
      setIntelligenceNote(`${pieces.join(' · ')}. Consensus ${Math.round(result.forecast.current_probability * 100)}%.`)
      setNotice('Autonomous forecast intelligence completed and the auditable consensus was updated.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Perception could not complete the autonomous forecast run.')
    } finally {
      setRunningIntelligence(false)
    }
  }

  const handleAttachMarket = async (ticker: string) => {
    if (!forecast || attachingMarket || forecast.status !== 'open') return
    setAttachingMarket(true)
    setError('')
    setMarketNote('')
    try {
      const result = await attachKalshiMarketSignal(forecast.id, ticker)
      const nextForecast = result.result.forecast
      const nextWorld = await getProjectWorld(forecast.project_id)
      setForecast(nextForecast)
      setWorld(nextWorld)
      setMarketNote(`${result.market.title}: Kalshi ${Math.round(result.market.implied_probability * 100)}% · Perception consensus ${Math.round(nextForecast.current_probability * 100)}%.`)
      setNotice('External prediction-market signal recorded and consensus recalculated.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Perception could not attach that market signal.')
    } finally {
      setAttachingMarket(false)
    }
  }

  const handleResolveForecast = async (outcome: boolean) => {
    if (!forecast || resolvingForecast) return
    setResolvingForecast(true)
    setError('')
    try {
      const result = await resolveForecast(forecast.id, outcome)
      const [nextCalibration, nextWorld] = await Promise.all([
        getForecastCalibration(),
        getProjectWorld(forecast.project_id),
      ])
      setForecast(result.forecast)
      setCalibration(nextCalibration)
      setWorld(nextWorld)
      setNotice(`Forecast resolved ${outcome ? 'YES' : 'NO'} and calibration updated.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Perception could not resolve this forecast.')
    } finally {
      setResolvingForecast(false)
    }
  }

  const handlePrepareOperatorProof = async () => {
    if (runningOperatorTest || busy) return
    setRunningOperatorTest(true)
    setBusy(true)
    setError('')
    setNotice('Materializing a bounded GitHub proof for review…')
    setPortalMode('charging')

    try {
      const plan = await preparePerceptionGitHubSelfTest()
      setOperatorPlan(plan)
      setPortalMode('focused')
      setNotice('P1 planning verified. Review the exact P2 action contract before execution.')
    } catch (cause) {
      setPortalMode('focused')
      setError(cause instanceof Error ? cause.message : 'Perception could not prepare the GitHub proof.')
      setNotice('')
    } finally {
      setRunningOperatorTest(false)
      setBusy(false)
    }
  }

  const handleApproveOperatorProof = async () => {
    if (!operatorPlan || runningOperatorTest || busy) return
    setRunningOperatorTest(true)
    setBusy(true)
    setError('')
    setNotice('Executing the approved bounded GitHub proof…')
    setPortalMode('charging')

    try {
      const result = await executePerceptionGitHubSelfTest(operatorPlan)
      const [nextWorld, nextLedgers] = await Promise.all([
        getProjectWorld(result.project_id),
        getProjectLedgers(result.project_id),
      ])
      setRuntimeResult(null)
      setWorld(nextWorld)
      setLedgers(nextLedgers)
      setOperatorPlan(null)
      setPortalMode('transitioning')
      await delay(420)
      setPortalMode('idle')
      const commit = result.commit_sha ? result.commit_sha.slice(0, 8) : 'observed commit'
      setNotice(`Operator proof verified: ${commit} on ${result.branch}. main was not modified and the temporary P2 grant was revoked.`)
      window.setTimeout(() => document.getElementById('project-world')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
    } catch (cause) {
      setPortalMode('focused')
      setError(cause instanceof Error ? cause.message : 'Perception could not complete the approved GitHub proof.')
      setNotice('')
    } finally {
      setRunningOperatorTest(false)
      setBusy(false)
    }
  }

  const handleDenyOperatorProof = async () => {
    if (!operatorPlan || runningOperatorTest || busy) return
    setRunningOperatorTest(true)
    setBusy(true)
    setError('')
    setNotice('')

    try {
      const deniedProjectId = operatorPlan.project_id
      await denyPerceptionGitHubSelfTest(operatorPlan)
      setOperatorPlan(null)
      if (world?.project.id === deniedProjectId) {
        setLedgers(await getProjectLedgers(deniedProjectId))
      }
      setPortalMode('idle')
      setNotice('Operator action denied. The decision is now recorded in the Execution Ledger.')
    } catch (cause) {
      setPortalMode('focused')
      setError(cause instanceof Error ? cause.message : 'Perception could not record the denial.')
    } finally {
      setRunningOperatorTest(false)
      setBusy(false)
    }
  }

  const logout = async () => {
    setError('')
    try {
      await signOut()
      setSession(null)
      setWorld(null)
      setLedgers(null)
      setRuntimeResult(null)
      setForecast(null)
      setCalibration(null)
      setMarketNote('')
      setIntelligenceNote('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not sign out.')
    }
  }

  const onInputChange = (value: string) => {
    setInput(value)
    const activity = Math.min(1, 0.16 + value.length * 0.008)
    setTypingEnergy(activity)
    if (portalMode !== 'auth' && portalMode !== 'charging' && portalMode !== 'absorbing') setPortalMode('typing')
    if (typingTimer.current) window.clearTimeout(typingTimer.current)
    typingTimer.current = window.setTimeout(() => {
      setTypingEnergy(Math.max(0.08, activity * 0.35))
      setPortalMode('focused')
    }, 420)

    if (intentShadowTimer.current) window.clearTimeout(intentShadowTimer.current)
    intentShadowAbort.current?.abort()
    intentShadowAbort.current = null
    const generation = ++intentShadowGeneration.current

    const provisional = value.trim()
    if (
      !session
      || busy
      || experienceMode === 'forecast'
      || provisional.length < INTENT_SHADOW_MIN_CHARS
    ) {
      intentShadowRef.current = null
      return
    }

    intentShadowTimer.current = window.setTimeout(() => {
      const controller = new AbortController()
      intentShadowAbort.current = controller
      const shadowText = provisional
      const shadowMode = experienceMode

      void previewIntentShadow(shadowText, shadowMode, controller.signal)
        .then((preview) => {
          if (
            controller.signal.aborted
            || intentShadowGeneration.current !== generation
            || !preview
          ) return
          intentShadowRef.current = { text: shadowText, mode: shadowMode, preview }
        })
        .catch((cause) => {
          if (!controller.signal.aborted) console.debug('Perception intent shadow skipped.', cause)
        })
    }, INTENT_SHADOW_DEBOUNCE_MS)
  }

  const closeAuth = () => {
    setAuthOpen(false)
    setAuthSent(false)
    setShowPassword(false)
    setPassword('')
    setError('')
    setPortalMode(input ? 'focused' : 'idle')
  }

  const changeAuthMode = (nextMode: AuthMode) => {
    setAuthMode(nextMode)
    setAuthSent(false)
    setShowPassword(false)
    setPassword('')
    setError('')
  }

  useEffect(() => { authBusyRef.current = authBusy }, [authBusy])

  // Keep keyboard focus inside the sign-in dialog and return it to the
  // original trigger after closing. Do not scroll the page behind the dialog.
  useEffect(() => {
    if (!authOpen) return
    const dialog = authDialogRef.current
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialog?.focus({ preventScroll: true })

    const onAuthKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !authBusyRef.current) {
        event.preventDefault()
        closeAuth()
      }
      if (event.key !== 'Tab' || !dialog) return
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      )).filter((node) => node.getClientRects().length > 0)
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onAuthKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onAuthKeyDown)
      previousFocus?.focus({ preventScroll: true })
    }
  }, [authOpen])

  const selectExperienceMode = (nextMode: ExperienceMode) => {
    if (busy || nextMode === experienceMode) return
    if (nextMode !== 'search') setGuestSearchResults(null)
    if (intentShadowTimer.current) window.clearTimeout(intentShadowTimer.current)
    intentShadowAbort.current?.abort()
    intentShadowAbort.current = null
    intentShadowGeneration.current += 1
    intentShadowRef.current = null
    setExperienceMode(nextMode)
    setError('')
    setNotice('')
    if (portalMode !== 'auth') setPortalMode(input ? 'focused' : 'idle')
  }

  return (
    <main className="perception-shell">
      <header className="home-header">
        <button className="wordmark" type="button" onClick={() => { if (!busy && experienceMode === 'search') { setGuestSearchResults(null); setError(''); setPortalMode('idle') }; window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }) }}>
          <span className="wordmark-mark">P</span>
          <span>PERCEPTION</span>
        </button>
        <nav className="home-public-nav" aria-label="Explore PERCEPTION">
          <a href="/possibilities">EXPLORE</a>
          <a href="/how-it-works">HOW IT WORKS</a>
          <a href="/about">ABOUT</a>
          <a href="/test-lab">TEST LAB</a>
        </nav>
        {session ? (
          <div className="account-actions">
            <button className="quiet-action" type="button" onClick={() => document.getElementById('project-world')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>MY WORK</button>
            <button className="quiet-action" type="button" onClick={() => {
              setResultDepth('depth')
              setShowSystem(true)
              window.setTimeout(() => document.getElementById('project-world')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0)
            }}>SYSTEM</button>
            <button className="icon-action" type="button" onClick={logout} aria-label="Sign out"><LogOut size={15} /></button>
          </div>
        ) : (
          <button className="sign-in-link" type="button" onClick={() => { setAuthMode('magic'); setAuthSent(false); setError(''); setPassword(''); setPortalMode('auth'); setAuthOpen(true) }}>SIGN IN</button>
        )}
      </header>

      <section className={`portal-hero portal-hero--${portalMode} portal-hero--experience-${experienceMode}${experienceMode === 'search' && guestSearchResults ? ' portal-hero--search-results' : ''}${spectacleMode ? ' portal-hero--observatory' : ''}`}>
        {!(experienceMode === 'search' && guestSearchResults) && (
          <button
            className="portal-watch-toggle"
            type="button"
            aria-pressed={spectacleMode}
            onClick={() => setSpectacleMode((active) => !active)}
          >
            {spectacleMode ? 'RETURN TO PERCEPTION' : 'WATCH THE CORE'}
            <span aria-hidden="true">{spectacleMode ? '↙' : '↗'}</span>
          </button>
        )}
        <div className="portal-stage">
          <PlasmaPortal mode={portalMode} experienceMode={experienceMode} energy={Math.min(1, typingEnergy + (spectacleMode ? .32 : 0))} />
          <AmbientFish experienceMode={experienceMode} onSelect={() => setZOpen(true)} />
          <div className="portal-fallback" aria-hidden="true" />
          <div className="portal-reflection" aria-hidden="true" />

          <div className="hero-content">
            <p className="hero-kicker">{experienceMode === 'search' ? 'SEARCH THE WEB · RESULTS FIRST · PERCEPTION ANALYSIS OPTIONAL' : 'Tell Perception what you want to make real.'}</p>
            <h1 className="hero-imagination-title">Your imagination. <em>Made possible.</em></h1>
            <p className="hero-belief">We don’t replace human imagination. We give it the power to become reality.</p>
            <p className="hero-support">Perception understands the goal, builds a route, takes approved action, and verifies what actually changed.</p>
            <div className="experience-switcher" role="group" aria-label="Choose how Perception helps">
              {experienceModes.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  aria-pressed={experienceMode === mode.id}
                  className={experienceMode === mode.id ? 'experience-tab experience-tab--active' : 'experience-tab'}
                  onClick={() => selectExperienceMode(mode.id)}
                  disabled={busy}
                >
                  {mode.label}
                </button>
              ))}
            </div>
            <p className="hero-mode-line">{activeExperience.invitation}</p>
            <form className="hero-input-shell" onSubmit={submit}>
              <input
                value={input}
                onChange={(event) => onInputChange(event.target.value)}
                onFocus={() => { if (portalMode !== 'auth') setPortalMode('focused') }}
                onBlur={() => { if (!input && portalMode !== 'auth') setPortalMode('idle') }}
                placeholder={activeExperience.placeholder}
                aria-label={`${activeExperience.label}: ${activeExperience.placeholder}`}
                disabled={busy}
              />
              <button type="submit" disabled={busy || !input.trim()}>
                <span>{busy ? 'WORKING' : activeExperience.action}</span>
                {experienceMode === 'discover' ? <Compass size={15} /> : experienceMode === 'search' ? <Search size={15} /> : experienceMode === 'forecast' ? <Clock3 size={15} /> : <Sparkles size={15} />}
              </button>
            </form>
            {experienceMode === 'forecast' && (
              <div className="forecast-deadline-field">
                <label htmlFor="forecast-deadline">RESOLUTION DATE</label>
                <input id="forecast-deadline" type="date" value={forecastDeadline} min={new Date(Date.now() + 86400000).toISOString().slice(0, 10)} onChange={(event) => setForecastDeadline(event.target.value)} disabled={busy} />
              </div>
            )}
            <div className="starter-actions" aria-label="Quick ways to start">
              {starterActions.map((starter) => (
                <button key={starter.label} type="button" className="starter-action" onClick={() => {
                  if (starter.mode !== experienceMode) selectExperienceMode(starter.mode)
                  setInput(starter.prompt)
                  setPortalMode('focused')
                }} disabled={busy}>
                  {starter.label}
                </button>
              ))}
            </div>
            <div className="capability-launcher">
              <button
                type="button"
                className={experienceMode === 'forecast' ? 'capability-link capability-link--active' : 'capability-link'}
                onClick={() => selectExperienceMode(experienceMode === 'forecast' ? 'perceive' : 'forecast')}
                disabled={busy}
                aria-pressed={experienceMode === 'forecast'}
              >
                <Clock3 size={12} />
                <span>{experienceMode === 'forecast' ? 'FORECAST WORKSPACE · EXIT' : 'SPECIALIZED · FORECAST'}</span>
              </button>
            </div>
            <p className="track-line">SEE <span>•</span> HEAR <span>•</span> UNDERSTAND <span>•</span> BUILD</p>
            <a className="hero-explore" href="#vision">EXPLORE THE VISION <span aria-hidden="true">↓</span></a>
            {notice && <p className="hero-notice" role="status"><Check size={14} /> {notice}</p>}
            {error && !authOpen && <p className="hero-error" role="alert">{error}</p>}
          </div>
        </div>
      </section>

      {guestSearchResults && experienceMode === 'search' && (
        <div id="guest-web-results" aria-busy={busy}>
          <WebSearchResults
            page={guestSearchResults}
            onAnalyze={(query) => {
              selectExperienceMode('perceive')
              setInput(`Analyze independent sources and competing evidence for: ${query}`)
              setPortalMode('focused')
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
          />
        </div>
      )}

      {session && latestObjective && world && (
        <aside className="companion-work-rail" aria-label="Your saved Perception work">
          <div className="companion-work-rail__main">
            <span className="companion-work-rail__eyebrow"><span aria-hidden="true" className="companion-work-rail__dot" /> YOUR WORK IS PRESERVED</span>
            <strong>{latestObjective.statement}</strong>
            <span className="companion-work-rail__status">
              Current status: {(latestObjective.status || 'unknown').replace(/_/g, ' ')} ·
              Open your workspace to review evidence before treating work as complete.
            </span>
          </div>
          <div className="companion-work-rail__actions">
            <button type="button" onClick={refreshSavedWork} disabled={refreshingSavedWork || busy} aria-busy={refreshingSavedWork}>
              {refreshingSavedWork ? 'CHECKING…' : 'CHECK STATUS'} <Clock3 size={15} aria-hidden="true" />
            </button>
            <button type="button" onClick={() => document.getElementById('project-world')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
              VIEW MY WORK
            </button>
            {savedWorkCheckedAt && (
              <small className="companion-work-rail__checked">Checked {new Date(savedWorkCheckedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</small>
            )}
            {savedWorkError && <small role="alert" className="companion-work-rail__error">{savedWorkError}</small>}
          </div>
        </aside>
      )}

      {world && (
        <section className="world-section result-section" id="project-world">
          <div className="result-intro">
            <p className="section-kicker">{activeForecast ? 'PERCEPTION FORECAST' : 'PERCEPTION RESULT'}</p>
            <h1>
              {activeForecast
                ? `${Math.round(activeForecast.current_probability * 100)}% — ${activeForecast.question}`
                : answer?.headline || world.project.current_reality || world.project.name || 'Perception has a working view.'}
            </h1>
            <p className="result-summary">
              {activeForecast
                ? `This is the current calibrated estimate, not a guarantee. Perception will only move it when new evidence justifies a revision.`
                : answer
                  ? answer.detail
                  : 'Perception has restored your durable Project World.'}
            </p>
            <div className="result-actions">
              <button type="button" onClick={() => setResultDepth('depth')}>GO DEEPER</button>
              {(activeForecast || canContinueObjective) && (
                <button
                  type="button"
                  className="result-action-primary"
                  onClick={activeForecast ? handleRunIntelligence : handleContinueRoute}
                  disabled={busy || continuingRoute || runningIntelligence}
                >
                  {busy || continuingRoute || runningIntelligence ? 'WORKING…' : 'TAKE THE NEXT STEP'}
                </button>
              )}
              <button type="button" onClick={() => { setResultDepth('depth'); setShowEvidence(true) }}>SHOW ME THE EVIDENCE</button>
            </div>
          </div>

          {resultDepth === 'depth' && (
            <div className="result-depth">
              <div className="result-depth-grid">
                <article>
                  <p className="card-label">What Perception found</p>
                  <h2>{activeForecast ? `${Math.round(activeForecast.current_probability * 100)}% current probability` : world.project.current_reality || 'A durable route is active.'}</h2>
                  <p>{activeForecast ? `${verifiedEvidenceCount} verification evidence item${verifiedEvidenceCount === 1 ? '' : 's'} are currently recorded.` : `${verifiedEvidenceCount} verification evidence item${verifiedEvidenceCount === 1 ? '' : 's'} are attached to this Project World.`}</p>
                </article>
                <article>
                  <p className="card-label">What it means</p>
                  <h2>{world.verifications.at(-1)?.passed ? 'The latest bounded effect is verified.' : activeForecast ? 'Confidence should stay provisional.' : 'The objective is still in progress.'}</h2>
                  <p>{activeForecast ? 'Probability can change as independent evidence, base rates, and resolved outcomes arrive.' : 'Perception separates what is known, inferred, attempted, and verified before it changes current reality.'}</p>
                </article>
                <article>
                  <p className="card-label">What should happen next</p>
                  <h2>{activeForecast ? 'Run fresh intelligence when the evidence changes.' : canContinueObjective ? 'Continue the same route.' : 'Review the evidence and decide what to pursue next.'}</h2>
                  <p>{activeForecast ? 'Perception can scan for new signals without rewriting earlier probability versions.' : 'The next action stays inside this Project World so history, permissions, and verification remain intact.'}</p>
                </article>
              </div>

              <div className="result-inspectors">
                <details>
                  <summary>Details</summary>
                  {activeForecast ? (
                    <ForecastPanel
                      forecast={activeForecast}
                      calibration={calibration}
                      resolving={resolvingForecast}
                      attachingMarket={attachingMarket}
                      runningIntelligence={runningIntelligence}
                      marketNote={marketNote}
                      intelligenceNote={intelligenceNote}
                      onResolve={handleResolveForecast}
                      onAttachMarket={handleAttachMarket}
                      onRunIntelligence={handleRunIntelligence}
                    />
                  ) : (
                    <div className="world-grid">
                      <article className="world-card world-card--wide">
                        <p className="card-label">CURRENT REALITY</p>
                        <h2>{world.project.current_reality}</h2>
                        <p>Only verified effects can advance this state.</p>
                      </article>
                      <article className="world-card">
                        <p className="card-label">OBJECTIVE</p>
                        <h3>{latestObjective?.statement || '—'}</h3>
                        <span>{latestObjective?.status || 'active'}</span>
                      </article>
                      <article className="world-card">
                        <p className="card-label">VERIFICATION</p>
                        <h3>{world.verifications.at(-1)?.passed ? 'VERIFIED' : 'PENDING'}</h3>
                        <span>{world.verifications.at(-1)?.evidence.length ?? 0} evidence checks</span>
                      </article>
                    </div>
                  )}
                </details>

                <details open={showEvidence} onToggle={(event) => setShowEvidence(event.currentTarget.open)}>
                  <summary>Evidence</summary>
                  <EvidenceRelationshipPanel world={world} ledgers={ledgers} />
                </details>

                <details>
                  <summary>Activity</summary>
                  <div className="stage-strip" aria-label="Perception verified runtime">
                    {targetStages.map((stage, index) => (
                      <div className={completedStages.has(stage) ? 'stage-chip stage-chip--done' : 'stage-chip'} key={stage}>
                        <span>{completedStages.has(stage) ? '✓' : index + 1}</span>
                        <small>{stage}</small>
                      </div>
                    ))}
                  </div>
                  <p className="activity-summary">{world.events.length} durable events are preserved in this Project World.</p>
                </details>

                <details open={showSystem} onToggle={(event) => setShowSystem(event.currentTarget.open)}>
                  <summary>System</summary>
                  {showSystem && (
                    <div className="system-surface" id="system-surface">
                      <div className="system-actions">
                        <button className="quiet-action" type="button" onClick={handlePrepareOperatorProof} disabled={runningOperatorTest || busy}>
                          {runningOperatorTest ? 'PREPARING…' : 'PREPARE OPERATOR PROOF'}
                        </button>
                        <button className="quiet-action" type="button" onClick={handleRegisterPasskey} disabled={registeringPasskey}>
                          {registeringPasskey ? 'ADDING PASSKEY…' : 'ENABLE PASSKEY'}
                        </button>
                      </div>
                      <TokenEfficiencyPanel />
                      <GrowthOperatorPanel projectId={world.project.id} />
                      {ledgers && (
                        <>
                          <div className="trust-summary" aria-label="Perception trust state">
                            <div><span>KNOWN</span><strong>{ledgers.epistemic.filter((entry) => entry.state === 'observed' || entry.state === 'confirmed').length}</strong><small>trusted claims</small></div>
                            <div><span>INFERRED</span><strong>{ledgers.epistemic.filter((entry) => entry.state === 'inferred').length}</strong><small>revisable claims</small></div>
                            <div><span>ATTEMPTED</span><strong>{ledgers.execution.filter((entry) => entry.phase === 'attempted').length}</strong><small>execution attempts</small></div>
                            <div><span>VERIFIED</span><strong>{ledgers.execution.filter((entry) => entry.phase === 'verified').length}</strong><small>verified effects</small></div>
                          </div>
                          <div className="ledger-panel">
                            <article>
                              <div className="ledger-heading"><p className="card-label">EPISTEMIC LEDGER</p><span>{ledgers.epistemic.length} claims</span></div>
                              <div className="ledger-list">
                                {ledgers.epistemic.slice(-5).reverse().map((entry) => (
                                  <div className="ledger-row" key={entry.id}>
                                    <span className={`ledger-state ledger-state--${entry.state}`}>{entry.state}</span>
                                    <div><strong>{entry.statement}</strong><small>{Math.round(entry.confidence * 100)}% confidence · {entry.claim_key}</small></div>
                                  </div>
                                ))}
                              </div>
                            </article>
                            <article>
                              <div className="ledger-heading"><p className="card-label">EXECUTION LEDGER</p><span>{ledgers.execution.length} effects</span></div>
                              <div className="ledger-list">
                                {ledgers.execution.slice(-7).reverse().map((entry) => (
                                  <div className="ledger-row" key={entry.id}>
                                    <span className={`ledger-state ledger-state--${entry.phase}`}>{entry.phase}</span>
                                    <div><strong>{entry.capability || 'runtime'} · {entry.permission_level}</strong><small>{entry.action_key}</small></div>
                                  </div>
                                ))}
                              </div>
                            </article>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </details>
              </div>
            </div>
          )}
        </section>
      )}

      {!world && session && !loading && (
        <section className="empty-world">
          <p>Signed in. Start with a question or goal; Perception will create a Project World only when the work warrants one.</p>
        </section>
      )}

      {operatorPlan && (
        <div className="approval-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !runningOperatorTest) setOperatorPlan(null)
        }}>
          <section className="approval-card" role="dialog" aria-modal="true" aria-labelledby="operator-approval-title">
            <button className="auth-close" type="button" onClick={() => setOperatorPlan(null)} disabled={runningOperatorTest} aria-label="Close approval review"><X size={18} /></button>
            <div className="approval-icon"><ShieldCheck size={18} /></div>
            <p className="section-kicker">P2 · EXPLICIT APPROVAL</p>
            <h2 id="operator-approval-title">Review the exact GitHub change.</h2>
            <p className="approval-intro">P1 has only inspected and planned. Closing this review does not approve or deny it; the pending action will remain recoverable from the Execution Ledger.</p>

            <div className="approval-grid">
              <div><span>STATUS</span><strong>AWAITING YOUR DECISION</strong></div>
              <div><span>PERMISSION WINDOW</span><strong>15 minutes after approval · revoked after execution</strong></div>
              <div><span>REPOSITORY</span><strong>{operatorPlan.contract.repository}</strong></div>
              <div><span>BASE</span><strong>{operatorPlan.contract.base_branch} · {operatorPlan.contract.base_sha?.slice(0, 10)}</strong></div>
              <div className="approval-wide"><span>WORKING BRANCH</span><strong>{operatorPlan.contract.working_branch}</strong></div>
              <div className="approval-wide"><span>PLANNED FILES</span><strong>{operatorPlan.files.map((file) => file.path).join(', ')}</strong></div>
              <div className="approval-wide"><span>TESTS</span><strong>{operatorPlan.contract.tests.join(' · ') || 'Bounded scope and independent GitHub observation'}</strong></div>
              <div className="approval-wide"><span>VERIFICATION</span><strong>{operatorPlan.contract.verification.requirements.join(' · ')}</strong></div>
              <div><span>PERMISSION</span><strong>{operatorPlan.contract.permission.level} · {operatorPlan.contract.permission.capability}</strong></div>
              <div><span>ROLLBACK</span><strong>Delete working branch · main remains untouched</strong></div>
            </div>

            <div className="approval-guardrail">
              <ShieldCheck size={14} />
              <span>If {operatorPlan.contract.base_branch} no longer matches the pinned commit, execution stops and Perception must rematerialize the plan.</span>
            </div>

            <div className="approval-actions">
              <button type="button" className="approval-cancel" onClick={() => setOperatorPlan(null)} disabled={runningOperatorTest}>NOT NOW</button>
              <button type="button" className="approval-deny" onClick={handleDenyOperatorProof} disabled={runningOperatorTest}>DENY</button>
              <button type="button" className="approval-run" onClick={handleApproveOperatorProof} disabled={runningOperatorTest}>
                {runningOperatorTest ? 'EXECUTING…' : 'APPROVE P2 & RUN PROOF'}
              </button>
            </div>
          </section>
        </div>
      )}

      {authOpen && (
        <div className="auth-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !authBusy) closeAuth() }}>
          <section ref={authDialogRef} tabIndex={-1} className="auth-card auth-card--modern auth-card--welcoming" role="dialog" aria-modal="true" aria-labelledby="auth-title" aria-describedby="auth-intro">
            <button className="auth-close" type="button" onClick={closeAuth} aria-label="Close sign in"><X size={18} /></button>
            <div className="auth-icon"><KeyRound size={18} /></div>
            <p className="auth-brandline">PERCEPTION <span>·</span> YOUR SPACE TO CREATE</p>

            {!authSent ? (
              <>
                <p className="section-kicker">{authMode === 'signup' ? 'START SOMETHING WONDERFUL' : authMode === 'magic' ? 'NO PASSWORD NEEDED' : 'WELCOME BACK'}</p>
                <h2 id="auth-title">{authMode === 'signup' ? 'Give your ideas a home.' : authMode === 'magic' ? 'Your next step is in your inbox.' : 'Pick up where you left off.'}</h2>
                <p id="auth-intro">{authMode === 'signup' ? 'Save your work, return to ideas, and explore new possibilities across your devices.' : authMode === 'magic' ? 'Enter the email linked to your account. We’ll send a one-time link to sign you in.' : 'Continue your ideas and saved projects with the method you used before.'}</p>

                {authMode !== 'magic' ? (
                  <>
                    {(authCapabilities.passkey || authCapabilities.google || authCapabilities.apple) && (
                      <>
                        <div className="auth-provider-stack" aria-label="Available sign-in methods">
                          {authCapabilities.passkey && (
                            <button className="auth-provider" type="button" onClick={handlePasskeySignIn} disabled={authBusy}>
                              <KeyRound size={17} />
                              <span>{authBusy ? 'WORKING…' : 'CONTINUE WITH PASSKEY'}</span>
                              <span aria-hidden="true" />
                            </button>
                          )}
                          {authCapabilities.google && (
                            <button className="auth-provider" type="button" onClick={() => handleOAuthSignIn('google')} disabled={authBusy}>
                              <span className="auth-provider-mark" aria-hidden="true">G</span>
                              <span>CONTINUE WITH GOOGLE</span>
                              <span aria-hidden="true" />
                            </button>
                          )}
                          {authCapabilities.apple && (
                            <button className="auth-provider" type="button" onClick={() => handleOAuthSignIn('apple')} disabled={authBusy}>
                              <span className="auth-provider-mark" aria-hidden="true">A</span>
                              <span>CONTINUE WITH APPLE</span>
                              <span aria-hidden="true" />
                            </button>
                          )}
                        </div>
                        <div className="auth-divider">OR CONTINUE WITH EMAIL</div>
                      </>
                    )}
                    <div className="auth-mode-switch" role="group" aria-label="Choose email sign-in or account creation">
                      <button type="button" aria-pressed={authMode === 'signin'} className={authMode === 'signin' ? 'auth-mode-tab auth-mode-tab--active' : 'auth-mode-tab'} onClick={() => changeAuthMode('signin')}>SIGN IN</button>
                      <button type="button" aria-pressed={authMode === 'signup'} className={authMode === 'signup' ? 'auth-mode-tab auth-mode-tab--active' : 'auth-mode-tab'} onClick={() => changeAuthMode('signup')}>CREATE ACCOUNT</button>
                    </div>
                    <form onSubmit={handlePasswordAuth} className="auth-password-form">
                      <label className="auth-field-label" htmlFor="perception-auth-email">Email address</label>
                      <input
                        id="perception-auth-email"
                        type="email"
                        name="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        placeholder="you@example.com"
                        autoComplete="email"
                        autoCapitalize="none"
                        spellCheck={false}
                        inputMode="email"
                        required
                      />
                      <div className="auth-field-heading">
                        <label className="auth-field-label" htmlFor="perception-auth-password">{authMode === 'signup' ? 'Create a password' : 'Password'}</label>
                        {authMode === 'signin' && (
                          <button type="button" className="auth-inline-link" onClick={() => changeAuthMode('magic')}>Forgot password? Use email link</button>
                        )}
                      </div>
                      <div className="auth-password-field">
                        <input
                          id="perception-auth-password"
                          type={showPassword ? 'text' : 'password'}
                          name="password"
                          value={password}
                          onChange={(event) => setPassword(event.target.value)}
                          placeholder={authMode === 'signup' ? 'At least 8 characters' : 'Enter your password'}
                          autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                          minLength={authMode === 'signup' ? 8 : undefined}
                          required
                        />
                        <button type="button" className="auth-password-toggle" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>
                          {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                        </button>
                      </div>
                      <button className="auth-primary-submit" type="submit" disabled={authBusy}>
                        {authBusy ? 'WORKING…' : authMode === 'signup' ? 'CREATE MY ACCOUNT' : 'CONTINUE TO MY WORK'}
                      </button>
                    </form>
                    <button className="auth-magic-choice" type="button" onClick={() => changeAuthMode('magic')}>
                      <Mail size={17} aria-hidden="true" />
                      <span>Use a one-time email link instead</span>
                    </button>
                  </>
                ) : (
                  <>
                    <form onSubmit={requestSignIn} className="auth-password-form">
                      <label className="auth-field-label" htmlFor="perception-magic-email">Your email address</label>
                      <input id="perception-magic-email" name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" autoComplete="email" autoCapitalize="none" spellCheck={false} inputMode="email" required />
                      <button className="auth-primary-submit" type="submit" disabled={authBusy}>{authBusy ? 'SENDING…' : 'EMAIL ME A SIGN-IN LINK'}</button>
                    </form>
                    <button className="auth-text-action" type="button" onClick={() => changeAuthMode('signin')}>Back to all sign-in options</button>
                  </>
                )}
              </>
            ) : (
              <>
                <p className="section-kicker">ONE MORE STEP</p>
                <h2 id="auth-title">Check your inbox.</h2>
                <p id="auth-intro">
                  We sent an account email to <strong>{email}</strong>.
                  {authMode === 'signup'
                    ? ' Open the confirmation email, then return to sign in.'
                    : ' Open the newest sign-in link to return to your work.'}
                </p>
                <p className="auth-help-text">Don’t see it? Check spam or junk, and make sure the address is correct.</p>
                <button className="auth-secondary" type="button" onClick={() => { setAuthSent(false); changeAuthMode('magic') }}>TRY ANOTHER EMAIL</button>
                <button className="auth-text-action" type="button" onClick={() => changeAuthMode('signin')}>Back to sign in</button>
              </>
            )}

            {error && <p id="auth-feedback" className="auth-error" role="alert">{error}</p>}
            <small>Use the sign-in method linked to your account. A one-time email link also works without a password.</small>
            {error && <p className="auth-error" role="alert">{error}</p>}
            <small>Email link sign-in is ready. For password sign-in or account options, choose “Use password or another method.”</small>
          </section>
        </div>
      )}

      <ZCompanion
        experienceMode={experienceMode}
        signedIn={Boolean(session)}
        hasSavedWork={Boolean(session && world && latestObjective)}
        savedWorkStatus={latestObjective?.status ?? null}
        checkingWork={refreshingSavedWork}
        isBusy={busy}
        open={zOpen}
        onOpenChange={setZOpen}
        onStart={(mode, idea) => {
          if (busy) return
          selectExperienceMode(mode)
          setInput(idea)
          setPortalMode('focused')
          window.scrollTo({ top: 0, behavior: 'smooth' })
          window.setTimeout(() => document.querySelector<HTMLInputElement>('.hero-input-shell input')?.focus(), 260)
        }}
        onViewWork={() => document.getElementById('project-world')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
        onCheckWork={() => { void refreshSavedWork() }}
        onOpenAccount={() => { setAuthMode('magic'); setAuthSent(false); setError(''); setPassword(''); setPortalMode('auth'); setAuthOpen(true) }}
      />

      <PerceptionVision onStart={(prompt, mode) => {
        selectExperienceMode(mode)
        setInput(prompt)
        setPortalMode('focused')
        window.scrollTo({ top: 0, behavior: 'smooth' })
        window.setTimeout(() => document.querySelector<HTMLInputElement>('.hero-input-shell input')?.focus(), 400)
      }} />

      <footer className="home-footer">
        <span>PERCEPTION</span>
        <nav className="home-site-map" aria-label="PERCEPTION site pages">
          <a href="/about">ABOUT</a>
          <a href="/possibilities">POSSIBILITIES</a>
          <a href="/how-it-works">HOW IT WORKS</a>
          <a href="/your-work">YOUR WORK</a>
          <a href="/trust">TRUST</a>
          <a href="/agents">AGENTS</a>
          <a href="/test-lab">TEST LAB</a>
          <a href="/faq">FAQ</a>
        </nav>
        <p>Workers produce evidence. Perception owns truth. Verified effects update Project World.</p>
      </footer>
    </main>
  )
}

export default App
