'use client'

import { useEffect, useRef } from 'react'
import { createClient } from '@/lib/supabase'

export interface ConfirmationDetailItem {
  label: string
  value: string
}

export type ConfirmationDisplay =
  | string
  | {
      title: string
      subtitle?: string
      details?: ConfirmationDetailItem[]
    }

export interface MasterFunctionDefinition {
  name: string
  description: string
  group?: string
  parameters: {
    type: 'object'
    properties: Record<string, any>
    required?: string[]
  }
  /**
   * Optional validation display formatter executed on the host app before showing
   * the guard-rail confirmation UI. Ideal for resolving technical IDs (UUIDs) into
   * human-readable names from local app state (e.g. Zustand/Redux store).
   */
  formatConfirmation?: (
    parameters: Record<string, any>,
    refMap: Map<string, any>
  ) => ConfirmationDisplay | Promise<ConfirmationDisplay>
  execute: (
    parameters: Record<string, any>,
    refMap: Map<string, any>
  ) => Promise<{
    realId?: string
    targetType?: string
    targetId?: string
    semver?: string
    title?: string
    versionId?: string
    description?: string
    highlight?: () => void
    [key: string]: any
  } | void>
}

export interface NemesIAHostContext {
  softwareName: string
  currentPage?: string
  visibleState?: Record<string, any>
  activeProjectId?: string
  activeVersionId?: string
  userData?: Record<string, any>
  customContext?: string
  clientEmail?: string
  clientPassword?: string
  userEmail?: string
  knowledgeDocs?: { title: string; content: string; category?: string }[]
}

export interface UseNemesIAOptions {
  softwareName?: string
  context: NemesIAHostContext
  masterFunctions: MasterFunctionDefinition[]
  knowledgeDocs?: { title: string; content: string; category?: string }[]
}

// ---------------------------------------------------------------------------
// 1. IN-MEMORY CIRCULAR LOG BUFFER (10 latest logs of the software)
// ---------------------------------------------------------------------------
const MAX_LOGS = 10
const logsBuffer: string[] = []
let isLogInterceptorInitialized = false

export function initNemesIALogInterceptor() {
  if (isLogInterceptorInitialized || typeof window === 'undefined') return
  isLogInterceptorInitialized = true

  const originalLog = console.log
  const originalWarn = console.warn
  const originalError = console.error

  const pushLog = (level: string, args: any[]) => {
    try {
      const now = new Date().toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
      const text = args
        .map((arg) => {
          if (typeof arg === 'string') return arg
          try {
            return JSON.stringify(arg)
          } catch {
            return String(arg)
          }
        })
        .join(' ')
      // Avoid circular spam from logging interceptor itself
      if (text.includes('[NemesIA Log]')) return

      const formatted = `[${now}] [${level}] ${text.slice(0, 300)}`
      logsBuffer.push(formatted)
      if (logsBuffer.length > MAX_LOGS) {
        logsBuffer.shift()
      }
    } catch {
      // Ignore formatting errors
    }
  }

  console.log = (...args: any[]) => {
    pushLog('LOG', args)
    originalLog.apply(console, args)
  }
  console.warn = (...args: any[]) => {
    pushLog('WARN', args)
    originalWarn.apply(console, args)
  }
  console.error = (...args: any[]) => {
    pushLog('ERROR', args)
    originalError.apply(console, args)
  }
}

export function getNemesIALatestLogs(): string[] {
  return [...logsBuffer]
}

