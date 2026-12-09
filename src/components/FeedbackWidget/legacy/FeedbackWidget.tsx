'use client'

import React, { useEffect, useState, useRef } from 'react'
import { trackerSupabase } from './trackerSupabase'
import styles from './FeedbackWidget.module.css'
import { MessageSquare, X, Send, CheckCircle2, Loader2, AlertCircle, Mic, Video, Monitor, Square, ShieldAlert, AlertTriangle, Info, Sparkles, Plus, Bug, Palette, HardDrive, Smartphone, Zap, Clock, MousePointer, Lock, LogOut, Check, ChevronDown, FileText, Tag, HelpCircle, Camera, ArrowRight, RotateCcw, Eye, Edit3 } from 'lucide-react'
import ImageUploader from './ImageUploader'
import { detectRequestTypeFromTitle } from './requestTypeDetection'
import RichTextEditor, { RichTextRenderer } from './RichTextEditor'

const WIDGET_VERSION = 'v0.9.0'

export interface CustomCommand {
  name: string
  description?: string
  defaultValue?: boolean
  isOneTime?: boolean
  callback: (isActive: boolean) => void | Promise<void>
}

interface FeedbackWidgetProps {
  customCommands?: CustomCommand[]
}

export type RequestType = 
  | 'minor_bug' | 'major_bug'
  | 'minor_visual_bug' | 'major_visual_bug'
  | 'minor_saving_bug' | 'major_saving_bug'
  | 'minor_responsive_bug' | 'major_responsive_bug'
  | 'minor_improvement' | 'major_improvement'
  | 'minor_feature' | 'major_feature'

interface Version {
  id: string
  semver: string
  status: string
}

interface MaintenanceState {
  id: string
  type: 'blocked' | 'maintenance_forced' | 'maintenance_lite'
  reason: string | null
  starts_at: string
  ends_at: string | null
  duration_seconds: number | null
  lite_sections: string | null
}

const TRANSLATIONS = {
  fr: {
    contactTitle: "Contact",
    titleLabel: "Titre *",
    titlePlaceholder: "Ex: Le bouton de validation ne répond pas",
    descriptionLabel: "Description",
    descriptionPlaceholder: "Précisez votre problème ou idée...",
    imagesLabel: "Images",
    requestTypeLabel: "Type de requête",
    typeBugTitle: "Problème",
    typeBugDesc: "Signaler un problème",
    typeImpTitle: "Améliorer",
    typeImpDesc: "Demander une amélioration",
    typeFeatTitle: "Ajouter",
    typeFeatDesc: "Demander une nouvelle fonctionnalité",
    submitting: "Envoi...",
    submit: "Envoyer le retour",
    successTitle: "Requête enregistrée !",
    successText: "Merci, votre retour a été envoyé avec succès.",
    loadingTracker: "Connexion au tracker...",
    micStop: "Arrêter l'enregistrement",
    micStart: "Enregistrer un message vocal",
    micError: "Impossible d'accéder au microphone.",
    micUploadError: "Erreur lors de la sauvegarde de l'enregistrement vocal.",
    videoStart: "Enregistrer l'écran et la voix",
    videoStop: "Arrêter l'enregistrement d'écran",
    videoError: "Impossible d'accéder à l'écran ou au microphone.",
    videoUploadError: "Erreur lors de la sauvegarde de l'enregistrement vidéo.",
  },
  en: {
    contactTitle: "Contact",
    titleLabel: "Title *",
    titlePlaceholder: "E.g., Validation button not working",
    descriptionLabel: "Description",
    descriptionPlaceholder: "Describe your issue or suggestion...",
    imagesLabel: "Images",
    requestTypeLabel: "Request Type",
    typeBugTitle: "Bug",
    typeBugDesc: "Report an issue",
    typeImpTitle: "Improve",
    typeImpDesc: "Request an improvement",
    typeFeatTitle: "Add",
    typeFeatDesc: "Request a new feature",
    submitting: "Sending...",
    submit: "Send Feedback",
    successTitle: "Feedback registered!",
    successText: "Thank you, your feedback has been sent successfully.",
    loadingTracker: "Connecting to tracker...",
    micStop: "Stop recording",
    micStart: "Record voice message",
    micError: "Could not access microphone.",
    micUploadError: "Error saving voice recording.",
    videoStart: "Record screen and voice",
    videoStop: "Stop screen recording",
    videoError: "Could not access screen or microphone.",
    videoUploadError: "Error saving video recording.",
  }
}

