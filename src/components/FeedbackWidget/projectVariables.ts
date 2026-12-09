'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { trackerSupabase } from './trackerSupabase'

export type ProjectVariableType = 'number' | 'string' | 'boolean' | 'json'
export type ProjectVariableAccessMode = 'readonly' | 'editable'

export interface ProjectVariable<T = any> {
  id: string
  project_id: string
  key: string
  label: string | null
  value_type: ProjectVariableType
  value: T | null
  access_mode: ProjectVariableAccessMode
  description: string | null
  updated_at: string
}

const VARIABLES_EVENT = 'tracker-variables-updated'
const STORAGE_PREFIX = 'tracker_project_variables_'

// In-memory cache keyed by projectId -> key -> ProjectVariable
const memoryCache = new Map<string, Map<string, ProjectVariable>>()
const inFlightFetches = new Map<string, Promise<ProjectVariable[]>>()

function resolveEnvProjectId(explicitId?: string): string {
  if (explicitId) return explicitId
  try {
    if (typeof process !== 'undefined' && process.env) {
      return (
        process.env.NEXT_PUBLIC_TRACKER_PROJECT_ID ||
        process.env.VITE_TRACKER_PROJECT_ID ||
        ''
      )
    }
  } catch {}
  try {
    const metaEnv = (import.meta as any)?.env
    if (metaEnv?.VITE_TRACKER_PROJECT_ID) return metaEnv.VITE_TRACKER_PROJECT_ID
  } catch {}
  return ''
}

function resolveEnvAuth(): { email: string; password: string } {
  let email = ''
  let password = ''
  try {
    if (typeof process !== 'undefined' && process.env) {
      email =
        process.env.NEXT_PUBLIC_TRACKER_CLIENT_EMAIL ||
        process.env.VITE_TRACKER_CLIENT_EMAIL ||
        ''
      password =
        process.env.NEXT_PUBLIC_TRACKER_CLIENT_PASSWORD ||
        process.env.VITE_TRACKER_CLIENT_PASSWORD ||
        ''
    }
  } catch {}
  try {
    const metaEnv = (import.meta as any)?.env
    if (!email && metaEnv?.VITE_TRACKER_CLIENT_EMAIL) email = metaEnv.VITE_TRACKER_CLIENT_EMAIL
    if (!password && metaEnv?.VITE_TRACKER_CLIENT_PASSWORD) password = metaEnv.VITE_TRACKER_CLIENT_PASSWORD
  } catch {}
  return { email, password }
}

async function ensureVariablesAuth(): Promise<void> {
  const { data: sessionData } = await trackerSupabase.auth.getSession()
  if (sessionData?.session) return
  const { email, password } = resolveEnvAuth()
  if (email && password) {
    await trackerSupabase.auth.signInWithPassword({ email, password })
  }
}

