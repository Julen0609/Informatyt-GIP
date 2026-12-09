'use client'

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { MessageSquare, X, AlertTriangle, Layers, ExternalLink, Loader2, Sparkles, Mic, Trash2, Send, Bug, Bot, RotateCcw, Lock } from 'lucide-react'
import styles from './FeedbackWidget.module.css'
import {
  useNemesIA,
  MasterFunctionDefinition,
  NemesIAHostContext,
  ConfirmationDetailItem,
  captureSoftwareSnapshot,
  getNemesIALatestLogs,
} from './useNemesIA'
import { getProjectTrackerMasterFunctions } from './trackerMasterFunctions'
import { nemesiaFormRegistry } from './nemesiaFormRegistry'
import { createClient } from '@/lib/supabase'
import { trackerSupabase } from './trackerSupabase'
import { fetchProjectVariables } from './projectVariables'

export interface CustomCommand {
  id: string
  name: string
  description?: string
  action: () => void | Promise<void>
}

export interface FeedbackWidgetProps {
  position?: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left' | 'custom'
  customStyle?: React.CSSProperties
  buttonStyle?: React.CSSProperties
  projectId?: string
  projectToken?: string
  projectIds?: string[]
  clientEmail?: string
  clientPassword?: string
  userEmail?: string
  adsUrl?: string
  customCommands?: CustomCommand[]
  softwareName?: string
  masterFunctions?: MasterFunctionDefinition[]
  customContext?: Partial<NemesIAHostContext>
}