// ---------------------------------------------------------------------------
// 2. AUTOMATIC SOFTWARE SNAPSHOT CAPTURE (Without Chatbot Widget Overlay)
// ---------------------------------------------------------------------------
export async function captureSoftwareSnapshot(): Promise<string | null> {
  if (typeof window === 'undefined') return null

  try {
    const html2canvasModule = await import('html2canvas')
    const html2canvas = html2canvasModule.default || html2canvasModule

    // Target main application root or body
    const targetEl = document.getElementById('main-content') || document.querySelector('main') || document.body

    const supabase = createClient()
    const canvas = await (html2canvas as any)(targetEl as HTMLElement, {
      logging: false,
      useCORS: true,
      allowTaint: true,
      scale: 1,
      onclone: (clonedDoc: Document) => {
        // Tailwind v4 emits lab()/oklch()/oklab()/color-mix() which html2canvas cannot parse
        const unsupportedColorRe = /\b(?:oklch|oklab|lab|lch|color-mix)\([^)]*(?:\([^)]*\)[^)]*)*\)/gi
        try {
          clonedDoc.querySelectorAll('style').forEach((styleEl) => {
            if (styleEl.textContent && unsupportedColorRe.test(styleEl.textContent)) {
              styleEl.textContent = styleEl.textContent.replace(unsupportedColorRe, '#64748b')
            }
          })
          clonedDoc.querySelectorAll<HTMLElement>('[style]').forEach((el) => {
            const rawStyle = el.getAttribute('style')
            if (rawStyle && unsupportedColorRe.test(rawStyle)) {
              el.setAttribute('style', rawStyle.replace(unsupportedColorRe, '#64748b'))
            }
          })
        } catch {}
      },
      ignoreElements: (element: any) => {
        // Exclude the feedback widget, chatbot iframe, floating bubbles, and portal overlays
        const elId = element.id || ''
        const elClass = element.className || ''
        const classNameStr = typeof elClass === 'string' ? elClass : ''

        if (
          elId.includes('feedback-widget') ||
          elId.includes('nemesia') ||
          classNameStr.includes('feedbackWidget') ||
          classNameStr.includes('FeedbackWidget') ||
          classNameStr.includes('chatbot') ||
          element.tagName?.toLowerCase() === 'iframe'
        ) {
          return true
        }
        return false
      },
    })

    // Convert canvas to blob
    const blob: Blob | null = await new Promise((resolve) => {
      canvas.toBlob((b: Blob | null) => resolve(b), 'image/jpeg', 0.8)
    })

    if (!blob) {
      return canvas.toDataURL('image/jpeg', 0.6)
    }

    // Upload to Supabase Storage bucket 'request-images'
    const fileName = `ai_snapshot_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`
    const { error: uploadError } = await supabase.storage
      .from('request-images')
      .upload(fileName, blob, { contentType: 'image/jpeg', upsert: true })

    if (uploadError) {
      console.warn('[NemesIA] Storage upload error, falling back to data URL:', uploadError.message)
      return canvas.toDataURL('image/jpeg', 0.6)
    }

    const { data: publicUrlData } = supabase.storage.from('request-images').getPublicUrl(fileName)
    return publicUrlData?.publicUrl || canvas.toDataURL('image/jpeg', 0.6)
  } catch (err) {
    console.warn('[NemesIA] Could not take automated software snapshot:', err)
    return null
  }
}

/**
 * Universal NemesIA Integration Hook for SaaS Applications.
 * Manages host context sharing, cascading execution with createdRefMap,
 * and smooth navigation / highlighting with radiant pulse animation.
 */