function loadFromLocalStorage(projectId: string): Map<string, ProjectVariable> | null {
  if (typeof window === 'undefined' || !projectId) return null
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${projectId}`)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return null
    const map = new Map<string, ProjectVariable>()
    for (const item of parsed) {
      if (item?.key) map.set(item.key, item)
    }
    return map
  } catch {
    return null
  }
}

function saveToCache(projectId: string, list: ProjectVariable[]) {
  const map = new Map<string, ProjectVariable>()
  for (const item of list) {
    if (item?.key) map.set(item.key, item)
  }
  memoryCache.set(projectId, map)
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(`${STORAGE_PREFIX}${projectId}`, JSON.stringify(list))
    } catch {}
    window.dispatchEvent(
      new CustomEvent(VARIABLES_EVENT, {
        detail: { projectId, variables: list },
      })
    )
  }
}

/**
 * Fetches all variables for the configured project from Project Tracker.
 * Safe to call at any time (even before the FeedbackWidget UI is opened).
 */
export async function fetchProjectVariables(
  projectId?: string,
  force = false
): Promise<ProjectVariable[]> {
  const targetId = resolveEnvProjectId(projectId)
  if (!targetId) return []

  if (!force && inFlightFetches.has(targetId)) {
    return inFlightFetches.get(targetId)!
  }

  const promise = (async () => {
    try {
      await ensureVariablesAuth()
      const { data, error } = await trackerSupabase
        .from('project_variables')
        .select('id, project_id, key, label, value_type, value, access_mode, description, updated_at')
        .eq('project_id', targetId)
        .order('key', { ascending: true })

      if (error) throw error
      const list = (data || []) as ProjectVariable[]
      saveToCache(targetId, list)
      return list
    } catch (err) {
      console.warn('[FeedbackWidget Variables] Notice fetching project_variables:', err)
      const cached = memoryCache.get(targetId) || loadFromLocalStorage(targetId)
      return cached ? Array.from(cached.values()) : []
    } finally {
      inFlightFetches.delete(targetId)
    }
  })()

  inFlightFetches.set(targetId, promise)
  return promise
}

/**
 * Synchronously reads a cached variable value.
 * Note: For number quotas, `null` represents unlimited (illimité).
 */
export function getProjectVariable<T = any>(
  key: string,
  defaultValue?: T,
  projectId?: string
): T | null {
  const targetId = resolveEnvProjectId(projectId)
  if (!targetId) return defaultValue !== undefined ? defaultValue : null

  let map = memoryCache.get(targetId)
  if (!map) {
    const loaded = loadFromLocalStorage(targetId)
    if (loaded) {
      memoryCache.set(targetId, loaded)
      map = loaded
    }
  }
  const found = map?.get(key)
  if (!found) return defaultValue !== undefined ? defaultValue : null
  return found.value as T | null
}

/**
 * Updates an `editable` variable from the target software.
 * Rejects `readonly` variables both client-side and server-side via PostgreSQL RPC.
 */
export async function updateProjectVariable(
  key: string,
  value: any,
  projectId?: string
): Promise<ProjectVariable> {
  const targetId = resolveEnvProjectId(projectId)
  if (!targetId) {
    throw new Error('Identifiant projet (NEXT_PUBLIC_TRACKER_PROJECT_ID) manquant.')
  }

  const cached = memoryCache.get(targetId)?.get(key)
  if (cached && cached.access_mode === 'readonly') {
    throw new Error(
      `La variable "${key}" est en lecture seule (readonly) et ne peut être modifiée que depuis Project Tracker.`
    )
  }

  await ensureVariablesAuth()
  const { data, error } = await trackerSupabase.rpc('update_project_variable', {
    p_project_id: targetId,
    p_key: key,
    p_value: value,
  })

  if (error) {
    throw new Error(error.message || `Impossible de modifier la variable "${key}".`)
  }

  const updated = data as ProjectVariable
  const currentMap = new Map(memoryCache.get(targetId) || loadFromLocalStorage(targetId) || [])
  currentMap.set(updated.key, updated)
  saveToCache(targetId, Array.from(currentMap.values()))
  return updated
}

/**
 * React hook giving immediate, reactive access to all Project Tracker variables & quotas.
 * Automatically fetches on mount (even when the FeedbackWidget bubble is closed).
 */
export function useProjectVariables(projectId?: string) {
  const targetId = resolveEnvProjectId(projectId)
  const [variables, setVariables] = useState<ProjectVariable[]>(() => {
    if (!targetId) return []
    const cached = memoryCache.get(targetId) || loadFromLocalStorage(targetId)
    return cached ? Array.from(cached.values()) : []
  })
  const [loading, setLoading] = useState<boolean>(() => Boolean(targetId && !memoryCache.has(targetId)))
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!targetId) return []
    setLoading(true)
    setError(null)
    try {
      const list = await fetchProjectVariables(targetId, true)
      setVariables(list)
      return list
    } catch (err: any) {
      setError(err?.message || 'Erreur de chargement des variables.')
      return []
    } finally {
      setLoading(false)
    }
  }, [targetId])

  useEffect(() => {
    if (!targetId) return
    fetchProjectVariables(targetId).then((list) => {
      setVariables(list)
      setLoading(false)
    })

    const onUpdated = (e: Event) => {
      const detail = (e as CustomEvent)?.detail
      if (!detail || detail.projectId === targetId) {
        const list = Array.isArray(detail?.variables)
          ? detail.variables
          : Array.from((memoryCache.get(targetId) || new Map()).values())
        setVariables(list)
        setLoading(false)
      }
    }

    const onFocus = () => {
      fetchProjectVariables(targetId, true)
    }

    window.addEventListener(VARIABLES_EVENT, onUpdated)
    window.addEventListener('focus', onFocus)
    return () => {
      window.removeEventListener(VARIABLES_EVENT, onUpdated)
      window.removeEventListener('focus', onFocus)
    }
  }, [targetId])

  const variablesMap = useMemo(() => {
    const map: Record<string, ProjectVariable> = {}
    for (const v of variables) {
      map[v.key] = v
    }
    return map
  }, [variables])

  const getVariable = useCallback(
    <T = any>(key: string, defaultValue?: T): T | null => {
      const found = variablesMap[key]
      if (!found) return defaultValue !== undefined ? defaultValue : null
      return found.value as T | null
    },
    [variablesMap]
  )

  const isUnlimited = useCallback(
    (key: string): boolean => {
      const found = variablesMap[key]
      if (!found) return false
      return found.value === null || found.value === undefined || found.value === -1
    },
    [variablesMap]
  )

  const updateVariable = useCallback(
    async (key: string, value: any) => {
      return updateProjectVariable(key, value, targetId)
    },
    [targetId]
  )

  return {
    variables,
    variablesMap,
    loading,
    error,
    getVariable,
    isUnlimited,
    updateVariable,
    refresh,
  }
}