export default function FeedbackWidget({
  position = 'bottom-right',
  customStyle,
  buttonStyle,
  projectId,
  projectToken,
  projectIds,
  clientEmail,
  clientPassword,
  userEmail,
  adsUrl,
  customCommands = [],
  softwareName = 'Project Tracker',
  masterFunctions,
  customContext,
}: FeedbackWidgetProps) {
  const router = useRouter()
  const pathname = usePathname()
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const [isOpen, setIsOpen] = useState(false)
  const [hasOpenedOnce, setHasOpenedOnce] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [iframeLoaded, setIframeLoaded] = useState(false)
  const [toast, setToast] = useState<{ message: string; type: string } | null>(null)
  const [isChatbotLoading, setIsChatbotLoading] = useState(false)
  const [iframeConfirmation, setIframeConfirmation] = useState<{
    id?: string
    toolName: string
    targetDescription: string
    subtitle?: string
    details?: ConfirmationDetailItem[]
    parameters?: Record<string, any>
    stepIndex: number
    totalSteps: number
  } | null>(null)
  const [pendingVoiceConfirmation, setPendingVoiceConfirmation] = useState<{
    action: any
    formattedDisplay?: {
      title: string
      subtitle?: string
      details?: ConfirmationDetailItem[]
    } | null
    stepIndex: number
    totalSteps: number
    resolve: (approved: boolean) => void
  } | null>(null)
  const [cachedProjects, setCachedProjects] = useState<Array<{ id: string; name: string }>>([])
  const [cachedClients, setCachedClients] = useState<Array<{ id: string; name: string; company: string | null }>>([])
  const [currentUserEmail, setCurrentUserEmail] = useState<string | null>(userEmail || null)

  // Dual-mode (Tester Suite vs NemesIA Chatbot) & DB Bypass state
  const [isTestingMode, setIsTestingMode] = useState(false)
  const [isAlphaEnv, setIsAlphaEnv] = useState(false)
  const [alphaBlockedNoTesting, setAlphaBlockedNoTesting] = useState(false)
  const [authenticatedTester, setAuthenticatedTester] = useState<{ id: string; name: string; email: string; project_id?: string } | null>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('feedback-widget-tester')
        if (saved) return JSON.parse(saved)
      } catch {}
    }
    return null
  })
  const [testerEmail, setTesterEmail] = useState('')
  const [testerPassword, setTesterPassword] = useState('')
  const [testerLoading, setTesterLoading] = useState(false)
  const [testerError, setTesterError] = useState<string | null>(null)
  const [currentFrameMode, setCurrentFrameMode] = useState<'classic' | 'nemesia'>('nemesia')
  const [isDbBypassed, setIsDbBypassed] = useState<boolean>(false)
  const [bypassedDbName, setBypassedDbName] = useState<string | null>(null)
  const [isLocalhost, setIsLocalhost] = useState<boolean>(false)
  const [projectBypassConfig, setProjectBypassConfig] = useState<{ alwaysId: string | null; testingId: string | null }>({ alwaysId: null, testingId: null })

  // Synchronize client-side localhost and bypass state on mount
  useEffect(() => {
    if (typeof window === 'undefined') return
    const hostIsLocal = window.location.origin.includes('localhost') || window.location.origin.includes('127.0.0.1')
    setIsLocalhost(hostIsLocal)

    const savedBypass = localStorage.getItem('tracker_db_bypass')
    if (savedBypass) {
      try {
        const parsed = JSON.parse(savedBypass)
        setIsDbBypassed(Boolean(parsed.isBypassed))
        setBypassedDbName(parsed.databaseName || null)
      } catch {}
    }

    const savedMode = localStorage.getItem('feedback-widget-localhost-mode')
    if (hostIsLocal && savedMode === 'tester') {
      setIsTestingMode(true)
      setCurrentFrameMode('classic')
    }

    const handleBypassEvent = (e: Event) => {
      const custom = e as CustomEvent
      if (custom.detail) {
        setIsDbBypassed(Boolean(custom.detail.isBypassed))
        setBypassedDbName(custom.detail.databaseName || null)
      }
    }
    window.addEventListener('tracker-db-bypass', handleBypassEvent)
    return () => window.removeEventListener('tracker-db-bypass', handleBypassEvent)
  }, [])

  const switchFrameMode = (newMode: 'classic' | 'nemesia') => {
    setCurrentFrameMode(newMode)
    if (iframeRef.current?.contentWindow) {
      try {
        iframeRef.current.contentWindow.postMessage({ type: 'TRACKER_SET_IFRAME_MODE', mode: newMode }, '*')
      } catch (err) {
        console.warn('[FeedbackWidget] Mode switch notice:', err)
      }
    }
  }


  // Direct quick vocal recorder state & Assistant speaking animation state
  const [isRecording, setIsRecording] = useState(false)
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const [showCancelModal, setShowCancelModal] = useState(false)
  const [isAssistantSpeaking, setIsAssistantSpeaking] = useState(false)
  const [isProcessingVoice, setIsProcessingVoice] = useState(false)
  const [speakingScale, setSpeakingScale] = useState<number>(1.0)
  const [speakingBands, setSpeakingBands] = useState<number[]>([0.22, 0.38, 0.55, 0.38, 0.22])
  const [isLauncherNearby, setIsLauncherNearby] = useState(false)
  const orbButtonRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (isOpen) {
      setIsLauncherNearby(false)
      return
    }
    const handleMouseMove = (e: MouseEvent) => {
      const el = orbButtonRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const cx = rect.left + rect.width / 2
      const cy = rect.top + rect.height / 2
      const dist = Math.hypot(e.clientX - cx, e.clientY - cy)
      setIsLauncherNearby((prev) => (prev ? dist <= 175 : dist <= 135))
    }
    window.addEventListener('mousemove', handleMouseMove, { passive: true })
    return () => window.removeEventListener('mousemove', handleMouseMove)
  }, [isOpen])

  const resolvedToken =
    projectToken ||
    projectId ||
    process.env.NEXT_PUBLIC_TRACKER_PROJECT_ID ||
    process.env.NEXT_PUBLIC_PROJECT_ID ||
    process.env.NEXT_PUBLIC_ADS_PROJECT_TOKEN ||
    process.env.NEXT_PUBLIC_PROJECT_TRACKER_TOKEN ||
    ''

  const conversationStorageKey = `nemesia_conversation_id_${resolvedToken || 'default'}`

  // Shared persistent conversation ID between host direct API and iframe front-end (scoped per project)
  const [conversationId, setConversationId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(conversationStorageKey)
      if (saved) return saved
      const newId = crypto.randomUUID()
      localStorage.setItem(conversationStorageKey, newId)
      return newId
    }
    return ''
  })

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioStreamRef = useRef<MediaStream | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const recordTimerRef = useRef<any>(null)
  const cancelRequestedRef = useRef<boolean>(false)
  const activeDurationRef = useRef<number>(0)
  const activeAudioRef = useRef<HTMLAudioElement | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null)
  const animFrameRef = useRef<number | null>(null)

  // Listen to Supabase host user authentication
  useEffect(() => {
    if (userEmail) {
      setCurrentUserEmail(userEmail)
      return
    }
    const supabase = createClient()
    supabase.auth.getUser().then(({ data }) => {
      if (data?.user?.email) {
        setCurrentUserEmail(data.user.email)
      }
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setCurrentUserEmail(session?.user?.email || null)
    })

    return () => {
      subscription?.unsubscribe()
    }
  }, [userEmail])

  // Pre-load accessible projects and clients to provide UUIDs in host context
  useEffect(() => {
    const supabase = createClient()
    supabase
      .from('projects')
      .select('id, name')
      .order('name', { ascending: true })
      .then(
        ({ data }) => {
          if (data && data.length > 0) {
            setCachedProjects(data)
          }
        },
        (err: any) => console.warn('[FeedbackWidget] Project cache notice:', err)
      )

    supabase
      .from('clients')
      .select('id, first_name, last_name, company')
      .order('created_at', { ascending: false })
      .then(
        ({ data }) => {
          if (data && data.length > 0) {
            setCachedClients(
              data.map((c) => ({
                id: c.id,
                name: [c.first_name, c.last_name].filter(Boolean).join(' ') || c.company || 'Client sans nom',
                company: c.company || null,
              }))
            )
          }
        },
        (err: any) => console.warn('[FeedbackWidget] Client cache notice:', err)
      )
  }, [])

  // Resolution of server URL and project token
  let rawUrl = (
    adsUrl ||
    process.env.NEXT_PUBLIC_ADS_URL ||
    process.env.NEXT_PUBLIC_PROJECT_TRACKER_URL ||
    'https://agenticdrivensoftware.contentmaker.to'
  ).replace(/\/$/, '')

  if (rawUrl.startsWith('http://') && !rawUrl.includes('localhost') && !rawUrl.includes('127.0.0.1')) {
    rawUrl = rawUrl.replace('http://', 'https://')
  }
  const resolvedUrl = rawUrl

  const resolvedClientEmail =
    clientEmail ||
    process.env.NEXT_PUBLIC_TRACKER_CLIENT_EMAIL ||
    ''

  const resolvedClientPassword =
    clientPassword ||
    process.env.NEXT_PUBLIC_TRACKER_CLIENT_PASSWORD ||
    ''

  const iframeSrc = useMemo(() => {
    const params = new URLSearchParams()
    if (resolvedToken) params.set('token', resolvedToken)
    if (projectIds && projectIds.length > 0) params.set('projectIds', projectIds.join(','))
    if (resolvedClientEmail) params.set('clientEmail', resolvedClientEmail)
    if (resolvedClientPassword) params.set('clientPassword', resolvedClientPassword)
    if (currentUserEmail) params.set('userEmail', currentUserEmail)
    if (conversationId) params.set('conversationId', conversationId)
    params.set('mode', currentFrameMode)
    if (typeof window !== 'undefined') {
      params.set('hostOrigin', window.location.origin)
      params.set('hostHostname', window.location.hostname)
    }
    const trackerUrl = process.env.NEXT_PUBLIC_PROJECT_TRACKER_URL || (typeof window !== 'undefined' ? window.location.origin : 'https://nms-project-tracker.vercel.app')
    params.set('projectTrackerUrl', trackerUrl)
    params.set('isLocalhost', isLocalhost ? '1' : '0')
    params.set('isTestingMode', isTestingMode ? '1' : '0')
    params.set('isDbBypassed', isDbBypassed ? '1' : '0')
    if (bypassedDbName) params.set('bypassedDbName', bypassedDbName)
    if (authenticatedTester) params.set('tester', JSON.stringify(authenticatedTester))
    return `${resolvedUrl}/?${params.toString()}`
  }, [resolvedUrl, resolvedToken, projectIds, resolvedClientEmail, resolvedClientPassword, currentUserEmail, conversationId, currentFrameMode, isTestingMode, isLocalhost, isDbBypassed, bypassedDbName, authenticatedTester])

  // 1. Setup NemesIA Host Master Functions & Dynamic Context
  const PROJECT_TRACKER_PROJECT_ID = '19c56f13-9eac-4e2e-940c-608e6aa2296a'
  const effectiveFunctions = useMemo(() => {
    const isProjectTrackerHost =
      softwareName === 'Project Tracker' ||
      resolvedToken === PROJECT_TRACKER_PROJECT_ID

    if (isProjectTrackerHost) {
      const defaults = getProjectTrackerMasterFunctions(router)
      if (masterFunctions && masterFunctions.length > 0) {
        return [...masterFunctions, ...defaults.filter((d) => !masterFunctions.some((m) => m.name === d.name))]
      }
      return defaults
    }

    return masterFunctions && masterFunctions.length > 0 ? masterFunctions : []
  }, [masterFunctions, router, softwareName, resolvedToken])

  const activeProjectFromUrl = useMemo(() => {
    if (!pathname) return null
    const match = pathname.match(/\/projects\/([0-9a-f-]{36})/i)
    if (match) {
      const pId = match[1]
      const found = cachedProjects.find((p) => p.id === pId)
      return { id: pId, name: found?.name || 'Projet actif' }
    }
    return null
  }, [pathname, cachedProjects])

  const [formRegistryVersion, setFormRegistryVersion] = useState(0)

  useEffect(() => {
    const unsub = nemesiaFormRegistry.subscribe(() => {
      setFormRegistryVersion((v) => v + 1)
    })
    return () => {
      unsub()
    }
  }, [])

  const effectiveContext: NemesIAHostContext = useMemo(() => {
    return {
      softwareName,
      currentPage: pathname || '/',
      clientEmail: resolvedClientEmail,
      clientPassword: resolvedClientPassword,
      userEmail: currentUserEmail || undefined,
      visibleState: {
        pathname,
        activeProject: activeProjectFromUrl,
        availableProjects: cachedProjects.map((p) => ({ id: p.id, name: p.name })),
        availableClients: cachedClients.map((c) => ({ id: c.id, name: c.name, company: c.company })),
        activePageForms: nemesiaFormRegistry.getFieldsSummary(),
        currentUserEmail,
        ...customContext?.visibleState,
      },
      ...customContext,
    }
  }, [
    softwareName,
    pathname,
    resolvedClientEmail,
    resolvedClientPassword,
    currentUserEmail,
    cachedProjects,
    cachedClients,
    activeProjectFromUrl,
    customContext,
    formRegistryVersion,
  ])

  const { refMap: nemesiaRefMap } = useNemesIA({
    softwareName,
    context: effectiveContext,
    masterFunctions: effectiveFunctions,
  })

  const resolveConfirmationDisplay = useCallback(
    async (
      toolName: string,
      parameters: Record<string, any> | undefined,
      fallbackTitle: string
    ): Promise<{
      title: string
      subtitle?: string
      details?: ConfirmationDetailItem[]
      hasCustomFormatter: boolean
    }> => {
      const fn = effectiveFunctions.find((f) => f.name === toolName)
      if (fn?.formatConfirmation) {
        try {
          const formatted = await fn.formatConfirmation(parameters || {}, nemesiaRefMap)
          if (typeof formatted === 'string' && formatted.trim()) {
            return { title: formatted.trim(), hasCustomFormatter: true }
          }
          if (formatted && typeof formatted === 'object' && formatted.title) {
            return {
              title: formatted.title,
              subtitle: formatted.subtitle,
              details: formatted.details,
              hasCustomFormatter: true,
            }
          }
        } catch (err) {
          console.warn(`[FeedbackWidget] formatConfirmation error for "${toolName}":`, err)
        }
      }
      return { title: fallbackTitle, hasCustomFormatter: false }
    },
    [effectiveFunctions, nemesiaRefMap]
  )

  // Synchronize host context to NemesIA iframe whenever projects, pathname or context changes
  useEffect(() => {
    if (iframeRef.current?.contentWindow) {
      const serializableFunctions = effectiveFunctions.map((fn) => ({
        name: fn.name,
        description: fn.description,
        group: fn.group,
        parameters: fn.parameters,
      }))
      iframeRef.current.contentWindow.postMessage(
        {
          type: 'NEMESIA_PROVIDE_HOST_CONTEXT',
          context: effectiveContext,
          masterFunctions: serializableFunctions,
        },
        '*'
      )
    }
  }, [effectiveContext, effectiveFunctions, iframeLoaded])

  // 2. In-app notifications listener for NemesIA
  useEffect(() => {
    function onNotify(e: Event) {
      const customEvent = e as CustomEvent
      if (customEvent.detail?.message) {
        setToast({
          message: customEvent.detail.message,
          type: customEvent.detail.type || 'info',
        })
        const timer = setTimeout(() => setToast(null), 4000)
        return () => clearTimeout(timer)
      }
    }
    window.addEventListener('nemesia-notify', onNotify)
    return () => window.removeEventListener('nemesia-notify', onNotify)
  }, [])

  useEffect(() => {
    setMounted(true)
    console.log('%c🚀 [FeedbackWidget Frame] Initialisation', 'background: #0f172a; color: #38bdf8; font-weight: bold; padding: 4px 8px; border-radius: 4px;', {
      adsUrl: resolvedUrl,
      projectToken: resolvedToken,
      iframeSrc,
      isConfigured: Boolean(resolvedToken)
    })
  }, [resolvedUrl, resolvedToken, iframeSrc])

  useEffect(() => {
    console.log(`%c[FeedbackWidget Frame] État bulle: ${isOpen ? '🟢 OUVERTE' : '🔴 FERMÉE'}`, 'font-weight: bold; font-size: 13px; color: #38bdf8;')
    if (isOpen) {
      console.log(`%c[FeedbackWidget Frame] Source iframe: ${iframeSrc}`, 'font-size: 12px; color: #a855f7;')
      if (iframeRef.current?.contentWindow) {
        iframeRef.current.contentWindow.postMessage(
          { type: 'NEMESIA_REFRESH_MESSAGES', conversationId },
          '*'
        )
      }
    }
  }, [isOpen, iframeSrc, conversationId])

  // Forward host user clicks to the testing widget iframe for active time telemetry (PRJ063)
  useEffect(() => {
    const handleHostClick = () => {
      if (iframeRef.current?.contentWindow) {
        try {
          iframeRef.current.contentWindow.postMessage({ type: 'TRACKER_HOST_USER_CLICK' }, '*')
        } catch {}
      }
    }
    window.addEventListener('click', handleHostClick, { capture: true, passive: true })
    return () => window.removeEventListener('click', handleHostClick, { capture: true })
  }, [])

  // Sync loading state & per-action guard-rail confirmation from NemesIA iframe when chatbot is closed
  useEffect(() => {
    const handleIframeSync = (event: MessageEvent) => {
      if (!event.data || typeof event.data !== 'object') return
      if (event.data.type === 'NEMESIA_LOADING_STATE') {
        setIsChatbotLoading(Boolean(event.data.isLoading))
      } else if (event.data.type === 'NEMESIA_CONFIRMATION_REQUIRED') {
        const conf = event.data.confirmation
        if (!conf) {
          setIframeConfirmation(null)
          return
        }
        setIframeConfirmation(conf)
        void (async () => {
          const resolved = await resolveConfirmationDisplay(
            conf.toolName,
            conf.parameters,
            conf.targetDescription || conf.toolName
          )
          if (resolved.hasCustomFormatter) {
            setIframeConfirmation((prev) =>
              prev && prev.id === conf.id
                ? {
                    ...prev,
                    targetDescription: resolved.title,
                    subtitle: resolved.subtitle,
                    details: resolved.details,
                  }
                : prev
            )
            try {
              if (iframeRef.current?.contentWindow) {
                iframeRef.current.contentWindow.postMessage(
                  {
                    type: 'NEMESIA_CONFIRMATION_DISPLAY',
                    id: conf.id,
                    display: {
                      title: resolved.title,
                      subtitle: resolved.subtitle,
                      details: resolved.details,
                    },
                  },
                  '*'
                )
              }
            } catch {}
          }
        })()
      } else if (event.data.type === 'NEMESIA_CONFIRMATION_CLEARED') {
        setIframeConfirmation(null)
      }
    }
    window.addEventListener('message', handleIframeSync)
    return () => window.removeEventListener('message', handleIframeSync)
  }, [resolveConfirmationDisplay])

  // Database Bypass Helpers on Host Domain
  const ensureTrackerAuth = async (): Promise<boolean> => {
    try {
      const { data } = await trackerSupabase.auth.getSession()
      if (data?.session) return true
      if (resolvedClientEmail && resolvedClientPassword) {
        const { data: signInData, error } = await trackerSupabase.auth.signInWithPassword({
          email: resolvedClientEmail,
          password: resolvedClientPassword,
        })
        return !error && !!signInData?.session
      }
    } catch (e) {
      console.warn('[FeedbackWidget Host] ensureTrackerAuth notice:', e)
    }
    return false
  }

  const activateDbById = async (dbId: string) => {
    try {
      await ensureTrackerAuth()
      const { data: dbData, error: dbErr } = await trackerSupabase
        .from('supabase_databases')
        .select('id, name, supabase_url, anon_key')
        .eq('id', dbId)
        .single()

      if (dbData) {
        const anonKey = dbData.anon_key || (dbData as any).supabase_anon_key
        const payload = {
          isBypassed: true,
          databaseName: dbData.name,
          supabaseUrl: dbData.supabase_url,
          supabaseAnonKey: anonKey,
          forcedLocal: false,
        }
        setIsDbBypassed(true)
        setBypassedDbName(dbData.name)
        localStorage.setItem('tracker_db_bypass', JSON.stringify(payload))
        localStorage.removeItem('tracker_db_bypass_forced_local')
        if (typeof document !== 'undefined') {
          document.cookie = `tracker_db_bypass=${encodeURIComponent(JSON.stringify(payload))}; path=/; max-age=2592000; SameSite=Lax`
        }
        window.dispatchEvent(new CustomEvent('tracker-db-bypass', { detail: payload }))
        console.log(`%c[FeedbackWidget Host] 🔌 Court-circuitage ACTIF vers : ${dbData.name} (${dbData.supabase_url})`, 'background: #10b981; color: #fff; font-weight: bold; padding: 2px 6px; border-radius: 4px;')
        return payload
      } else if (dbErr) {
        console.error('[FeedbackWidget Host] Error loading db Data:', dbErr)
      }
    } catch (e) {
      console.error('[FeedbackWidget Host] Error activating DB bypass:', e)
    }
    return null
  }

  const clearHostDbBypass = () => {
    localStorage.removeItem('tracker_db_bypass')
    if (typeof document !== 'undefined') {
      document.cookie = 'tracker_db_bypass=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax'
    }
    setIsDbBypassed(false)
    setBypassedDbName(null)
    window.dispatchEvent(new CustomEvent('tracker-db-bypass', { detail: { isBypassed: false } }))
    console.log('%c[FeedbackWidget Host] 🧹 Court-circuitage désactivé (Base par défaut)', 'color: #94a3b8;')
  }

  const handleToggleLocalhostMode = async (targetMode: 'classic' | 'tester', autoReload: boolean = true) => {
    if (typeof window === 'undefined') return
    localStorage.setItem('feedback-widget-localhost-mode', targetMode)

    let targetTestingId = projectBypassConfig.testingId
    let targetAlwaysId = projectBypassConfig.alwaysId

    if ((!targetTestingId && targetMode === 'tester') || (!targetAlwaysId && targetMode === 'classic')) {
      await ensureTrackerAuth()
      const { data: prj } = await trackerSupabase
        .from('projects')
        .select('id, db_bypass_always_id, db_bypass_testing_id')
        .eq('id', resolvedToken)
        .maybeSingle()
      if (prj) {
        targetTestingId = prj.db_bypass_testing_id || null
        targetAlwaysId = prj.db_bypass_always_id || null
      }
    }

    if (targetMode === 'tester') {
      setIsTestingMode(true)
      switchFrameMode('classic')
      if (targetTestingId) {
        await activateDbById(targetTestingId)
      }
    } else {
      setIsTestingMode(false)
      switchFrameMode('nemesia')
      if (targetAlwaysId) {
        await activateDbById(targetAlwaysId)
      } else {
        clearHostDbBypass()
      }
    }

    if (autoReload) {
      window.location.reload()
    }
  }

  // Automatic Environment & Testing Mode Detection on Host
  useEffect(() => {
    if (typeof window === 'undefined') return

    const currentOrigin = window.location.origin
    const currentHostname = window.location.hostname.toLowerCase()
    const hostIsLocal = currentOrigin.includes('localhost') || currentOrigin.includes('127.0.0.1')
    setIsLocalhost(hostIsLocal)

    let rawVercelEnv = ''
    try {
      if (typeof process !== 'undefined' && process.env) {
        rawVercelEnv = process.env.NEXT_PUBLIC_VERCEL_ENV || process.env.VITE_VERCEL_ENV || process.env.VERCEL_ENV || ''
      }
    } catch {}

    const vercelEnv = (rawVercelEnv || '').toLowerCase()
    const isVercelDomain = currentHostname.endsWith('.vercel.app') || currentHostname === 'vercel.app'
    const vercelSubdomain = isVercelDomain ? currentHostname.replace(/\.vercel\.app$/, '') : ''
    const hasVercelPreviewHash = /-[a-z0-9]{8,12}(?:-[a-z0-9]+)?$/i.test(vercelSubdomain) || /-[a-z0-9]{8,12}$/i.test(vercelSubdomain)

    const isVercelPreviewDeployment = isVercelDomain && (
      vercelEnv === 'preview' ||
      currentHostname.includes('-git-') ||
      vercelSubdomain.includes('preview') ||
      vercelSubdomain.includes('alpha') ||
      vercelSubdomain.includes('staging') ||
      hasVercelPreviewHash
    )

    const isExplicitProduction = vercelEnv === 'production' || process.env.NEXT_PUBLIC_ENVIRONMENT === 'production'

    const isAlpha = !hostIsLocal && !isExplicitProduction && (
      isVercelPreviewDeployment ||
      (!isVercelDomain && (
        currentHostname.includes('preview') || 
        currentHostname.includes('alpha') || 
        currentHostname.includes('staging')
      )) ||
      process.env.NEXT_PUBLIC_ENVIRONMENT === 'alpha' ||
      process.env.NEXT_PUBLIC_ENVIRONMENT === 'preview'
    )
    setIsAlphaEnv(Boolean(isAlpha))

    const savedLocalhostMode = localStorage.getItem('feedback-widget-localhost-mode')

    if (resolvedToken) {
      ensureTrackerAuth().then(async () => {
        fetchProjectVariables(resolvedToken, true)
        const { data: project } = await trackerSupabase
          .from('projects')
          .select('id, db_bypass_always_id, db_bypass_testing_id')
          .eq('id', resolvedToken)
          .maybeSingle()

        const alwaysId = project?.db_bypass_always_id || null
        const testingId = project?.db_bypass_testing_id || null
        setProjectBypassConfig({ alwaysId, testingId })

        const { data: versions } = await trackerSupabase
          .from('versions')
          .select('id, semver, status')
          .eq('project_id', resolvedToken)

        let testingVer: any = null
        if (versions && versions.length > 0) {
          const sorted = [...versions].sort((a, b) => {
            const parse = (v: string) => v.split('.').map((n: string) => parseInt(n, 10) || 0)
            const [aMaj, aMin, aPat] = parse(a.semver)
            const [bMaj, bMin, bPat] = parse(b.semver)
            if (bMaj !== aMaj) return bMaj - aMaj
            if (bMin !== aMin) return bMin - aMin
            return bPat - aPat
          })
          testingVer = sorted.find(v => v.status === 'testing') || null
        }

        const versionIsTesting = Boolean(testingVer)
        const effectiveTesting = hostIsLocal
          ? (savedLocalhostMode === 'tester' || (savedLocalhostMode === null && versionIsTesting))
          : (isAlpha && versionIsTesting)

        setAlphaBlockedNoTesting(Boolean(isAlpha && !versionIsTesting && !alwaysId))
        setIsTestingMode(Boolean(effectiveTesting))
        if (effectiveTesting) {
          setCurrentFrameMode('classic')
        }

        const forcedLocal = hostIsLocal && localStorage.getItem('tracker_db_bypass_forced_local') === 'true'
        if (!forcedLocal) {
          if (alwaysId) {
            activateDbById(alwaysId)
          } else if (effectiveTesting && testingId) {
            activateDbById(testingId)
          } else if (!effectiveTesting && !alwaysId) {
            clearHostDbBypass()
          }
        }
      })
    }
  }, [resolvedToken, resolvedClientEmail, resolvedClientPassword])

  // Listen to messages from the ADS inside the iframe
  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (!event.data || typeof event.data !== 'object') return

      if (
        event.data.type === 'CLOSE_FEEDBACK_WIDGET' ||
        event.data.type === 'CLOSE_ADS_WIDGET' ||
        event.data.type === 'TRACKER_CLOSE_IFRAME' ||
        event.data.type === 'NEMESIA_NAVIGATE_ACTION'
      ) {
        setIsOpen(false)
      }

      if (event.data.type === 'TRACKER_ACTIVATE_DB_BYPASS' && event.data.payload) {
        const payload = event.data.payload
        setIsDbBypassed(true)
        setBypassedDbName(payload.databaseName || null)
        localStorage.setItem('tracker_db_bypass', JSON.stringify(payload))
        localStorage.removeItem('tracker_db_bypass_forced_local')
        if (typeof document !== 'undefined') {
          document.cookie = `tracker_db_bypass=${encodeURIComponent(JSON.stringify(payload))}; path=/; max-age=2592000; SameSite=Lax`
        }
        window.dispatchEvent(new CustomEvent('tracker-db-bypass', { detail: payload }))
        console.log(`%c[FeedbackWidget Host] 🔌 DB Bypass synchronisé par l'iframe vers : ${payload.databaseName}`, 'background: #10b981; color: #fff; font-weight: bold; padding: 2px 6px; border-radius: 4px;')
      }

      if (event.data.type === 'TRACKER_CLEAR_DB_BYPASS') {
        const payload = event.data.payload || { isBypassed: false, forcedLocal: true }
        setIsDbBypassed(false)
        setBypassedDbName(null)
        localStorage.setItem('tracker_db_bypass', JSON.stringify(payload))
        localStorage.setItem('tracker_db_bypass_forced_local', 'true')
        if (typeof document !== 'undefined') {
          document.cookie = 'tracker_db_bypass=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax'
        }
        window.dispatchEvent(new CustomEvent('tracker-db-bypass', { detail: payload }))
        console.log(`%c[FeedbackWidget Host] 🔌 DB Bypass désactivé par l'iframe`, 'background: #64748b; color: #fff; font-weight: bold; padding: 2px 6px; border-radius: 4px;')
      }

      if (event.data.type === 'TRACKER_TESTER_LOGOUT') {
        setAuthenticatedTester(null)
        localStorage.removeItem('feedback-widget-tester')
      }

      if (event.data.type === 'TRACKER_IFRAME_MODE_CHANGED' && (event.data.mode === 'classic' || event.data.mode === 'nemesia')) {
        setCurrentFrameMode(event.data.mode)
      }

      if (event.data.type === 'TRACKER_SET_LOCALHOST_MODE' && (event.data.mode === 'classic' || event.data.mode === 'tester')) {
        handleToggleLocalhostMode(event.data.mode, true)
      }

      if (event.data.type === 'NEMESIA_ASSISTANT_SPEAKING_START') {
        setIsAssistantSpeaking(true)
      }

      if (event.data.type === 'NEMESIA_ASSISTANT_SPEAKING_END') {
        setIsAssistantSpeaking(false)
      }

      if (event.data.type === 'NEMESIA_CONVERSATION_CHANGED' && event.data.conversationId) {
        const nextConvId = String(event.data.conversationId)
        setConversationId(nextConvId)
        try {
          localStorage.setItem(conversationStorageKey, nextConvId)
        } catch {}
      }

      if (event.data.type === 'EXECUTE_CUSTOM_COMMAND' && event.data.commandId) {
        const cmd = customCommands.find(c => c.id === event.data.commandId)
        if (cmd) {
          try {
            cmd.action()
          } catch (err) {
            console.error('[FeedbackWidget Frame] Error executing custom command:', err)
          }
        }
      }
    }

    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [customCommands])

  // Audio playback & lipsync management for quick assistant vocal response
  const stopAssistantAudio = () => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current)
      animFrameRef.current = null
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.stop()
        sourceNodeRef.current.disconnect()
      } catch {}
      sourceNodeRef.current = null
    }
    if (audioCtxRef.current) {
      try {
        if (audioCtxRef.current.state !== 'closed') {
          audioCtxRef.current.close().catch(() => {})
        }
      } catch {}
      audioCtxRef.current = null
    }
    if (activeAudioRef.current) {
      try {
        activeAudioRef.current.pause()
        activeAudioRef.current.src = ''
        activeAudioRef.current.load()
      } catch {}
      activeAudioRef.current = null
    }
    setIsAssistantSpeaking(false)
    setSpeakingScale(1.0)
  }

  // Keyboard shortcuts for confirmation prompt (Enter = Accept, Escape = Refuse)
  useEffect(() => {
    const hasActiveConfirm = Boolean(pendingVoiceConfirmation || iframeConfirmation)
    if (!hasActiveConfirm) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== 'Escape') return
      const target = e.target as HTMLElement | null
      const tag = target?.tagName
      if (e.key === 'Enter' && (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable)) {
        return
      }

      const approved = e.key === 'Enter'
      e.preventDefault()
      e.stopPropagation()

      if (pendingVoiceConfirmation) {
        pendingVoiceConfirmation.resolve(approved)
      } else if (iframeConfirmation) {
        if (iframeRef.current?.contentWindow) {
          iframeRef.current.contentWindow.postMessage(
            { type: 'NEMESIA_CONFIRMATION_DECISION', approved },
            '*'
          )
        }
        setIframeConfirmation(null)
      }
    }

    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [pendingVoiceConfirmation, iframeConfirmation])

  const playAssistantAudioWithLipsync = async (audioUrl: string) => {
    stopAssistantAudio()

    const fullAudioUrl = audioUrl.startsWith('http')
      ? audioUrl
      : `${resolvedUrl}${audioUrl}`

    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext
      if (!AudioCtx) throw new Error('Web Audio not supported')

      const ctx = new AudioCtx()
      audioCtxRef.current = ctx

      if (ctx.state === 'suspended') {
        await ctx.resume()
      }

      const res = await fetch(fullAudioUrl)
      if (!res.ok) throw new Error(`Audio fetch failed: ${res.status}`)
      const arrayBuf = await res.arrayBuffer()
      const audioBuffer = await ctx.decodeAudioData(arrayBuf)

      const source = ctx.createBufferSource()
      source.buffer = audioBuffer
      sourceNodeRef.current = source

      const analyser = ctx.createAnalyser()
      analyser.fftSize = 256
      analyser.smoothingTimeConstant = 0.25 // Highly reactive to speech syllables and rhythm

      source.connect(analyser)
      analyser.connect(ctx.destination)

      setIsAssistantSpeaking(true)
      source.start(0)

      const freqData = new Uint8Array(analyser.frequencyBinCount)
      let smoothedScale = 1.0
      const smoothedBands = [0.22, 0.35, 0.5, 0.35, 0.22]
      const bandRanges: [number, number][] = [
        [1, 3],
        [4, 7],
        [8, 12],
        [13, 17],
        [18, 24],
      ]

      const analyzeFrame = () => {
        analyser.getByteFrequencyData(freqData)
        // Focus on vocal formants and speech frequencies (~150Hz to 3800Hz)
        let total = 0
        const startBin = 1
        const endBin = Math.min(freqData.length, 24)
        for (let i = startBin; i <= endBin; i++) {
          total += freqData[i]
        }
        const avg = total / (endBin - startBin + 1) // 0 - 255
        // Speech threshold: silence/breath pauses return smoothly to rest scale 1.0
        const vocalEnergy = avg > 16 ? (avg - 16) / 105 : 0
        const clampedEnergy = Math.min(1, vocalEnergy)

        // Target scale: 1.0 during silent pauses between words, pulsing up to 1.18 on vocal peaks
        const targetScale = 1.0 + clampedEnergy * 0.18

        // Fast attack on syllables, smooth decay on pauses:
        if (targetScale > smoothedScale) {
          smoothedScale += (targetScale - smoothedScale) * 0.48
        } else {
          smoothedScale += (targetScale - smoothedScale) * 0.22
        }

        // Compute 5 frequency-correlated equalizer bands for the Design 4 speaking notch
        const nextBands = bandRanges.map(([bStart, bEnd], idx) => {
          let sum = 0
          let count = 0
          const limit = Math.min(freqData.length - 1, bEnd)
          for (let i = bStart; i <= limit; i++) {
            sum += freqData[i]
            count++
          }
          const bandAvg = count > 0 ? sum / count : 0
          const norm = bandAvg > 14 ? Math.min(1, (bandAvg - 14) / 115) : 0
          const target = 0.2 + norm * 0.85
          const prev = smoothedBands[idx]
          smoothedBands[idx] =
            target > prev ? prev + (target - prev) * 0.52 : prev + (target - prev) * 0.24
          return parseFloat(Math.min(1.05, smoothedBands[idx]).toFixed(3))
        })

        setSpeakingScale(parseFloat(smoothedScale.toFixed(3)))
        setSpeakingBands(nextBands)

        animFrameRef.current = requestAnimationFrame(analyzeFrame)
      }

      animFrameRef.current = requestAnimationFrame(analyzeFrame)

      source.onended = () => {
        if (animFrameRef.current) {
          cancelAnimationFrame(animFrameRef.current)
          animFrameRef.current = null
        }
        setSpeakingScale(1.0)
        setIsAssistantSpeaking(false)
        if (sourceNodeRef.current) {
          try {
            sourceNodeRef.current.disconnect()
          } catch {}
          sourceNodeRef.current = null
        }
        try {
          if (ctx.state !== 'closed') {
            ctx.close().catch(() => {})
          }
        } catch {}
        audioCtxRef.current = null
      }
    } catch (fallbackErr) {
      console.warn('[FeedbackWidget] Audio lipsync fallback to HTMLAudio:', fallbackErr)
      const audio = new Audio(fullAudioUrl)
      activeAudioRef.current = audio
      setIsAssistantSpeaking(true)
      setSpeakingScale(1.08)

      audio.onended = () => {
        setIsAssistantSpeaking(false)
        setSpeakingScale(1.0)
        activeAudioRef.current = null
      }
      audio.onerror = () => {
        setIsAssistantSpeaking(false)
        setSpeakingScale(1.0)
        activeAudioRef.current = null
      }
      audio.play().catch(() => {
        setIsAssistantSpeaking(false)
        setSpeakingScale(1.0)
      })
    }
  }

  // Direct quick vocal recording handlers
  const startVoiceRecording = async () => {
    if (isProcessingVoice || isChatbotLoading) return
    stopAssistantAudio()
    cancelRequestedRef.current = false
    activeDurationRef.current = 0
    setRecordingSeconds(0)

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      audioStreamRef.current = stream
      audioChunksRef.current = []

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : ''

      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          audioChunksRef.current.push(e.data)
        }
      }

      recorder.onstop = async () => {
        clearInterval(recordTimerRef.current)
        if (audioStreamRef.current) {
          audioStreamRef.current.getTracks().forEach((t) => t.stop())
          audioStreamRef.current = null
        }

        const durationFinal = activeDurationRef.current

        if (cancelRequestedRef.current) {
          audioChunksRef.current = []
          setRecordingSeconds(0)
          cancelRequestedRef.current = false
          return
        }

        const audioBlob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        })
        audioChunksRef.current = []
        setRecordingSeconds(0)

        if (audioBlob.size > 0) {
          try {
            setIsProcessingVoice(true)

            // Direct communication with VPS without opening the widget
            const formData = new FormData()
            formData.append('file', audioBlob, 'nemesia_voice.webm')
            formData.append('conversationId', conversationId || crypto.randomUUID())
            formData.append('audioDuration', String(durationFinal > 0 ? durationFinal : 1))
            if (resolvedToken) formData.append('projectToken', resolvedToken)
            if (projectIds && projectIds.length > 0) formData.append('projectIds', JSON.stringify(projectIds))
            if (resolvedClientEmail) formData.append('clientEmail', resolvedClientEmail)
            if (resolvedClientPassword) formData.append('clientPassword', resolvedClientPassword)
            if (currentUserEmail) formData.append('userEmail', currentUserEmail)
            formData.append('languageCode', 'fra')
            formData.append(
              'softwareContext',
              JSON.stringify({
                softwareName,
                currentPage: pathname || '/',
                visibleState: effectiveContext.visibleState,
              })
            )
            formData.append(
              'masterFunctions',
              JSON.stringify(
                effectiveFunctions.map((fn) => ({
                  name: fn.name,
                  description: fn.description,
                  group: fn.group,
                  parameters: fn.parameters,
                }))
              )
            )

            const response = await fetch(`${resolvedUrl}/api/ai/voice-chat`, {
              method: 'POST',
              body: formData,
            })

            const rawVoiceText = await response.text()
            let data: any = null
            try {
              data = JSON.parse(rawVoiceText)
            } catch {
              const snippet = rawVoiceText.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 220)
              const parseErr: any = new Error(
                `Réponse invalide du serveur (HTTP ${response.status})${snippet ? ` : ${snippet}` : ''}`
              )
              parseErr.httpStatus = response.status
              throw parseErr
            }
            setIsProcessingVoice(false)

            if (!response.ok || !data.success) {
              const apiErr: any = new Error(data.error || `Erreur serveur HTTP ${response.status}`)
              apiErr.httpStatus = response.status
              throw apiErr
            }

            if (data.conversationId) {
              setConversationId(data.conversationId)
              if (typeof window !== 'undefined') {
                localStorage.setItem(conversationStorageKey, data.conversationId)
              }
              if (iframeRef.current?.contentWindow) {
                iframeRef.current.contentWindow.postMessage(
                  { type: 'NEMESIA_CONVERSATION_CHANGED', conversationId: data.conversationId },
                  '*'
                )
              }
            }

            // 1. Execute local master functions & handle 2-pass / agentic verification before TTS
            let finalResponseData = data
            let hopCount = 1
            const maxHops = 3

            const executeLocalActions = async (actionsToRun: any[]) => {
              const results: Array<{
                id?: string
                toolName: string
                parameters: Record<string, any>
                success: boolean
                result?: any
                error?: string
                stack?: string | null
                isValidationError?: boolean
                userRefused?: boolean
                consoleLogs?: string[]
                screenshotUrl?: string | null
              }> = []

              const actionsToConfirm = (actionsToRun || []).filter(
                (a: any) => a?.requiresConfirmation || a?.actionMode === 'confirm'
              )
              const refusedIndices = new Set<number>()
              if (actionsToConfirm.length > 0) {
                for (let idx = 0; idx < actionsToConfirm.length; idx++) {
                  const actToConfirm = actionsToConfirm[idx]
                  const toolName = actToConfirm.toolName || actToConfirm.name
                  const resolved = await resolveConfirmationDisplay(
                    toolName,
                    actToConfirm.parameters,
                    actToConfirm.targetDescription || toolName
                  )
                  const approved = await new Promise<boolean>((resolve) => {
                    setPendingVoiceConfirmation({
                      action: actToConfirm,
                      formattedDisplay: resolved.hasCustomFormatter
                        ? {
                            title: resolved.title,
                            subtitle: resolved.subtitle,
                            details: resolved.details,
                          }
                        : null,
                      stepIndex: idx + 1,
                      totalSteps: actionsToConfirm.length,
                      resolve,
                    })
                  })
                  setPendingVoiceConfirmation(null)
                  if (!approved) {
                    const origIdx = actionsToRun.indexOf(actToConfirm)
                    if (origIdx >= 0) refusedIndices.add(origIdx)
                  }
                }
              }

              for (let actIdx = 0; actIdx < actionsToRun.length; actIdx++) {
                const act = actionsToRun[actIdx]
                const targetFnName = act.toolName || act.name
                if (refusedIndices.has(actIdx)) {
                  results.push({
                    id: act.id,
                    toolName: targetFnName,
                    parameters: act.parameters || {},
                    success: false,
                    userRefused: true,
                    isValidationError: true,
                    error: "Action refusée par l'utilisateur lors de la demande de confirmation.",
                  })
                  continue
                }
                const found = effectiveFunctions.find((f) => f.name === targetFnName)
                if (!found) {
                  results.push({
                    id: act.id,
                    toolName: targetFnName,
                    parameters: act.parameters || {},
                    success: false,
                    error: `Fonction "${targetFnName}" introuvable dans cette application.`,
                    isValidationError: true,
                  })
                  continue
                }

                try {
                  const res = await found.execute(act.parameters || {}, new Map())
                  results.push({
                    id: act.id,
                    toolName: targetFnName,
                    parameters: act.parameters || {},
                    success: true,
                    result: res,
                  })
                } catch (fnErr: any) {
                  const isValErr = Boolean(fnErr?.isValidationError || fnErr?.name === 'ValidationError')
                  let screenshotUrl: string | null = null
                  let consoleLogs: string[] | undefined = undefined
                  if (isValErr) {
                    console.warn('[FeedbackWidget] MasterFunction validation notice:', fnErr?.message || fnErr)
                  } else {
                    console.error('[FeedbackWidget] MasterFunction execution error:', fnErr)
                    consoleLogs = getNemesIALatestLogs().slice(-25)
                    try {
                      screenshotUrl = await captureSoftwareSnapshot()
                    } catch {}
                  }
                  results.push({
                    id: act.id,
                    toolName: targetFnName,
                    parameters: act.parameters || {},
                    success: false,
                    error: fnErr?.message || "Erreur lors de l'exécution de l'action",
                    stack: fnErr?.stack || null,
                    isValidationError: isValErr,
                    consoleLogs,
                    screenshotUrl,
                  })
                }
              }
              return results
            }

            if (finalResponseData.actions && Array.isArray(finalResponseData.actions) && finalResponseData.actions.length > 0) {
              if (finalResponseData.awaitingToolResults) {
                while (
                  finalResponseData.awaitingToolResults &&
                  Array.isArray(finalResponseData.actions) &&
                  finalResponseData.actions.length > 0 &&
                  hopCount <= maxHops
                ) {
                  const executedActions = await executeLocalActions(finalResponseData.actions)
                  const completeRes = await fetch(`${resolvedUrl}/api/ai/voice-chat/complete`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      conversationId: finalResponseData.conversationId,
                      requestId: finalResponseData.requestId,
                      transcribedText: finalResponseData.transcribedText || '',
                      executedActions,
                      hopCount,
                      projectToken: resolvedToken || undefined,
                      projectIds: projectIds && projectIds.length > 0 ? projectIds : undefined,
                      clientEmail: resolvedClientEmail || undefined,
                      clientPassword: resolvedClientPassword || undefined,
                      userEmail: currentUserEmail || undefined,
                      softwareContext: {
                        softwareName,
                        currentPage: pathname || '/',
                        visibleState: effectiveContext.visibleState,
                      },
                      masterFunctions: effectiveFunctions.map((fn) => ({
                        name: fn.name,
                        description: fn.description,
                        group: fn.group,
                        parameters: fn.parameters,
                      })),
                    }),
                  })

                  const completeData = await completeRes.json()
                  if (!completeRes.ok || !completeData.success) {
                    throw new Error(completeData.error || 'Erreur lors de la vérification vocale')
                  }
                  finalResponseData = completeData
                  hopCount += 1
                }
              } else {
                // Legacy 1-pass mode
                await executeLocalActions(finalResponseData.actions)
              }
            }

            // 2. Play AI assistant response vocal with REAL-TIME lipsync scale & refresh iframe messages
            if (iframeRef.current?.contentWindow) {
              iframeRef.current.contentWindow.postMessage(
                {
                  type: 'NEMESIA_REFRESH_MESSAGES',
                  conversationId: finalResponseData.conversationId || conversationId,
                },
                '*'
              )
            }
            if (finalResponseData.assistantAudioUrl) {
              playAssistantAudioWithLipsync(finalResponseData.assistantAudioUrl)
            }

            if (finalResponseData.message && !finalResponseData.assistantAudioUrl) {
              setToast({
                message: finalResponseData.message,
                type: 'info',
              })
              setTimeout(() => setToast(null), 5000)
            }
          } catch (err: any) {
            setIsProcessingVoice(false)
            const errMsg = String(err?.message || '')
            const errLower = errMsg.toLowerCase()
            const isOfflineOrLocalNet =
              (typeof navigator !== 'undefined' && navigator.onLine === false) ||
              (err instanceof TypeError &&
                (errLower.includes('failed to fetch') ||
                  errLower.includes('networkerror') ||
                  errLower.includes('load failed') ||
                  errLower.includes('network request failed'))) ||
              errLower.includes('err_internet_disconnected')

            if (isOfflineOrLocalNet) {
              setToast({
                message: 'Connexion internet instable ou coupée. Vérifiez votre réseau et réessayez.',
                type: 'warning',
              })
              setTimeout(() => setToast(null), 4500)
            } else {
              console.error('[FeedbackWidget] Vocal transmission error:', err)
              if (resolvedToken && err?.httpStatus !== 401 && err?.httpStatus !== 402) {
                fetch(`${resolvedUrl}/api/ai/feedback/confirm`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    projectToken: resolvedToken,
                    type: 'ai_auto_feedback',
                    title: `[Auto-IA • Bug] Erreur vocal : ${(errMsg || 'Erreur serveur').slice(0, 68)}`,
                    description: `Endpoint : /api/ai/voice-chat (widget fermé)\nErreur détaillée : ${errMsg}`,
                    conversationId,
                    contextUrl: typeof window !== 'undefined' ? window.location.href : undefined,
                    browserLogs: getNemesIALatestLogs(),
                  }),
                }).catch(() => {})
              }
              setToast({
                message: errMsg || 'Erreur de transmission vocale à NemesIA',
                type: 'error',
              })
              setTimeout(() => setToast(null), 4000)
            }
          }
        }
      }

      recorder.start(250)
      mediaRecorderRef.current = recorder
      isRecordingRef.current = true
      setIsRecording(true)

      recordTimerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => {
          const next = prev + 1
          activeDurationRef.current = next
          return next
        })
      }, 1000)
    } catch (err: any) {
      console.error('[FeedbackWidget] Microphone access error:', err)
      setToast({
        message: "Impossible d'accéder au microphone. Veuillez autoriser l'accès audio.",
        type: 'error',
      })
      setTimeout(() => setToast(null), 4000)
    }
  }

  const handleRequestCancelRecording = () => {
    showCancelModalRef.current = true
    setShowCancelModal(true)
  }

  const handleConfirmCancelRecording = () => {
    cancelRequestedRef.current = true
    showCancelModalRef.current = false
    setShowCancelModal(false)
    isRecordingRef.current = false
    setIsRecording(false)
    clearInterval(recordTimerRef.current)
    setRecordingSeconds(0)

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop()
      } catch (err) {
        console.warn('[FeedbackWidget] Stop recorder notice on cancel:', err)
      }
    }
  }

  const handleKeepRecording = () => {
    showCancelModalRef.current = false
    setShowCancelModal(false)
  }

  const handleValidateAndSend = () => {
    cancelRequestedRef.current = false
    showCancelModalRef.current = false
    setShowCancelModal(false)
    isRecordingRef.current = false
    setIsRecording(false)
    clearInterval(recordTimerRef.current)

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        if (mediaRecorderRef.current.state === 'recording') {
          mediaRecorderRef.current.requestData()
        }
        mediaRecorderRef.current.stop()
      } catch (err) {
        console.warn('[FeedbackWidget] Stop recorder notice on send:', err)
      }
    }
  }

  // Keyboard Shortcuts & Handlers Refs
  const isRecordingRef = useRef(isRecording)
  isRecordingRef.current = isRecording
  const showCancelModalRef = useRef(showCancelModal)
  showCancelModalRef.current = showCancelModal
  const isOpenRef = useRef(isOpen)
  isOpenRef.current = isOpen

  const validateAndSendRef = useRef(handleValidateAndSend)
  validateAndSendRef.current = handleValidateAndSend
  const confirmCancelRef = useRef(handleConfirmCancelRecording)
  confirmCancelRef.current = handleConfirmCancelRecording
  const keepRecordingRef = useRef(handleKeepRecording)
  keepRecordingRef.current = handleKeepRecording
  const requestCancelRef = useRef(handleRequestCancelRecording)
  requestCancelRef.current = handleRequestCancelRecording
  const startVoiceRecordingRef = useRef(startVoiceRecording)
  startVoiceRecordingRef.current = startVoiceRecording

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // 1. If cancellation confirmation modal is open:
      if (showCancelModalRef.current) {
        if (e.key === 'Enter' || e.code === 'Enter' || e.code === 'NumpadEnter' || e.keyCode === 13) {
          e.preventDefault()
          e.stopPropagation()
          confirmCancelRef.current()
          return
        }
        if (e.key === 'Escape' || e.code === 'Escape' || e.keyCode === 27) {
          e.preventDefault()
          e.stopPropagation()
          keepRecordingRef.current()
          return
        }
        return
      }

      // 2. If voice recording is in progress:
      const isCurrentlyRecording =
        isRecordingRef.current ||
        Boolean(mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive')

      if (isCurrentlyRecording) {
        // Enter sends recording
        if (e.key === 'Enter' || e.code === 'Enter' || e.code === 'NumpadEnter' || e.keyCode === 13) {
          e.preventDefault()
          e.stopPropagation()
          validateAndSendRef.current()
          return
        }
        // Escape or Delete (Suppr) requests cancel with confirmation modal
        if (
          e.key === 'Escape' ||
          e.key === 'Delete' ||
          e.code === 'Escape' ||
          e.code === 'Delete' ||
          e.keyCode === 27 ||
          e.keyCode === 46
        ) {
          e.preventDefault()
          e.stopPropagation()
          requestCancelRef.current()
          return
        }
      }

      // 3. If idle: Ctrl + Alt launches vocal mode
      if (!isCurrentlyRecording && !isOpenRef.current && !showCancelModalRef.current) {
        const isAltGr = Boolean(e.getModifierState && e.getModifierState('AltGraph'))
        if (e.ctrlKey && e.altKey && !isAltGr) {
          if (e.key === 'Control' || e.key === 'Alt' || e.key.toLowerCase() === 'v' || e.code === 'KeyV') {
            e.preventDefault()
            e.stopPropagation()
            startVoiceRecordingRef.current()
            return
          }
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [])

  useEffect(() => {
    return () => {
      clearInterval(recordTimerRef.current)
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop()
        } catch {}
      }
      if (audioStreamRef.current) {
        try {
          audioStreamRef.current.getTracks().forEach((t) => t.stop())
        } catch {}
        audioStreamRef.current = null
      }
      stopAssistantAudio()
    }
  }, [])

  if (!mounted) return null

  const positionClass =
    position === 'bottom-left'
      ? styles.posBottomLeft
      : position === 'top-right'
      ? styles.posTopRight
      : position === 'top-left'
      ? styles.posTopLeft
      : position === 'custom'
      ? ''
      : styles.posBottomRight

  const isConfigured = Boolean(resolvedToken)

  return (
    <div
      className={`${styles.widgetContainer} ${positionClass}`}
      style={customStyle}
      aria-label="Agentic Driven Software - Feedback Frame"
      data-nemesia-widget="true"
    >
      {/* Alpha Tester Login Gate (Blocks access to the app until authenticated as an authorized tester) */}
      {!alphaBlockedNoTesting && isAlphaEnv && isTestingMode && !authenticatedTester && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 999999,
            pointerEvents: 'auto',
            background: 'rgba(6, 9, 19, 0.96)',
            backdropFilter: 'blur(14px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
          }}
        >
          <div
            style={{
              maxWidth: '400px',
              width: '100%',
              background: '#0d111d',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              borderRadius: '16px',
              padding: '32px 28px',
              color: '#f8fafc',
              boxShadow: '0 0 40px rgba(239, 68, 68, 0.12), 0 25px 50px -12px rgba(0, 0, 0, 0.75)',
            }}
          >
            <div style={{ textAlign: 'center', marginBottom: '22px' }}>
              <div
                style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: '50%',
                  background: 'rgba(239, 68, 68, 0.12)',
                  border: '1px solid rgba(239, 68, 68, 0.35)',
                  color: '#ef4444',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 16px',
                }}
              >
                <Lock size={24} />
              </div>
              <h3 style={{ margin: '0 0 8px', fontSize: '1.2rem', fontWeight: 700, color: '#f8fafc' }}>
                Accès Réservé aux Testeurs
              </h3>
              <p style={{ margin: 0, fontSize: '0.84rem', lineHeight: 1.5, color: '#94a3b8' }}>
                Cette version est en phase de test. Veuillez vous connecter avec votre compte testeur pour accéder au logiciel.
              </p>
            </div>

            {testerError && (
              <div
                style={{
                  background: 'rgba(239, 68, 68, 0.14)',
                  border: '1px solid rgba(239, 68, 68, 0.35)',
                  color: '#fca5a5',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  fontSize: '0.82rem',
                  marginBottom: '14px',
                }}
              >
                {testerError}
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault()
                if (!testerEmail.trim() || !testerPassword || !resolvedToken) return
                try {
                  setTesterLoading(true)
                  setTesterError(null)
                  await ensureTrackerAuth()
                  const { data, error } = await trackerSupabase.rpc('verify_tester_credentials', {
                    p_project_id: resolvedToken,
                    p_email: testerEmail.trim(),
                    p_password: testerPassword,
                  })
                  if (error) throw error
                  if (!data || !data.success) {
                    setTesterError(data?.error || 'Identifiants testeur invalides ou compte inactif.')
                    return
                  }
                  setAuthenticatedTester(data.tester)
                  localStorage.setItem('feedback-widget-tester', JSON.stringify(data.tester))
                  setTesterPassword('')
                } catch (err: any) {
                  setTesterError(err?.message || 'Erreur de connexion au compte testeur.')
                } finally {
                  setTesterLoading(false)
                }
              }}
              style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
            >
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#cbd5e1', marginBottom: '6px' }}>
                  Email testeur
                </label>
                <input
                  type="email"
                  required
                  value={testerEmail}
                  onChange={(e) => setTesterEmail(e.target.value)}
                  placeholder="testeur@exemple.com"
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: '1px solid rgba(255, 255, 255, 0.14)',
                    background: 'rgba(15, 23, 42, 0.9)',
                    color: '#f8fafc',
                    fontSize: '0.88rem',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#cbd5e1', marginBottom: '6px' }}>
                  Mot de passe
                </label>
                <input
                  type="password"
                  required
                  value={testerPassword}
                  onChange={(e) => setTesterPassword(e.target.value)}
                  placeholder="••••••••"
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: '1px solid rgba(255, 255, 255, 0.14)',
                    background: 'rgba(15, 23, 42, 0.9)',
                    color: '#f8fafc',
                    fontSize: '0.88rem',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <button
                type="submit"
                disabled={testerLoading}
                style={{
                  marginTop: '6px',
                  padding: '11px 16px',
                  borderRadius: '10px',
                  border: 'none',
                  background: '#b91c1c',
                  color: '#fff',
                  fontWeight: 600,
                  fontSize: '0.9rem',
                  cursor: testerLoading ? 'wait' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                }}
              >
                {testerLoading ? <Loader2 size={16} className={styles.spin} /> : <Lock size={15} />}
                {testerLoading ? 'Connexion...' : 'Accéder au logiciel'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Alpha Inactive Testing Phase Gate (Blocks access immediately on Preview/Alpha when no version is in testing) */}
      {alphaBlockedNoTesting && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 999999,
            pointerEvents: 'auto',
            background: 'rgba(6, 9, 19, 0.96)',
            backdropFilter: 'blur(14px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
          }}
        >
          <div
            style={{
              maxWidth: '440px',
              width: '100%',
              background: '#0f172a',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              borderRadius: '16px',
              padding: '28px 24px',
              textAlign: 'center',
              color: '#f8fafc',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.65)',
            }}
          >
            <div
              style={{
                width: '56px',
                height: '56px',
                borderRadius: '14px',
                background: 'rgba(239, 68, 68, 0.15)',
                border: '1px solid rgba(239, 68, 68, 0.4)',
                color: '#ef4444',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 16px',
              }}
            >
              <Lock size={28} />
            </div>
            <h3 style={{ margin: '0 0 8px', fontSize: '1.15rem', fontWeight: 700 }}>
              Phase de test inactive
            </h3>
            <p style={{ margin: 0, fontSize: '0.88rem', lineHeight: 1.55, color: '#94a3b8' }}>
              Aucune version n&apos;est actuellement en statut <strong>Testing</strong> pour ce projet.
              L&apos;accès à cet environnement de prévisualisation est verrouillé.
            </p>
          </div>
        </div>
      )}

      {/* Floating In-App Toast for NemesIA actions */}
      {toast && (
        <div className={styles.toastNotification}>
          <Sparkles size={16} style={{ color: '#818cf8', flexShrink: 0 }} />
          <span>{toast.message}</span>
        </div>
      )}

      {/* Tester Modal Dark Backdrop (Strictly in Testing Mode) */}
      {isOpen && isTestingMode && currentFrameMode === 'classic' && (
        <div
          className={styles.testingBackdrop}
          onClick={() => setIsOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Floating Modal Frame */}
      <div
        className={`${styles.framePanel} ${isOpen ? styles.frameOpen : ''} ${
          isTestingMode && currentFrameMode === 'classic' ? styles.framePanelTesting : styles.framePanelNemesia
        }`}
      >
        <div className={styles.frameBody}>
          {!isConfigured ? (
            <div className={styles.configAlert}>
              <div className={styles.alertIcon}>
                <AlertTriangle size={24} />
              </div>
              <h3 className={styles.alertTitle}>Variables d'environnement manquantes</h3>
              <p className={styles.alertMessage}>
                Le logiciel client ne transmet aucun identifiant de projet valide.
                Veuillez renseigner la variable suivante dans le fichier <code>.env.local</code> :
              </p>
              <div className={styles.alertCodeBox}>
                {`NEXT_PUBLIC_TRACKER_PROJECT_ID=19c56f13-9eac-4e2e-940c-608e6aa2296a`}
              </div>
            </div>
          ) : (hasOpenedOnce || isOpen) ? (
            <>
              {!iframeLoaded && (
                <div style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '10px',
                  color: '#94a3b8',
                  fontSize: '0.82rem',
                  zIndex: 2,
                  background: '#090d16'
                }}>
                  <Loader2 size={24} className={styles.spin} style={{ animation: 'spin 1s linear infinite' }} />
                  <span>Connexion à ADS ({resolvedUrl})...</span>
                </div>
              )}
              <iframe
                ref={iframeRef}
                src={iframeSrc}
                className={styles.widgetIframe}
                title="ADS Remote Feedback Form"
                allow="clipboard-write; camera; microphone"
                onLoad={() => {
                  console.log('✅ [FeedbackWidget Frame] Iframe chargée avec succès :', iframeSrc)
                  setIframeLoaded(true)
                }}
                onError={(err) => {
                  console.error('❌ [FeedbackWidget Frame] Erreur de chargement iframe :', err)
                }}
              />
            </>
          ) : null}
        </div>
      </div>


      {/* Floating Triggers Row */}
      {(() => {
        const formatConfirmParams = (params: any): Array<{ key: string; value: string }> => {
          if (!params || typeof params !== 'object') return []
          const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
          const entries = Object.entries(params).filter(
            ([, v]) => v !== null && v !== undefined && v !== '' && (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')
          )
          const readable = entries
            .filter(([k, v]) => {
              if (typeof v === 'string' && uuidRe.test(v.trim())) return false
              if (k.toLowerCase().endsWith('_id') && typeof v === 'string' && v.length > 20) return false
              return true
            })
            .slice(0, 4)
            .map(([k, v]) => ({
              key: k.replace(/_/g, ' '),
              value: String(v).trim().slice(0, 80),
            }))
          if (readable.length > 0) return readable
          // Fallback: if only IDs/UUIDs were passed, show shortened IDs rather than nothing
          return entries.slice(0, 3).map(([k, v]) => ({
            key: k.replace(/_/g, ' '),
            value: typeof v === 'string' && v.length > 16 ? `${v.slice(0, 8)}…` : String(v),
          }))
        }

        const activeConfirm = pendingVoiceConfirmation
          ? {
              targetDescription:
                pendingVoiceConfirmation.formattedDisplay?.title ||
                pendingVoiceConfirmation.action.targetDescription ||
                pendingVoiceConfirmation.action.toolName ||
                pendingVoiceConfirmation.action.name,
              subtitle: pendingVoiceConfirmation.formattedDisplay?.subtitle,
              toolName: pendingVoiceConfirmation.action.toolName || pendingVoiceConfirmation.action.name,
              params: pendingVoiceConfirmation.formattedDisplay?.details?.length
                ? pendingVoiceConfirmation.formattedDisplay.details.map((d) => ({ key: d.label, value: d.value }))
                : formatConfirmParams(pendingVoiceConfirmation.action.parameters),
              stepIndex: pendingVoiceConfirmation.stepIndex,
              totalSteps: pendingVoiceConfirmation.totalSteps,
              onDecide: (approved: boolean, _acceptAll?: boolean) => pendingVoiceConfirmation.resolve(approved),
            }
          : !isOpen && iframeConfirmation
          ? {
              targetDescription: iframeConfirmation.targetDescription || iframeConfirmation.toolName,
              subtitle: iframeConfirmation.subtitle,
              toolName: iframeConfirmation.toolName,
              params: iframeConfirmation.details?.length
                ? iframeConfirmation.details.map((d) => ({ key: d.label, value: d.value }))
                : formatConfirmParams(iframeConfirmation.parameters),
              stepIndex: iframeConfirmation.stepIndex,
              totalSteps: iframeConfirmation.totalSteps,
              onDecide: (approved: boolean, acceptAll?: boolean) => {
                if (iframeRef.current?.contentWindow) {
                  iframeRef.current.contentWindow.postMessage(
                    { type: 'NEMESIA_CONFIRMATION_DECISION', approved, acceptAll: Boolean(acceptAll) },
                    '*'
                  )
                }
                setIframeConfirmation(null)
              },
            }
          : null

        const isAiThinking = !isOpen && (isProcessingVoice || isChatbotLoading)
        const hasDynamicNotchContent = Boolean(
          activeConfirm || isRecording || isAssistantSpeaking || isAiThinking
        )
        const showNotch = !isTestingMode && (hasDynamicNotchContent || (!isOpen && isLauncherNearby))

        return (
          <div
            className={styles.triggersRow}
            style={{ alignItems: activeConfirm ? 'flex-end' : 'center' }}
          >
            {/* Dynamic Morphing Notch (Proximity Satellite -> Recorder -> AI Loading -> Confirmation -> Voice-Synced Equalizer) */}
            {!isTestingMode && (!isOpen || hasDynamicNotchContent) && (
              <div
                className={`${styles.dynamicNotchContainer} ${
                  showNotch ? styles.notchVisible : styles.notchHidden
                }`}
              >
                {activeConfirm ? (
                  <div className={styles.confirmNotchCard}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#fbbf24' }}>
                        🛡️ Acceptez-vous cette action ?
                      </span>
                      {activeConfirm.totalSteps > 1 && (
                        <span
                          style={{
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: '999px',
                            background: 'rgba(245, 158, 11, 0.2)',
                            color: '#fde68a',
                          }}
                        >
                          {activeConfirm.stepIndex} / {activeConfirm.totalSteps}
                        </span>
                      )}
                    </div>
                    <div
                      style={{
                        padding: '8px 10px',
                        borderRadius: '8px',
                        background: 'rgba(30, 41, 59, 0.85)',
                        border: '1px solid rgba(255, 255, 255, 0.08)',
                        fontSize: '0.76rem',
                      }}
                    >
                      <div style={{ fontWeight: 600, color: '#f8fafc' }}>{activeConfirm.targetDescription}</div>
                      {activeConfirm.subtitle && (
                        <div style={{ fontSize: '0.72rem', color: '#cbd5e1', marginTop: '3px' }}>
                          {activeConfirm.subtitle}
                        </div>
                      )}
                      <div style={{ fontSize: '0.68rem', color: '#94a3b8', marginTop: '2px' }}>
                        Outil : {activeConfirm.toolName}
                      </div>
                      {activeConfirm.params.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                          {activeConfirm.params.map((p) => (
                            <span
                              key={p.key}
                              style={{
                                fontSize: '0.67rem',
                                padding: '2px 6px',
                                borderRadius: '6px',
                                background: 'rgba(15, 23, 42, 0.75)',
                                border: '1px solid rgba(148, 163, 184, 0.22)',
                                color: '#e2e8f0',
                              }}
                            >
                              <strong style={{ color: '#94a3b8', fontWeight: 500 }}>{p.key} :</strong> {p.value}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => activeConfirm.onDecide(false)}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '8px',
                          border: '1px solid rgba(239, 68, 68, 0.45)',
                          background: 'rgba(239, 68, 68, 0.16)',
                          color: '#fca5a5',
                          fontSize: '0.76rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        Non, refuser
                      </button>
                      <button
                        type="button"
                        onClick={() => activeConfirm.onDecide(true, true)}
                        style={{
                          padding: '6px 11px',
                          borderRadius: '8px',
                          border: '1px solid rgba(148, 163, 184, 0.32)',
                          background: 'rgba(148, 163, 184, 0.12)',
                          color: '#cbd5e1',
                          fontSize: '0.74rem',
                          fontWeight: 500,
                          cursor: 'pointer',
                        }}
                      >
                        Tout accepter
                      </button>
                      <button
                        type="button"
                        onClick={() => activeConfirm.onDecide(true, false)}
                        style={{
                          padding: '6px 14px',
                          borderRadius: '8px',
                          border: '1px solid rgba(16, 185, 129, 0.5)',
                          background: 'rgba(16, 185, 129, 0.24)',
                          color: '#6ee7b7',
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Accepter celle-ci
                      </button>
                    </div>
                  </div>
                ) : isRecording ? (
                  <div className={styles.quickVoiceExpandedPill}>
                    <button
                      type="button"
                      onClick={handleRequestCancelRecording}
                      className={styles.quickVoiceCancelBtn}
                      aria-label="Supprimer le vocal"
                    >
                      <Trash2 size={13} />
                    </button>

                    <div className={styles.quickVoiceCenterArea}>
                      <div className={styles.recordingPulseDot} />
                      <span className={styles.recordingTimerText}>
                        {String(Math.floor(recordingSeconds / 60)).padStart(2, '0')}:
                        {String(recordingSeconds % 60).padStart(2, '0')}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleValidateAndSend}
                      className={styles.quickVoiceSendBtn}
                      aria-label="Envoyer le message vocal"
                    >
                      <Send size={12} />
                    </button>
                  </div>
                ) : isAssistantSpeaking ? (
                  <div
                    className={styles.aiSpeakingEqPill}
                    aria-label="NemesIA est en train de parler"
                  >
                    {speakingBands.map((band, idx) => (
                      <span
                        key={idx}
                        className={styles.aiSpeakingBar}
                        style={{ transform: `scaleY(${band})` }}
                      />
                    ))}
                  </div>
                ) : isAiThinking ? (
                  <div
                    className={styles.aiLoadingPill}
                    aria-label="NemesIA réfléchit"
                  >
                    <div className={styles.aiLoadingAtom}>
                      <span className={styles.aiLoadingRingA} />
                      <span className={styles.aiLoadingRingB} />
                      <span className={styles.aiLoadingCore} />
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={startVoiceRecording}
                    className={styles.satelliteMicBtn}
                    aria-label="Enregistrer un message vocal"
                  >
                    <Mic size={16} />
                  </button>
                )}
              </div>
            )}

            {/* Testing Mode: Dual Triggers (Satellite NemesIA Chatbot + Main Testing Suite) */}
            {isTestingMode ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                {isRecording && (
                  <div className={styles.quickVoiceExpandedPill}>
                    <button
                      type="button"
                      onClick={handleRequestCancelRecording}
                      className={styles.quickVoiceCancelBtn}
                      aria-label="Supprimer le vocal"
                    >
                      <Trash2 size={13} />
                    </button>
                    <div className={styles.quickVoiceCenterArea}>
                      <div className={styles.recordingPulseDot} />
                      <span className={styles.recordingTimerText}>
                        {String(Math.floor(recordingSeconds / 60)).padStart(2, '0')}:
                        {String(recordingSeconds % 60).padStart(2, '0')}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleValidateAndSend}
                      className={styles.quickVoiceSendBtn}
                      aria-label="Envoyer le message vocal"
                    >
                      <Send size={12} />
                    </button>
                  </div>
                )}
                <div className={styles.chatCircleWrapper}>
                  {!isRecording && (
                    <button
                      type="button"
                      onClick={() => {
                        if (isOpen && currentFrameMode === 'nemesia') {
                          setIsOpen(false)
                        } else {
                          switchFrameMode('nemesia')
                          if (!isOpen) {
                            setIsOpen(true)
                            if (!hasOpenedOnce) setHasOpenedOnce(true)
                          }
                        }
                      }}
                      className={`${styles.satelliteAdsNotch} ${
                        isOpen && currentFrameMode === 'nemesia' ? styles.satelliteAdsNotchActive : ''
                      }`}
                      aria-label="Assistant IA NemesIA"
                    >
                      <Sparkles size={14} />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      if (isOpen && currentFrameMode === 'classic') {
                        setIsOpen(false)
                      } else {
                        switchFrameMode('classic')
                        if (!isOpen) {
                          setIsOpen(true)
                          if (!hasOpenedOnce) setHasOpenedOnce(true)
                        }
                      }
                    }}
                    className={`${styles.triggerBtn} ${styles.triggerBtnTesting}`}
                    style={buttonStyle}
                    aria-expanded={isOpen && currentFrameMode === 'classic'}
                  >
                    {isOpen && currentFrameMode === 'classic' ? <X size={22} /> : <Bug size={22} />}
                  </button>
                </div>
              </div>
            ) : (
              /* Main Neural Orb Button (Design 2) */
              <button
                ref={orbButtonRef}
                type="button"
                onClick={() => {
                  setIsOpen((prev) => {
                    const next = !prev
                    if (next && !hasOpenedOnce) setHasOpenedOnce(true)
                    return next
                  })
                }}
                className={styles.neuralOrbOuter}
                aria-label={isOpen ? 'Fermer le panneau' : 'Ouvrir NemesIA & les retours'}
                aria-expanded={isOpen}
              >
                <div className={styles.neuralOrbInner}>
                  {isOpen ? (
                    <X size={21} />
                  ) : (
                    <>
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <path
                          d="M12 3L13.9 8.6L19.5 10.5L13.9 12.4L12 18L10.1 12.4L4.5 10.5L10.1 8.6L12 3Z"
                          stroke="currentColor"
                          strokeWidth="1.75"
                          strokeLinejoin="round"
                          fill="rgba(165, 180, 252, 0.22)"
                        />
                        <path
                          d="M18.5 15.5L19.3 17.7L21.5 18.5L19.3 19.3L18.5 21.5L17.7 19.3L15.5 18.5L17.7 17.7L18.5 15.5Z"
                          fill="#38bdf8"
                        />
                      </svg>
                      <span className={styles.neuralOrbStatus} />
                    </>
                  )}
                </div>
              </button>
            )}
          </div>
        )
      })()}

      {/* Full-Page Vocal Cancellation Modal (Custom Inline React, strictly NO alert/confirm) */}
      {showCancelModal && (
        <div className={styles.fullPageModalOverlay}>
          <div className={styles.fullPageModalCard}>
            <div className={styles.modalDangerIcon}>
              <Trash2 size={24} />
            </div>
            <h4 className={styles.modalConfirmTitle}>Supprimer l'enregistrement vocal ?</h4>
            <p className={styles.modalConfirmText}>
              Cet enregistrement audio en cours sera abandonné. Vous pourrez en refaire un nouveau ou taper votre texte.
            </p>
            <div className={styles.modalConfirmActions}>
              <button
                type="button"
                onClick={handleConfirmCancelRecording}
                className={styles.modalConfirmDeleteBtn}
              >
                Oui, supprimer
              </button>
              <button
                type="button"
                onClick={handleKeepRecording}
                className={styles.modalConfirmKeepBtn}
              >
                Continuer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