export function useNemesIA({
  softwareName = 'Software',
  context,
  masterFunctions,
}: UseNemesIAOptions) {
  const contextRef = useRef(context)
  const functionsRef = useRef(masterFunctions)
  const actionHighlightMapRef = useRef<Map<string, () => void>>(new Map())
  const actionMetaMapRef = useRef<Map<string, { targetType?: string; targetId?: string }>>(new Map())
  const refMapRef = useRef<Map<string, any>>(new Map())
  const abortedBatchesRef = useRef<Set<string>>(new Set())

  // Initialize browser logs capture on mount
  useEffect(() => {
    initNemesIALogInterceptor()
  }, [])

  useEffect(() => {
    contextRef.current = context
    functionsRef.current = masterFunctions
  }, [context, masterFunctions])

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (!event.data || typeof event.data !== 'object') return

      // 1. NemesIA asks for host context and available master functions schema
      if (event.data.type === 'NEMESIA_REQUEST_HOST_CONTEXT') {
        const targetWindow = event.source as WindowProxy | null
        if (targetWindow) {
          const serializableFunctions = functionsRef.current.map((fn) => ({
            name: fn.name,
            description: fn.description,
            parameters: fn.parameters,
          }))

          targetWindow.postMessage(
            {
              type: 'NEMESIA_PROVIDE_HOST_CONTEXT',
              context: {
                ...contextRef.current,
                softwareName: contextRef.current.softwareName || softwareName,
                currentPage: window.location.pathname,
                currentUrl: window.location.href,
              },
              masterFunctions: serializableFunctions,
            },
            '*'
          )
        }
      }

      // 1.b User clicked Stop in widget: abort remaining actions in batch
      if (event.data.type === 'NEMESIA_ABORT_ACTIONS') {
        if (event.data.batchId) {
          abortedBatchesRef.current.add(String(event.data.batchId))
        }
        return
      }

      // 2. NemesIA requests execution of planned actions with cascading createdRefMap
      if (event.data.type === 'NEMESIA_EXECUTE_ACTIONS' && Array.isArray(event.data.actions)) {
        const actions = event.data.actions
        const batchId = event.data.batchId as string | undefined

        ;(async () => {
          const batchResults: any[] = []
          const sourceWindow = event.source as WindowProxy | null
          try {
            for (let i = 0; i < actions.length; i++) {
              const action = actions[i]
            if (batchId && abortedBatchesRef.current.has(batchId)) {
              batchResults.push({
                id: action.id,
                toolName: action.toolName,
                parameters: action.parameters || {},
                targetDescription: action.targetDescription,
                success: false,
                error: "Exécution interrompue par l'utilisateur.",
                isValidationError: true,
              })
              continue
            }

            if (event.source) {
              try {
                ;(event.source as WindowProxy).postMessage(
                  {
                    type: 'NEMESIA_ACTION_PROGRESS',
                    batchId,
                    index: i,
                    total: actions.length,
                    label: action.targetDescription || action.toolName,
                  },
                  '*'
                )
              } catch {}
            }
            const fnDef = functionsRef.current.find((f) => f.name === action.toolName)
            if (!fnDef) {
              console.warn(`[NemesIA Host] Master function "${action.toolName}" not found.`)
              batchResults.push({
                id: action.id,
                toolName: action.toolName,
                parameters: action.parameters || {},
                targetDescription: action.targetDescription,
                success: false,
                error: `Fonction "${action.toolName}" introuvable dans cette application.`,
                isValidationError: true,
              })
              continue
            }

            // Resolve cascading temporary references ("temp:id" -> realId)
            const resolvedParams: Record<string, any> = {}
            for (const [key, value] of Object.entries(action.parameters || {})) {
              if (typeof value === 'string' && value.startsWith('temp:')) {
                const tempKey = value.replace('temp:', '')
                resolvedParams[key] =
                  refMapRef.current.get(tempKey) ||
                  refMapRef.current.get(value) ||
                  (key === 'version_id' ? refMapRef.current.get('last_created_version_id') : undefined) ||
                  value
              } else if (key === 'version_id' && typeof value === 'string') {
                const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
                if (!isUuid) {
                  resolvedParams[key] =
                    refMapRef.current.get(value) ||
                    refMapRef.current.get(value.replace(/^v/i, '')) ||
                    refMapRef.current.get('last_created_version_id') ||
                    value
                } else {
                  resolvedParams[key] = value
                }
              } else {
                resolvedParams[key] = value
              }
            }

            try {
              const result = await fnDef.execute(resolvedParams, refMapRef.current)
              if (result && result.realId) {
                // Store in createdRefMap with various aliases
                if (action.tempRef) {
                  refMapRef.current.set(action.tempRef, result.realId)
                  refMapRef.current.set(action.tempRef.replace('temp:', ''), result.realId)
                }
                refMapRef.current.set(action.id, result.realId)

                // Domain-specific aliases to ensure robust chain execution
                if (action.toolName === 'creer_version') {
                  refMapRef.current.set('last_created_version_id', result.realId)
                  refMapRef.current.set('v1', result.realId)
                  refMapRef.current.set('version', result.realId)
                  if (action.parameters?.semver) {
                    refMapRef.current.set(action.parameters.semver, result.realId)
                    refMapRef.current.set(action.parameters.semver.replace(/^v/i, ''), result.realId)
                  }
                } else if (action.toolName === 'creer_requete') {
                  refMapRef.current.set('last_created_request_id', result.realId)
                  refMapRef.current.set('r1', result.realId)
                  refMapRef.current.set('request', result.realId)
                }
              }

              // Store highlight callback for "Voir >" button
              if (result && result.highlight) {
                actionHighlightMapRef.current.set(action.id, result.highlight)
              }
              if (result && (result.targetType || result.targetId || result.realId)) {
                actionMetaMapRef.current.set(action.id, {
                  targetType: result.targetType,
                  targetId: result.targetId || result.realId,
                })
              }

              let safeResult: any = null
              if (result !== undefined && result !== null) {
                try {
                  safeResult = JSON.parse(
                    JSON.stringify(result, (_k, v) => (typeof v === 'function' ? undefined : v))
                  )
                } catch {
                  safeResult = result?.realId ? { realId: result.realId } : null
                }
              }

              batchResults.push({
                id: action.id,
                toolName: action.toolName,
                parameters: resolvedParams,
                targetDescription: action.targetDescription,
                success: true,
                result: safeResult,
                realId: result?.realId || null,
                targetType: result?.targetType || null,
                targetId: result?.targetId || result?.realId || null,
              })

              // Notify source window of action success with realId
              const sourceWindow = event.source as WindowProxy | null
              if (sourceWindow) {
                sourceWindow.postMessage(
                  {
                    type: 'NEMESIA_ACTION_SUCCESS',
                    actionId: action.id,
                    realId: result?.realId || null,
                    targetType: result?.targetType || null,
                  },
                  '*'
                )
              }
            } catch (err: any) {
              const isValidationErr = Boolean(err?.isValidationError || err?.name === 'ValidationError')
              let screenshotUrl: string | null = null
              let consoleLogs: string[] | undefined = undefined
              if (isValidationErr) {
                console.warn(`[NemesIA Host] Validation notice for "${action.toolName}":`, err?.message || err)
              } else {
                console.error(`[NemesIA Host] Error executing action "${action.toolName}":`, err)
                consoleLogs = getNemesIALatestLogs().slice(-25)
                try {
                  screenshotUrl = await captureSoftwareSnapshot()
                } catch {}
              }
              const errMsg = err?.message || "Erreur lors de l'exécution de l'action"
              batchResults.push({
                id: action.id,
                toolName: action.toolName,
                parameters: resolvedParams,
                targetDescription: action.targetDescription,
                success: false,
                error: errMsg,
                stack: err?.stack || null,
                isValidationError: isValidationErr,
                consoleLogs,
                screenshotUrl,
              })
              const sourceWindow = event.source as WindowProxy | null
              if (sourceWindow && !batchId) {
                sourceWindow.postMessage(
                  {
                    type: 'NEMESIA_ACTION_EXECUTION_FAILED',
                    failedAction: action,
                    errorMessage: errMsg,
                    isValidationError: isValidationErr,
                    stack: err?.stack || null,
                  },
                  '*'
                )
              }
            }
            }
          } catch (batchErr: any) {
            const errMsg = batchErr?.message || String(batchErr) || "Erreur inattendue lors de l'exécution du lot d'actions"
            const consoleLogs = getNemesIALatestLogs().slice(-25)
            const screenshotUrl = await captureSoftwareSnapshot().catch(() => null)
            for (let j = batchResults.length; j < actions.length; j++) {
              const uncompleted = actions[j]
              batchResults.push({
                id: uncompleted?.id,
                toolName: uncompleted?.toolName || 'unknown',
                parameters: uncompleted?.parameters || {},
                targetDescription: uncompleted?.targetDescription,
                success: false,
                isValidationError: false,
                error: errMsg,
                stack: batchErr?.stack || null,
                consoleLogs,
                screenshotUrl,
              })
            }
          } finally {
            if (batchId && sourceWindow) {
              try {
                const safeBatchResults = JSON.parse(
                  JSON.stringify(batchResults, (_k, v) => (typeof v === 'function' ? undefined : v))
                )
                sourceWindow.postMessage(
                  {
                    type: 'NEMESIA_ACTIONS_BATCH_RESULT',
                    batchId,
                    results: safeBatchResults,
                  },
                  '*'
                )
              } catch (postErr: any) {
                sourceWindow.postMessage(
                  {
                    type: 'NEMESIA_ACTIONS_BATCH_RESULT',
                    batchId,
                    results: actions.map((a: any) => ({
                      id: a?.id,
                      toolName: a?.toolName || 'unknown',
                      targetDescription: a?.targetDescription,
                      success: false,
                      isValidationError: false,
                      error: postErr?.message || 'Erreur de sérialisation postMessage',
                      stack: postErr?.stack || null,
                    })),
                  },
                  '*'
                )
              }
            }
          }
        })()
      }

      // 3. NemesIA banner clicked: close chat, trigger registered highlight callback & dispatch radiation event
      if (event.data.type === 'NEMESIA_NAVIGATE_ACTION' && event.data.action) {
        const action = event.data.action
        const actionId = action.id
        const highlightFn = actionHighlightMapRef.current.get(actionId)
        const storedMeta = actionMetaMapRef.current.get(actionId)

        let targetType: string = action.targetType || storedMeta?.targetType || 'request'
        if (!action.targetType && !storedMeta?.targetType) {
          if (action.toolName === 'creer_version' || action.toolName === 'changer_statut_version') {
            targetType = 'version'
          } else if (action.toolName === 'creer_session_dev' || action.toolName === 'modifier_session_dev') {
            targetType = 'session'
          } else if (action.toolName === 'naviguer_page') {
            targetType = 'page'
          } else if (action.toolName === 'deplacer_projet_dossier' || action.toolName === 'creer_projet' || action.toolName === 'modifier_projet') {
            targetType = 'project'
          } else if (action.toolName === 'creer_dossier' || action.toolName === 'renommer_dossier' || action.toolName === 'supprimer_dossier') {
            targetType = 'folder'
          }
        }

        const realId =
          action.targetId ||
          storedMeta?.targetId ||
          action.realId ||
          refMapRef.current.get(actionId) ||
          refMapRef.current.get(action.tempRef) ||
          action.parameters?.task_query ||
          action.parameters?.session_id ||
          action.parameters?.version_id ||
          action.parameters?.project_id ||
          action.parameters?.dossier_id ||
          null

        const semver = action.parameters?.semver || null
        const title = action.parameters?.title || null
        const versionId = action.parameters?.version_id || null

        // Dispatch radiation custom event for page to smoothly scroll & pulse halo
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('nemesia-radiation', {
              detail: {
                targetType,
                targetId: realId,
                semver,
                title,
                versionId,
                action,
                actionId,
                realId,
              },
            })
          )
        }

        if (highlightFn) {
          try {
            highlightFn()
          } catch (err) {
            console.error('[NemesIA Host] Error during highlight navigation:', err)
          }
        }
      }

      // 4. Agency Feedback Escalation: separate user-attached images from auto-captured AI snapshot
      if (event.data.type === 'NEMESIA_CONFIRM_AGENCY_FEEDBACK' && event.data.payload) {
        const { type, title, description, conversationId, msgIndex, projectToken, userImages } = event.data.payload
        const sourceWindow = event.source as WindowProxy | null

        ;(async () => {
          try {
            const currentUrl = typeof window !== 'undefined' ? window.location.href : null
            const latestLogs = getNemesIALatestLogs()
            let snapshotUrl: string | null = null
            try {
              snapshotUrl = await captureSoftwareSnapshot()
            } catch (snapErr) {
              console.warn('[NemesIA Host] Feedback snapshot notice:', snapErr)
            }

            // Upload user-provided images separately into request-images
            const userImageUrls: string[] = []
            if (Array.isArray(userImages) && userImages.length > 0) {
              const supabase = createClient()
              for (const rawImg of userImages) {
                if (typeof rawImg !== 'string' || !rawImg.trim()) continue
                if (rawImg.startsWith('http://') || rawImg.startsWith('https://')) {
                  userImageUrls.push(rawImg)
                  continue
                }
                if (rawImg.startsWith('data:image/')) {
                  try {
                    const resBlob = await fetch(rawImg)
                    const blob = await resBlob.blob()
                    const ext = blob.type.split('/')[1]?.replace(/[^a-z0-9]/gi, '') || 'png'
                    const fileName = `user_feedback_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`
                    const { error: upErr } = await supabase.storage
                      .from('request-images')
                      .upload(fileName, blob, { contentType: blob.type || 'image/png', upsert: false })
                    if (!upErr) {
                      const { data: pub } = supabase.storage.from('request-images').getPublicUrl(fileName)
                      if (pub?.publicUrl) userImageUrls.push(pub.publicUrl)
                    }
                  } catch (imgErr) {
                    console.warn('[NemesIA Host] User image upload failed:', imgErr)
                  }
                }
              }
            }

            let response: Response | null = null
            try {
              response = await fetch('/api/ai/feedback/confirm', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  projectToken,
                  type,
                  title,
                  description,
                  conversationId,
                  imageUrls: userImageUrls,
                  aiScreenshotUrl: snapshotUrl,
                  contextUrl: currentUrl,
                  browserLogs: latestLogs,
                }),
              })
            } catch (netErr) {
              console.warn('[NemesIA Host] Relative confirm failed, trying adsUrl fallback:', netErr)
            }

            const fallbackAdsUrl =
              process.env.NEXT_PUBLIC_ADS_URL || 'https://agenticdrivensoftware.contentmaker.to'
            if ((!response || !response.ok) && fallbackAdsUrl) {
              try {
                const targetAdsUrl = `${fallbackAdsUrl.replace(/\/$/, '')}/api/ai/feedback/confirm`
                response = await fetch(targetAdsUrl, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    projectToken,
                    type,
                    title,
                    description,
                    conversationId,
                    imageUrls: userImageUrls,
                    aiScreenshotUrl: snapshotUrl,
                    contextUrl: currentUrl,
                    browserLogs: latestLogs,
                  }),
                })
              } catch (adsErr) {
                console.warn('[NemesIA Host] ADS fallback confirm failed:', adsErr)
              }
            }

            let res: any = null
            if (response) {
              try {
                res = await response.json()
              } catch (jsonErr) {
                res = { success: false, error: `Erreur serveur (${response.status})` }
              }
            } else {
              res = { success: false, error: 'Impossible de contacter le serveur de feedback' }
            }
            if (res.success) {
              if (sourceWindow) {
                sourceWindow.postMessage(
                  {
                    type: 'NEMESIA_FEEDBACK_CONFIRMED_SUCCESS',
                    msgIndex,
                  },
                  '*'
                )
              }
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new Event('projects-updated'))
              }
            } else {
              if (sourceWindow) {
                sourceWindow.postMessage(
                  {
                    type: 'NEMESIA_FEEDBACK_CONFIRMED_ERROR',
                    msgIndex,
                    error: res.error || "Erreur lors de l'enregistrement",
                  },
                  '*'
                )
              }
            }
          } catch (feedErr: any) {
            console.error('[NemesIA Host] Error in agency feedback confirm:', feedErr)
            if (sourceWindow) {
              sourceWindow.postMessage(
                {
                  type: 'NEMESIA_FEEDBACK_CONFIRMED_ERROR',
                  msgIndex,
                  error: feedErr.message || "Erreur lors de l'enregistrement",
                },
                '*'
              )
            }
          }
        })()
      }
    }

    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [softwareName])

  return {
    refMap: refMapRef.current,
  }
}