export default function FeedbackWidget({ customCommands = [] }: FeedbackWidgetProps) {
  const defaultCommands: CustomCommand[] = [
    {
      name: "Masquer l'onglet Sauvegardes",
      description: "Masque l'onglet de sauvegardes dans la barre de navigation latérale",
      isOneTime: false,
      callback: (isActive) => {
        localStorage.setItem('hide_backups_tab', isActive ? 'true' : 'false')
        window.dispatchEvent(new Event('backup-tab-visibility-changed'))
      }
    }
  ]
  const allCommands = [...defaultCommands, ...customCommands]

  const [isOpen, setIsOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [isInitialized, setIsInitialized] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)
  const [activeVersion, setActiveVersion] = useState<Version | null>(null)
  
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        isOpen && 
        panelRef.current && 
        !panelRef.current.contains(event.target as Node) &&
        !(event.target as Element).closest(`.${styles.triggerBtn}`)
      ) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [isOpen])

  // Remote controls & announcements
  const [maintenance, setMaintenance] = useState<MaintenanceState | null>(null)
  const [announcements, setAnnouncements] = useState<any[]>([])
  const [currentAnnouncement, setCurrentAnnouncement] = useState<any | null>(null)
  const [dismissAnnouncementCheckbox, setDismissAnnouncementCheckbox] = useState(false)
  const [countdown, setCountdown] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0 })

  const [carouselIndex, setCarouselIndex] = useState(0)

  useEffect(() => {
    setCarouselIndex(0)
  }, [currentAnnouncement])

  // Client configuration toggles
  const [disableImage, setDisableImage] = useState(false)
  const [disableVoice, setDisableVoice] = useState(false)
  const [disableVideo, setDisableVideo] = useState(false)
  const [disableWidget, setDisableWidget] = useState(false)
  const [lang, setLang] = useState<'en' | 'fr'>('fr')
  const [clientIpOrEmail, setClientIpOrEmail] = useState<string>('')

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('feedback-widget-lang')
      if (saved === 'fr' || saved === 'en') {
        setLang(saved)
      }
    }
  }, [])

  const handleSetLang = (l: 'en' | 'fr') => {
    setLang(l)
    if (typeof window !== 'undefined') {
      localStorage.setItem('feedback-widget-lang', l)
    }
  }

  // Form states
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [type, setType] = useState<RequestType>('minor_bug')
  const [imageUrls, setImageUrls] = useState<string[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [success, setSuccess] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  // SSR Hydration guard
  const [isMounted, setIsMounted] = useState(false)
  useEffect(() => {
    setIsMounted(true)
  }, [])

  // Testing mode & Tester Authentication (Synchronous load from localStorage)
  const [authenticatedTester, setAuthenticatedTester] = useState<{ id: string; name: string; email: string; project_id: string } | null>(() => {
    if (typeof window !== 'undefined') {
      const savedTester = localStorage.getItem('feedback-widget-tester')
      if (savedTester) {
        try {
          return JSON.parse(savedTester)
        } catch (e) {}
      }
    }
    return null
  })
  const [testerEmail, setTesterEmail] = useState('')
  const [testerPassword, setTesterPassword] = useState('')
  const [testerLoading, setTesterLoading] = useState(false)
  const [testerError, setTesterError] = useState<string | null>(null)

  // Enriched Testing Form states
  const [stepsToReproduce, setStepsToReproduce] = useState('')
  const [reproducibility, setReproducibility] = useState<'always' | 'occasional' | null>('always')

  // Activity Tracking states
  const [sessionClicks, setSessionClicks] = useState(0)
  const [sessionActiveMinutes, setSessionActiveMinutes] = useState(0)
  const [sessionRequests, setSessionRequests] = useState(0)

  const sessionClicksRef = useRef(0)
  const clicksInMinuteRef = useRef(0)
  const sessionRequestsRef = useRef(0)

  // History, Checklist, Product Description & Tabs state (Checklist active by default in tester mode)
  const [activeTab, setActiveTab] = useState<'new' | 'history' | 'checklist' | 'product_description'>('checklist')
  const [historyRequests, setHistoryRequests] = useState<any[]>([])
  const [loadingHistory, setLoadingHistory] = useState(false)

  // Product Description Tab state (Strictly Read-Only for Testers)
  const [productDescription, setProductDescription] = useState('')
  const [loadingProductDesc, setLoadingProductDesc] = useState(false)
  const [productDescError, setProductDescError] = useState<string | null>(null)

  // Edit History Feedback state (Full form matching creation form)
  const [editingHistoryReq, setEditingHistoryReq] = useState<any | null>(null)
  const [editHistoryTitle, setEditHistoryTitle] = useState('')
  const [editHistoryDesc, setEditHistoryDesc] = useState('')
  const [editHistoryType, setEditHistoryType] = useState<RequestType>('minor_bug')
  const [editHistorySteps, setEditHistorySteps] = useState('')
  const [editHistoryReproducibility, setEditHistoryReproducibility] = useState<'always' | 'occasional' | null>('always')
  const [editHistoryImageUrls, setEditHistoryImageUrls] = useState<string[]>([])
  const [editOpenCategory, setEditOpenCategory] = useState<'info' | 'type' | 'steps' | 'media' | null>('info')
  const [isSavingHistoryEdit, setIsSavingHistoryEdit] = useState(false)
  const [editHistoryError, setEditHistoryError] = useState<string | null>(null)

  // Localhost Switcher & DB Bypass states (Synchronous load from localStorage)
  const [localhostModeOverride, setLocalhostModeOverride] = useState<'classic' | 'tester' | null>(() => {
    if (typeof window !== 'undefined') {
      const savedMode = localStorage.getItem('feedback-widget-localhost-mode')
      if (savedMode === 'classic' || savedMode === 'tester') {
        return savedMode
      }
    }
    return null
  })
  const [isDbBypassed, setIsDbBypassed] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const savedBypass = localStorage.getItem('tracker_db_bypass')
      if (savedBypass) {
        try {
          return !!JSON.parse(savedBypass).isBypassed
        } catch (e) {}
      }
    }
    return false
  })
  const [bypassedDbName, setBypassedDbName] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      const savedBypass = localStorage.getItem('tracker_db_bypass')
      if (savedBypass) {
        try {
          return JSON.parse(savedBypass).databaseName || null
        } catch (e) {}
      }
    }
    return null
  })
  const [projectBypassConfig, setProjectBypassConfig] = useState<{ alwaysId: string | null; testingId: string | null }>({ alwaysId: null, testingId: null })

  // Checklist of Developed Requests in Version & Counter-Requests (Improvement 3)
  const [checklistRequests, setChecklistRequests] = useState<any[]>([])
  const [loadingChecklist, setLoadingChecklist] = useState(false)
  const [parentRequestId, setParentRequestId] = useState<string | null>(null)
  const [linkedParentRequest, setLinkedParentRequest] = useState<any | null>(null)

  // Accordion Category State (only 1 open at a time)
  type FormCategory = 'info' | 'type' | 'steps' | 'media'
  const [openCategory, setOpenCategory] = useState<FormCategory>('info')

  const toggleCategory = (cat: FormCategory) => {
    setOpenCategory(prev => prev === cat ? (cat === 'info' ? 'type' : 'info') : cat)
  }

  // Audio level meter & 10s silence detection (v0.8.0)
  const [audioLevel, setAudioLevel] = useState(0)
  const [noSoundWarning, setNoSoundWarning] = useState(false)
  const audioContextRef = useRef<AudioContext | null>(null)
  const audioAnalyserRef = useRef<AnalyserNode | null>(null)
  const lastSoundTimeRef = useRef<number>(Date.now())
  const soundCheckIntervalRef = useRef<any>(null)
  const [localhostBypassed, setLocalhostBypassed] = useState(false)

  // Voice Recording states
  const [isRecording, setIsRecording] = useState(false)
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null)
  const [recordingTime, setRecordingTime] = useState(0)
  const [isUploadingAudio, setIsUploadingAudio] = useState(false)

  // Screen/Video Recording states
  const [isRecordingScreen, setIsRecordingScreen] = useState(false)
  const [screenRecorder, setScreenRecorder] = useState<MediaRecorder | null>(null)
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null)
  const [videoRecordingTime, setVideoRecordingTime] = useState(0)
  const [isUploadingVideo, setIsUploadingVideo] = useState(false)

  const envUrl = process.env.NEXT_PUBLIC_TRACKER_SUPABASE_URL
  const envEmail = process.env.NEXT_PUBLIC_TRACKER_CLIENT_EMAIL
  const envPassword = process.env.NEXT_PUBLIC_TRACKER_CLIENT_PASSWORD
  const envProjectId = process.env.NEXT_PUBLIC_TRACKER_PROJECT_ID

  const hasEnvConfig = !!(envUrl && envEmail && envPassword && envProjectId)

  // Environment & Testing Mode Detection
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : ''
  const currentHostname = typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : ''
  const isLocalhost = currentOrigin.includes('localhost') || currentOrigin.includes('127.0.0.1') || currentOrigin.includes('[::1]')
  // Safely extract Vercel Environment across Next.js and Vite
  let rawVercelEnv = ''
  try {
    if (typeof process !== 'undefined' && process.env) {
      rawVercelEnv = process.env.NEXT_PUBLIC_VERCEL_ENV || process.env.VITE_VERCEL_ENV || process.env.VERCEL_ENV || ''
    }
  } catch (e) {}
  try {
    // @ts-ignore
    if (!rawVercelEnv && typeof import.meta !== 'undefined' && import.meta.env) {
      // @ts-ignore
      rawVercelEnv = import.meta.env.VITE_VERCEL_ENV || import.meta.env.NEXT_PUBLIC_VERCEL_ENV || import.meta.env.VERCEL_ENV || ''
    }
  } catch (e) {}

  const vercelEnv = (rawVercelEnv || '').toLowerCase()
  const isVercelDomain = currentHostname.endsWith('.vercel.app') || currentHostname === 'vercel.app'
  
  // Vercel domain analysis:
  // Canonical production on Vercel is strictly "<project-name>.vercel.app" (e.g. analytyt.vercel.app)
  // Preview deployments on Vercel CLI / Git have a deployment suffix with a random hash:
  // e.g. "analytyt-8f9x1a2b-team.vercel.app", "analytyt-k8q3jf8d.vercel.app", "analytyt-git-dev-team.vercel.app"
  const vercelSubdomain = isVercelDomain ? currentHostname.replace(/\.vercel\.app$/, '') : ''
  
  // A Vercel deployment hash is typically 8-12 alphanumeric characters, preceded by a hyphen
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

  // A preview or alpha deployment:
  // STRICT RULE: If it's localhost or explicit production, it is NEVER alpha.
  // If it's a canonical domain like "analytyt.vercel.app" without preview hash or branch, it is PRODUCTION (NOT alpha).
  const isAlpha = !isLocalhost && !isExplicitProduction && (
    isVercelPreviewDeployment ||
    (!isVercelDomain && (
      currentHostname.includes('preview') || 
      currentHostname.includes('alpha') || 
      currentHostname.includes('staging')
    )) ||
    process.env.NEXT_PUBLIC_ENVIRONMENT === 'alpha' ||
    process.env.NEXT_PUBLIC_ENVIRONMENT === 'preview'
  )

  const isTestingStatus = activeVersion?.status === 'testing'
  
  // CRITICAL RULE:
  // Testing Mode (Tester lock screen + test DB bypass) must NEVER run on REMOTE PRODUCTION!
  // In remote environments, it is ONLY active if the deployment is genuinely an alpha/preview deployment!
  const isTestingMode = isLocalhost
    ? (localhostModeOverride === 'tester' || (localhostModeOverride === null && isTestingStatus))
    : (isAlpha && isTestingStatus)

  // Real-time Console Diagnostic for Vercel / Localhost testing
  useEffect(() => {
    if (typeof window === 'undefined') return

    const decisionSource = vercelEnv 
      ? `Variable d'environnement Vercel ("${vercelEnv}")`
      : isLocalhost 
        ? 'Détection Localhost' 
        : `Fallback URL Hostname ("${currentHostname}")`

    console.group('%c🚀 [FeedbackWidget] Diagnostic Environnement & DB Bypass', 'background: #0f172a; color: #38bdf8; font-weight: bold; padding: 4px 8px; border-radius: 4px; font-size: 12px;')
    console.log('%c📍 Origine :', 'font-weight: bold; color: #cbd5e1;', currentOrigin)
    console.log('%c🏷️ Hostname :', 'font-weight: bold; color: #cbd5e1;', currentHostname)
    
    if (vercelEnv) {
      console.log('%c⚡ VERCEL_ENV (Next / Vite) :', 'font-weight: bold; color: #10b981;', `✅ "${vercelEnv}" (Détectée avec succès)`)
    } else {
      console.log('%c⚡ VERCEL_ENV (Next / Vite) :', 'font-weight: bold; color: #f59e0b;', '⚠️ NON DÉFINIE ou non exposée (Fallback actif sur le nom de domaine)')
    }

    console.log('%c🔍 Source de la décision :', 'font-weight: bold; color: #a855f7;', decisionSource)
    console.log('%c🖥️ isLocalhost :', 'font-weight: bold; color: #cbd5e1;', isLocalhost)
    console.log('%c☁️ isVercelDomain (*.vercel.app) :', 'font-weight: bold; color: #cbd5e1;', isVercelDomain)
    console.log('%c🧪 isAlpha / isPreview détecté :', 'font-weight: bold; color: #cbd5e1;', isAlpha ? '✅ OUI (Mode Preview)' : '❌ NON (Production)')
    console.log('%c📦 Version active Tracker :', 'font-weight: bold; color: #cbd5e1;', activeVersion ? `v${activeVersion.semver} (Statut: "${activeVersion.status}")` : 'En attente...')
    console.log('%c🎯 Mode Testeur Final :', 'font-weight: bold; color: #cbd5e1;', isTestingMode ? '✅ OUI (Testing actif)' : '❌ NON (Mode Classique / Production)')
    console.log('%c🔌 Base Bypass configurée :', 'font-weight: bold; color: #cbd5e1;', projectBypassConfig.testingId ? `ID: ${projectBypassConfig.testingId}` : 'Aucune base de test')
    console.log('%c💾 État LocalStorage (tracker_db_bypass) :', 'font-weight: bold; color: #cbd5e1;', isDbBypassed ? `✅ ACTIF (Vers: ${bypassedDbName})` : '❌ INACTIF (Base .env native)')
    console.groupEnd()
  }, [currentOrigin, currentHostname, vercelEnv, isLocalhost, isVercelDomain, isAlpha, activeVersion, isTestingMode, projectBypassConfig.testingId, isDbBypassed, bypassedDbName])

  // Manage default active tab: In testing mode, 'checklist' is active by default; in classic mode, 'new'
  const defaultTabSetRef = useRef(false)
  useEffect(() => {
    if (isTestingMode) {
      if (!defaultTabSetRef.current) {
        setActiveTab('checklist')
        defaultTabSetRef.current = true
        fetchChecklistRequests()
      }
    } else {
      defaultTabSetRef.current = false
      if (activeTab === 'checklist' || activeTab === 'product_description') {
        setActiveTab('new')
      }
    }
  }, [isTestingMode, activeTab])

  // Tester login handler
  const handleTesterLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!testerEmail || !testerPassword) return

    try {
      setTesterLoading(true)
      setTesterError(null)

      const { data, error } = await trackerSupabase.rpc('verify_tester_credentials', {
        p_project_id: envProjectId!,
        p_email: testerEmail,
        p_password: testerPassword,
      })

      if (error) throw error
      if (!data || !data.success) {
        setTesterError(data?.error || (lang === 'fr' ? 'Identifiants invalides ou compte inactif.' : 'Invalid credentials or inactive account.'))
        return
      }

      setAuthenticatedTester(data.tester)
      localStorage.setItem('feedback-widget-tester', JSON.stringify(data.tester))
    } catch (err: any) {
      console.error('Tester authentication error:', err)
      setTesterError(err.message || (lang === 'fr' ? 'Erreur de connexion au compte testeur.' : 'Tester authentication error.'))
    } finally {
      setTesterLoading(false)
    }
  }

  const handleTesterLogout = () => {
    setAuthenticatedTester(null)
    localStorage.removeItem('feedback-widget-tester')
    setHistoryRequests([])
  }

  // Database Bypass Management (Task 3 & 4)
  async function activateDbBypass(dbId: string) {
    try {
      const { data: dbData, error: dbErr } = await trackerSupabase
        .from('supabase_databases')
        .select('id, name, supabase_url, anon_key')
        .eq('id', dbId)
        .single()

      if (dbData) {
        const anonKey = (dbData as any).anon_key || (dbData as any).supabase_anon_key
        const previouslyBypassed = localStorage.getItem('tracker_db_bypass')
        let wasAlreadyActive = false
        if (previouslyBypassed) {
          try {
            const parsed = JSON.parse(previouslyBypassed)
            if (parsed.isBypassed && parsed.databaseName === dbData.name) {
              wasAlreadyActive = true
            }
          } catch (e) {}
        }

        setIsDbBypassed(true)
        setBypassedDbName(dbData.name)
        const payload = {
          isBypassed: true,
          databaseName: dbData.name,
          supabaseUrl: dbData.supabase_url,
          supabaseAnonKey: anonKey,
          forcedLocal: false
        }
        localStorage.setItem('tracker_db_bypass', JSON.stringify(payload))
        localStorage.removeItem('tracker_db_bypass_forced_local')
        if (typeof document !== 'undefined') {
          document.cookie = `tracker_db_bypass=${encodeURIComponent(JSON.stringify(payload))}; path=/; max-age=2592000; SameSite=Lax`
        }
        window.dispatchEvent(new CustomEvent('tracker-db-bypass', { detail: payload }))
        console.log(`%c[FeedbackWidget] 🔌 Court-circuitage ACTIF vers la base : ${dbData.name} (${dbData.supabase_url})`, 'background: #10b981; color: #fff; font-weight: bold; padding: 2px 6px; border-radius: 4px;')

        // Auto-rechargement transparent unique si la page n'était pas encore court-circuitée à 0ms
        if (!wasAlreadyActive && typeof window !== 'undefined') {
          const reloadKey = `tracker_auto_reloaded_${dbData.name}`
          if (!sessionStorage.getItem(reloadKey)) {
            sessionStorage.setItem(reloadKey, 'true')
            console.log('%c[FeedbackWidget] 🔄 Premier branchement vers la base de test. Rechargement transparent de la page...', 'color: #38bdf8; font-weight: bold;')
            window.location.reload()
            return
          }
        }
      } else if (dbErr) {
        console.error('Error activating DB bypass:', dbErr)
      }
    } catch (err) {
      console.error('Error activating DB bypass:', err)
    }
  }

  function handleForceLocalDb() {
    setIsDbBypassed(false)
    setBypassedDbName(null)
    const payload = {
      isBypassed: false,
      forcedLocal: true
    }
    localStorage.setItem('tracker_db_bypass', JSON.stringify(payload))
    localStorage.setItem('tracker_db_bypass_forced_local', 'true')
    if (typeof document !== 'undefined') {
      document.cookie = 'tracker_db_bypass=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax'
    }
    window.dispatchEvent(new CustomEvent('tracker-db-bypass', { detail: payload }))
  }

  function handleToggleDbBypass() {
    if (isDbBypassed) {
      handleForceLocalDb()
    } else {
      const targetId = projectBypassConfig.testingId || projectBypassConfig.alwaysId
      if (targetId) {
        activateDbBypass(targetId)
      } else {
        console.warn(lang === 'fr' 
          ? "Aucune base de données de court-circuitage n'est configurée pour ce projet."
          : "No database bypass configured for this project.")
      }
    }
  }

  const handleSwitchLocalhostMode = (mode: 'classic' | 'tester', autoReload: boolean = false) => {
    setLocalhostModeOverride(mode)
    localStorage.setItem('feedback-widget-localhost-mode', mode)
    if (mode === 'tester') {
      const forcedLocal = localStorage.getItem('tracker_db_bypass_forced_local') === 'true'
      if (!forcedLocal && projectBypassConfig.testingId) {
        activateDbBypass(projectBypassConfig.testingId)
      }
    } else {
      if (activeTab === 'checklist' || activeTab === 'product_description') {
        setActiveTab('new')
      }
      if (projectBypassConfig.alwaysId) {
        activateDbBypass(projectBypassConfig.alwaysId)
      } else {
        handleForceLocalDb()
      }
    }

    if (autoReload && typeof window !== 'undefined') {
      window.location.reload()
    }
  }

  // Ensure active authenticated session for trackerSupabase (Point 1)
  async function ensureTrackerAuth(): Promise<boolean> {
    try {
      const { data } = await trackerSupabase.auth.getSession()
      if (data?.session) return true
      if (envEmail && envPassword) {
        const { data: signInData, error } = await trackerSupabase.auth.signInWithPassword({
          email: envEmail,
          password: envPassword,
        })
        return !error && !!signInData?.session
      }
    } catch (e) {
      console.error('ensureTrackerAuth error:', e)
    }
    return false
  }

  // Version Requests Checklist & Validation with Counter-Requests Stats (Points 1 & 2)
  async function fetchChecklistRequests(customVerId?: string) {
    const vId = customVerId || activeVersion?.id
    if (!vId) return
    try {
      setLoadingChecklist(true)
      // Fetch all requests for this version
      const { data, error } = await trackerSupabase
        .from('requests')
        .select('*')
        .eq('version_id', vId)
        .order('date', { ascending: false })

      if (error) throw error
      if (data) {
        // Group counter-requests by parent_request_id
        const counterReqsByParent = new Map<string, any[]>()
        data.forEach(r => {
          if (r.parent_request_id) {
            const list = counterReqsByParent.get(r.parent_request_id) || []
            list.push(r)
            counterReqsByParent.set(r.parent_request_id, list)
          }
        })

        // Checklist only includes developed tasks ready to be tested
        const devOnly = data.filter(r => !!r.completed_in_session_id)
        const enriched = devOnly.map(r => {
          const children = counterReqsByParent.get(r.id) || []
          const pendingDev = children.filter(c => !c.completed_in_session_id).length
          const pendingTest = children.filter(c => !!c.completed_in_session_id && !c.validated_by_tester_id).length
          const validated = children.filter(c => !!c.validated_by_tester_id).length
          return {
            ...r,
            counter_requests_count: children.length,
            counter_pending_dev: pendingDev,
            counter_pending_test: pendingTest,
            counter_validated: validated,
          }
        })

        const sorted = [...enriched].sort((a, b) => {
          const aVal = !!a.validated_at
          const bVal = !!b.validated_at
          if (aVal !== bVal) return aVal ? 1 : -1
          const aCounter = !!a.parent_request_id
          const bCounter = !!b.parent_request_id
          if (aCounter !== bCounter) return aCounter ? -1 : 1
          return new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()
        })
        setChecklistRequests(sorted)
      }
    } catch (err) {
      console.error('Error loading checklist requests:', err)
    } finally {
      setLoadingChecklist(false)
    }
  }

  // Auto-fetch checklist requests as soon as tester mode is active or widget opens
  useEffect(() => {
    if (isTestingMode && activeVersion?.id) {
      fetchChecklistRequests(activeVersion.id)
    }
  }, [isTestingMode, activeVersion?.id, isOpen])

  async function handleValidateRequest(reqId: string) {
    try {
      await ensureTrackerAuth()
      const validatedAt = new Date().toISOString()
      const { data, error } = await trackerSupabase
        .from('requests')
        .update({
          validated_by_tester_id: authenticatedTester?.id || null,
          validated_at: validatedAt
        })
        .eq('id', reqId)
        .select()

      if (error) throw error
      if (!data || data.length === 0) {
        throw new Error("L'enregistrement de la validation a échoué (0 ligne affectée).")
      }

      setChecklistRequests(prev => {
        const updated = prev.map(r => r.id === reqId ? {
          ...r,
          validated_by_tester_id: authenticatedTester?.id,
          validated_at: validatedAt
        } : r)
        return updated.sort((a, b) => {
          const aVal = !!a.validated_at
          const bVal = !!b.validated_at
          if (aVal !== bVal) return aVal ? 1 : -1
          const aCounter = !!a.parent_request_id
          const bCounter = !!b.parent_request_id
          if (aCounter !== bCounter) return aCounter ? -1 : 1
          return new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()
        })
      })
    } catch (err: any) {
      console.error('Error validating request:', err)
    }
  }

  async function handleUnvalidateRequest(reqId: string) {
    try {
      await ensureTrackerAuth()
      const { data, error } = await trackerSupabase
        .from('requests')
        .update({
          validated_by_tester_id: null,
          validated_at: null
        })
        .eq('id', reqId)
        .select()

      if (error) throw error
      if (!data || data.length === 0) {
        throw new Error("L'annulation de la validation a échoué.")
      }

      setChecklistRequests(prev => {
        const updated = prev.map(r => r.id === reqId ? {
          ...r,
          validated_by_tester_id: null,
          validated_at: null
        } : r)
        return updated.sort((a, b) => {
          const aVal = !!a.validated_at
          const bVal = !!b.validated_at
          if (aVal !== bVal) return aVal ? 1 : -1
          const aCounter = !!a.parent_request_id
          const bCounter = !!b.parent_request_id
          if (aCounter !== bCounter) return aCounter ? -1 : 1
          return new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()
        })
      })
    } catch (err: any) {
      console.error('Error unvalidating request:', err)
    }
  }

  function handleStartCounterRequest(req: any) {
    setLinkedParentRequest(req)
    setParentRequestId(req.id)
    setTitle('')
    setDescription('')
    setType('minor_bug')
    setActiveTab('new')
  }

  function handleCancelCounterRequest() {
    setLinkedParentRequest(null)
    setParentRequestId(null)
  }

  // Fetch Product Description (Strictly Read-Only, Point 5)
  async function fetchProductDescription() {
    if (!envProjectId) return
    try {
      setLoadingProductDesc(true)
      setProductDescError(null)
      const { data, error } = await trackerSupabase
        .from('projects')
        .select('description')
        .eq('id', envProjectId)
        .single()

      if (error) throw error
      const desc = data?.description || ''
      setProductDescription(desc)
    } catch (err: any) {
      console.error('Error fetching product description:', err)
      setProductDescError(err.message || 'Erreur lors du chargement de la description.')
    } finally {
      setLoadingProductDesc(false)
    }
  }

  // Save Edited Feedback in History Tab (Point 3)
  async function handleSaveHistoryEdit() {
    if (!editingHistoryReq || !editHistoryTitle.trim()) {
      setEditHistoryError('Le titre est obligatoire.')
      return
    }

    try {
      setIsSavingHistoryEdit(true)
      setEditHistoryError(null)
      await ensureTrackerAuth()

      const isBug = editHistoryType.includes('bug')
      const updates: any = {
        title: editHistoryTitle.trim(),
        description: editHistoryDesc.trim() || null,
        type: editHistoryType,
        steps_to_reproduce: editHistorySteps.trim() || null,
        reproducibility: isBug ? editHistoryReproducibility : null,
        image_urls: editHistoryImageUrls || [],
      }

      const { data, error } = await trackerSupabase
        .from('requests')
        .update(updates)
        .eq('id', editingHistoryReq.id)
        .is('completed_in_session_id', null)
        .select()

      if (error) throw error
      if (!data || data.length === 0) {
        throw new Error('Modification impossible : cette requête est déjà prise en charge en développement.')
      }

      setHistoryRequests(prev => prev.map(r => r.id === editingHistoryReq.id ? {
        ...r,
        ...updates
      } : r))
      setEditingHistoryReq(null)
    } catch (err: any) {
      console.error('Error saving edited feedback:', err)
      setEditHistoryError(err.message || 'Erreur lors de la sauvegarde.')
    } finally {
      setIsSavingHistoryEdit(false)
    }
  }

  // 1. Global Click Listener for Tester Activity Tracking
  useEffect(() => {
    if (!isTestingMode || !authenticatedTester) return

    const handleClick = () => {
      sessionClicksRef.current += 1
      clicksInMinuteRef.current += 1
      setSessionClicks((prev) => prev + 1)
    }

    window.addEventListener('click', handleClick, { capture: true })
    return () => window.removeEventListener('click', handleClick, { capture: true })
  }, [isTestingMode, authenticatedTester])

  // 2. 1-Minute Activity Window Timer & Sync to Supabase
  useEffect(() => {
    if (!isTestingMode || !authenticatedTester || !envProjectId) return

    const syncActivity = async (minDelta: number) => {
      const clicksToSync = sessionClicksRef.current
      const requestsToSync = sessionRequestsRef.current

      if (minDelta === 0 && clicksToSync === 0 && requestsToSync === 0) return

      sessionClicksRef.current = 0
      sessionRequestsRef.current = 0

      try {
        await trackerSupabase.rpc('log_tester_activity', {
          p_project_id: envProjectId!,
          p_version_id: activeVersion?.id || null,
          p_tester_identifier: authenticatedTester.email,
          p_tester_id: authenticatedTester.id || null,
          p_active_minutes: minDelta,
          p_clicks: clicksToSync,
          p_requests: requestsToSync,
        })
      } catch (e) {
        console.error('Error logging tester activity:', e)
      }
    }

    const interval = setInterval(() => {
      let minuteDelta = 0
      if (clicksInMinuteRef.current > 0) {
        minuteDelta = 1
        setSessionActiveMinutes((prev) => prev + 1)
      }
      clicksInMinuteRef.current = 0
      syncActivity(minuteDelta)
    }, 60000)

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        syncActivity(0)
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      syncActivity(0)
    }
  }, [isTestingMode, authenticatedTester, envProjectId, activeVersion])

  // Timer for recording
  useEffect(() => {
    let interval: NodeJS.Timeout
    if (isRecording) {
      interval = setInterval(() => {
        setRecordingTime((prev) => prev + 1)
      }, 1000)
    } else {
      setRecordingTime(0)
    }
    return () => clearInterval(interval)
  }, [isRecording])

  // Timer for screen recording
  useEffect(() => {
    let interval: NodeJS.Timeout
    if (isRecordingScreen) {
      interval = setInterval(() => {
        setVideoRecordingTime((prev) => prev + 1)
      }, 1000)
    } else {
      setVideoRecordingTime(0)
    }
    return () => clearInterval(interval)
  }, [isRecordingScreen])

  // Countdown timer for maintenance
  useEffect(() => {
    if (!maintenance || !maintenance.ends_at) return

    const updateCountdown = () => {
      const difference = new Date(maintenance.ends_at!).getTime() - Date.now()
      if (difference <= 0) {
        setCountdown({ days: 0, hours: 0, minutes: 0, seconds: 0 })
        setMaintenance(null)
      } else {
        const days = Math.floor(difference / (1000 * 60 * 60 * 24))
        const hours = Math.floor((difference / (1000 * 60 * 60)) % 24)
        const minutes = Math.floor((difference / 1000 / 60) % 60)
        const seconds = Math.floor((difference / 1000) % 60)
        setCountdown({ days, hours, minutes, seconds })
      }
    }

    updateCountdown()
    const interval = setInterval(updateCountdown, 1000)

    return () => clearInterval(interval)
  }, [maintenance])

  async function initWidget() {
    if (!hasEnvConfig) {
      setAuthError('Configuration manquante pour le widget de requêtes.')
      return
    }

    try {
      setLoading(true)
      setAuthError(null)

      // 1. Authenticate with the tracking Supabase database
      const { data: authData, error: authErr } = await trackerSupabase.auth.signInWithPassword({
        email: envEmail!,
        password: envPassword!,
      })

      if (authErr) throw authErr

      // 2. Fetch project details and client settings
      const { data: project, error: projectErr } = await trackerSupabase
        .from('projects')
        .select('id, widget_url, client_id, widget_version, db_bypass_always_id, db_bypass_testing_id, description, name, clients ( id, disable_image, disable_voice, disable_video, disable_widget, default_lang )')
        .eq('id', envProjectId!)
        .single()

      if (projectErr) {
        console.error('Error fetching project / client settings:', projectErr)
      } else if (project) {
        const alwaysId = (project as any).db_bypass_always_id || null
        const testingId = (project as any).db_bypass_testing_id || null
        const desc = (project as any).description || ''
        setProductDescription(desc)
        setProjectBypassConfig({ alwaysId, testingId })

        const currentOrigin = typeof window !== 'undefined' ? window.location.origin : ''

        // Check if permanent alwaysId DB bypass is configured
        if (typeof window !== 'undefined' && alwaysId) {
          const forcedLocal = isLocalhost && localStorage.getItem('tracker_db_bypass_forced_local') === 'true'
          if (!forcedLocal) {
            activateDbBypass(alwaysId)
          }
        }

        // Auto-detect and update widget_url if online and changed (ONLY in production, never overwrite with a preview URL!)
        const updates: any = {}
        if (currentOrigin && !isLocalhost && !isAlpha && project.widget_url !== currentOrigin) {
          updates.widget_url = currentOrigin
        }
        if (project.widget_version !== WIDGET_VERSION) {
          updates.widget_version = WIDGET_VERSION
        }

          if (Object.keys(updates).length > 0) {
            try {
              await trackerSupabase
                .from('projects')
                .update(updates)
                .eq('id', envProjectId!)
            } catch (urlUpdateErr) {
              console.error('Error updating project status:', urlUpdateErr)
            }
          }

          if (project.clients) {
            const clientConf = project.clients as any
            setDisableImage(!!clientConf.disable_image)
            setDisableVoice(!!clientConf.disable_voice)
            setDisableVideo(!!clientConf.disable_video)
            setDisableWidget(!!clientConf.disable_widget)
            if (clientConf.default_lang === 'en' || clientConf.default_lang === 'fr') {
              setLang(clientConf.default_lang)
            }
          }
        }

      // 3. Fetch all versions of the configured project and pick the latest by semver
      const { data: versions, error: versionErr } = await trackerSupabase
        .from('versions')
        .select('id, semver, status')
        .eq('project_id', envProjectId!)

      if (versionErr) throw versionErr

      if (versions && versions.length > 0) {
        const sorted = [...versions].sort((a, b) => {
          const parse = (v: string) => v.split('.').map((n: string) => parseInt(n, 10) || 0)
          const [aMaj, aMin, aPat] = parse(a.semver)
          const [bMaj, bMin, bPat] = parse(b.semver)
          if (bMaj !== aMaj) return bMaj - aMaj
          if (bMin !== aMin) return bMin - aMin
          return bPat - aPat
        })
        const active = sorted.find(v => v.status !== 'completed' && v.status !== 'finished') || sorted[0]
        setActiveVersion(active)

        // Synchronize DB bypass with active version testing status and environment
        if (typeof window !== 'undefined') {
          // IMPORTANT: forcedLocal ONLY applies on localhost! Never on remote Vercel preview!
          const forcedLocal = isLocalhost && localStorage.getItem('tracker_db_bypass_forced_local') === 'true'
          const savedLocalhostMode = localStorage.getItem('feedback-widget-localhost-mode')
          const versionIsTesting = active?.status === 'testing'
          const effectiveTestingMode = isLocalhost 
            ? (savedLocalhostMode === 'tester' || (savedLocalhostMode === null && versionIsTesting))
            : (isAlpha && versionIsTesting)

          const alwaysId = (project as any)?.db_bypass_always_id || null
          const testingId = (project as any)?.db_bypass_testing_id || null

          if (!forcedLocal) {
            if (alwaysId) {
              console.log('%c[FeedbackWidget] Activation bypass permanent (alwaysId)...', 'color: #38bdf8;')
              activateDbBypass(alwaysId)
            } else if (effectiveTestingMode && testingId) {
              console.log('%c[FeedbackWidget] Activation bypass testing (Preview / Alpha / Testing)...', 'color: #10b981;')
              activateDbBypass(testingId)
            } else if (!effectiveTestingMode && !alwaysId) {
              console.log('%c[FeedbackWidget] Mode classique actif (Ni Preview Vercel, ni statut testing)', 'color: #94a3b8;')
              // Nettoyage impératif de tout résidu de bypass en production
              const currentBypass = localStorage.getItem('tracker_db_bypass')
              if (currentBypass) {
                try {
                  const parsed = JSON.parse(currentBypass)
                  if (parsed.isBypassed) {
                    console.log('%c[FeedbackWidget] 🧹 Nettoyage du bypass résiduel sur la production...', 'color: #f59e0b;')
                    localStorage.removeItem('tracker_db_bypass')
                    if (typeof document !== 'undefined') {
                      document.cookie = 'tracker_db_bypass=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax'
                    }
                    setIsDbBypassed(false)
                    setBypassedDbName(null)
                    window.dispatchEvent(new CustomEvent('tracker-db-bypass', { detail: { isBypassed: false } }))
                    if (typeof window !== 'undefined') {
                      window.location.reload()
                      return
                    }
                  }
                } catch (e) {}
              }
            }
          } else {
            console.log('%c[FeedbackWidget] Bypass bloqué car "Forcer .env" est actif sur localhost', 'color: #f59e0b;')
          }
        }

        const nowIso = new Date().toISOString()

        // 4. Fetch the latest active maintenance or block for the active version
        const { data: maintenanceData, error: maintErr } = await trackerSupabase
          .from('maintenances')
          .select('id, type, reason, starts_at, ends_at, duration_seconds, lite_sections')
          .eq('version_id', active.id)
          .lte('starts_at', nowIso)
          .or(`ends_at.is.null,ends_at.gt.${nowIso}`)
          .order('starts_at', { ascending: false })
          .limit(1)

        if (maintErr) {
          console.error('Error fetching maintenance status:', maintErr)
        } else if (maintenanceData && maintenanceData.length > 0) {
          setMaintenance(maintenanceData[0])
        }

        // 5. Setup stats visitor identification
        let visitorId = localStorage.getItem('feedback-widget-user-id')
        if (!visitorId) {
          visitorId = 'user_' + Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15)
          localStorage.setItem('feedback-widget-user-id', visitorId)
        }

        let clientIdentifier = visitorId
        if (isLocalhost) {
          clientIdentifier = 'Testuser'
        } else {
          // Try to get email from main application's Supabase auth session in localStorage
          let userEmail = ''
          try {
            for (let i = 0; i < localStorage.length; i++) {
              const key = localStorage.key(i)
              if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
                const sessionVal = localStorage.getItem(key)
                if (sessionVal) {
                  const parsed = JSON.parse(sessionVal)
                  if (parsed?.user?.email) {
                    userEmail = parsed.user.email
                  }
                }
              }
            }
          } catch (e) {}

          if (userEmail) {
            clientIdentifier = userEmail
          } else {
            // Fallback to IP address
            try {
              const ipRes = await fetch('https://api.ipify.org?format=json')
              const ipData = await ipRes.json()
              if (ipData?.ip) {
                clientIdentifier = ipData.ip
              }
            } catch (e) {}
          }
        }
        setClientIpOrEmail(clientIdentifier)

        // 6. Log visit for today
        const todayStr = new Date().toISOString().split('T')[0]
        const lastVisitDate = localStorage.getItem('feedback-widget-last-visit-date')

        const { error: visitErr } = await trackerSupabase
          .from('widget_stats')
          .insert({
            project_id: envProjectId!,
            event_type: 'visit',
            user_identifier: clientIdentifier,
            widget_version: WIDGET_VERSION
          })
        if (!visitErr) {
          localStorage.setItem('feedback-widget-last-visit-date', todayStr)
        } else {
          console.error('Error logging visit stats:', visitErr)
        }

        // 7. Fetch active announcements
        const { data: annData, error: annErr } = await trackerSupabase
          .from('announcements')
          .select('id, title_fr, title_en, content_fr, content_en, type, style, starts_at, ends_at, rules, announcement_requests ( requests ( id, title, type ) )')
          .eq('version_id', active.id)
          .lte('starts_at', nowIso)
          .or(`ends_at.is.null,ends_at.gt.${nowIso}`)

        if (annErr) {
          console.error('Error fetching announcements:', annErr)
        } else if (annData && annData.length > 0) {
          const eligibleAnnouncements: any[] = []

          for (const ann of annData) {
            const isDismissed = localStorage.getItem(`feedback-announcement-dismissed-${ann.id}`) === 'true'
            if (isDismissed) continue

            const freqLimit = ann.rules?.frequency_limit
            const legacyViewLimit = (ann.rules?.view_limit !== undefined && ann.rules?.view_limit !== null) ? parseInt(ann.rules.view_limit, 10) : null

            // Determine limit count and interval hours
            let limitCount = 3
            let intervalHours: number | null = 24

            if (freqLimit && freqLimit.count !== undefined && freqLimit.count !== null) {
              limitCount = Number(freqLimit.count)
              const val = freqLimit.interval_value || 1
              const unit = freqLimit.interval_unit || 'day'
              if (unit === 'minute') intervalHours = Math.ceil(val / 60)
              else if (unit === 'hour') intervalHours = val
              else if (unit === 'day') intervalHours = val * 24
            } else if (legacyViewLimit !== null) {
              limitCount = legacyViewLimit
              intervalHours = 24
            }

            // 1. Check local storage views count first (fast, instant client-side refresh prevention)
            const viewTimesKey = `feedback-announcement-view-times-${ann.id}`
            const viewTimes: number[] = JSON.parse(localStorage.getItem(viewTimesKey) || '[]')
            const now = Date.now()
            const intervalMs = (intervalHours || 24) * 60 * 60 * 1000
            const activeViews = viewTimes.filter(t => (now - t) < intervalMs)
            if (limitCount > 0 && activeViews.length >= limitCount) continue

            // 2. Check database views count by IP or Email (server-side persistence across clearing cookies/devices)
            const { data: userDbCount, error: rpcErr } = await trackerSupabase
              .rpc('get_announcement_user_view_count', {
                p_announcement_id: ann.id,
                p_user_identifier: clientIpOrEmail || clientIdentifier || 'anonymous',
                p_interval_hours: intervalHours
              })

            if (limitCount > 0 && !rpcErr && userDbCount !== null && userDbCount >= limitCount) {
              // Exceeded view limit for this IP/Email in the database
              continue
            }

            // 3. Check global views limit (total count across all users in the time window)
            const globalFreq = ann.rules?.global_frequency_limit
            if (globalFreq && globalFreq.count && globalFreq.count > 0) {
              let globalIntervalHours = 24
              const val = globalFreq.interval_value || 1
              const unit = globalFreq.interval_unit || 'day'
              if (unit === 'minute') globalIntervalHours = Math.ceil(val / 60)
              else if (unit === 'hour') globalIntervalHours = val
              else if (unit === 'day') globalIntervalHours = val * 24

              const { data: globalDbCount, error: globalRpcErr } = await trackerSupabase
                .rpc('get_announcement_view_count', {
                  p_announcement_id: ann.id,
                  p_interval_hours: globalIntervalHours
                })

              if (!globalRpcErr && globalDbCount !== null && globalDbCount >= globalFreq.count) {
                // Exceeded global frequency limit across all users in the timeframe
                continue
              }
            }
            eligibleAnnouncements.push(ann)
          }

          setAnnouncements(eligibleAnnouncements)
          if (eligibleAnnouncements.length > 0) {
            const annToShow = eligibleAnnouncements[0]
            setCurrentAnnouncement(annToShow)
            
            const viewCountKey = `feedback-announcement-views-${annToShow.id}`
            const currentViews = parseInt(localStorage.getItem(viewCountKey) || '0', 10)
            localStorage.setItem(viewCountKey, (currentViews + 1).toString())

            // Update per-announcement view times locally
            const viewTimesKey = `feedback-announcement-view-times-${annToShow.id}`
            const viewTimes: number[] = JSON.parse(localStorage.getItem(viewTimesKey) || '[]')
            const now = Date.now()
            viewTimes.push(now)
            localStorage.setItem(viewTimesKey, JSON.stringify(viewTimes))

            try {
              const { error: annStatErr } = await trackerSupabase
                .from('widget_stats')
                .insert({
                  project_id: envProjectId!,
                  event_type: 'announcement_view',
                  user_identifier: clientIpOrEmail || clientIdentifier || 'anonymous',
                  announcement_id: annToShow.id,
                  widget_version: WIDGET_VERSION
                })
              if (annStatErr) console.error('Error logging announcement view stats:', annStatErr)
            } catch (annStatErr) {
              console.error('Error logging announcement view stats:', annStatErr)
            }
          }
        }

        // Sync custom commands if configured
        if (allCommands && allCommands.length > 0) {
          for (const cmd of allCommands) {
            try {
              await trackerSupabase
                .from('custom_commands')
                .upsert({
                  project_id: envProjectId!,
                  name: cmd.name,
                  description: cmd.description || '',
                  is_one_time: !!cmd.isOneTime
                }, {
                  onConflict: 'project_id,name'
                })
            } catch (err) {
              console.error(`Error registering custom command "${cmd.name}":`, err)
            }
          }
        }

        // Retrieve state and execute custom commands
        const { data: dbCommands, error: fetchCmdsErr } = await trackerSupabase
          .from('custom_commands')
          .select('name, is_active, is_one_time')
          .eq('project_id', envProjectId!)

        if (fetchCmdsErr) {
          console.error('Error fetching custom commands status:', fetchCmdsErr)
        } else if (dbCommands) {
          for (const dbCmd of dbCommands) {
            const registeredCmd = allCommands.find(c => c.name === dbCmd.name)
            if (registeredCmd) {
              try {
                if (dbCmd.is_active) {
                  await registeredCmd.callback(true)
                  if (dbCmd.is_one_time) {
                    await trackerSupabase
                      .from('custom_commands')
                      .update({ is_active: false, updated_at: new Date().toISOString() })
                      .eq('project_id', envProjectId!)
                      .eq('name', dbCmd.name)
                  }
                } else {
                  await registeredCmd.callback(false)
                }
              } catch (cbErr) {
                console.error(`Error executing callback for custom command "${dbCmd.name}":`, cbErr)
              }
            }
          }
        }
      } else {
        setAuthError('Aucune version active trouvée pour ce projet.')
      }
    } catch (err: any) {
      console.error('Error initializing feedback widget:', err)
      setAuthError(err.message || 'Erreur de connexion au tracker.')
    } finally {
      setLoading(false)
      setIsInitialized(true)
    }
  }

  // Initialize on mount
  useEffect(() => {
    initWidget()
  }, [])

  // Handle open/close
  const toggleOpen = async () => {
    const nextOpen = !isOpen
    setIsOpen(nextOpen)
    if (nextOpen) {
      try {
        await trackerSupabase.from('widget_stats').insert({
          project_id: envProjectId!,
          event_type: 'visit',
          user_identifier: `${clientIpOrEmail || 'Testuser'}::widget_open`,
          widget_version: WIDGET_VERSION
        })
      } catch (e) {
        console.error('Error logging widget open:', e)
      }
    }
  }

  const startRecording = async () => {
    try {
      setSubmitError(null)
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      
      let options = {}
      if (MediaRecorder.isTypeSupported('audio/webm')) {
        options = { mimeType: 'audio/webm' }
      } else if (MediaRecorder.isTypeSupported('audio/ogg')) {
        options = { mimeType: 'audio/ogg' }
      }

      const recorder = new MediaRecorder(stream, options)
      const chunks: Blob[] = []

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunks.push(e.data)
        }
      }

      recorder.onstop = async () => {
        const audioBlob = new Blob(chunks, { type: chunks[0]?.type || 'audio/webm' })
        await uploadAudioBlob(audioBlob)
        stream.getTracks().forEach((track) => track.stop())
      }

      setMediaRecorder(recorder)
      recorder.start()
      setIsRecording(true)
    } catch (err: any) {
      console.error('Error starting voice recording:', err)
      setSubmitError(TRANSLATIONS[lang].micError)
    }
  }

  const stopRecording = () => {
    if (mediaRecorder && isRecording) {
      mediaRecorder.stop()
      setIsRecording(false)
    }
  }

  const uploadAudioBlob = async (blob: Blob) => {
    try {
      setIsUploadingAudio(true)
      const fileExt = blob.type.split(';')[0].split('/')[1] || 'webm'
      const fileName = `voice_${Date.now()}.${fileExt}`
      
      const { error: uploadError } = await trackerSupabase.storage
        .from('request-images')
        .upload(fileName, blob, {
          contentType: blob.type,
        })

      if (uploadError) throw uploadError

      const { data } = trackerSupabase.storage
        .from('request-images')
        .getPublicUrl(fileName)

      if (data?.publicUrl) {
        const voiceMarkdown = `[🎙️ Voice Message](${data.publicUrl})`
        setDescription((prev) => prev ? `${prev}\n\n${voiceMarkdown}` : voiceMarkdown)
      }
    } catch (err: any) {
      console.error('Error uploading voice recording:', err)
      setSubmitError(TRANSLATIONS[lang].micUploadError)
    } finally {
      setIsUploadingAudio(false)
    }
  }

  const startScreenRecording = async () => {
    try {
      setSubmitError(null)
      // 1. Capture screen video
      const videoStream = await navigator.mediaDevices.getDisplayMedia({
        video: { cursor: 'always' } as any,
        audio: false
      })

      // 2. Capture microphone audio (optional)
      let audioStream: MediaStream | null = null
      try {
        audioStream = await navigator.mediaDevices.getUserMedia({ audio: true })
      } catch (e) {
        console.warn('Microphone permission denied or unavailable, recording screen without audio', e)
      }

      // Setup Web Audio API for mic volume meter & 10s no-sound warning
      if (audioStream && audioStream.getAudioTracks().length > 0) {
        try {
          const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext
          if (AudioContextClass) {
            const audioCtx = new AudioContextClass()
            const analyser = audioCtx.createAnalyser()
            analyser.fftSize = 64
            const source = audioCtx.createMediaStreamSource(audioStream)
            source.connect(analyser)
            audioContextRef.current = audioCtx
            audioAnalyserRef.current = analyser
            lastSoundTimeRef.current = Date.now()
            setNoSoundWarning(false)

            if (soundCheckIntervalRef.current) clearInterval(soundCheckIntervalRef.current)
            soundCheckIntervalRef.current = setInterval(() => {
              if (audioAnalyserRef.current) {
                const dataArray = new Uint8Array(audioAnalyserRef.current.frequencyBinCount)
                audioAnalyserRef.current.getByteFrequencyData(dataArray)
                const sum = dataArray.reduce((acc, val) => acc + val, 0)
                const avg = sum / dataArray.length
                setAudioLevel(avg)
                if (avg > 5) {
                  lastSoundTimeRef.current = Date.now()
                  setNoSoundWarning(false)
                } else if (Date.now() - lastSoundTimeRef.current >= 10000) {
                  setNoSoundWarning(true)
                }
              }
            }, 150)
          }
        } catch (e) {
          console.warn('Audio level monitoring error:', e)
        }
      }

      // 3. Combine tracks
      const tracks: MediaStreamTrack[] = []
      videoStream.getVideoTracks().forEach(t => tracks.push(t))
      if (audioStream) {
        audioStream.getAudioTracks().forEach(t => tracks.push(t))
      }
      
      const combinedStream = new MediaStream(tracks)
      setScreenStream(combinedStream)

      // 4. Setup MediaRecorder
      let options = {}
      if (MediaRecorder.isTypeSupported('video/webm;codecs=vp9')) {
        options = { mimeType: 'video/webm;codecs=vp9' }
      } else if (MediaRecorder.isTypeSupported('video/webm')) {
        options = { mimeType: 'video/webm' }
      }

      const recorder = new MediaRecorder(combinedStream, options)
      const chunks: Blob[] = []

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunks.push(e.data)
        }
      }

      recorder.onstop = async () => {
        const videoBlob = new Blob(chunks, { type: chunks[0]?.type || 'video/webm' })
        await uploadVideoBlob(videoBlob)
        
        // Stop all tracks
        combinedStream.getTracks().forEach((track) => track.stop())
        if (audioStream) audioStream.getTracks().forEach((track) => track.stop())
        videoStream.getTracks().forEach((track) => track.stop())
      }

      // Handle user stopping stream from browser UI
      videoStream.getVideoTracks()[0].onended = () => {
        if (recorder.state !== 'inactive') {
          recorder.stop()
          setIsRecordingScreen(false)
        }
      }

      setScreenRecorder(recorder)
      recorder.start()
      setIsRecordingScreen(true)
    } catch (err: any) {
      console.error('Error starting screen recording:', err)
      setSubmitError(TRANSLATIONS[lang].videoError)
    }
  }

  const stopScreenRecording = () => {
    if (soundCheckIntervalRef.current) {
      clearInterval(soundCheckIntervalRef.current)
      soundCheckIntervalRef.current = null
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {})
      audioContextRef.current = null
    }
    audioAnalyserRef.current = null
    setAudioLevel(0)
    setNoSoundWarning(false)

    if (screenRecorder && isRecordingScreen) {
      screenRecorder.stop()
      setIsRecordingScreen(false)
    }
  }

  const fetchPreviousFeedbacks = async () => {
    if (!envProjectId) return
    try {
      setLoadingHistory(true)
      const { data: verData } = await trackerSupabase
        .from('versions')
        .select('id')
        .eq('project_id', envProjectId)

      if (verData && verData.length > 0) {
        const vIds = verData.map(v => v.id)
        let query = trackerSupabase
          .from('requests')
          .select('*, testers!tester_id(name, email)')
          .in('version_id', vIds)

        // For testers, only fetch feedbacks made by this connected tester account
        if (isTestingMode || authenticatedTester?.id) {
          if (authenticatedTester?.id) {
            query = query.eq('tester_id', authenticatedTester.id)
          } else {
            setHistoryRequests([])
            setLoadingHistory(false)
            return
          }
        }

        const { data: reqs } = await query
          .order('date', { ascending: false })
          .limit(30)

        setHistoryRequests(reqs || [])
      } else {
        setHistoryRequests([])
      }
    } catch (err) {
      console.error('Error fetching feedback history:', err)
    } finally {
      setLoadingHistory(false)
    }
  }

  const uploadVideoBlob = async (blob: Blob) => {
    try {
      setIsUploadingVideo(true)
      const fileExt = blob.type.split(';')[0].split('/')[1] || 'webm'
      const fileName = `video_${Date.now()}.${fileExt}`

      const { error: uploadError } = await trackerSupabase.storage
        .from('request-images')
        .upload(fileName, blob, {
          contentType: blob.type,
        })

      if (uploadError) throw uploadError

      const { data } = trackerSupabase.storage
        .from('request-images')
        .getPublicUrl(fileName)

      if (data?.publicUrl) {
        setImageUrls((prev) => [...prev, data.publicUrl])
      }
    } catch (err: any) {
      console.error('Error uploading screen recording:', err)
      setSubmitError(TRANSLATIONS[lang].videoUploadError)
    } finally {
      setIsUploadingVideo(false)
    }
  }

  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60)
    const remainingSecs = secs % 60
    return `${mins}:${remainingSecs < 10 ? '0' : ''}${remainingSecs}`
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title || !activeVersion) return

    try {
      setSubmitting(true)
      setSubmitError(null)

      // Auto-stop active screen recording if running
      if (isRecordingScreen && screenRecorder && screenRecorder.state !== 'inactive') {
        await new Promise<void>((resolve) => {
          const origOnStop = screenRecorder.onstop
          screenRecorder.onstop = async (evt) => {
            if (origOnStop) await origOnStop.call(screenRecorder, evt)
            resolve()
          }
          stopScreenRecording()
        })
      }

      // Auto-stop active mic recording if running
      if (isRecording && mediaRecorder && mediaRecorder.state !== 'inactive') {
        await new Promise<void>((resolve) => {
          const origOnStop = mediaRecorder.onstop
          mediaRecorder.onstop = async (evt) => {
            if (origOnStop) await origOnStop.call(mediaRecorder, evt)
            resolve()
          }
          stopRecording()
        })
      }

      // Ensure session is active
      const { data: sessionData } = await trackerSupabase.auth.getSession()
      if (!sessionData.session) {
        const { error: loginErr } = await trackerSupabase.auth.signInWithPassword({
          email: envEmail!,
          password: envPassword!,
        })
        if (loginErr) throw loginErr
      }

      let resolvedTesterId: string | null = authenticatedTester?.id || null
      if (!resolvedTesterId && typeof window !== 'undefined') {
        try {
          const portalSaved = localStorage.getItem('tester_portal_session') || localStorage.getItem('feedback-widget-tester')
          if (portalSaved) {
            const parsed = JSON.parse(portalSaved)
            if (parsed?.id) resolvedTesterId = parsed.id
          }
        } catch {}
      }
      if (!resolvedTesterId) {
        try {
          const { data: authData } = await trackerSupabase.auth.getUser()
          const loggedEmail = authData?.user?.email
          if (loggedEmail) {
            const { data: matchedTester } = await trackerSupabase
              .from('testers')
              .select('id')
              .ilike('email', loggedEmail.trim())
              .maybeSingle()
            if (matchedTester?.id) resolvedTesterId = matchedTester.id
          }
        } catch {}
      }

      const { error: insertErr } = await trackerSupabase
        .from('requests')
        .insert([
          {
            version_id: activeVersion.id,
            title,
            description: description || null,
            type,
            image_urls: disableImage ? [] : imageUrls,
            steps_to_reproduce: stepsToReproduce || null,
            reproducibility: type.includes('bug') ? reproducibility : null,
            tester_id: resolvedTesterId,
            parent_request_id: parentRequestId || null,
          },
        ])

      if (insertErr) throw insertErr

      sessionRequestsRef.current += 1
      setSessionRequests((prev) => prev + 1)

      setSuccess(true)
      setTitle('')
      setDescription('')
      setStepsToReproduce('')
      setType('minor_bug')
      setImageUrls([])
      setParentRequestId(null)
      setLinkedParentRequest(null)

      // Refresh checklist if in tester mode
      if (isTestingMode) {
        fetchChecklistRequests()
      }
      fetchPreviousFeedbacks()

      setTimeout(() => {
        setSuccess(false)
        setIsOpen(false)
      }, 3000)
    } catch (err: any) {
      console.error('Error submitting request:', err)
      setSubmitError(err.message || (lang === 'en' ? 'Error submitting feedback.' : 'Erreur lors de la soumission de la requête.'))
    } finally {
      setSubmitting(false)
    }
  }

  if (!hasEnvConfig || !isMounted) {
    return null
  }

  const getMaintenanceReason = () => {
    if (!maintenance?.reason) return '';
    if (maintenance.reason.trim().startsWith('{')) {
      try {
        const parsed = JSON.parse(maintenance.reason)
        return lang === 'fr' ? parsed.fr : (parsed.en || parsed.fr)
      } catch (e) {}
    }
    return maintenance.reason
  }

  // 1. Fullscreen Blocking / Maintenance Forced/Lite Overlay Setup
  const showOverlay = !localhostBypassed && !!(maintenance && (maintenance.type === 'blocked' || maintenance.type === 'maintenance_forced' || maintenance.type === 'maintenance_lite'))
  const isBlocked = maintenance?.type === 'blocked'
  const isLite = maintenance?.type === 'maintenance_lite'
  
  let progressPercentage = 0
  if (showOverlay && maintenance && !isBlocked && maintenance.ends_at) {
    const start = maintenance.starts_at 
      ? new Date(maintenance.starts_at).getTime() 
      : (maintenance.duration_seconds ? new Date(maintenance.ends_at).getTime() - (maintenance.duration_seconds * 1000) : Date.now())
    const end = new Date(maintenance.ends_at).getTime()
    const total = end - start
    const elapsed = Date.now() - start
    if (total > 0) {
      progressPercentage = Math.min(100, Math.max(0, (elapsed / total) * 100))
    }
  }

  return (
    <>
      {showOverlay && maintenance && (
        <div className={styles.overlayFull}>
          <div className={styles.overlayContent}>
            {isBlocked ? (
              <>
                <ShieldAlert size={64} style={{ color: '#ef4444', marginBottom: '20px', display: 'inline-block' }} />
                <h1 className={styles.overlayTitle}>
                  {lang === 'fr' ? 'Accès Bloqué' : 'Access Restricted'}
                </h1>
                <p className={styles.overlayText}>
                  {getMaintenanceReason() || (lang === 'fr' ? "L'accès à cette application a été suspendu temporairement par l'administrateur." : "Access to this application has been suspended temporarily by the administrator.")}
                </p>
              </>
            ) : (
              <>
                <AlertTriangle size={64} style={{ color: '#f59e0b', marginBottom: '20px', display: 'inline-block' }} />
                <h1 className={`${styles.overlayTitle} ${styles.overlayTitleMaint}`}>
                  {lang === 'fr' ? 'Maintenance en Cours' : 'Maintenance in Progress'}
                </h1>
                <p className={styles.overlayText}>
                  {getMaintenanceReason() || (lang === 'fr' ? "L'application est en cours de maintenance. Veuillez patienter." : "The application is currently undergoing maintenance. Please wait.")}
                </p>
                
                {maintenance.ends_at && (
                  <>
                    <div className={styles.countdownGrid}>
                      {countdown.days > 0 && (
                        <div className={styles.countdownBox}>
                          <span className={styles.countdownVal}>{countdown.days}</span>
                          <span className={styles.countdownLbl}>j</span>
                        </div>
                      )}
                      <div className={styles.countdownBox}>
                        <span className={styles.countdownVal}>{String(countdown.hours).padStart(2, '0')}</span>
                        <span className={styles.countdownLbl}>h</span>
                      </div>
                      <div className={styles.countdownBox}>
                        <span className={styles.countdownVal}>{String(countdown.minutes).padStart(2, '0')}</span>
                        <span className={styles.countdownLbl}>m</span>
                      </div>
                      <div className={styles.countdownBox}>
                        <span className={styles.countdownVal}>{String(countdown.seconds).padStart(2, '0')}</span>
                        <span className={styles.countdownLbl}>s</span>
                      </div>
                    </div>

                    <div className={styles.progressBarOuter}>
                      <div 
                        className={styles.progressBarInner} 
                        style={{ width: `${progressPercentage}%` }}
                      />
                    </div>
                  </>
                )}

                {isLite && (
                  <button
                    onClick={() => setMaintenance(null)}
                    className={styles.exitMaintBtn}
                    style={{
                      marginTop: '24px',
                      backgroundColor: 'rgba(255, 255, 255, 0.1)',
                      color: '#fff',
                      border: '1px solid rgba(255, 255, 255, 0.2)',
                      borderRadius: '8px',
                      padding: '10px 20px',
                      cursor: 'pointer',
                      fontSize: '0.9rem',
                      fontWeight: 600,
                      transition: 'all 0.2s',
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px'
                    }}
                  >
                    {lang === 'fr' ? "Accéder à l'application" : "Access the application"}
                  </button>
                )}
              </>
            )}
            
            {(isLocalhost || isAlpha || isTestingMode || !!authenticatedTester) && (
              <button
                onClick={() => setLocalhostBypassed(true)}
                className={styles.exitMaintBtn}
                style={{
                  marginTop: '16px',
                  backgroundColor: 'rgba(239, 68, 68, 0.2)',
                  color: '#fca5a5',
                  border: '1px solid rgba(239, 68, 68, 0.4)',
                  borderRadius: '8px',
                  padding: '10px 20px',
                  cursor: 'pointer',
                  fontSize: '0.9rem',
                  fontWeight: 600,
                  transition: 'all 0.2s',
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px'
                }}
              >
                {lang === 'fr' ? "Bypass Maintenance (Mode Testeur / Alpha)" : "Bypass Maintenance (Tester / Alpha Mode)"}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Alpha Inactive Testing Phase Gate (Blocks access on Alpha when no version is in testing status) */}
      {isAlpha && isInitialized && !isTestingStatus && (
        <div className={styles.testerGateOverlay}>
          <div className={styles.testerGateCard} style={{ borderColor: 'rgba(239, 68, 68, 0.35)', maxWidth: '460px' }}>
            <div className={styles.testerGateIcon} style={{ background: 'rgba(239, 68, 68, 0.15)', borderColor: 'rgba(239, 68, 68, 0.4)', color: '#ef4444' }}>
              <Lock size={32} />
            </div>
            <h2 className={styles.testerGateTitle}>
              {lang === 'fr' ? 'Accès Non Disponible' : 'Access Unavailable'}
            </h2>
            <p className={styles.testerGateSubtitle} style={{ fontSize: '1rem', color: '#f1f5f9', marginBottom: '8px', fontWeight: 600 }}>
              {lang === 'fr' 
                ? 'aucun test disponible sur ce logiciel actuellement' 
                : 'No tests currently available on this software'}
            </p>
            <p style={{ fontSize: '0.85rem', color: '#94a3b8', margin: 0, lineHeight: 1.5 }}>
              {lang === 'fr'
                ? 'Cette version Alpha n’a aucune session de test ouverte pour le moment.'
                : 'This Alpha version currently has no active testing session open.'}
            </p>
          </div>
        </div>
      )}

      {/* Tester Authentication Gate (Blocks screen in testing mode if not authenticated) */}
      {isTestingMode && !authenticatedTester && (
        <div className={styles.testerGateOverlay}>
          <div className={styles.testerGateCard}>
            <div className={styles.testerGateIcon}>
              <Lock size={32} />
            </div>
            <h2 className={styles.testerGateTitle}>
              {lang === 'fr' ? 'Accès Réservé aux Testeurs' : 'Tester Access Only'}
            </h2>
            <p className={styles.testerGateSubtitle}>
              {lang === 'fr' 
                ? 'Cette version est en phase de test. Veuillez vous connecter avec votre compte testeur pour accéder au logiciel.' 
                : 'This version is in testing phase. Please sign in with your tester account to access the software.'}
            </p>

            {testerError && (
              <div className={styles.testerGateError}>
                <AlertCircle size={16} style={{ display: 'inline', marginRight: '6px', verticalAlign: 'text-bottom' }} />
                {testerError}
              </div>
            )}

            <form onSubmit={handleTesterLogin} className={styles.testerGateForm}>
              <div className={styles.testerGateField}>
                <label className={styles.testerGateLabel}>
                  {lang === 'fr' ? 'Email testeur *' : 'Tester Email *'}
                </label>
                <input
                  type="email"
                  required
                  placeholder="testeur@example.com"
                  value={testerEmail}
                  onChange={(e) => setTesterEmail(e.target.value)}
                  className={styles.testerGateInput}
                />
              </div>

              <div className={styles.testerGateField}>
                <label className={styles.testerGateLabel}>
                  {lang === 'fr' ? 'Mot de passe *' : 'Password *'}
                </label>
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={testerPassword}
                  onChange={(e) => setTesterPassword(e.target.value)}
                  className={styles.testerGateInput}
                />
              </div>

              <button
                type="submit"
                disabled={testerLoading || !testerEmail || !testerPassword}
                className={styles.testerGateSubmitBtn}
              >
                {testerLoading ? (
                  <>
                    <Loader2 className="animate-spin" size={18} />
                    {lang === 'fr' ? 'Vérification...' : 'Verifying...'}
                  </>
                ) : (
                  <>
                    <Lock size={18} />
                    {lang === 'fr' ? 'Accéder au logiciel' : 'Enter Application'}
                  </>
                )}
              </button>
            </form>

            {isLocalhost && (
              <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid rgba(255, 255, 255, 0.1)', width: '100%', display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'center' }}>
                <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                  {lang === 'fr' ? 'Contrôle Développeur Localhost :' : 'Localhost Developer Control :'}
                </span>
                <button
                  type="button"
                  onClick={() => handleSwitchLocalhostMode('classic', true)}
                  style={{
                    background: 'rgba(255, 255, 255, 0.08)',
                    border: '1px solid rgba(255, 255, 255, 0.2)',
                    color: '#e2e8f0',
                    padding: '8px 14px',
                    borderRadius: '8px',
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                    width: '100%',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px'
                  }}
                  title={lang === 'fr' ? 'Désactiver le mode testeur et recharger en mode classique (.env local)' : 'Switch to classic mode and reload'}
                >
                  <RotateCcw size={14} />
                  {lang === 'fr' ? 'Basculer en Mode Classique (.env native)' : 'Switch to Classic Mode (.env)'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <div className={`${styles.widgetContainer} ${isOpen ? styles.widgetOpen : styles.widgetClosed}`}>
        {/* 2. Non-blocking Maintenance Warning Banner */}
        {maintenance && maintenance.type === 'maintenance_lite' && (
          <div className={styles.liteBanner}>
            <div className={styles.liteBannerText}>
              <AlertCircle size={16} />
              <span>
                {getMaintenanceReason() || (lang === 'fr' ? "Maintenance en cours" : "Maintenance in progress")}
                {maintenance.lite_sections && ` (${lang === 'fr' ? "Sections sensibles" : "Sensitive sections"}: ${maintenance.lite_sections})`}
              </span>
            </div>
            <button 
              onClick={() => setMaintenance(null)} 
              className={styles.liteBannerClose}
              title={lang === 'fr' ? "Masquer l'alerte" : "Hide alert"}
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* 3. Active Announcement Card Modal */}
        {currentAnnouncement && (
          <div 
            className={styles.announcementOverlay}
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                if (dismissAnnouncementCheckbox) {
                  localStorage.setItem(`feedback-announcement-dismissed-${currentAnnouncement.id}`, 'true')
                }
                setCurrentAnnouncement(null)
              }
            }}
          >
            <div 
              className={styles.announcementCard} 
              style={currentAnnouncement.style || {}}
              onClick={(e) => e.stopPropagation()}
            >
              <div className={styles.announcementHeader}>
                <div 
                  className={styles.announcementBadge}
                  style={{
                    backgroundColor: currentAnnouncement.type === 'update' ? '#10b981' : '#3b82f6',
                    color: '#fff'
                  }}
                >
                  {currentAnnouncement.type === 'update' 
                    ? (lang === 'fr' ? 'Mise à jour' : 'Update')
                    : (lang === 'fr' ? 'Annonce' : 'Announcement')}
                </div>

                <button 
                  type="button"
                  onClick={() => {
                    if (dismissAnnouncementCheckbox) {
                      localStorage.setItem(`feedback-announcement-dismissed-${currentAnnouncement.id}`, 'true')
                    }
                    setCurrentAnnouncement(null)
                  }}
                  className={styles.announcementTopCloseBtn}
                  aria-label={lang === 'fr' ? 'Fermer' : 'Close'}
                >
                  <X size={18} />
                </button>
              </div>
              
              <div className={styles.announcementBody}>
                <h2 className={styles.announcementTitle}>
                  {lang === 'fr' ? currentAnnouncement.title_fr : currentAnnouncement.title_en}
                </h2>
                
                <p className={styles.announcementContent}>
                  {lang === 'fr' ? currentAnnouncement.content_fr : currentAnnouncement.content_en}
                </p>

                {(() => {
                  const linkedRequests = (currentAnnouncement.announcement_requests || [])
                    .map((ar: any) => ar.requests)
                    .filter(Boolean)

                  if (linkedRequests.length === 0) return null

                  const getRequestInfo = (type: string, isFr: boolean) => {
                    switch (type) {
                      case 'minor_improvement':
                        return { label: isFr ? 'Amélioration Mineure' : 'Minor Improvement', color: '#4ade80' }
                      case 'major_improvement':
                        return { label: isFr ? 'Amélioration Majeure' : 'Major Improvement', color: '#3b82f6' }
                      case 'minor_feature':
                        return { label: isFr ? 'Feature Mineure' : 'Minor Feature', color: '#f9a8d4' }
                      case 'major_feature':
                        return { label: isFr ? 'Feature Majeure' : 'Major Feature', color: '#a855f7' }
                      case 'minor_bug':
                        return { label: isFr ? 'Bug Mineur' : 'Minor Bug', color: '#fbbf24' }
                      case 'major_bug':
                        return { label: isFr ? 'Bug Majeur' : 'Major Bug', color: '#ef4444' }
                      default:
                        return { label: type, color: '#3b82f6' }
                    }
                  }

                  return (
                    <div style={{ marginTop: '8px', borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '10px' }}>
                      <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted, #94a3b8)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'left' }}>
                        {lang === 'fr' ? 'Changements :' : 'Changes :'}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '120px', overflowY: 'auto', paddingRight: '4px', textAlign: 'left' }}>
                        {linkedRequests.map((req: any) => {
                          const info = getRequestInfo(req.type, lang === 'fr')
                          return (
                            <div key={req.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: '#fff' }}>
                              <span style={{ fontSize: '0.65rem', fontWeight: 700, padding: '2px 6px', borderRadius: '4px', backgroundColor: `${info.color}22`, color: info.color, border: `1px solid ${info.color}44`, display: 'inline-block', flexShrink: 0 }}>
                                {info.label}
                              </span>
                              <span style={{ opacity: 0.95, wordBreak: 'break-word' }}>{req.title}</span>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })()}

                {(() => {
                  const items = currentAnnouncement.rules?.media_items || [];
                  const finalItems = items.length > 0 ? items : (
                    currentAnnouncement.rules?.media_url 
                      ? [{ type: currentAnnouncement.rules.media_type || 'image', url: currentAnnouncement.rules.media_url }]
                      : []
                  );

                  if (finalItems.length === 0) return null;

                  if (finalItems.length === 1) {
                    const item = finalItems[0];
                    return item.type === 'video' ? (
                      <video 
                        src={item.url} 
                        controls 
                        style={{ width: '100%', borderRadius: '8px', maxHeight: '200px', objectFit: 'contain', backgroundColor: '#000' }} 
                      />
                    ) : (
                      <img 
                        src={item.url} 
                        alt="Announcement Media" 
                        style={{ width: '100%', borderRadius: '8px', maxHeight: '200px', objectFit: 'cover' }} 
                      />
                    );
                  }

                  if (finalItems.length === 2) {
                    return (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '8px', width: '100%', marginTop: '6px' }}>
                        {finalItems.map((item: any, idx: number) => (
                          <div key={idx} style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
                            {item.type === 'video' ? (
                              <video 
                                src={item.url} 
                                controls 
                                style={{ width: '100%', borderRadius: '8px', maxHeight: '160px', objectFit: 'contain', backgroundColor: '#000' }} 
                              />
                            ) : (
                              <img 
                                src={item.url} 
                                alt={`Announcement Media ${idx + 1}`} 
                                style={{ width: '100%', borderRadius: '8px', maxHeight: '160px', objectFit: 'cover' }} 
                              />
                            )}
                          </div>
                        ))}
                      </div>
                    );
                  }

                  const currentItem = finalItems[carouselIndex] || finalItems[0];
                  return (
                    <div style={{ position: 'relative', width: '100%', overflow: 'hidden', borderRadius: '8px', backgroundColor: '#000', display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: '6px' }}>
                      <div style={{ width: '100%', height: '200px', maxHeight: '30vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {currentItem.type === 'video' ? (
                          <video 
                            key={carouselIndex}
                            src={currentItem.url} 
                            controls 
                            style={{ width: '100%', height: '100%', objectFit: 'contain' }} 
                          />
                        ) : (
                          <img 
                            src={currentItem.url} 
                            alt={`Announcement Carousel ${carouselIndex + 1}`} 
                            style={{ width: '100%', height: '100%', objectFit: 'contain' }} 
                          />
                        )}
                      </div>
                      
                      <button
                        type="button"
                        onClick={() => setCarouselIndex(prev => (prev - 1 + finalItems.length) % finalItems.length)}
                        style={{
                          position: 'absolute',
                          left: '8px',
                          top: '50%',
                          transform: 'translateY(-50%)',
                          backgroundColor: 'rgba(0,0,0,0.5)',
                          border: 'none',
                          color: '#fff',
                          borderRadius: '50%',
                          width: '32px',
                          height: '32px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '1.2rem',
                          fontWeight: 'bold',
                          zIndex: 10
                        }}
                      >
                        ‹
                      </button>
                      <button
                        type="button"
                        onClick={() => setCarouselIndex(prev => (prev + 1) % finalItems.length)}
                        style={{
                          position: 'absolute',
                          right: '8px',
                          top: '50%',
                          transform: 'translateY(-50%)',
                          backgroundColor: 'rgba(0,0,0,0.5)',
                          border: 'none',
                          color: '#fff',
                          borderRadius: '50%',
                          width: '32px',
                          height: '32px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '1.2rem',
                          fontWeight: 'bold',
                          zIndex: 10
                        }}
                      >
                        ›
                      </button>

                      <div style={{ position: 'absolute', bottom: '8px', display: 'flex', gap: '6px', zIndex: 10 }}>
                        {finalItems.map((_: any, idx: number) => (
                          <span
                            key={idx}
                            onClick={() => setCarouselIndex(idx)}
                            style={{
                              width: '8px',
                              height: '8px',
                              borderRadius: '50%',
                              backgroundColor: idx === carouselIndex ? 'var(--primary, #3b82f6)' : 'rgba(255,255,255,0.4)',
                              cursor: 'pointer',
                              transition: 'background-color 0.2s'
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {currentAnnouncement.rules?.action_url && (
                  <a
                    href={currentAnnouncement.rules.action_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.announcementActionBtn}
                  >
                    {currentAnnouncement.rules.action_label || (lang === 'fr' ? 'En savoir plus' : 'Learn more')}
                  </a>
                )}
              </div>
              
              <div className={styles.announcementFooter}>
                <label className={styles.announcementDismissCheck}>
                  <input 
                    type="checkbox" 
                    checked={dismissAnnouncementCheckbox}
                    onChange={(e) => setDismissAnnouncementCheckbox(e.target.checked)}
                  />
                  <span>{lang === 'fr' ? "Ne plus afficher" : "Don't show again"}</span>
                </label>
                
                <button 
                  onClick={() => {
                    if (dismissAnnouncementCheckbox) {
                      localStorage.setItem(`feedback-announcement-dismissed-${currentAnnouncement.id}`, 'true')
                    }
                    setCurrentAnnouncement(null)
                  }}
                  className={styles.announcementCloseBtn}
                >
                  {lang === 'fr' ? 'Fermer' : 'Close'}
                </button>
              </div>
            </div>
          </div>
        )}

        {!disableWidget && !(isAlpha && isInitialized && !isTestingStatus) && (!isTestingMode || !!authenticatedTester || isLocalhost) && (
          <>
            {/* Floating recording bar when screen recording */}
            {isRecordingScreen && (
              <div className={styles.floatingRecordingBar}>
                <div className={styles.recordingDot} />
                <span className={styles.recordingTimer}>{formatTime(videoRecordingTime)}</span>
                <div className={styles.audioLevelMeter} title="Niveau sonore micro">
                  <div className={styles.audioLevelBar} style={{ height: `${Math.min(100, (audioLevel / 64) * 100)}%` }} />
                </div>
                {noSoundWarning && (
                  <div className={styles.noSoundBadge} title="Aucun son micro détecté depuis 10s">
                    <AlertTriangle size={12} style={{ color: '#f59e0b' }} />
                    <span>Pas de son (10s)</span>
                  </div>
                )}
                <button onClick={stopScreenRecording} className={styles.stopRecordingFloatingBtn} title="Arrêter l'enregistrement">
                  <Square size={11} fill="#ef4444" style={{ color: '#ef4444' }} />
                  <span>Arrêter</span>
                </button>
              </div>
            )}

            <button
              onClick={toggleOpen}
              className={`${styles.triggerBtn} ${isTestingMode ? styles.triggerBtnTesting : ''}`}
              aria-label={isTestingMode ? "Mode Testeur Actif" : "Ouvrir le widget de feedback"}
              title={isTestingMode ? (lang === 'fr' ? 'Mode Testeur Actif' : 'Tester Mode Active') : TRANSLATIONS[lang].contactTitle}
            >
              {isOpen ? <X size={24} /> : isTestingMode ? <Bug size={24} /> : <MessageSquare size={24} />}
            </button>

            {isOpen && (
              <>
                {isTestingMode && (
                  <div
                    className={styles.testingModalBackdrop}
                    onClick={() => setIsOpen(false)}
                  />
                )}
                <div className={`${styles.panel} ${isTestingMode ? styles.panelTesting : ''}`} ref={panelRef}>
                {/* Localhost Switcher Bar (Task 3) */}
                {isLocalhost && (
                  <div className={styles.localhostSwitcherBar}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 600 }}>Localhost :</span>
                      <button
                        type="button"
                        className={`${styles.localhostModeBtn} ${!isTestingMode ? styles.localhostModeBtnActive : ''}`}
                        onClick={() => handleSwitchLocalhostMode('classic')}
                      >
                        Classique
                      </button>
                      <button
                        type="button"
                        className={`${styles.localhostModeBtn} ${isTestingMode ? styles.localhostModeBtnActive : ''}`}
                        onClick={() => handleSwitchLocalhostMode('tester')}
                      >
                        Testeur
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (typeof window !== 'undefined') window.location.reload()
                        }}
                        className={styles.forceLocalDbBtn}
                        style={{ padding: '2px 6px', fontSize: '0.68rem', display: 'flex', alignItems: 'center', gap: '3px' }}
                        title={lang === 'fr' ? "Recharger la page pour appliquer la base active à l'application hôte" : "Reload page to apply active DB to host app"}
                      >
                        <RotateCcw size={10} />
                        Recharger app
                      </button>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <button
                        type="button"
                        onClick={handleToggleDbBypass}
                        className={styles.dbBypassBtn}
                        style={{
                          background: isDbBypassed ? 'rgba(16, 185, 129, 0.15)' : 'rgba(255, 255, 255, 0.06)',
                          borderColor: isDbBypassed ? '#10b981' : 'rgba(255, 255, 255, 0.15)',
                          color: isDbBypassed ? '#34d399' : '#94a3b8'
                        }}
                        title={isDbBypassed ? `Bypass actif vers ${bypassedDbName || 'Supabase'}` : "Base locale du .env active"}
                      >
                        {isDbBypassed ? `Bypass: ${bypassedDbName || 'Actif'}` : 'DB .env'}
                      </button>
                      {isDbBypassed && (
                        <button
                          type="button"
                          onClick={handleForceLocalDb}
                          className={styles.forceLocalDbBtn}
                          title="Forcer la base de données locale (.env)"
                        >
                          Forcer .env
                        </button>
                      )}
                    </div>
                  </div>
                )}

            <div className={styles.header}>
              <div>
                <h4 className={styles.title}>
                  {isTestingMode ? <Bug size={20} style={{ color: '#ef4444' }} /> : <MessageSquare size={18} style={{ color: '#4f46e5' }} />}
                  {isTestingMode ? (lang === 'fr' ? 'Interface de Testing' : 'Testing Suite') : TRANSLATIONS[lang].contactTitle}
                  {isTestingMode && (
                    <span className={styles.testingBadge}>
                      Testeur
                    </span>
                  )}
                </h4>
                <span className={styles.subtitle}>{WIDGET_VERSION}</span>
                {activeVersion && (
                  <span className={styles.subtitle} style={{ marginLeft: '8px', opacity: 0.5 }}>
                    - v{activeVersion.semver} ({activeVersion.status})
                  </span>
                )}
              </div>
              <div className={styles.headerActions}>
                <button
                  type="button"
                  onClick={() => handleSetLang('en')}
                  className={`${styles.flagBtn} ${lang === 'en' ? styles.flagActive : ''}`}
                  title="English"
                >
                  <img src="https://flagcdn.com/us.svg" alt="US Flag" className={styles.flagImg} />
                </button>
                <button
                  type="button"
                  onClick={() => handleSetLang('fr')}
                  className={`${styles.flagBtn} ${lang === 'fr' ? styles.flagActive : ''}`}
                  title="Français"
                >
                  <img src="https://flagcdn.com/fr.svg" alt="FR Flag" className={styles.flagImg} />
                </button>
                <button onClick={() => setIsOpen(false)} className={styles.closeBtn}>
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Tester Header Info Bar in Testing Mode */}
            {isTestingMode && authenticatedTester && (
              <div className={styles.testerInfoBar}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', fontWeight: 500, color: '#fca5a5' }}>
                  <Bug size={13} style={{ color: '#ef4444' }} />
                  {lang === 'fr' ? 'Session :' : 'Session:'} <strong style={{ color: '#fff' }}>{authenticatedTester.name || authenticatedTester.email}</strong>
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <a
                    href={`${(process.env.NEXT_PUBLIC_TRACKER_URL || process.env.NEXT_PUBLIC_APP_URL || 'https://nms-project-tracker.vercel.app').replace(/\/$/, '')}/testers?tester_id=${authenticatedTester.id}&email=${encodeURIComponent(authenticatedTester.email)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.portalDeepLinkBtn}
                    title="Ouvrir mon portail testeur"
                  >
                    Portail
                  </a>
                  <button
                    type="button"
                    onClick={handleTesterLogout}
                    className={styles.testerLogoutLink}
                    title={lang === 'fr' ? 'Se déconnecter de la session testeur' : 'Log out of tester session'}
                  >
                    <LogOut size={12} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '4px' }} />
                    {lang === 'fr' ? 'Déconnexion' : 'Logout'}
                  </button>
                </div>
              </div>
            )}

            <div className={styles.tabContainer}>
              {isTestingMode && (
                <button
                  type="button"
                  className={`${styles.tabBtn} ${activeTab === 'checklist' ? styles.activeTabBtn : ''}`}
                  onClick={() => {
                    setActiveTab('checklist')
                    fetchChecklistRequests()
                  }}
                >
                  {`Checklist (${checklistRequests.filter(r => !r.validated_at).length})`}
                </button>
              )}

              <button
                type="button"
                className={`${styles.tabBtn} ${activeTab === 'new' ? styles.activeTabBtn : ''}`}
                onClick={() => setActiveTab('new')}
              >
                {lang === 'fr' ? 'Nouveau feedback' : 'New feedback'}
              </button>

              {isTestingMode && (
                <button
                  type="button"
                  className={`${styles.tabBtn} ${activeTab === 'product_description' ? styles.activeTabBtn : ''}`}
                  onClick={() => {
                    setActiveTab('product_description')
                    fetchProductDescription()
                  }}
                >
                  {lang === 'fr' ? 'Description produit' : 'Product description'}
                </button>
              )}

              <button
                type="button"
                className={`${styles.tabBtn} ${activeTab === 'history' ? styles.activeTabBtn : ''}`}
                onClick={() => {
                  setActiveTab('history')
                  fetchPreviousFeedbacks()
                }}
              >
                {lang === 'fr' ? 'Feedbacks précédents' : 'Feedback history'}
              </button>
            </div>

            {loading ? (
              <div className={styles.loadingOverlay}>
                <Loader2 className="animate-spin" size={28} style={{ color: '#4f46e5' }} />
                <span>{TRANSLATIONS[lang].loadingTracker}</span>
              </div>
            ) : authError ? (
              <div className={styles.loadingOverlay} style={{ color: '#ef4444' }}>
                <AlertCircle size={28} />
                <span>{authError}</span>
              </div>
            ) : activeTab === 'checklist' ? (
              <div className={styles.checklistContainer}>
                {loadingChecklist ? (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px', gap: '8px', color: '#94a3b8', fontSize: '0.85rem' }}>
                    <Loader2 className="animate-spin" size={18} />
                    <span>Chargement des tâches de la version...</span>
                  </div>
                ) : checklistRequests.length === 0 ? (
                  <div style={{ padding: '24px', textAlign: 'center', color: '#64748b', fontSize: '0.85rem' }}>
                    Aucune requête enregistrée pour la version active v{activeVersion?.semver}.
                  </div>
                ) : (
                  checklistRequests.map((req) => {
                    const isValidated = !!req.validated_at
                    const isCounter = !!req.parent_request_id
                    return (
                      <div
                        key={req.id}
                        id={`request-${req.id}`}
                        className={`${styles.checklistItem} ${isValidated ? styles.checklistItemValidated : ''} ${isCounter ? styles.checklistItemParent : ''}`}
                      >
                        <div className={styles.checklistItemHeader}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              {isValidated && <CheckCircle2 size={15} style={{ color: '#10b981', flexShrink: 0 }} />}
                              <span className={styles.checklistItemTitle}>{req.title}</span>
                            </div>
                            {isCounter && (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.72rem', color: '#f59e0b', fontWeight: 600 }}>
                                <span>⚠️ Contre-requête liée</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const el = document.getElementById(`request-${req.parent_request_id}`)
                                    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
                                  }}
                                  style={{ background: 'none', border: 'none', color: '#60a5fa', textDecoration: 'underline', cursor: 'pointer', padding: 0, fontSize: '0.72rem' }}
                                >
                                  Voir parent
                                </button>
                              </div>
                            )}
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontSize: '0.68rem', backgroundColor: 'rgba(255, 255, 255, 0.08)', borderRadius: '4px', padding: '2px 6px', color: '#cbd5e1' }}>
                              {req.type?.replace(/_/g, ' ')}
                            </span>
                            <span style={{ fontSize: '0.68rem', fontWeight: 600, padding: '2px 6px', borderRadius: '4px', backgroundColor: req.status === 'completed' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(59, 130, 246, 0.15)', color: req.status === 'completed' ? '#10b981' : '#60a5fa' }}>
                              {req.status}
                            </span>
                          </div>
                        </div>

                        {req.description && (
                          <div className={styles.checklistItemDesc}>{req.description}</div>
                        )}

                        {/* Counter-requests Breakdown on Checklist Item (Point 2) */}
                        {req.counter_requests_count > 0 && (
                          <div style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            margin: '4px 0',
                            padding: '2px 7px',
                            borderRadius: '5px',
                            fontSize: '0.7rem',
                            backgroundColor: req.counter_pending_dev > 0
                              ? 'rgba(245, 158, 11, 0.12)'
                              : req.counter_pending_test > 0
                                ? 'rgba(56, 189, 248, 0.12)'
                                : 'rgba(16, 185, 129, 0.12)',
                            border: `1px solid ${
                              req.counter_pending_dev > 0
                                ? 'rgba(245, 158, 11, 0.3)'
                                : req.counter_pending_test > 0
                                  ? 'rgba(56, 189, 248, 0.3)'
                                  : 'rgba(16, 185, 129, 0.3)'
                            }`,
                            color: req.counter_pending_dev > 0
                              ? '#fbbf24'
                              : req.counter_pending_test > 0
                                ? '#38bdf8'
                                : '#34d399'
                          }}>
                            <span>🔁 {req.counter_requests_count} contre-requête(s) :</span>
                            <span style={{ fontWeight: 600 }}>{req.counter_pending_dev} en attente dév</span>
                            <span>•</span>
                            <span style={{ fontWeight: 600 }}>{req.counter_pending_test} prête(s) test</span>
                          </div>
                        )}

                        <div className={styles.checklistItemMeta}>
                          <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                            {isValidated ? (
                              <span style={{ color: '#34d399', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <CheckCircle2 size={13} />
                                Test validé le {new Date(req.validated_at).toLocaleDateString('fr-FR')}
                              </span>
                            ) : (
                              <span>En attente de validation</span>
                            )}
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {!isValidated ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleValidateRequest(req.id)}
                                  className={styles.checklistValidateBtn}
                                  title="Valider cette requête"
                                >
                                  <Check size={13} />
                                  Valider le test
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleStartCounterRequest(req)}
                                  className={styles.checklistCounterBtn}
                                  title="Émettre une contre-requête (signaler un échec de test sur cette tâche)"
                                >
                                  <AlertTriangle size={13} />
                                  Contre-requête
                                </button>
                              </>
                            ) : (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <button
                                  type="button"
                                  onClick={() => handleUnvalidateRequest(req.id)}
                                  className={styles.checklistUnvalidateBtn}
                                  title="Annuler la validation (remettre en attente de test)"
                                >
                                  <RotateCcw size={12} />
                                  Dévalider
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleStartCounterRequest(req)}
                                  className={styles.checklistCounterBtn}
                                  style={{ fontSize: '0.7rem', padding: '4px 8px' }}
                                  title="Signaler un bug ultérieur sur cette tâche"
                                >
                                  Signaler un bug
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            ) : activeTab === 'history' ? (
              <div className={styles.historyList}>
                {loadingHistory ? (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', gap: '8px', color: '#94a3b8', fontSize: '0.85rem' }}>
                    <Loader2 className="animate-spin" size={18} />
                    <span>Chargement des feedbacks...</span>
                  </div>
                ) : historyRequests.length === 0 ? (
                  <div style={{ padding: '20px', textAlign: 'center', color: '#64748b', fontSize: '0.85rem' }}>
                    {isTestingMode
                      ? (lang === 'fr' ? 'Aucun feedback envoyé par votre compte testeur pour le moment.' : 'No feedback submitted by your tester account yet.')
                      : (lang === 'fr' ? 'Aucun feedback enregistré pour le moment.' : 'No feedback recorded yet.')}
                  </div>
                ) : (
                  historyRequests.map((req) => {
                    const isCompleted = !!req.completed_in_session_id
                    const isCounter = !!req.parent_request_id
                    const reqDate = req.date ? new Date(req.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : ''
                    return (
                      <div key={req.id} className={styles.historyCard}>
                        <div className={styles.historyCardHeader}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span className={styles.historyCardTitle}>{req.title}</span>
                            {isCounter && (
                              <span style={{ fontSize: '0.65rem', fontWeight: 600, padding: '2px 5px', borderRadius: '4px', backgroundColor: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' }}>
                                Contre-requête
                              </span>
                            )}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            {!isCompleted && (authenticatedTester?.id ? req.tester_id === authenticatedTester.id : !req.tester_id) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingHistoryReq(req)
                                  setEditHistoryTitle(req.title || '')
                                  setEditHistoryDesc(req.description || '')
                                  setEditHistoryType(req.type || 'minor_bug')
                                  setEditHistorySteps(req.steps_to_reproduce || '')
                                  setEditHistoryReproducibility(req.reproducibility || 'always')
                                  setEditHistoryImageUrls(Array.isArray(req.image_urls) ? req.image_urls : [])
                                  setEditOpenCategory('info')
                                  setEditHistoryError(null)
                                }}
                                style={{
                                  background: 'rgba(56, 189, 248, 0.15)',
                                  border: '1px solid rgba(56, 189, 248, 0.3)',
                                  color: '#38bdf8',
                                  padding: '2px 7px',
                                  borderRadius: '4px',
                                  fontSize: '0.68rem',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '3px'
                                }}
                                title="Modifier ce feedback (autorisé tant qu'il n'est pas développé)"
                              >
                                <Edit3 size={10} />
                                {lang === 'fr' ? 'Éditer' : 'Edit'}
                              </button>
                            )}
                            <span style={{ fontSize: '0.68rem', fontWeight: 600, padding: '2px 6px', borderRadius: '4px', backgroundColor: isCompleted ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)', color: isCompleted ? '#10b981' : '#f59e0b' }}>
                              {isCompleted ? 'Développé' : 'En attente dév'}
                            </span>
                          </div>
                        </div>
                        <div className={styles.historyCardMeta}>
                          <span>{reqDate}</span> • <span style={{ textTransform: 'capitalize' }}>{req.type?.replace(/_/g, ' ')}</span>
                          {' • '}
                          <span style={{ color: '#94a3b8' }}>
                            {req.testers?.name || (req.tester_id ? 'Testeur' : 'Équipe / Client')}
                          </span>
                        </div>
                        {req.description && (
                          <div className={styles.historyCardDesc}>{req.description}</div>
                        )}
                      </div>
                    )
                  })
                )}
              </div>
            ) : activeTab === 'product_description' && isTestingMode ? (
              <div className={styles.productDescContainer}>
                <div className={styles.productDescHeader}>
                  <div className={styles.productDescHeaderTitle}>
                    <FileText size={16} style={{ color: '#38bdf8' }} />
                    <span>{lang === 'fr' ? 'Description & Spécifications du produit' : 'Product Specifications'}</span>
                  </div>
                </div>

                {productDescError && (
                  <div style={{ padding: '8px 12px', background: 'rgba(239, 68, 68, 0.15)', color: '#f87171', borderRadius: '8px', fontSize: '0.8rem' }}>
                    {productDescError}
                  </div>
                )}

                {loadingProductDesc ? (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '30px', gap: '8px', color: '#94a3b8', fontSize: '0.85rem' }}>
                    <Loader2 className="animate-spin" size={20} />
                    <span>{lang === 'fr' ? 'Chargement de la description...' : 'Loading description...'}</span>
                  </div>
                ) : !productDescription ? (
                  <div style={{ padding: '30px 20px', textAlign: 'center', color: '#94a3b8', fontSize: '0.82rem' }}>
                    {lang === 'fr' ? 'Aucune description produit renseignée par l\'équipe pour le moment.' : 'No product description available.'}
                  </div>
                ) : (
                  <div className={styles.productDescContentBox}>
                    <RichTextRenderer content={productDescription} />
                  </div>
                )}
              </div>
            ) : success ? (
              <div className={styles.successState}>
                <CheckCircle2 size={40} style={{ color: '#10b981' }} />
                <h5 className={styles.successTitle}>{TRANSLATIONS[lang].successTitle}</h5>
                <p className={styles.successText}>{TRANSLATIONS[lang].successText}</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className={styles.form}>
                {/* Linked Counter-Request Banner (Improvement 3) */}
                {linkedParentRequest && (
                  <div className={styles.counterRequestBanner}>
                    <div className={styles.counterRequestBannerText}>
                      <AlertTriangle size={14} style={{ color: '#f59e0b', flexShrink: 0 }} />
                      <span>Contre-requête liée à : <strong>{linkedParentRequest.title}</strong></span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCancelCounterRequest}
                      className={styles.counterRequestCancelBtn}
                      title="Annuler la liaison"
                    >
                      × Détacher
                    </button>
                  </div>
                )}

                {/* Single-Page Form for Classic Mode (Improvement 1) */}
                {!isTestingMode ? (
                  <div className={styles.singlePageForm}>
                    {/* Titre */}
                    <div className={styles.formGroup}>
                      <label htmlFor="widget-title" className={styles.label}>
                        {TRANSLATIONS[lang].titleLabel}
                      </label>
                      <input
                        id="widget-title"
                        type="text"
                        className={styles.input}
                        value={title}
                        onChange={(e) => {
                          const newTitle = e.target.value
                          setTitle(newTitle)
                          const detected = detectRequestTypeFromTitle(newTitle)
                          if (detected) {
                            setType(detected as RequestType)
                          }
                        }}
                        placeholder={TRANSLATIONS[lang].titlePlaceholder}
                        required
                      />
                    </div>

                    {/* Description with voice & video */}
                    <div className={styles.formGroup}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                        <label htmlFor="widget-desc" className={styles.label} style={{ margin: 0 }}>
                          {TRANSLATIONS[lang].descriptionLabel}
                        </label>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          {!disableVoice && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              {isRecording && (
                                <span className={styles.recordingIndicator}>
                                  <span className={styles.redDot} />
                                  <span style={{ fontSize: '0.75rem', color: '#ef4444', fontWeight: 600 }}>
                                    {formatTime(recordingTime)}
                                  </span>
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={isRecording ? stopRecording : startRecording}
                                disabled={isUploadingAudio || isRecordingScreen}
                                className={`${styles.micBtn} ${isRecording ? styles.micBtnActive : ''}`}
                                title={isRecording ? TRANSLATIONS[lang].micStop : TRANSLATIONS[lang].micStart}
                              >
                                {isUploadingAudio ? (
                                  <Loader2 className="animate-spin" size={14} />
                                ) : isRecording ? (
                                  <Square size={14} fill="#ef4444" stroke="#ef4444" />
                                ) : (
                                  <Mic size={14} />
                                )}
                              </button>
                            </div>
                          )}

                          {!disableVideo && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              {isRecordingScreen && (
                                <span className={styles.recordingIndicator}>
                                  <span className={styles.redDot} />
                                  <span style={{ fontSize: '0.75rem', color: '#ef4444', fontWeight: 600 }}>
                                    {formatTime(videoRecordingTime)}
                                  </span>
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={isRecordingScreen ? stopScreenRecording : startScreenRecording}
                                disabled={isUploadingVideo || isRecording}
                                className={`${styles.micBtn} ${isRecordingScreen ? styles.micBtnActive : ''}`}
                                title={isRecordingScreen ? TRANSLATIONS[lang].videoStop : TRANSLATIONS[lang].videoStart}
                                style={{
                                  borderColor: isRecordingScreen ? '#ef4444' : undefined,
                                  color: isRecordingScreen ? '#ef4444' : undefined
                                }}
                              >
                                {isUploadingVideo ? (
                                  <Loader2 className="animate-spin" size={14} />
                                ) : isRecordingScreen ? (
                                  <Square size={14} fill="#ef4444" stroke="#ef4444" />
                                ) : (
                                  <Monitor size={14} />
                                )}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      <textarea
                        id="widget-desc"
                        className={styles.textarea}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder={TRANSLATIONS[lang].descriptionPlaceholder}
                        rows={3}
                      />
                    </div>

                    {/* Request Type Selector: 3 clean buttons */}
                    <div className={styles.formGroup}>
                      <label className={styles.label}>{TRANSLATIONS[lang].requestTypeLabel}</label>
                      <div className={styles.typeContainer}>
                        <button
                          type="button"
                          className={`${styles.typeBtn} ${type.includes('bug') ? styles.typeActiveBug : ''}`}
                          onClick={() => setType('minor_bug')}
                        >
                          <Bug size={16} />
                          <span>{TRANSLATIONS[lang].typeBugTitle}</span>
                        </button>

                        <button
                          type="button"
                          className={`${styles.typeBtn} ${type.includes('improvement') ? styles.typeActiveImp : ''}`}
                          onClick={() => setType('minor_improvement')}
                        >
                          <Sparkles size={16} />
                          <span>{TRANSLATIONS[lang].typeImpTitle}</span>
                        </button>

                        <button
                          type="button"
                          className={`${styles.typeBtn} ${type.includes('feature') ? styles.typeActiveFeat : ''}`}
                          onClick={() => setType('minor_feature')}
                        >
                          <Plus size={16} />
                          <span>{TRANSLATIONS[lang].typeFeatTitle}</span>
                        </button>
                      </div>
                    </div>

                    {/* Images */}
                    {!disableImage && (
                      <div className={styles.formGroup}>
                        <label className={styles.label}>{TRANSLATIONS[lang].imagesLabel}</label>
                        <ImageUploader
                          images={imageUrls}
                          onChange={setImageUrls}
                          supabaseClient={trackerSupabase}
                          compact={true}
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <div className={styles.accordionContainer}>
                  {/* Category 1: Titre & Description */}
                  <div className={`${styles.accordionItem} ${openCategory === 'info' ? styles.accordionItemActive : ''}`}>
                    <button
                      type="button"
                      className={styles.accordionHeader}
                      onClick={() => toggleCategory('info')}
                    >
                      <div className={styles.accordionHeaderLeft}>
                        <div className={styles.accordionIcon}>
                          <FileText size={15} />
                        </div>
                        <span className={styles.accordionTitle}>
                          {lang === 'fr' ? '1. Titre & Description' : '1. Title & Description'}
                        </span>
                        <span className={styles.accordionBadge}>
                          {title.trim() ? (title.length > 20 ? title.slice(0, 20) + '...' : title) : (lang === 'fr' ? 'Requis *' : 'Required *')}
                        </span>
                      </div>
                      <ChevronDown
                        size={16}
                        className={`${styles.accordionChevron} ${openCategory === 'info' ? styles.accordionChevronActive : ''}`}
                      />
                    </button>

                    {openCategory === 'info' && (
                      <div className={styles.accordionContent}>
                        {/* Titre */}
                        <div className={styles.formGroup}>
                          <label htmlFor="widget-title" className={styles.label}>
                            {TRANSLATIONS[lang].titleLabel}
                          </label>
                          <input
                            id="widget-title"
                            type="text"
                            className={styles.input}
                            value={title}
                            onChange={(e) => {
                              const newTitle = e.target.value
                              setTitle(newTitle)
                              const detected = detectRequestTypeFromTitle(newTitle)
                              if (detected) {
                                setType(detected as RequestType)
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault()
                                setOpenCategory('type')
                              }
                            }}
                            placeholder={TRANSLATIONS[lang].titlePlaceholder}
                            required
                          />
                        </div>

                        {/* Description */}
                        <div className={styles.formGroup}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                            <label htmlFor="widget-desc" className={styles.label} style={{ margin: 0 }}>
                              {TRANSLATIONS[lang].descriptionLabel}
                            </label>

                            {/* Microphone & Screen Recording UI */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              {!disableVoice && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                  {isRecording && (
                                    <span className={styles.recordingIndicator}>
                                      <span className={styles.redDot} />
                                      <span style={{ fontSize: '0.75rem', color: '#ef4444', fontWeight: 600 }}>
                                        {formatTime(recordingTime)}
                                      </span>
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={isRecording ? stopRecording : startRecording}
                                    disabled={isUploadingAudio || isRecordingScreen}
                                    className={`${styles.micBtn} ${isRecording ? styles.micBtnActive : ''}`}
                                    title={isRecording ? TRANSLATIONS[lang].micStop : TRANSLATIONS[lang].micStart}
                                  >
                                    {isUploadingAudio ? (
                                      <Loader2 className="animate-spin" size={14} />
                                    ) : isRecording ? (
                                      <Square size={14} fill="#ef4444" stroke="#ef4444" />
                                    ) : (
                                      <Mic size={14} />
                                    )}
                                  </button>
                                </div>
                              )}

                              {!disableVideo && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                  {isRecordingScreen && (
                                    <span className={styles.recordingIndicator}>
                                      <span className={styles.redDot} />
                                      <span style={{ fontSize: '0.75rem', color: '#ef4444', fontWeight: 600 }}>
                                        {formatTime(videoRecordingTime)}
                                      </span>
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={isRecordingScreen ? stopScreenRecording : startScreenRecording}
                                    disabled={isUploadingVideo || isRecording}
                                    className={`${styles.micBtn} ${isRecordingScreen ? styles.micBtnActive : ''}`}
                                    title={isRecordingScreen ? TRANSLATIONS[lang].videoStop : TRANSLATIONS[lang].videoStart}
                                    style={{
                                      borderColor: isRecordingScreen ? '#ef4444' : undefined,
                                      color: isRecordingScreen ? '#ef4444' : undefined
                                    }}
                                  >
                                    {isUploadingVideo ? (
                                      <Loader2 className="animate-spin" size={14} />
                                    ) : isRecordingScreen ? (
                                      <Square size={14} fill="#ef4444" stroke="#ef4444" />
                                    ) : (
                                      <Monitor size={14} />
                                    )}
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>

                          <textarea
                            id="widget-desc"
                            className={styles.textarea}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder={TRANSLATIONS[lang].descriptionPlaceholder}
                            rows={3}
                          />
                        </div>

                        <button
                          type="button"
                          className={styles.categoryNextBtn}
                          onClick={() => setOpenCategory('type')}
                        >
                          <span>{lang === 'fr' ? 'Étape suivante : Type' : 'Next: Request Type'}</span>
                          <ArrowRight size={13} />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Category 2: Type de Requête */}
                  <div className={`${styles.accordionItem} ${openCategory === 'type' ? styles.accordionItemActive : ''}`}>
                    <button
                      type="button"
                      className={styles.accordionHeader}
                      onClick={() => toggleCategory('type')}
                    >
                      <div className={styles.accordionHeaderLeft}>
                        <div className={styles.accordionIcon}>
                          <Tag size={15} />
                        </div>
                        <span className={styles.accordionTitle}>
                          {lang === 'fr' ? '2. Type de Requête' : '2. Request Type'}
                        </span>
                        <span className={styles.accordionBadge}>
                          {type === 'major_bug' ? 'Bug Bloquant' :
                           type === 'minor_bug' ? 'Bug Fonctionnel' :
                           type === 'minor_visual_bug' ? 'Bug Visuel' :
                           type === 'major_visual_bug' ? 'Bug Visuel Majeur' :
                           type === 'minor_saving_bug' ? 'Bug Sauvegarde' :
                           type === 'major_saving_bug' ? 'Bug Sauvegarde Majeur' :
                           type === 'minor_responsive_bug' ? 'Bug Responsive' :
                           type === 'major_responsive_bug' ? 'Bug Responsive Majeur' :
                           type === 'minor_improvement' ? 'Amélioration' :
                           type === 'minor_feature' ? 'Fonctionnalité' : type}
                        </span>
                      </div>
                      <ChevronDown
                        size={16}
                        className={`${styles.accordionChevron} ${openCategory === 'type' ? styles.accordionChevronActive : ''}`}
                      />
                    </button>

                    {openCategory === 'type' && (
                      <div className={styles.accordionContent}>
                        {isTestingMode ? (
                          <div className={styles.extendedTypesGrid}>
                            <button
                              type="button"
                              className={`${styles.typeCardExtended} ${type === 'minor_bug' ? styles.typeCardExtendedActiveBug : ''}`}
                              onClick={() => { setType('minor_bug'); setOpenCategory('steps') }}
                            >
                              <Bug size={16} style={{ color: '#ef4444' }} />
                              <span className={styles.typeCardLabel}>Bug Fonctionnel (Mineur)</span>
                            </button>

                            <button
                              type="button"
                              className={`${styles.typeCardExtended} ${type === 'major_bug' ? styles.typeCardExtendedActiveBug : ''}`}
                              onClick={() => { setType('major_bug'); setOpenCategory('steps') }}
                            >
                              <AlertTriangle size={16} style={{ color: '#dc2626' }} />
                              <span className={styles.typeCardLabel}>Bug Bloquant (Majeur)</span>
                            </button>

                            <button
                              type="button"
                              className={`${styles.typeCardExtended} ${type === 'minor_visual_bug' ? styles.typeCardExtendedActiveBug : ''}`}
                              onClick={() => { setType('minor_visual_bug'); setOpenCategory('steps') }}
                            >
                              <Palette size={16} style={{ color: '#f59e0b' }} />
                              <span className={styles.typeCardLabel}>Bug Visuel (Mineur)</span>
                            </button>

                            <button
                              type="button"
                              className={`${styles.typeCardExtended} ${type === 'major_visual_bug' ? styles.typeCardExtendedActiveBug : ''}`}
                              onClick={() => { setType('major_visual_bug'); setOpenCategory('steps') }}
                            >
                              <Palette size={16} style={{ color: '#ea580c' }} />
                              <span className={styles.typeCardLabel}>Bug Visuel (Majeur)</span>
                            </button>

                            <button
                              type="button"
                              className={`${styles.typeCardExtended} ${type === 'minor_saving_bug' ? styles.typeCardExtendedActiveBug : ''}`}
                              onClick={() => { setType('minor_saving_bug'); setOpenCategory('steps') }}
                            >
                              <HardDrive size={16} style={{ color: '#ec4899' }} />
                              <span className={styles.typeCardLabel}>Bug Sauvegarde (Mineur)</span>
                            </button>

                            <button
                              type="button"
                              className={`${styles.typeCardExtended} ${type === 'major_saving_bug' ? styles.typeCardExtendedActiveBug : ''}`}
                              onClick={() => { setType('major_saving_bug'); setOpenCategory('steps') }}
                            >
                              <HardDrive size={16} style={{ color: '#db2777' }} />
                              <span className={styles.typeCardLabel}>Bug Sauvegarde (Majeur)</span>
                            </button>

                            <button
                              type="button"
                              className={`${styles.typeCardExtended} ${type === 'minor_responsive_bug' ? styles.typeCardExtendedActiveBug : ''}`}
                              onClick={() => { setType('minor_responsive_bug'); setOpenCategory('steps') }}
                            >
                              <Smartphone size={16} style={{ color: '#8b5cf6' }} />
                              <span className={styles.typeCardLabel}>Bug Responsive (Mineur)</span>
                            </button>

                            <button
                              type="button"
                              className={`${styles.typeCardExtended} ${type === 'major_responsive_bug' ? styles.typeCardExtendedActiveBug : ''}`}
                              onClick={() => { setType('major_responsive_bug'); setOpenCategory('steps') }}
                            >
                              <Smartphone size={16} style={{ color: '#7c3aed' }} />
                              <span className={styles.typeCardLabel}>Bug Responsive (Majeur)</span>
                            </button>

                            <button
                              type="button"
                              className={`${styles.typeCardExtended} ${type === 'minor_improvement' ? styles.typeCardExtendedActiveImp : ''}`}
                              onClick={() => { setType('minor_improvement'); setOpenCategory(disableImage ? 'info' : 'media') }}
                            >
                              <Sparkles size={16} style={{ color: '#10b981' }} />
                              <span className={styles.typeCardLabel}>Amélioration (Mineure)</span>
                            </button>

                            <button
                              type="button"
                              className={`${styles.typeCardExtended} ${type === 'minor_feature' ? styles.typeCardExtendedActiveFeat : ''}`}
                              onClick={() => { setType('minor_feature'); setOpenCategory(disableImage ? 'info' : 'media') }}
                            >
                              <Plus size={16} style={{ color: '#6366f1' }} />
                              <span className={styles.typeCardLabel}>Fonctionnalité (Ajout)</span>
                            </button>
                          </div>
                        ) : (
                          <div className={styles.typeContainer}>
                            <button
                              type="button"
                              className={`${styles.typeBtn} ${type === 'minor_bug' ? styles.typeActiveBug : ''}`}
                              onClick={() => { setType('minor_bug'); setOpenCategory('steps') }}
                            >
                              <AlertCircle size={15} />
                              <span>{TRANSLATIONS[lang].typeBugTitle}</span>
                            </button>
                            <button
                              type="button"
                              className={`${styles.typeBtn} ${type === 'minor_improvement' ? styles.typeActiveImp : ''}`}
                              onClick={() => { setType('minor_improvement'); setOpenCategory(disableImage ? 'info' : 'media') }}
                            >
                              <Sparkles size={15} />
                              <span>{TRANSLATIONS[lang].typeImpTitle}</span>
                            </button>
                            <button
                              type="button"
                              className={`${styles.typeBtn} ${type === 'minor_feature' ? styles.typeActiveFeat : ''}`}
                              onClick={() => { setType('minor_feature'); setOpenCategory(disableImage ? 'info' : 'media') }}
                            >
                              <Plus size={15} />
                              <span>{TRANSLATIONS[lang].typeFeatTitle}</span>
                            </button>
                          </div>
                        )}

                        <button
                          type="button"
                          className={styles.categoryNextBtn}
                          onClick={() => setOpenCategory(isTestingMode || type.includes('bug') ? 'steps' : (disableImage ? 'info' : 'media'))}
                        >
                          <span>{lang === 'fr' ? 'Étape suivante' : 'Next Step'}</span>
                          <ArrowRight size={13} />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Category 3: Reproduction du Bug (if bug or testing) */}
                  {(isTestingMode || type.includes('bug')) && (
                    <div className={`${styles.accordionItem} ${openCategory === 'steps' ? styles.accordionItemActive : ''}`}>
                      <button
                        type="button"
                        className={styles.accordionHeader}
                        onClick={() => toggleCategory('steps')}
                      >
                        <div className={styles.accordionHeaderLeft}>
                          <div className={styles.accordionIcon}>
                            <HelpCircle size={15} />
                          </div>
                          <span className={styles.accordionTitle}>
                            {lang === 'fr' ? '3. Reproduction du Bug' : '3. Reproduction Steps'}
                          </span>
                          <span className={styles.accordionBadge}>
                            {reproducibility === 'always' ? (lang === 'fr' ? 'Tout le temps' : 'Always') : (lang === 'fr' ? 'Occasionnel' : 'Occasional')}
                          </span>
                        </div>
                        <ChevronDown
                          size={16}
                          className={`${styles.accordionChevron} ${openCategory === 'steps' ? styles.accordionChevronActive : ''}`}
                        />
                      </button>

                      {openCategory === 'steps' && (
                        <div className={styles.accordionContent}>
                          <div className={styles.formGroup}>
                            <label htmlFor="widget-steps" className={styles.label}>
                              {lang === 'fr' ? 'Étapes réalisées pour obtenir le bug' : 'Steps to reproduce the bug'}
                            </label>
                            <textarea
                              id="widget-steps"
                              className={styles.stepsTextarea}
                              value={stepsToReproduce}
                              onChange={(e) => setStepsToReproduce(e.target.value)}
                              placeholder={lang === 'fr' ? "1. Aller sur la page...\n2. Cliquer sur le bouton...\n3. Constater que..." : "1. Go to page...\n2. Click on button...\n3. Observe that..."}
                              rows={3}
                            />
                          </div>

                          <div className={styles.formGroup}>
                            <div className={styles.reproducibilityWrapper}>
                              <span className={styles.reproducibilityLabel}>
                                {lang === 'fr' ? 'À la réalisation des étapes, le bug se produit :' : 'When performing steps, the bug occurs:'}
                              </span>
                              <div className={styles.reproducibilityBtnGroup}>
                                <button
                                  type="button"
                                  className={`${styles.reproducibilityBtn} ${reproducibility === 'always' ? styles.reproducibilityBtnActive : ''}`}
                                  onClick={() => setReproducibility('always')}
                                >
                                  <Check size={14} />
                                  {lang === 'fr' ? 'Tout le temps' : 'Always'}
                                </button>
                                <button
                                  type="button"
                                  className={`${styles.reproducibilityBtn} ${reproducibility === 'occasional' ? styles.reproducibilityBtnActive : ''}`}
                                  onClick={() => setReproducibility('occasional')}
                                >
                                  <Zap size={14} />
                                  {lang === 'fr' ? 'Occasionnellement' : 'Occasionally'}
                                </button>
                              </div>
                            </div>
                          </div>

                          {!disableImage && (
                            <button
                              type="button"
                              className={styles.categoryNextBtn}
                              onClick={() => setOpenCategory('media')}
                            >
                              <span>{lang === 'fr' ? 'Étape suivante : Images' : 'Next: Images'}</span>
                              <ArrowRight size={13} />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Category 4: Images & Captures */}
                  {!disableImage && (
                    <div className={`${styles.accordionItem} ${openCategory === 'media' ? styles.accordionItemActive : ''}`}>
                      <button
                        type="button"
                        className={styles.accordionHeader}
                        onClick={() => toggleCategory('media')}
                      >
                        <div className={styles.accordionHeaderLeft}>
                          <div className={styles.accordionIcon}>
                            <Camera size={15} />
                          </div>
                          <span className={styles.accordionTitle}>
                            {lang === 'fr' ? '4. Captures & Images' : '4. Screenshots & Media'}
                          </span>
                          <span className={styles.accordionBadge}>
                            {imageUrls.length > 0 ? `${imageUrls.length} image(s)` : (lang === 'fr' ? '0 image' : '0 images')}
                          </span>
                        </div>
                        <ChevronDown
                          size={16}
                          className={`${styles.accordionChevron} ${openCategory === 'media' ? styles.accordionChevronActive : ''}`}
                        />
                      </button>

                      {openCategory === 'media' && (
                        <div className={styles.accordionContent}>
                          <ImageUploader
                            images={imageUrls}
                            onChange={setImageUrls}
                            supabaseClient={trackerSupabase}
                            compact={true}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {submitError && <p className={styles.error}>{submitError}</p>}

                <button
                  type="submit"
                  className={styles.submitBtn}
                  disabled={submitting || !title.trim() || !activeVersion}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="animate-spin" size={16} />
                      {TRANSLATIONS[lang].submitting}
                    </>
                  ) : (
                    <>
                      <Send size={16} />
                      {TRANSLATIONS[lang].submit}
                    </>
                  )}
                </button>
              </form>
            )}

            {/* Modal Modification Feedback - Identique au formulaire de création */}
            {editingHistoryReq && (
              <div style={{
                position: 'absolute',
                inset: 0,
                background: '#131b2e',
                borderRadius: '16px',
                zIndex: 1000,
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                boxShadow: '0 20px 40px rgba(0,0,0,0.8)'
              }}>
                {/* Header */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '14px 18px',
                  borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
                  background: '#0f172a'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, fontSize: '0.95rem', color: '#fff' }}>
                    <Edit3 size={16} style={{ color: '#38bdf8' }} />
                    <span>{lang === 'fr' ? 'Modifier mon feedback' : 'Edit feedback'}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingHistoryReq(null)}
                    style={{
                      background: 'rgba(255, 255, 255, 0.06)',
                      border: 'none',
                      color: '#94a3b8',
                      fontSize: '1.2rem',
                      cursor: 'pointer',
                      width: '28px',
                      height: '28px',
                      borderRadius: '6px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'all 0.2s'
                    }}
                  >
                    ×
                  </button>
                </div>

                {/* Scrollable Content Body with Accordion */}
                <div style={{
                  flex: 1,
                  overflowY: 'auto',
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px'
                }}>
                  {editHistoryError && (
                    <div style={{ padding: '10px 12px', background: 'rgba(239, 68, 68, 0.15)', color: '#f87171', borderRadius: '8px', fontSize: '0.82rem', border: '1px solid rgba(239, 68, 68, 0.25)' }}>
                      {editHistoryError}
                    </div>
                  )}

                  <div className={styles.accordionContainer}>
                    {/* 1. Titre & Description */}
                    <div className={`${styles.accordionItem} ${editOpenCategory === 'info' ? styles.accordionItemActive : ''}`}>
                      <button
                        type="button"
                        className={styles.accordionHeader}
                        onClick={() => setEditOpenCategory(editOpenCategory === 'info' ? null : 'info')}
                      >
                        <div className={styles.accordionHeaderLeft}>
                          <div className={styles.accordionIcon}>
                            <FileText size={15} />
                          </div>
                          <span className={styles.accordionTitle}>
                            {lang === 'fr' ? '1. Titre & Description' : '1. Title & Description'}
                          </span>
                          <span className={styles.accordionBadge}>
                            {editHistoryTitle.trim() ? (editHistoryTitle.length > 20 ? editHistoryTitle.slice(0, 20) + '...' : editHistoryTitle) : (lang === 'fr' ? 'Requis *' : 'Required *')}
                          </span>
                        </div>
                        <ChevronDown
                          size={16}
                          className={`${styles.accordionChevron} ${editOpenCategory === 'info' ? styles.accordionChevronActive : ''}`}
                        />
                      </button>

                      {editOpenCategory === 'info' && (
                        <div className={styles.accordionContent}>
                          <div className={styles.formGroup}>
                            <label htmlFor="edit-widget-title" className={styles.label}>
                              {TRANSLATIONS[lang].titleLabel}
                            </label>
                            <input
                              id="edit-widget-title"
                              type="text"
                              className={styles.input}
                              value={editHistoryTitle}
                              onChange={(e) => {
                                const newTitle = e.target.value
                                setEditHistoryTitle(newTitle)
                                const detected = detectRequestTypeFromTitle(newTitle)
                                if (detected) setEditHistoryType(detected as RequestType)
                              }}
                              placeholder={TRANSLATIONS[lang].titlePlaceholder}
                              required
                            />
                          </div>

                          <div className={styles.formGroup}>
                            <label htmlFor="edit-widget-desc" className={styles.label}>
                              {TRANSLATIONS[lang].descriptionLabel}
                            </label>
                            <textarea
                              id="edit-widget-desc"
                              className={styles.textarea}
                              value={editHistoryDesc}
                              onChange={(e) => setEditHistoryDesc(e.target.value)}
                              placeholder={TRANSLATIONS[lang].descriptionPlaceholder}
                              rows={3}
                            />
                          </div>

                          <button
                            type="button"
                            className={styles.categoryNextBtn}
                            onClick={() => setEditOpenCategory('type')}
                          >
                            <span>{lang === 'fr' ? 'Étape suivante : Type' : 'Next: Request Type'}</span>
                            <ArrowRight size={13} />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* 2. Type de Requête */}
                    <div className={`${styles.accordionItem} ${editOpenCategory === 'type' ? styles.accordionItemActive : ''}`}>
                      <button
                        type="button"
                        className={styles.accordionHeader}
                        onClick={() => setEditOpenCategory(editOpenCategory === 'type' ? null : 'type')}
                      >
                        <div className={styles.accordionHeaderLeft}>
                          <div className={styles.accordionIcon}>
                            <Tag size={15} />
                          </div>
                          <span className={styles.accordionTitle}>
                            {lang === 'fr' ? '2. Type de Requête' : '2. Request Type'}
                          </span>
                          <span className={styles.accordionBadge}>
                            {editHistoryType === 'major_bug' ? 'Bug Bloquant' :
                             editHistoryType === 'minor_bug' ? 'Bug Fonctionnel' :
                             editHistoryType === 'minor_visual_bug' ? 'Bug Visuel' :
                             editHistoryType === 'major_visual_bug' ? 'Bug Visuel Majeur' :
                             editHistoryType === 'minor_saving_bug' ? 'Bug Sauvegarde' :
                             editHistoryType === 'major_saving_bug' ? 'Bug Sauvegarde Majeur' :
                             editHistoryType === 'minor_responsive_bug' ? 'Bug Responsive' :
                             editHistoryType === 'major_responsive_bug' ? 'Bug Responsive Majeur' :
                             editHistoryType === 'minor_improvement' ? 'Amélioration' :
                             editHistoryType === 'minor_feature' ? 'Fonctionnalité' : editHistoryType}
                          </span>
                        </div>
                        <ChevronDown
                          size={16}
                          className={`${styles.accordionChevron} ${editOpenCategory === 'type' ? styles.accordionChevronActive : ''}`}
                        />
                      </button>

                      {editOpenCategory === 'type' && (
                        <div className={styles.accordionContent}>
                          <div className={styles.extendedTypesGrid}>
                            <button
                              type="button"
                              className={`${styles.typeCardExtended} ${editHistoryType === 'minor_bug' ? styles.typeCardExtendedActiveBug : ''}`}
                              onClick={() => { setEditHistoryType('minor_bug'); setEditOpenCategory('steps') }}
                            >
                              <Bug size={16} style={{ color: '#ef4444' }} />
                              <span className={styles.typeCardLabel}>Bug Fonctionnel (Mineur)</span>
                            </button>

                            <button
                              type="button"
                              className={`${styles.typeCardExtended} ${editHistoryType === 'major_bug' ? styles.typeCardExtendedActiveBug : ''}`}
                              onClick={() => { setEditHistoryType('major_bug'); setEditOpenCategory('steps') }}
                            >
                              <AlertTriangle size={16} style={{ color: '#dc2626' }} />
                              <span className={styles.typeCardLabel}>Bug Bloquant (Majeur)</span>
                            </button>

                            <button
                              type="button"
                              className={`${styles.typeCardExtended} ${editHistoryType === 'minor_visual_bug' ? styles.typeCardExtendedActiveBug : ''}`}
                              onClick={() => { setEditHistoryType('minor_visual_bug'); setEditOpenCategory('steps') }}
                            >
                              <Palette size={16} style={{ color: '#f59e0b' }} />
                              <span className={styles.typeCardLabel}>Bug Visuel (Mineur)</span>
                            </button>

                            <button
                              type="button"
                              className={`${styles.typeCardExtended} ${editHistoryType === 'major_visual_bug' ? styles.typeCardExtendedActiveBug : ''}`}
                              onClick={() => { setEditHistoryType('major_visual_bug'); setEditOpenCategory('steps') }}
                            >
                              <Palette size={16} style={{ color: '#ea580c' }} />
                              <span className={styles.typeCardLabel}>Bug Visuel (Majeur)</span>
                            </button>

                            <button
                              type="button"
                              className={`${styles.typeCardExtended} ${editHistoryType === 'minor_saving_bug' ? styles.typeCardExtendedActiveBug : ''}`}
                              onClick={() => { setEditHistoryType('minor_saving_bug'); setEditOpenCategory('steps') }}
                            >
                              <HardDrive size={16} style={{ color: '#ec4899' }} />
                              <span className={styles.typeCardLabel}>Bug Sauvegarde (Mineur)</span>
                            </button>

                            <button
                              type="button"
                              className={`${styles.typeCardExtended} ${editHistoryType === 'major_saving_bug' ? styles.typeCardExtendedActiveBug : ''}`}
                              onClick={() => { setEditHistoryType('major_saving_bug'); setEditOpenCategory('steps') }}
                            >
                              <HardDrive size={16} style={{ color: '#db2777' }} />
                              <span className={styles.typeCardLabel}>Bug Sauvegarde (Majeur)</span>
                            </button>

                            <button
                              type="button"
                              className={`${styles.typeCardExtended} ${editHistoryType === 'minor_responsive_bug' ? styles.typeCardExtendedActiveBug : ''}`}
                              onClick={() => { setEditHistoryType('minor_responsive_bug'); setEditOpenCategory('steps') }}
                            >
                              <Smartphone size={16} style={{ color: '#8b5cf6' }} />
                              <span className={styles.typeCardLabel}>Bug Responsive (Mineur)</span>
                            </button>

                            <button
                              type="button"
                              className={`${styles.typeCardExtended} ${editHistoryType === 'major_responsive_bug' ? styles.typeCardExtendedActiveBug : ''}`}
                              onClick={() => { setEditHistoryType('major_responsive_bug'); setEditOpenCategory('steps') }}
                            >
                              <Smartphone size={16} style={{ color: '#7c3aed' }} />
                              <span className={styles.typeCardLabel}>Bug Responsive (Majeur)</span>
                            </button>

                            <button
                              type="button"
                              className={`${styles.typeCardExtended} ${editHistoryType === 'minor_improvement' ? styles.typeCardExtendedActiveImp : ''}`}
                              onClick={() => { setEditHistoryType('minor_improvement'); setEditOpenCategory(disableImage ? 'info' : 'media') }}
                            >
                              <Sparkles size={16} style={{ color: '#10b981' }} />
                              <span className={styles.typeCardLabel}>Amélioration (Mineure)</span>
                            </button>

                            <button
                              type="button"
                              className={`${styles.typeCardExtended} ${editHistoryType === 'minor_feature' ? styles.typeCardExtendedActiveFeat : ''}`}
                              onClick={() => { setEditHistoryType('minor_feature'); setEditOpenCategory(disableImage ? 'info' : 'media') }}
                            >
                              <Plus size={16} style={{ color: '#6366f1' }} />
                              <span className={styles.typeCardLabel}>Fonctionnalité (Ajout)</span>
                            </button>
                          </div>

                          <button
                            type="button"
                            className={styles.categoryNextBtn}
                            onClick={() => setEditOpenCategory(editHistoryType.includes('bug') ? 'steps' : (disableImage ? 'info' : 'media'))}
                          >
                            <span>{lang === 'fr' ? 'Étape suivante' : 'Next Step'}</span>
                            <ArrowRight size={13} />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* 3. Reproduction du Bug */}
                    {(isTestingMode || editHistoryType.includes('bug')) && (
                      <div className={`${styles.accordionItem} ${editOpenCategory === 'steps' ? styles.accordionItemActive : ''}`}>
                        <button
                          type="button"
                          className={styles.accordionHeader}
                          onClick={() => setEditOpenCategory(editOpenCategory === 'steps' ? null : 'steps')}
                        >
                          <div className={styles.accordionHeaderLeft}>
                            <div className={styles.accordionIcon}>
                              <HelpCircle size={15} />
                            </div>
                            <span className={styles.accordionTitle}>
                              {lang === 'fr' ? '3. Reproduction du Bug' : '3. Reproduction Steps'}
                            </span>
                            <span className={styles.accordionBadge}>
                              {editHistoryReproducibility === 'always' ? (lang === 'fr' ? 'Tout le temps' : 'Always') : (lang === 'fr' ? 'Occasionnel' : 'Occasional')}
                            </span>
                          </div>
                          <ChevronDown
                            size={16}
                            className={`${styles.accordionChevron} ${editOpenCategory === 'steps' ? styles.accordionChevronActive : ''}`}
                          />
                        </button>

                        {editOpenCategory === 'steps' && (
                          <div className={styles.accordionContent}>
                            <div className={styles.formGroup}>
                              <label htmlFor="edit-widget-steps" className={styles.label}>
                                {lang === 'fr' ? 'Étapes réalisées pour obtenir le bug' : 'Steps to reproduce the bug'}
                              </label>
                              <textarea
                                id="edit-widget-steps"
                                className={styles.stepsTextarea}
                                value={editHistorySteps}
                                onChange={(e) => setEditHistorySteps(e.target.value)}
                                placeholder={lang === 'fr' ? "1. Aller sur la page...\n2. Cliquer sur le bouton...\n3. Constater que..." : "1. Go to page...\n2. Click on button...\n3. Observe that..."}
                                rows={3}
                              />
                            </div>

                            <div className={styles.formGroup}>
                              <div className={styles.reproducibilityWrapper}>
                                <span className={styles.reproducibilityLabel}>
                                  {lang === 'fr' ? 'À la réalisation des étapes, le bug se produit :' : 'When performing steps, the bug occurs:'}
                                </span>
                                <div className={styles.reproducibilityBtnGroup}>
                                  <button
                                    type="button"
                                    className={`${styles.reproducibilityBtn} ${editHistoryReproducibility === 'always' ? styles.reproducibilityBtnActive : ''}`}
                                    onClick={() => setEditHistoryReproducibility('always')}
                                  >
                                    <Check size={14} />
                                    {lang === 'fr' ? 'Tout le temps' : 'Always'}
                                  </button>
                                  <button
                                    type="button"
                                    className={`${styles.reproducibilityBtn} ${editHistoryReproducibility === 'occasional' ? styles.reproducibilityBtnActive : ''}`}
                                    onClick={() => setEditHistoryReproducibility('occasional')}
                                  >
                                    <Zap size={14} />
                                    {lang === 'fr' ? 'Occasionnellement' : 'Occasionally'}
                                  </button>
                                </div>
                              </div>
                            </div>

                            {!disableImage && (
                              <button
                                type="button"
                                className={styles.categoryNextBtn}
                                onClick={() => setEditOpenCategory('media')}
                              >
                                <span>{lang === 'fr' ? 'Étape suivante : Images' : 'Next: Images'}</span>
                                <ArrowRight size={13} />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* 4. Captures & Images */}
                    {!disableImage && (
                      <div className={`${styles.accordionItem} ${editOpenCategory === 'media' ? styles.accordionItemActive : ''}`}>
                        <button
                          type="button"
                          className={styles.accordionHeader}
                          onClick={() => setEditOpenCategory(editOpenCategory === 'media' ? null : 'media')}
                        >
                          <div className={styles.accordionHeaderLeft}>
                            <div className={styles.accordionIcon}>
                              <Camera size={15} />
                            </div>
                            <span className={styles.accordionTitle}>
                              {lang === 'fr' ? '4. Captures & Images' : '4. Screenshots & Media'}
                            </span>
                            <span className={styles.accordionBadge}>
                              {editHistoryImageUrls.length > 0 ? `${editHistoryImageUrls.length} image(s)` : (lang === 'fr' ? '0 image' : '0 images')}
                            </span>
                          </div>
                          <ChevronDown
                            size={16}
                            className={`${styles.accordionChevron} ${editOpenCategory === 'media' ? styles.accordionChevronActive : ''}`}
                          />
                        </button>

                        {editOpenCategory === 'media' && (
                          <div className={styles.accordionContent}>
                            <ImageUploader
                              images={editHistoryImageUrls}
                              onChange={setEditHistoryImageUrls}
                              supabaseClient={trackerSupabase}
                              compact={true}
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Footer */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: '10px',
                  padding: '12px 18px',
                  borderTop: '1px solid rgba(255, 255, 255, 0.08)',
                  background: '#0f172a'
                }}>
                  <button
                    type="button"
                    onClick={() => setEditingHistoryReq(null)}
                    style={{
                      background: 'transparent',
                      border: '1px solid rgba(255,255,255,0.15)',
                      color: '#cbd5e1',
                      padding: '7px 14px',
                      borderRadius: '6px',
                      fontSize: '0.8rem',
                      cursor: 'pointer'
                    }}
                  >
                    {lang === 'fr' ? 'Annuler' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    disabled={isSavingHistoryEdit || !editHistoryTitle.trim()}
                    onClick={handleSaveHistoryEdit}
                    style={{
                      background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                      border: 'none',
                      color: '#fff',
                      padding: '7px 16px',
                      borderRadius: '6px',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: isSavingHistoryEdit || !editHistoryTitle.trim() ? 'not-allowed' : 'pointer',
                      opacity: isSavingHistoryEdit || !editHistoryTitle.trim() ? 0.6 : 1,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    {isSavingHistoryEdit ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                    {lang === 'fr' ? 'Enregistrer les modifications' : 'Save changes'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
      </>
    )}
      </div>
    </>
  )
}
