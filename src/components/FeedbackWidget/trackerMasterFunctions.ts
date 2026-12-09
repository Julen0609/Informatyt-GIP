'use client'

import { MasterFunctionDefinition, getNemesIALatestLogs, captureSoftwareSnapshot } from './useNemesIA'
import { nemesiaFormRegistry } from './nemesiaFormRegistry'
import { createClient } from '@/lib/supabase'

function normalizeSearchText(str: string): string {
  return (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`\-_.,/\\()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let prev = i - 1
    dp[0] = i
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j]
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost)
      prev = temp
    }
  }
  return dp[b.length]
}

function scoreEntityMatch(query: string, fields: Array<string | null | undefined>): number {
  const normQuery = normalizeSearchText(query)
  if (!normQuery) return 0
  const compactQuery = normQuery.replace(/\s+/g, '')

  const cleanFields = fields.map((f) => normalizeSearchText(f || '')).filter(Boolean)
  if (cleanFields.length === 0) return 0

  const combinedText = cleanFields.join(' ')
  const combinedCompact = combinedText.replace(/\s+/g, '')

  // 1. Exact or full-string match on any single field or combined string
  for (const field of cleanFields) {
    const fCompact = field.replace(/\s+/g, '')
    if (fCompact === compactQuery) return 1.0
    if (fCompact.length >= 4 && (fCompact.includes(compactQuery) || compactQuery.includes(fCompact))) {
      return 0.92
    }
  }
  if (combinedCompact.includes(compactQuery)) return 0.9

  // 2. Multi-token probabilistic matching (handles "Christophe l'église informatique" -> "Christophe Léglise InformatiT")
  const rawTokens = normQuery.split(' ').filter(Boolean)
  const qTokens: string[] = []
  for (let i = 0; i < rawTokens.length; i++) {
    // Merge single-letter French particle like "l eglise" -> "leglise" as an extra merged token
    if (rawTokens[i].length <= 2 && i + 1 < rawTokens.length) {
      qTokens.push(rawTokens[i] + rawTokens[i + 1])
      i += 1
    } else {
      qTokens.push(rawTokens[i])
    }
  }

  const targetTokens = combinedText.split(' ').filter(Boolean)
  if (qTokens.length === 0 || targetTokens.length === 0) return 0

  let totalTokenScore = 0
  for (const qt of qTokens) {
    let bestToken = 0
    for (const tt of targetTokens) {
      if (tt === qt) {
        bestToken = 1.0
        break
      }
      if (tt.startsWith(qt) || qt.startsWith(tt)) {
        bestToken = Math.max(bestToken, 0.88)
        continue
      }
      if (tt.includes(qt) || qt.includes(tt)) {
        bestToken = Math.max(bestToken, 0.8)
        continue
      }
      const maxLen = Math.max(qt.length, tt.length)
      if (maxLen >= 3) {
        const dist = levenshteinDistance(qt, tt)
        const sim = 1 - dist / maxLen
        if (sim >= 0.55) {
          bestToken = Math.max(bestToken, sim)
        }
      }
    }
    totalTokenScore += bestToken
  }

  return totalTokenScore / qTokens.length
}

function findBestEntityMatch<T>(
  query: string,
  items: T[],
  getFields: (item: T) => Array<string | null | undefined>,
  threshold = 0.45
): { best: T | null; bestScore: number; topCandidates: Array<{ item: T; score: number }> } {
  const scored = items
    .map((item) => ({ item, score: scoreEntityMatch(query, getFields(item)) }))
    .sort((a, b) => b.score - a.score)

  const best = scored[0] && scored[0].score >= threshold ? scored[0].item : null
  return {
    best,
    bestScore: scored[0]?.score ?? 0,
    topCandidates: scored.filter((s) => s.score >= 0.2).slice(0, 4),
  }
}

export function getProjectTrackerMasterFunctions(router: any): MasterFunctionDefinition[] {
  const supabase = createClient()

  return [
    {
      name: 'naviguer_page',
      description:
        "Navigue instantanément vers une page ou vue de l'application Project Tracker. Pour l'ADS, supporte '/ads' avec optionnellement le nom ou l'ID d'un client (paramètre 'client', ex: 'Julen Giacomoni') et 'tab' ('clients' ou 'models') pour ouvrir directement la fiche de configuration d'un client dans l'ADS. Supporte également '/' (dashboard), '/clients' (ou '/clients' avec le paramètre 'client'), '/settings', '/testers', '/backups', ou '/projects/[uuid]' (avec résolution automatique par nom de projet).",
      parameters: {
        type: 'object',
        properties: {
          page: {
            type: 'string',
            description: "Chemin cible (ex: '/ads', '/', '/clients', '/settings', '/testers', '/backups', '/projects/<uuid>')",
          },
          client: {
            type: 'string',
            description: "Nom ou UUID du client ciblé (ex: 'Julen Giacomoni', 'Keima', ou UUID). Permet d'ouvrir directement sa fiche dans '/ads' ou '/clients'.",
          },
          tab: {
            type: 'string',
            enum: ['models', 'clients'],
            description: "Onglet spécifique (ex: 'clients' ou 'models' pour la gestion ADS)",
          },
        },
        required: ['page'],
      },
      execute: async (params) => {
        let page = (params.page || '/').trim()
        const clientTarget = (params.client || '').trim()
        const tabTarget = (params.tab || '').trim()

        // 1. Handle ADS Navigation & Client Resolution
        if (page === '/ads' || page.startsWith('/ads/') || page.includes('ads')) {
          let resolvedClientQuery = clientTarget

          // Check if page path contains a sub-path like /ads/clients/<name> or /ads/<name>
          if (!resolvedClientQuery && page.startsWith('/ads/')) {
            const rawSub = page.replace('/ads/', '').replace(/^\/+|\/+$/g, '')
            if (rawSub.startsWith('clients/')) {
              resolvedClientQuery = rawSub.replace('clients/', '')
            } else if (rawSub !== 'models' && rawSub !== 'clients') {
              resolvedClientQuery = rawSub
            }
          }

          if (resolvedClientQuery) {
            const { data: allClients } = await supabase
              .from('clients')
              .select('id, first_name, last_name, company, email')

            const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(resolvedClientQuery)
            let matched = isUuid ? allClients?.find((c) => c.id === resolvedClientQuery) : null
            let topCandidates: Array<{ item: any; score: number }> = []

            if (!matched && allClients) {
              const res = findBestEntityMatch(
                resolvedClientQuery,
                allClients,
                (c) => [c.first_name, c.last_name, [c.first_name, c.last_name].filter(Boolean).join(' '), c.company, c.email],
                0.45
              )
              matched = res.best
              topCandidates = res.topCandidates
            }

            if (matched) {
              const matchedName = [matched.first_name, matched.last_name].filter(Boolean).join(' ') || matched.company || matched.id
              page = `/ads?tab=clients&clientId=${matched.id}`
              router.push(page)
              return {
                description: `Navigation vers la gestion ADS - Client ${matchedName}`,
                highlight: () => router.push(page),
              }
            } else {
              const suggestions = topCandidates
                .map(({ item: c }) => [c.first_name, c.last_name].filter(Boolean).join(' ') || c.company || c.id)
                .join(', ')
              const err = new Error(
                suggestions
                  ? `Le client "${resolvedClientQuery}" n'a pas été trouvé avec certitude. Clients les plus proches : [${suggestions}].`
                  : `Le client "${resolvedClientQuery}" n'a pas été trouvé.`
              )
              ;(err as any).isValidationError = true
              throw err
            }
          }

          if (tabTarget) {
            page = `/ads?tab=${encodeURIComponent(tabTarget)}`
          } else {
            page = '/ads'
          }

          router.push(page)
          return {
            description: `Navigation vers ${page}`,
            highlight: () => router.push(page),
          }
        }

        // 2. Handle Project Path Resolution
        if (page.startsWith('/projects/')) {
          const rawIdOrSlug = page.replace('/projects/', '').replace(/^\/+|\/+$/g, '')
          const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawIdOrSlug)

          if (!isUuid) {
            const { data: allProjects } = await supabase.from('projects').select('id, name, description')
            const res = findBestEntityMatch(rawIdOrSlug, allProjects || [], (p) => [p.name, p.description], 0.45)

            if (res.best) {
              page = `/projects/${res.best.id}`
            } else {
              const suggestions = res.topCandidates.map(({ item: p }) => `"${p.name}"`).join(', ')
              const err = new Error(
                suggestions
                  ? `Le projet "${rawIdOrSlug}" n'a pas été trouvé. Projets les plus proches : [${suggestions}].`
                  : `Le projet "${rawIdOrSlug}" n'a pas été trouvé.`
              )
              ;(err as any).isValidationError = true
              throw err
            }
          }
        }

        // 3. Handle Client Directory Resolution
        if ((page === '/clients' || page.startsWith('/clients/')) && clientTarget) {
          const { data: allClients } = await supabase
            .from('clients')
            .select('id, first_name, last_name, company, email')

          const res = findBestEntityMatch(
            clientTarget,
            allClients || [],
            (c) => [c.first_name, c.last_name, [c.first_name, c.last_name].filter(Boolean).join(' '), c.company, c.email],
            0.45
          )

          if (res.best) {
            page = `/clients/${res.best.id}`
          } else {
            const suggestions = res.topCandidates
              .map(({ item: c }) => [c.first_name, c.last_name].filter(Boolean).join(' ') || c.company || c.id)
              .join(', ')
            const err = new Error(
              suggestions
                ? `Le client "${clientTarget}" n'a pas été trouvé. Clients les plus proches : [${suggestions}].`
                : `Le client "${clientTarget}" n'a pas été trouvé.`
            )
            ;(err as any).isValidationError = true
            throw err
          }
        }

        let humanDestination = 'le tableau de bord'
        if (page.startsWith('/projects/')) {
          const rawId = page.replace('/projects/', '').replace(/^\/+|\/+$/g, '')
          const { data: proj } = await supabase.from('projects').select('name').eq('id', rawId).maybeSingle()
          humanDestination = proj?.name ? `le projet ${proj.name}` : 'le projet'
        } else if (page.startsWith('/clients/')) {
          const rawId = page.replace('/clients/', '').replace(/^\/+|\/+$/g, '')
          const { data: cl } = await supabase.from('clients').select('first_name, last_name, company').eq('id', rawId).maybeSingle()
          const clName = cl ? [cl.first_name, cl.last_name].filter(Boolean).join(' ') || cl.company : ''
          humanDestination = clName ? `le client ${clName}` : 'les clients'
        } else if (page === '/clients') {
          humanDestination = 'la liste des clients'
        } else if (page === '/ads') {
          humanDestination = "l'espace de gestion ADS"
        } else if (page === '/settings') {
          humanDestination = 'les paramètres'
        } else if (page === '/testers') {
          humanDestination = 'les testeurs'
        } else if (page === '/backups') {
          humanDestination = 'les sauvegardes'
        }

        router.push(page)
        return {
          description: `Navigation vers ${humanDestination}`,
          highlight: () => router.push(page),
        }
      },
    },
    {
      name: 'creer_version',
      description:
        "Crée une nouvelle version logicielle SemVer dans un projet de Project Tracker. Peut être suivie par l'ajout de requêtes via son identifiant temporaire (ex: temp:v1).",
      parameters: {
        type: 'object',
        properties: {
          project_id: {
            type: 'string',
            description: "ID du projet auquel rattacher la version. Si omis, sera déduit du contexte actif.",
          },
          semver: {
            type: 'string',
            description: "Numéro de version SemVer (ex: '1.2.0', '2.0.0')",
          },
          title: {
            type: 'string',
            description: "Nom ou objectif descriptif de la version (ex: 'Refonte Chatbot NemesIA')",
          },
          status: {
            type: 'string',
            enum: ['design', 'development', 'testing', 'beta', 'finished', 'completed'],
            description: "Statut initial de la version (défaut: 'development')",
          },
          one_shot_revenue: {
            type: 'number',
            description: "Montant forfaitaire one-shot éventuel en euros (défaut: 0)",
          },
          mrr_revenue: {
            type: 'number',
            description: "Montant récurrent mensuel MRR éventuel en euros (défaut: 0)",
          },
        },
        required: ['semver'],
      },
      execute: async (params) => {
        let projectId = params.project_id
        if (!projectId && typeof window !== 'undefined') {
          const activeProj = localStorage.getItem('last_active_project_id')
          if (activeProj) projectId = activeProj
        }
        if (!projectId) {
          const { data: firstProj } = await supabase.from('projects').select('id').limit(1).maybeSingle()
          projectId = firstProj?.id
        }

        if (!projectId) {
          const err = new Error('Impossible de déterminer le projet cible pour créer la version. Veuillez spécifier le projet.')
          ;(err as any).isValidationError = true
          throw err
        }

        if (!params.semver || !params.semver.trim()) {
          const err = new Error('Pour créer une version, vous devez préciser le numéro SemVer (ex: 1.0.0).')
          ;(err as any).isValidationError = true
          throw err
        }

        const semver = params.semver.trim()
        const title = params.title?.trim() || null
        const status = params.status || 'development'
        const startedAt = params.started_at ? new Date(params.started_at).toISOString() : new Date().toISOString()

        const { data: newVersion, error } = await supabase
          .from('versions')
          .insert([
            {
              project_id: projectId,
              semver,
              title,
              status,
              started_at: startedAt,
              one_shot_revenue: Number(params.one_shot_revenue || 0),
              mrr_revenue: Number(params.mrr_revenue || 0),
            },
          ])
          .select('id, semver')
          .single()

        if (error) throw error

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('projects-updated'))
        }

        return {
          realId: newVersion.id,
          targetType: 'version',
          targetId: newVersion.id,
          semver: newVersion.semver,
          versionId: newVersion.id,
          description: `Version ${newVersion.semver}${title ? ` ("${title}")` : ''} créée avec succès`,
          highlight: () => {
            if (typeof window !== 'undefined') {
              window.dispatchEvent(
                new CustomEvent('nemesia-radiation', {
                  detail: {
                    targetType: 'version',
                    targetId: newVersion.id,
                    semver: newVersion.semver,
                    projectId,
                  },
                })
              )
            }
            router.push(`/projects/${projectId}?nemesiaHighlight=version:${newVersion.id}`)
          },
        }
      },
    },
    {
      name: 'creer_requete',
      description:
        "Crée une requête (bug, tâche, amélioration, feature) attachée à une version. Peut utiliser une référence temporaire créée dans la même commande (ex: version_id: 'temp:v1').",
      parameters: {
        type: 'object',
        properties: {
          title: {
            type: 'string',
            description: 'Titre explicite de la requête',
          },
          description: {
            type: 'string',
            description: 'Description détaillée de la demande ou reproduction du bug',
          },
          type: {
            type: 'string',
            enum: [
              'minor_bug',
              'major_bug',
              'minor_visual_bug',
              'major_visual_bug',
              'minor_saving_bug',
              'major_saving_bug',
              'minor_responsive_bug',
              'major_responsive_bug',
              'minor_improvement',
              'major_improvement',
              'minor_feature',
              'major_feature',
            ],
            description: 'Type de la requête (défaut: minor_improvement)',
          },
          version_id: {
            type: 'string',
            description: "ID de la version cible ou référence temporaire (ex: 'temp:v1'). Si omis, utilisera la version active la plus récente.",
          },
          project_id: {
            type: 'string',
            description: "ID du projet (optionnel si la version est fournie)",
          },
          session_id: {
            type: 'string',
            description: "ID de la session de dev à laquelle relier immédiatement cette requête.",
          },
          relier_a_session_existante: {
            type: 'boolean',
            description: "Si true ou si l'utilisateur demande de relier la requête à une session, l'attache automatiquement à la dernière session de travail de la version.",
          },
        },
        required: ['title'],
      },
      execute: async (params, refMap) => {
        let versionId = params.version_id

        // 1. Resolve cascading temporary reference or SemVer name from refMap
        const isUuid = typeof versionId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(versionId)
        if (!isUuid) {
          if (typeof versionId === 'string') {
            versionId =
              refMap?.get(versionId) ||
              refMap?.get(versionId.replace('temp:', '')) ||
              refMap?.get(versionId.replace(/^v/i, '')) ||
              refMap?.get('last_created_version_id')
          } else {
            versionId = refMap?.get('last_created_version_id')
          }
        }

        // 2. If version_id was still not resolved or provided, find active version
        if (!versionId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(versionId)) {
          let projectId = params.project_id
          if (!projectId && typeof window !== 'undefined') {
            const match = window.location.pathname.match(/\/projects\/([0-9a-f-]{36})/i)
            if (match) {
              projectId = match[1]
            } else {
              const activeProj = localStorage.getItem('last_active_project_id')
              if (activeProj) projectId = activeProj
            }
          }
          if (!projectId) {
            const { data: firstProj } = await supabase.from('projects').select('id').limit(1).maybeSingle()
            projectId = firstProj?.id
          }

          if (projectId) {
            const { data: vers } = await supabase
              .from('versions')
              .select('id, status')
              .eq('project_id', projectId)
              .order('created_at', { ascending: false })
            const activeV = (vers || []).find((v: any) => v.status !== 'completed' && v.status !== 'finished') || vers?.[0]
            versionId = activeV?.id
          }
        }

        if (!versionId) {
          throw new Error('Impossible de déterminer la version pour insérer la requête.')
        }

        const title = params.title.trim()
        const description = params.description?.trim() || null
        const type = params.type || 'minor_improvement'

        // 3. Resolve session link if requested
        let matchedSessionId: string | null = null
        let matchedSessionEndedAt: string | null = null
        if (params.session_id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.session_id)) {
          matchedSessionId = params.session_id
        } else if (params.relier_a_session_existante || params.session_id) {
          const { data: latestDevSession } = await supabase
            .from('sessions')
            .select('id, ended_at')
            .eq('version_id', versionId)
            .order('ended_at', { ascending: false })
            .limit(1)
            .maybeSingle()
          if (latestDevSession) {
            matchedSessionId = latestDevSession.id
            matchedSessionEndedAt = latestDevSession.ended_at
          }
        }

        // 4. Insert into database requests table (clean project ticket without agency bug telemetry)
        const insertPayload: Record<string, any> = {
          version_id: versionId,
          title,
          description,
          type,
          date: new Date().toISOString(),
          image_urls: Array.isArray(params.image_urls) ? params.image_urls : [],
          completed_in_session_id: matchedSessionId || null,
          completed_at: matchedSessionId ? (matchedSessionEndedAt || new Date().toISOString()) : null,
        }

        const { data: newReq, error: insertErr } = await supabase
          .from('requests')
          .insert([insertPayload])
          .select('id, title, version_id')
          .single()

        if (insertErr) throw insertErr

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('projects-updated'))
        }

        return {
          realId: newReq.id,
          targetType: 'request',
          targetId: newReq.id,
          title: newReq.title,
          versionId: newReq.version_id,
          description: `Requête "${newReq.title}" créée avec succès${matchedSessionId ? ' et rattachée à la session de dev' : ''}`,
          highlight: async () => {
            const { data: vData } = await supabase.from('versions').select('project_id').eq('id', newReq.version_id).single()
            const targetProjectId = vData?.project_id || params.project_id
            if (targetProjectId && typeof window !== 'undefined') {
              window.dispatchEvent(
                new CustomEvent('nemesia-radiation', {
                  detail: {
                    targetType: 'request',
                    targetId: newReq.id,
                    title: newReq.title,
                    versionId: newReq.version_id,
                    projectId: targetProjectId,
                  },
                })
              )
              router.push(`/projects/${targetProjectId}?nemesiaHighlight=request:${newReq.id}`)
            }
          },
        }
      },
    },
    {
      name: 'afficher_notification',
      description: "Affiche un message ou une confirmation visuelle dans l'interface de Project Tracker.",
      parameters: {
        type: 'object',
        properties: {
          message: {
            type: 'string',
            description: 'Message à afficher',
          },
          type: {
            type: 'string',
            enum: ['info', 'success', 'warning', 'error'],
            description: "Type de notification (défaut: 'info')",
          },
        },
        required: ['message'],
      },
      execute: async (params) => {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('nemesia-notify', {
              detail: {
                message: params.message,
                type: params.type || 'info',
              },
            })
          )
        }
        return {
          description: `Notification affichée : ${params.message}`,
        }
      },
    },
    {
      name: 'changer_statut_version',
      description:
        "Modifie le statut d'une version logicielle existante dans Project Tracker (ex: passer de 'development' à 'beta', 'testing', 'finished' ou 'completed'). Supporte le ciblage par numéro SemVer (ex: '0.9.3'), par titre de version, par statut actuel (ex: 'beta'), ou par mot-clé ('dernière', 'active').",
      parameters: {
        type: 'object',
        properties: {
          semver: {
            type: 'string',
            description: "Numéro de version SemVer (ex: '0.9.3', '1.6.2'), titre descriptif de la version, statut ciblé (ex: 'beta', 'dev'), ou 'active'/'dernière'.",
          },
          status: {
            type: 'string',
            enum: ['design', 'development', 'testing', 'beta', 'finished', 'completed', 'release'],
            description: "Nouveau statut à appliquer à la version (ex: 'beta', 'finished', 'completed' ou 'release')",
          },
          project_id: {
            type: 'string',
            description: "ID du projet (optionnel si déduit du contexte actif)",
          },
        },
        required: ['semver', 'status'],
      },
      execute: async (params) => {
        let projectId = params.project_id
        if (!projectId && typeof window !== 'undefined') {
          const match = window.location.pathname.match(/\/projects\/([0-9a-f-]{36})/i)
          if (match) {
            projectId = match[1]
          } else {
            const activeProj = localStorage.getItem('last_active_project_id')
            if (activeProj) projectId = activeProj
          }
        }

        // Normalize status
        const rawStatus = (params.status || '').toLowerCase().trim()
        let normalizedStatus: 'design' | 'development' | 'testing' | 'beta' | 'finished' | 'completed' = 'development'
        if (rawStatus === 'release' || rawStatus === 'completed') normalizedStatus = 'completed'
        else if (rawStatus === 'finished' || rawStatus === 'terminé' || rawStatus === 'termine') normalizedStatus = 'finished'
        else if (rawStatus === 'beta' || rawStatus === 'bêta') normalizedStatus = 'beta'
        else if (rawStatus === 'test' || rawStatus === 'testing') normalizedStatus = 'testing'
        else if (rawStatus === 'design') normalizedStatus = 'design'
        else normalizedStatus = 'development'

        const rawSemverQuery = (params.semver || '').trim()
        const cleanSemverQuery = rawSemverQuery.replace(/^v/i, '').trim()

        // Fetch all versions of the project (or global if no project)
        let versQuery = supabase
          .from('versions')
          .select('id, semver, title, status, project_id, created_at')
          .order('created_at', { ascending: false })

        if (projectId) {
          versQuery = versQuery.eq('project_id', projectId)
        }

        const { data: projectVersions, error: fetchErr } = await versQuery
        if (fetchErr) throw fetchErr

        const versionsList = projectVersions || []
        let targetVersion: any = null

        // 1. Direct UUID match
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawSemverQuery)
        if (isUuid) {
          targetVersion = versionsList.find((v) => v.id === rawSemverQuery)
        }

        // 2. Keyword or Status match (e.g. user said "la version qui est en beta", or "la dernière version")
        const lowerQuery = cleanSemverQuery.toLowerCase()
        if (!targetVersion) {
          if (['beta', 'bêta'].includes(lowerQuery)) {
            targetVersion = versionsList.find((v) => v.status === 'beta')
          } else if (['dev', 'development', 'développement'].includes(lowerQuery)) {
            targetVersion = versionsList.find((v) => v.status === 'development')
          } else if (['test', 'testing'].includes(lowerQuery)) {
            targetVersion = versionsList.find((v) => v.status === 'testing')
          } else if (['design'].includes(lowerQuery)) {
            targetVersion = versionsList.find((v) => v.status === 'design')
          } else if (['latest', 'derniere', 'dernière', 'active', 'current', ''].includes(lowerQuery)) {
            targetVersion = versionsList.find((v) => v.status !== 'completed' && v.status !== 'finished') || versionsList[0]
          }
        }

        // 3. Exact or clean SemVer match (e.g. '0.9.3', 'v0.9.3')
        if (!targetVersion && cleanSemverQuery) {
          targetVersion = versionsList.find((v) => v.semver.trim().replace(/^v/i, '') === cleanSemverQuery)
        }

        // 4. Title match (e.g. 'Responsive & Animation Update')
        if (!targetVersion && cleanSemverQuery) {
          targetVersion = versionsList.find(
            (v) => v.title && v.title.toLowerCase().includes(lowerQuery)
          )
        }

        // 5. Fuzzy / Substring SemVer match (e.g. user says '0.9.3' while version is '0.9.3 ')
        if (!targetVersion && cleanSemverQuery) {
          targetVersion = versionsList.find(
            (v) =>
              v.semver.toLowerCase().includes(lowerQuery) ||
              lowerQuery.includes(v.semver.toLowerCase().trim())
          )
        }

        // 6. Global fallback search across all projects if not found in current project
        if (!targetVersion && cleanSemverQuery) {
          const { data: globalMatch } = await supabase
            .from('versions')
            .select('id, semver, title, status, project_id, created_at')
            .or(`semver.ilike.%${cleanSemverQuery}%,title.ilike.%${cleanSemverQuery}%`)
            .limit(1)
            .maybeSingle()
          targetVersion = globalMatch || null
        }

        if (!targetVersion) {
          const available = versionsList.map((v) => `${v.semver}${v.title ? ` (${v.title})` : ''} [${v.status}]`).join(', ')
          throw new Error(
            `Version "${rawSemverQuery}" introuvable. Versions disponibles : [${available || 'aucune version trouvée'}].`
          )
        }

        // 7. Add transition event to timeline (events table)
        const eventTypeMap: Record<string, string> = {
          completed: 'release',
          finished: 'finish_transition',
          beta: 'beta_transition',
          testing: 'testing_transition',
          development: 'dev_transition',
        }

        const transitionEventType = eventTypeMap[normalizedStatus]
        if (transitionEventType) {
          const { data: existingEvts } = await supabase
            .from('events')
            .select('id')
            .eq('version_id', targetVersion.id)
            .eq('type', transitionEventType)
            .limit(1)

          if (!existingEvts || existingEvts.length === 0) {
            const { error: evtInsertErr } = await supabase.from('events').insert([
              {
                version_id: targetVersion.id,
                type: transitionEventType,
                date: new Date().toISOString(),
                notes: null,
              },
            ])
            if (evtInsertErr) {
              console.warn('[changer_statut_version] Notice inserting transition event:', evtInsertErr)
            }
          }
        }

        // 8. Update versions table status and released_at
        const updatePayload: Record<string, any> = {
          status: normalizedStatus,
        }
        if (normalizedStatus === 'completed' || normalizedStatus === 'finished') {
          updatePayload.released_at = new Date().toISOString()
        }

        const { error: updateErr } = await supabase
          .from('versions')
          .update(updatePayload)
          .eq('id', targetVersion.id)

        if (updateErr) throw updateErr

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('projects-updated'))
        }

        const versionTitleDisplay = targetVersion.title ? ` (${targetVersion.title})` : ''
        const readableStatus = normalizedStatus === 'completed' ? 'release' : normalizedStatus

        return {
          realId: targetVersion.id,
          targetType: 'version',
          targetId: targetVersion.id,
          semver: targetVersion.semver,
          versionId: targetVersion.id,
          description: `Version ${targetVersion.semver}${versionTitleDisplay} passée en ${readableStatus}`,
          highlight: () => {
            if (typeof window !== 'undefined') {
              window.dispatchEvent(
                new CustomEvent('nemesia-radiation', {
                  detail: {
                    targetType: 'version',
                    targetId: targetVersion.id,
                    semver: targetVersion.semver,
                    projectId: targetVersion.project_id,
                  },
                })
              )
            }
            router.push(`/projects/${targetVersion.project_id}?nemesiaHighlight=version:${targetVersion.id}`)
          },
        }
      },
    },
    {
      name: 'creer_session_dev',
      description:
        "Enregistre une session de développement ou de travail dans Project Tracker. Correspond à la modale 'Enregistrer une session' : permet de spécifier les horaires (début/fin ou durée), le résumé, et de cocher/valider les requêtes terminées durant cette session.",
      parameters: {
        type: 'object',
        properties: {
          started_at: {
            type: 'string',
            description: "Date et heure de début de session (ex: '2026-10-30T14:00:00', '14:00', ou '14h'). Si omis, calculé avec ended_at et duree_minutes.",
          },
          ended_at: {
            type: 'string',
            description: "Date et heure de fin de session (ex: '2026-10-30T16:00:00', '16:00', ou '16h'). Si omis, prend l'heure actuelle ou started_at + duree_minutes.",
          },
          duree_minutes: {
            type: 'number',
            description: "Durée totale de la session en minutes (ex: 60 pour 1h, 90 pour 1h30, 120 pour 2h). Requis si started_at et ended_at ne sont pas spécifiés ensemble.",
          },
          description: {
            type: 'string',
            description: "Résumé ou notes sur le travail réalisé durant cette session (ex: 'Session de dev', 'Résolution des tickets')",
          },
          semver: {
            type: 'string',
            description: "Numéro SemVer de la version concernée (ex: '0.9.4'), son titre, statut actuel ou 'active'/'dernière'. Si omis, rattaché à la version active.",
          },
          type: {
            type: 'string',
            enum: ['dev', 'design'],
            description: "Type de session : 'dev' (déclenche la transition dev et passe la version en développement) ou 'design' (défaut: 'dev')",
          },
          completer_requetes: {
            type: 'boolean',
            description: "Si true, coche et marque comme complétées/validées toutes les requêtes en attente de cette version dans cette session de travail.",
          },
          requetes_a_completer: {
            type: 'array',
            items: { type: 'string' },
            description: "Titres ou IDs spécifiques des requêtes à marquer comme complétées dans cette session.",
          },
          project_id: {
            type: 'string',
            description: "ID du projet cible (optionnel si déduit du contexte actif)",
          },
        },
      },
      execute: async (params) => {
        let projectId = params.project_id
        if (!projectId && typeof window !== 'undefined') {
          const activeProj = localStorage.getItem('last_active_project_id')
          if (activeProj) projectId = activeProj
        }

        // 1. Resilient version lookup matching changer_statut_version
        const rawSemverQuery = (params.semver || '').trim()
        const cleanSemverQuery = rawSemverQuery.replace(/^[vV]/, '').trim()
        const lowerQuery = rawSemverQuery.toLowerCase()

        let versionsQuery = supabase
          .from('versions')
          .select('id, semver, title, status, project_id, created_at')
          .order('created_at', { ascending: false })

        if (projectId) {
          versionsQuery = versionsQuery.eq('project_id', projectId)
        }

        const { data: versionsListRaw, error: vListErr } = await versionsQuery.limit(30)
        if (vListErr) throw vListErr

        let versionsList = versionsListRaw || []
        let targetVersion: any = null

        const isLatestKeyword =
          !rawSemverQuery ||
          ['active', 'derniere', 'dernière', 'actuelle', 'en cours', 'latest', 'current'].includes(lowerQuery)

        if (isLatestKeyword) {
          targetVersion =
            versionsList.find((v) => v.status === 'development') ||
            versionsList.find((v) => v.status === 'beta') ||
            versionsList.find((v) => v.status === 'design') ||
            versionsList.find((v) => v.status !== 'completed' && v.status !== 'finished') ||
            versionsList[0]
        }

        if (!targetVersion && cleanSemverQuery) {
          targetVersion = versionsList.find((v) => v.semver.trim().replace(/^v/i, '') === cleanSemverQuery)
        }

        if (!targetVersion && cleanSemverQuery) {
          targetVersion = versionsList.find((v) => v.title && v.title.toLowerCase().includes(lowerQuery))
        }

        if (!targetVersion && cleanSemverQuery) {
          targetVersion = versionsList.find(
            (v) => v.semver.toLowerCase().includes(lowerQuery) || lowerQuery.includes(v.semver.toLowerCase().trim())
          )
        }

        if (!targetVersion && cleanSemverQuery) {
          const { data: globalMatch } = await supabase
            .from('versions')
            .select('id, semver, title, status, project_id, created_at')
            .or(`semver.ilike.%${cleanSemverQuery}%,title.ilike.%${cleanSemverQuery}%`)
            .limit(1)
            .maybeSingle()
          targetVersion = globalMatch || null
        }

        if (!targetVersion) {
          const err = new Error(
            `Impossible d'identifier la version logicielle pour enregistrer la session. Veuillez préciser le numéro de version (ex: 0.9.4).`
          )
          ;(err as any).isValidationError = true
          throw err
        }

        // 2. Parse started_at and ended_at
        function parseDateTime(val: any, fallback: Date): Date {
          if (!val) return fallback
          const str = String(val).trim()
          const timeMatch = str.match(/^(\d{1,2})[h:](\d{2})?(?::(\d{2}))?$/i)
          if (timeMatch) {
            const h = parseInt(timeMatch[1], 10)
            const m = parseInt(timeMatch[2] || '0', 10)
            const d = new Date()
            d.setHours(h, m, 0, 0)
            return d
          }
          const parsed = new Date(str)
          return isNaN(parsed.getTime()) ? fallback : parsed
        }

        let startDate: Date
        let endDate: Date

        if (params.started_at && params.ended_at) {
          startDate = parseDateTime(params.started_at, new Date())
          endDate = parseDateTime(params.ended_at, new Date())
        } else if (params.started_at && params.duree_minutes) {
          startDate = parseDateTime(params.started_at, new Date())
          endDate = new Date(startDate.getTime() + Number(params.duree_minutes) * 60000)
        } else if (params.ended_at && params.duree_minutes) {
          endDate = parseDateTime(params.ended_at, new Date())
          startDate = new Date(endDate.getTime() - Number(params.duree_minutes) * 60000)
        } else if (params.duree_minutes) {
          endDate = new Date()
          startDate = new Date(endDate.getTime() - Number(params.duree_minutes) * 60000)
        } else {
          const err = new Error(
            'Pour valider une session de travail, vous devez donner une heure de début et une heure de fin ou une durée en minutes.'
          )
          ;(err as any).isValidationError = true
          throw err
        }

        if (endDate.getTime() <= startDate.getTime()) {
          const err = new Error('La date de fin de session doit être postérieure à la date de début.')
          ;(err as any).isValidationError = true
          throw err
        }

        const durationMinutes = Math.max(1, Math.round((endDate.getTime() - startDate.getTime()) / 60000))
        const sessionType = params.type === 'design' ? 'design' : 'dev'
        const desc = params.description?.trim() || 'Session de travail'

        // 3. Insert session into database
        const { data: newSession, error: sErr } = await supabase
          .from('sessions')
          .insert([
            {
              version_id: targetVersion.id,
              type: sessionType,
              description: desc,
              started_at: startDate.toISOString(),
              ended_at: endDate.toISOString(),
            },
          ])
          .select('id')
          .single()

        if (sErr) throw sErr

        // 4. Automatic dev transition if type is 'dev'
        if (sessionType === 'dev' && targetVersion.id) {
          const transitionDate = new Date(startDate.getTime() - 1000).toISOString()
          const { data: existingEvents } = await supabase
            .from('events')
            .select('id')
            .eq('version_id', targetVersion.id)
            .eq('type', 'dev_transition')
            .limit(1)

          if (!existingEvents || existingEvents.length === 0 || targetVersion.status === 'design') {
            await supabase.from('events').insert([
              {
                version_id: targetVersion.id,
                type: 'dev_transition',
                date: transitionDate,
                notes: null,
              },
            ])

            if (targetVersion.status === 'design') {
              await supabase
                .from('versions')
                .update({ status: 'development' })
                .eq('id', targetVersion.id)
            }
          }
        }

        // 5. Link & complete pending requests if requested
        let completedCount = 0
        if (params.completer_requetes || (params.requetes_a_completer && params.requetes_a_completer.length > 0)) {
          const { data: pendingReqs } = await supabase
            .from('requests')
            .select('id, title')
            .eq('version_id', targetVersion.id)
            .is('completed_in_session_id', null)

          if (pendingReqs && pendingReqs.length > 0) {
            let idsToComplete: string[] = []
            if (params.requetes_a_completer && params.requetes_a_completer.length > 0) {
              const targets = params.requetes_a_completer.map((t: string) => t.toLowerCase().trim())
              idsToComplete = pendingReqs
                .filter((r) => targets.includes(r.id.toLowerCase()) || targets.some((t: string) => r.title.toLowerCase().includes(t)))
                .map((r) => r.id)
            } else {
              idsToComplete = pendingReqs.map((r) => r.id)
            }

            if (idsToComplete.length > 0) {
              const { error: reqErr } = await supabase
                .from('requests')
                .update({
                  completed_in_session_id: newSession.id,
                  completed_at: endDate.toISOString(),
                })
                .in('id', idsToComplete)

              if (reqErr) {
                console.warn('[creer_session_dev] Notice completing requests:', reqErr)
              } else {
                completedCount = idsToComplete.length
              }
            }
          }
        }

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('projects-updated'))
        }

        const hours = Math.floor(durationMinutes / 60)
        const mins = durationMinutes % 60
        const formattedDuration = hours > 0 ? `${hours}h${mins > 0 ? `${mins}m` : ''}` : `${mins} min`
        const reqSummary = completedCount > 0 ? ` avec ${completedCount} requête(s) validée(s)` : ''

        return {
          realId: newSession.id,
          targetType: 'session',
          targetId: newSession.id,
          versionId: targetVersion.id,
          description: `Session dev de ${formattedDuration} enregistrée sur la version ${targetVersion.semver}${reqSummary}`,
          highlight: () => {
            if (typeof window !== 'undefined') {
              window.dispatchEvent(
                new CustomEvent('nemesia-radiation', {
                  detail: {
                    targetType: 'session',
                    targetId: newSession.id,
                    versionId: targetVersion.id,
                    projectId: targetVersion.project_id,
                  },
                })
              )
            }
            router.push(`/projects/${targetVersion.project_id}?nemesiaHighlight=session:${newSession.id}`)
          },
        }
      },
    },
    {
      name: 'modifier_session_dev',
      description:
        "Modifie une session de travail ou développement existante dans Project Tracker. Permet d'ajuster ses horaires, sa description, et de relier ou détacher des requêtes à cette session sans en créer une nouvelle en doublon.",
      parameters: {
        type: 'object',
        properties: {
          session_id: {
            type: 'string',
            description: "ID de la session à modifier. Si omis ou 'active'/'derniere', ciblera la dernière session de travail de la version concernée.",
          },
          semver: {
            type: 'string',
            description: "Numéro de version SemVer (ex: '1.2.0') ou 'active' / 'dernière'.",
          },
          project_id: {
            type: 'string',
            description: "ID du projet auquel appartient la session (optionnel si déduit du contexte).",
          },
          description: {
            type: 'string',
            description: "Nouveau résumé ou notes sur le travail réalisé durant la session.",
          },
          started_at: {
            type: 'string',
            description: "Nouvelle heure ou date de début (ex: '08:00', '2026-11-02T08:00:00').",
          },
          ended_at: {
            type: 'string',
            description: "Nouvelle heure ou date de fin (ex: '13:00', '2026-11-02T13:00:00').",
          },
          duree_minutes: {
            type: 'number',
            description: "Nouvelle durée en minutes (ex: 300 pour 5h).",
          },
          type: {
            type: 'string',
            enum: ['dev', 'design'],
            description: "Type de session : 'dev' ou 'design'.",
          },
          requetes_a_ajouter: {
            type: 'array',
            items: { type: 'string' },
            description: "Titres ou IDs des requêtes à relier et valider dans cette session (ex: ['Conception de l\\'ADS']).",
          },
          requetes_a_retirer: {
            type: 'array',
            items: { type: 'string' },
            description: "Titres ou IDs des requêtes à détacher de cette session.",
          },
          completer_toutes_requetes: {
            type: 'boolean',
            description: "Si true, relie toutes les requêtes en attente de la version à cette session.",
          },
        },
      },
      execute: async (params, refMap) => {
        // 1. Resolve project
        let projectId = params.project_id
        if (!projectId && typeof window !== 'undefined') {
          const match = window.location.pathname.match(/\/projects\/([0-9a-f-]{36})/i)
          if (match) projectId = match[1]
          else {
            const activeProj = localStorage.getItem('last_active_project_id')
            if (activeProj) projectId = activeProj
          }
        }
        if (!projectId) {
          const { data: firstProj } = await supabase.from('projects').select('id').limit(1).maybeSingle()
          projectId = firstProj?.id
        }

        // 2. Resolve version
        let targetVersionId: string | null = null
        let targetVersionSemver: string = ''
        if (params.semver && projectId) {
          const cleanSemver = params.semver.replace(/^v/i, '').trim()
          const { data: vList } = await supabase.from('versions').select('id, semver').eq('project_id', projectId)
          const matched = (vList || []).find((v: any) => v.semver === cleanSemver || v.semver === params.semver)
          if (matched) {
            targetVersionId = matched.id
            targetVersionSemver = matched.semver
          }
        }
        if (!targetVersionId && projectId) {
          const { data: vList } = await supabase.from('versions').select('id, semver, status').eq('project_id', projectId).order('created_at', { ascending: false })
          const activeV = (vList || []).find((v: any) => v.status !== 'completed' && v.status !== 'finished') || vList?.[0]
          if (activeV) {
            targetVersionId = activeV.id
            targetVersionSemver = activeV.semver
          }
        }

        // 3. Resolve session to modify
        let targetSession: any = null
        const rawSessionId = params.session_id
        if (rawSessionId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawSessionId)) {
          const { data: sData } = await supabase.from('sessions').select('*').eq('id', rawSessionId).maybeSingle()
          targetSession = sData
        } else if (rawSessionId && refMap?.has(rawSessionId)) {
          const mappedId = refMap.get(rawSessionId)
          const { data: sData } = await supabase.from('sessions').select('*').eq('id', mappedId).maybeSingle()
          targetSession = sData
        }

        if (!targetSession && targetVersionId) {
          const { data: sList } = await supabase
            .from('sessions')
            .select('*')
            .eq('version_id', targetVersionId)
            .order('ended_at', { ascending: false })
            .limit(1)
            .maybeSingle()
          targetSession = sList
        }

        if (!targetSession) {
          throw new Error("Impossible de trouver la session de travail à modifier. Veuillez spécifier l'identifiant de la session ou une version contenant des sessions existantes.")
        }

        // 4. Update session fields if specified
        const updates: Record<string, any> = {}
        if (params.description !== undefined) {
          updates.description = params.description?.trim() || null
        }
        if (params.type && ['dev', 'design'].includes(params.type)) {
          updates.type = params.type
        }

        const parseDateTime = (str: string, fallback: Date): Date => {
          if (!str) return fallback
          const timeMatch = str.trim().match(/^(\d{1,2})(?:[:h](\d{2}))?$/i)
          if (timeMatch) {
            const h = parseInt(timeMatch[1], 10)
            const m = parseInt(timeMatch[2] || '0', 10)
            const d = new Date(targetSession.started_at ? new Date(targetSession.started_at) : new Date())
            d.setHours(h, m, 0, 0)
            return d
          }
          const parsed = new Date(str)
          return isNaN(parsed.getTime()) ? fallback : parsed
        }

        if (params.started_at) {
          updates.started_at = parseDateTime(params.started_at, new Date(targetSession.started_at)).toISOString()
        }
        if (params.ended_at) {
          updates.ended_at = parseDateTime(params.ended_at, new Date(targetSession.ended_at)).toISOString()
        } else if (params.duree_minutes && updates.started_at) {
          const startMs = new Date(updates.started_at).getTime()
          updates.ended_at = new Date(startMs + Number(params.duree_minutes) * 60000).toISOString()
        }

        if (Object.keys(updates).length > 0) {
          const { error: updErr } = await supabase
            .from('sessions')
            .update(updates)
            .eq('id', targetSession.id)
          if (updErr) throw updErr
        }

        // 5. Link / Unlink Requests
        let addedCount = 0
        let removedCount = 0
        const sessionEndedAt = updates.ended_at || targetSession.ended_at || new Date().toISOString()

        if (Array.isArray(params.requetes_a_ajouter) && params.requetes_a_ajouter.length > 0) {
          const { data: vReqs } = await supabase.from('requests').select('id, title').eq('version_id', targetSession.version_id)
          for (const reqTarget of params.requetes_a_ajouter) {
            const cleanTarget = reqTarget.toLowerCase().trim()
            const matchReq = (vReqs || []).find((r: any) =>
              r.id === reqTarget ||
              r.title.toLowerCase().trim() === cleanTarget ||
              r.title.toLowerCase().includes(cleanTarget) ||
              cleanTarget.includes(r.title.toLowerCase())
            )
            if (matchReq) {
              await supabase.from('requests').update({
                completed_in_session_id: targetSession.id,
                completed_at: sessionEndedAt,
              }).eq('id', matchReq.id)
              addedCount++
            }
          }
        } else if (params.completer_toutes_requetes) {
          const { data: updatedReqs, error: rErr } = await supabase
            .from('requests')
            .update({
              completed_in_session_id: targetSession.id,
              completed_at: sessionEndedAt,
            })
            .eq('version_id', targetSession.version_id)
            .is('completed_in_session_id', null)
            .select('id')
          if (!rErr && updatedReqs) addedCount = updatedReqs.length
        }

        if (Array.isArray(params.requetes_a_retirer) && params.requetes_a_retirer.length > 0) {
          const { data: vReqs } = await supabase.from('requests').select('id, title').eq('version_id', targetSession.version_id).eq('completed_in_session_id', targetSession.id)
          for (const reqTarget of params.requetes_a_retirer) {
            const cleanTarget = reqTarget.toLowerCase().trim()
            const matchReq = (vReqs || []).find((r: any) =>
              r.id === reqTarget ||
              r.title.toLowerCase().trim() === cleanTarget ||
              r.title.toLowerCase().includes(cleanTarget)
            )
            if (matchReq) {
              await supabase.from('requests').update({
                completed_in_session_id: null,
                completed_at: null,
              }).eq('id', matchReq.id)
              removedCount++
            }
          }
        }

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('projects-updated'))
        }

        const summaryParts: string[] = []
        if (Object.keys(updates).length > 0) summaryParts.push('horaires/description mis à jour')
        if (addedCount > 0) summaryParts.push(`${addedCount} requête(s) rattachée(s)`)
        if (removedCount > 0) summaryParts.push(`${removedCount} requête(s) détachée(s)`)
        const detailStr = summaryParts.length > 0 ? ` (${summaryParts.join(', ')})` : ''

        return {
          realId: targetSession.id,
          targetType: 'session',
          targetId: targetSession.id,
          versionId: targetSession.version_id,
          description: `Session dev modifiée avec succès${detailStr}`,
          highlight: () => {
            if (typeof window !== 'undefined') {
              window.dispatchEvent(
                new CustomEvent('nemesia-radiation', {
                  detail: {
                    targetType: 'session',
                    targetId: targetSession.id,
                    versionId: targetSession.version_id,
                    projectId,
                  },
                })
              )
            }
            if (projectId) {
              router.push(`/projects/${projectId}?nemesiaHighlight=session:${targetSession.id}`)
            }
          },
        }
      },
    },
    {
      name: 'creer_annonce',
      description:
        "Publie une annonce ou un message d'information dans Project Tracker (bannière, modale ou toast) visible par les utilisateurs et testeurs.",
      parameters: {
        type: 'object',
        properties: {
          title: {
            type: 'string',
            description: "Titre clair de l'annonce (ex: 'Bêta 1.6.2 disponible pour les testeurs')",
          },
          content: {
            type: 'string',
            description: "Texte ou instructions détaillées de l'annonce",
          },
          type: {
            type: 'string',
            enum: ['info', 'feature', 'warning', 'maintenance', 'update'],
            description: "Type de message (défaut: 'info')",
          },
          style: {
            type: 'string',
            enum: ['modal', 'banner', 'toast'],
            description: "Format d'affichage (défaut: 'modal')",
          },
          semver: {
            type: 'string',
            description: "Version associée optionnelle (ex: '1.6.2')",
          },
          project_id: {
            type: 'string',
            description: "ID du projet concerné (optionnel)",
          },
        },
        required: ['title', 'content'],
      },
      execute: async (params) => {
        let versionId: string | null = null
        let projectId: string | null = params.project_id || null

        if (params.semver) {
          const sQuery = (params.semver || '').trim()
          const { data: vFound } = await supabase.from('versions').select('id, project_id').eq('semver', sQuery).limit(1).maybeSingle()
          if (vFound) {
            versionId = vFound.id
            if (!projectId) projectId = vFound.project_id
          }
        }

        const title = params.title.trim()
        const content = params.content.trim()
        const announcementType = params.type || 'info'
        const announcementStyle = params.style || 'modal'

        const { data: newAnn, error: annErr } = await supabase
          .from('announcements')
          .insert([
            {
              version_id: versionId,
              title_fr: title,
              title_en: title,
              content_fr: content,
              content_en: content,
              type: announcementType,
              style: announcementStyle,
              starts_at: new Date().toISOString(),
              ends_at: null,
              show_on_suite: true,
            },
          ])
          .select('id')
          .single()

        if (annErr) throw annErr

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('projects-updated'))
        }

        return {
          realId: newAnn.id,
          description: `Annonce "${title}" publiée avec succès`,
          highlight: () => {
            if (projectId) {
              router.push(`/projects/${projectId}`)
            } else {
              router.push('/')
            }
          },
        }
      },
    },
    {
      name: 'inspecter_champs_page',
      description:
        "Inspecte et retourne la liste des formulaires et champs modifiables actuellement présents sur l'écran ou la page active (titre, nom, interrupteurs, logiciels du Hub, etc.). À utiliser UNIQUEMENT si l'utilisateur demande explicitement d'inspecter ou lister les champs. NE JAMAIS appeler cet outil si l'utilisateur demande de modifier, renommer ou remplacer un champ : appeler directement 'modifier_champs_page'.",
      parameters: {
        type: 'object',
        properties: {},
      },
      execute: async () => {
        const summary = nemesiaFormRegistry.getFieldsSummary()
        const totalFields = summary.reduce((acc, f) => acc + f.fields.length, 0)
        const fieldsList = summary
          .map(
            (f) =>
              `• Formulaire "${f.formTitle}" :\n` +
              f.fields.map((fld) => `   - ${fld.label} (valeur actuelle : "${fld.currentValue ?? ''}")`).join('\n')
          )
          .join('\n\n')

        return {
          description:
            totalFields > 0
              ? `Champs modifiables sur cette page (${totalFields}) :\n\n${fieldsList}`
              : "Aucun champ modifiable n'est actuellement ouvert sur cette page.",
        }
      },
    },
    {
      name: 'modifier_champs_page',
      description:
        "Modifie, renomme ou remplace directement un ou plusieurs champs éditables de la page ou du formulaire actif (nom d'application dans le Hub, titre, switches, inputs texte, etc.). Déplie automatiquement les accordéons repliés et sauvegarde automatiquement. À appeler DIRECTEMENT dès que l'utilisateur demande de renommer, modifier ou remplacer un élément (ex: remplacer 'BDF' par 'BDH').",
      parameters: {
        type: 'object',
        properties: {
          champs: {
            type: 'object',
            description: "Dictionnaire clé/valeur des champs à modifier (ex: { 'BDF': 'BDH', 'titre': 'Nouveau titre' })",
          },
          cible: {
            type: 'string',
            description: "Nom, label ou valeur actuelle de l'élément à modifier (ex: 'BDF')",
          },
          nouvelle_valeur: {
            type: 'string',
            description: "Nouvelle valeur à appliquer si 'cible' est renseigné (ex: 'BDH')",
          },
          client: {
            type: 'string',
            description: "Nom ou identifiant du client ciblé si applicable (ex: 'Christophe Leglise')",
          },
          sauvegarder: {
            type: 'boolean',
            description: "Si true (par défaut), valide et enregistre le formulaire après modification. Si false, laisse les modifications sans sauvegarder.",
          },
        },
      },
      execute: async (params) => {
        const sauvegarder = params.sauvegarder !== false
        const res = await nemesiaFormRegistry.updateFields(params, sauvegarder)
        if (res.updatedCount === 0) {
          // Direct Database Fallback for Hub Applications & ADS Client Settings
          // If the page was still transitioning or user was on another page, resolve the target directly in Supabase
          const sanitizeValue = (val: any) =>
            typeof val === 'string' ? val.replace(/<[^>]*>/g, '').trim() : val

          let target = sanitizeValue(params.cible || params.target)
          let newVal = sanitizeValue(
            params.nouvelle_valeur !== undefined
              ? params.nouvelle_valeur
              : params.new_value !== undefined
              ? params.new_value
              : params.valeur
          )

          if (!target && params.champs && typeof params.champs === 'object') {
            const firstKey = Object.keys(params.champs)[0]
            if (firstKey) {
              target = sanitizeValue(firstKey)
              newVal = sanitizeValue(params.champs[firstKey])
            }
          }

          if (target && newVal !== undefined) {
            const cleanTarget = String(target).toLowerCase().trim()

            // 1. Fallback for Hub applications in suite_config
            const { data: clientsWithSuite } = await supabase
              .from('clients')
              .select('id, first_name, last_name, company, suite_config')
              .not('suite_config', 'is', null)

            if (clientsWithSuite && clientsWithSuite.length > 0) {
              for (const cl of clientsWithSuite) {
                const apps = Array.isArray(cl.suite_config?.suite_apps) ? cl.suite_config.suite_apps : []
                const matchedIndex = apps.findIndex(
                  (a: any) =>
                    a.name?.toLowerCase().trim() === cleanTarget ||
                    a.id?.toLowerCase().trim() === cleanTarget
                )

                if (matchedIndex !== -1) {
                  const oldName = apps[matchedIndex].name
                  apps[matchedIndex].name = String(newVal)
                  const updatedConfig = { ...cl.suite_config, suite_apps: apps }

                  const { error: dbErr } = await supabase
                    .from('clients')
                    .update({ suite_config: updatedConfig })
                    .eq('id', cl.id)

                  if (dbErr) {
                    console.error('[modifier_champs_page] Direct Supabase update error:', dbErr)
                    throw new Error(`Erreur lors de la mise à jour en base de données : ${dbErr.message}`)
                  }

                  // Dispatch event for any active client page to re-fetch
                  if (typeof window !== 'undefined') {
                    window.dispatchEvent(
                      new CustomEvent('nemesia:hub_app_updated', {
                        detail: { clientId: cl.id, oldName, newName: newVal },
                      })
                    )
                  }

                  const clientName = [cl.first_name, cl.last_name].filter(Boolean).join(' ') || cl.company || 'le client'
                  return {
                    description: `Application "${oldName}" renommée en "${newVal}" avec succès pour ${clientName} (Hub Logiciels mis à jour).`,
                    highlight: () => router.push(`/clients/${cl.id}`),
                  }
                }
              }
            }

            // 2. Fallback for AI Name (ai_name / nom d'affichage de l'IA)
            const isAiNameTarget =
              cleanTarget === 'ainame' ||
              cleanTarget.includes('affichage') ||
              cleanTarget.includes('nomdelia') ||
              cleanTarget.includes('nomdia') ||
              cleanTarget.includes('assistantia') ||
              cleanTarget.includes('nomde') ||
              cleanTarget.includes('nomia')

            if (isAiNameTarget) {
              const { data: allClients } = await supabase
                .from('clients')
                .select('id, first_name, last_name, company')

              let matchedClient = null
              const clientQuery = (params.client || '').toLowerCase().replace(/[-_\s]/g, '')
              if (clientQuery && allClients) {
                matchedClient = allClients.find((c) => {
                  const fullName = [c.first_name, c.last_name].filter(Boolean).join('').toLowerCase().replace(/[-_\s]/g, '')
                  return fullName.includes(clientQuery) || clientQuery.includes(fullName)
                })
              }
              if (!matchedClient && allClients) {
                matchedClient = allClients.find((c) => {
                  const fullName = [c.first_name, c.last_name].filter(Boolean).join('').toLowerCase().replace(/[-_\s]/g, '')
                  return cleanTarget.includes(fullName)
                })
              }

              if (matchedClient) {
                await supabase
                  .from('ads_client_credits')
                  .update({ ai_name: String(newVal), updated_at: new Date().toISOString() })
                  .eq('client_id', matchedClient.id)

                const { data: cRow } = await supabase.from('clients').select('ads_config').eq('id', matchedClient.id).single()
                const currentAds = (cRow?.ads_config || {}) as Record<string, any>
                await supabase
                  .from('clients')
                  .update({ ads_config: { ...currentAds, ai_name: String(newVal) } })
                  .eq('id', matchedClient.id)

                if (typeof window !== 'undefined') {
                  window.dispatchEvent(
                    new CustomEvent('nemesia:ads_client_updated', {
                      detail: { clientId: matchedClient.id, ai_name: newVal },
                    })
                  )
                }

                const clientName = [matchedClient.first_name, matchedClient.last_name].filter(Boolean).join(' ') || matchedClient.company || 'le client'
                return {
                  description: `Nom d'affichage de l'IA pour ${clientName} renommé en "${newVal}" avec succès.`,
                  highlight: () => router.push(`/ads?tab=clients&clientId=${matchedClient.id}`),
                }
              }
            }
          }

          const keys = Object.keys(params.champs || {})
          if (params.cible) keys.push(params.cible)
          throw new Error(
            `Aucun champ correspondant trouvé sur la page pour [${keys.join(', ')}]. Vérifiez que vous êtes sur la bonne page.`
          )
        }
        return {
          description: `Modification effectuée sur ${res.updatedCount} champ(s) : [${res.updatedFields.join(', ')}]${res.saved ? ' et enregistrée' : ''}.`,
          highlight: res.highlight,
        }
      },
    },
    {
      name: 'deplacer_projet_dossier',
      description:
        "Déplace un projet dans un dossier spécifique, ou le sort de ses dossiers pour le replacer à la racine (sans dossier). Supporte le ciblage du projet par nom (ex: 'EukleIA', 'AnalyTyt', 'Project Dashboard') ou par UUID, et le dossier cible par nom (ex: 'SaaS', 'Internes', 'Jeux') ou par UUID. Si dossier_cible est omis, null, ou 'aucun'/'racine'/'root', le projet est sorti de ses dossiers.",
      parameters: {
        type: 'object',
        properties: {
          projet: {
            type: 'string',
            description: "Nom ou UUID du projet à déplacer (ex: 'EukleIA', 'Hardware Inc', 'Project Dashboard')",
          },
          dossier_cible: {
            type: 'string',
            description: "Nom ou UUID du dossier cible (ex: 'SaaS', 'Jeux', 'Internes'). Pour sortir le projet de tous les dossiers et le remettre à la racine, passe 'aucun', 'racine', 'root' ou laisse vide.",
          },
        },
        required: ['projet'],
      },
      execute: async (params) => {
        const rawProjectQuery = (params.projet || '').trim()
        if (!rawProjectQuery) {
          throw new Error("Veuillez spécifier le nom ou l'identifiant du projet à déplacer.")
        }

        // 1. Fetch all projects
        const { data: allProjects, error: pErr } = await supabase
          .from('projects')
          .select('id, name, folder_id')
        if (pErr) throw pErr

        const isProjUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawProjectQuery)
        let matchedProject = isProjUuid ? allProjects?.find((p) => p.id === rawProjectQuery) : null

        if (!matchedProject && allProjects) {
          const cleanTarget = rawProjectQuery.toLowerCase().replace(/[-_\s]/g, '')
          matchedProject = allProjects.find((p) => {
            const pName = p.name.toLowerCase().replace(/[-_\s]/g, '')
            return pName.includes(cleanTarget) || cleanTarget.includes(pName)
          })
        }

        if (!matchedProject) {
          const available = (allProjects || []).map((p) => p.name).join(', ')
          throw new Error(
            `Impossible de trouver le projet "${rawProjectQuery}". Projets disponibles : [${available}].`
          )
        }

        // 2. Resolve destination folder
        const rawFolderQuery = (params.dossier_cible || '').trim()
        const isRootDestination =
          !rawFolderQuery ||
          ['aucun', 'racine', 'root', 'none', 'null', 'sans', 'sortir'].includes(rawFolderQuery.toLowerCase())

        let targetFolderId: string | null = null
        let targetFolderName = 'la racine (hors dossier)'

        if (!isRootDestination) {
          const { data: allFolders, error: fErr } = await supabase
            .from('project_folders')
            .select('id, name')
          if (fErr) throw fErr

          const isFolderUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawFolderQuery)
          let matchedFolder = isFolderUuid ? allFolders?.find((f) => f.id === rawFolderQuery) : null

          if (!matchedFolder && allFolders) {
            const cleanFolderTarget = rawFolderQuery.toLowerCase().replace(/[-_\s]/g, '')
            matchedFolder = allFolders.find((f) => {
              const fName = f.name.toLowerCase().replace(/[-_\s]/g, '')
              return fName.includes(cleanFolderTarget) || cleanFolderTarget.includes(fName)
            })
          }

          if (!matchedFolder) {
            const availableF = (allFolders || []).map((f) => f.name).join(', ')
            throw new Error(
              `Impossible de trouver le dossier "${rawFolderQuery}". Dossiers existants : [${availableF}].`
            )
          }

          targetFolderId = matchedFolder.id
          targetFolderName = `le dossier "${matchedFolder.name}"`
        }

        // 3. Update database
        const { error: updErr } = await supabase
          .from('projects')
          .update({ folder_id: targetFolderId })
          .eq('id', matchedProject.id)
        if (updErr) throw updErr

        // 4. Dispatch events for UI reactivity
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('projects-updated'))
          window.dispatchEvent(
            new CustomEvent('nemesia-radiation', {
              detail: {
                targetType: 'project',
                targetId: matchedProject.id,
                title: matchedProject.name,
                action: {
                  toolName: 'deplacer_projet_dossier',
                  parameters: params,
                },
              },
            })
          )
        }

        return {
          description: isRootDestination
            ? `Le projet "${matchedProject.name}" a été sorti de son dossier et replacé à la racine.`
            : `Le projet "${matchedProject.name}" a été déplacé dans ${targetFolderName} avec succès.`,
          targetType: 'project',
          targetId: matchedProject.id,
          title: matchedProject.name,
          highlight: () => router.push(`/projects/${matchedProject.id}`),
        }
      },
    },
    {
      name: 'creer_dossier',
      description:
        "Crée un nouveau dossier de regroupement de projets dans la barre latérale de Project Tracker.",
      parameters: {
        type: 'object',
        properties: {
          nom: {
            type: 'string',
            description: "Nom du nouveau dossier (ex: 'SaaS', 'Internes', 'Jeux', 'Clients 2026')",
          },
          position: {
            type: 'number',
            description: "Ordre de positionnement dans la liste (optionnel)",
          },
        },
        required: ['nom'],
      },
      execute: async (params) => {
        const folderName = (params.nom || '').trim()
        if (!folderName) {
          throw new Error('Le nom du dossier ne peut pas être vide.')
        }

        const { data: newFolder, error: insErr } = await supabase
          .from('project_folders')
          .insert({
            name: folderName,
            position: params.position ?? 0,
          })
          .select('id, name')
          .single()

        if (insErr) throw insErr

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('folders-updated'))
          window.dispatchEvent(
            new CustomEvent('nemesia-radiation', {
              detail: {
                targetType: 'folder',
                targetId: newFolder.id,
                title: newFolder.name,
                action: {
                  toolName: 'creer_dossier',
                  parameters: params,
                },
              },
            })
          )
        }

        return {
          description: `Dossier "${newFolder.name}" créé avec succès.`,
          targetType: 'folder',
          targetId: newFolder.id,
          title: newFolder.name,
        }
      },
    },
    {
      name: 'renommer_dossier',
      description:
        "Modifie l'intitulé d'un dossier de projets existant dans Project Tracker.",
      parameters: {
        type: 'object',
        properties: {
          dossier: {
            type: 'string',
            description: "Nom actuel ou UUID du dossier à renommer",
          },
          nouveau_nom: {
            type: 'string',
            description: "Nouvel intitulé du dossier",
          },
        },
        required: ['dossier', 'nouveau_nom'],
      },
      execute: async (params) => {
        const rawTarget = (params.dossier || '').trim()
        const newName = (params.nouveau_nom || '').trim()
        if (!newName) throw new Error('Le nouveau nom du dossier est requis.')

        const { data: allFolders, error: fErr } = await supabase
          .from('project_folders')
          .select('id, name')
        if (fErr) throw fErr

        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawTarget)
        let matched = isUuid ? allFolders?.find((f) => f.id === rawTarget) : null

        if (!matched && allFolders) {
          const cleanTarget = rawTarget.toLowerCase().replace(/[-_\s]/g, '')
          matched = allFolders.find((f) => {
            const fName = f.name.toLowerCase().replace(/[-_\s]/g, '')
            return fName.includes(cleanTarget) || cleanTarget.includes(fName)
          })
        }

        if (!matched) {
          const available = (allFolders || []).map((f) => f.name).join(', ')
          throw new Error(`Dossier "${rawTarget}" introuvable. Dossiers existants : [${available}].`)
        }

        const { error: updErr } = await supabase
          .from('project_folders')
          .update({ name: newName, updated_at: new Date().toISOString() })
          .eq('id', matched.id)
        if (updErr) throw updErr

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('folders-updated'))
          window.dispatchEvent(
            new CustomEvent('nemesia-radiation', {
              detail: {
                targetType: 'folder',
                targetId: matched.id,
                title: newName,
                action: {
                  toolName: 'renommer_dossier',
                  parameters: params,
                },
              },
            })
          )
        }

        return {
          description: `Dossier "${matched.name}" renommé en "${newName}" avec succès.`,
          targetType: 'folder',
          targetId: matched.id,
          title: newName,
        }
      },
    },
    {
      name: 'supprimer_dossier',
      description:
        "Supprime un dossier de projets dans Project Tracker. Par défaut (conserver_projets: true), les projets contenus sont conservés et replacés à la racine. Si conserver_projets: false, supprime aussi définitivement tous les projets contenus dans ce dossier.",
      parameters: {
        type: 'object',
        properties: {
          dossier: {
            type: 'string',
            description: "Nom actuel ou UUID du dossier à supprimer",
          },
          conserver_projets: {
            type: 'boolean',
            description: "Si true (par défaut), conserve les projets à la racine. Si false, supprime définitivement le dossier ET tous ses projets.",
          },
        },
        required: ['dossier'],
      },
      execute: async (params) => {
        const rawTarget = (params.dossier || '').trim()
        const keepProjects = params.conserver_projets !== false

        const { data: allFolders, error: fErr } = await supabase
          .from('project_folders')
          .select('id, name')
        if (fErr) throw fErr

        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawTarget)
        let matched = isUuid ? allFolders?.find((f) => f.id === rawTarget) : null

        if (!matched && allFolders) {
          const cleanTarget = rawTarget.toLowerCase().replace(/[-_\s]/g, '')
          matched =
            allFolders.find((f) => f.name.toLowerCase().replace(/[-_\s]/g, '') === cleanTarget) ||
            allFolders.find((f) => {
              const fName = f.name.toLowerCase().replace(/[-_\s]/g, '')
              return fName.includes(cleanTarget) || cleanTarget.includes(fName)
            })
        }

        if (!matched) {
          const available = (allFolders || []).map((f) => f.name).join(', ')
          throw new Error(`Dossier "${rawTarget}" introuvable. Dossiers existants : [${available}].`)
        }

        let deletedProjectsCount = 0
        if (keepProjects) {
          const { error: updErr } = await supabase
            .from('projects')
            .update({ folder_id: null })
            .eq('folder_id', matched.id)
          if (updErr) throw updErr
        } else {
          const { data: folderProjects } = await supabase
            .from('projects')
            .select('id')
            .eq('folder_id', matched.id)
          const projIds = (folderProjects || []).map((p) => p.id)
          if (projIds.length > 0) {
            const { data: vers } = await supabase.from('versions').select('id').in('project_id', projIds)
            const verIds = (vers || []).map((v) => v.id)
            if (verIds.length > 0) {
              await supabase.from('announcements').delete().in('version_id', verIds)
              await supabase.from('requests').delete().in('version_id', verIds)
              await supabase.from('sessions').delete().in('version_id', verIds)
              await supabase.from('versions').delete().in('id', verIds)
            }
            const { error: delProjErr } = await supabase.from('projects').delete().in('id', projIds)
            if (delProjErr) throw delProjErr
            deletedProjectsCount = projIds.length
          }
        }

        const { data: deletedFolders, error: delErr } = await supabase
          .from('project_folders')
          .delete()
          .eq('id', matched.id)
          .select('id')
        if (delErr) throw delErr
        if (!deletedFolders || deletedFolders.length === 0) {
          throw new Error(`Impossible de supprimer le dossier "${matched.name}" (permissions ou ligne introuvable).`)
        }

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('folders-updated'))
          window.dispatchEvent(new CustomEvent('projects-updated'))
        }

        return {
          description: keepProjects
            ? `Dossier "${matched.name}" supprimé avec succès (les projets ont été conservés à la racine).`
            : `Dossier "${matched.name}" et ${deletedProjectsCount} projet(s) contenu(s) supprimés définitivement.`,
        }
      },
    },
    {
      name: 'creer_projet',
      description:
        "Crée un nouveau projet dans Project Tracker avec un nom, une description optionnelle, un lien de dev et un dossier d'affectation.",
      parameters: {
        type: 'object',
        properties: {
          nom: {
            type: 'string',
            description: "Nom du projet (ex: 'SaaS Builder', 'Mobile CRM')",
          },
          description: {
            type: 'string',
            description: "Description concise du projet",
          },
          dev_link: {
            type: 'string',
            description: "Lien de développement local ou serveur (ex: 'http://localhost:3000')",
          },
          dossier: {
            type: 'string',
            description: "Nom ou UUID du dossier d'affectation optionnel (ex: 'SaaS', 'Internes')",
          },
        },
        required: ['nom'],
      },
      execute: async (params) => {
        const projName = (params.nom || '').trim()
        if (!projName) throw new Error('Le nom du projet est obligatoire.')

        let folderId: string | null = null
        if (params.dossier) {
          const rawFolder = params.dossier.trim()
          const { data: allFolders } = await supabase.from('project_folders').select('id, name')
          const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawFolder)
          const matchedF = isUuid ? allFolders?.find((f) => f.id === rawFolder) : allFolders?.find((f) => f.name.toLowerCase().includes(rawFolder.toLowerCase()))
          if (matchedF) folderId = matchedF.id
        }

        const { data: newProj, error: insErr } = await supabase
          .from('projects')
          .insert({
            name: projName,
            description: params.description?.trim() || null,
            dev_link: params.dev_link?.trim() || null,
            folder_id: folderId,
          })
          .select('id, name')
          .single()

        if (insErr) throw insErr

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('projects-updated'))
          window.dispatchEvent(
            new CustomEvent('nemesia-radiation', {
              detail: {
                targetType: 'project',
                targetId: newProj.id,
                title: newProj.name,
                action: {
                  toolName: 'creer_projet',
                  parameters: params,
                },
              },
            })
          )
        }

        return {
          description: `Projet "${newProj.name}" créé avec succès.`,
          targetType: 'project',
          targetId: newProj.id,
          title: newProj.name,
          highlight: () => router.push(`/projects/${newProj.id}`),
        }
      },
    },
    {
      name: 'modifier_projet',
      description:
        "Modifie les informations d'un projet existant dans Project Tracker (nom, description, lien de dev, URL de test).",
      parameters: {
        type: 'object',
        properties: {
          projet: {
            type: 'string',
            description: "Nom ou UUID du projet à modifier (optionnel si déduit du projet actif)",
          },
          nom: {
            type: 'string',
            description: "Nouveau nom pour le projet",
          },
          description: {
            type: 'string',
            description: "Nouvelle description",
          },
          dev_link: {
            type: 'string',
            description: "Nouveau lien de développement local ou preview",
          },
          testing_url: {
            type: 'string',
            description: "URL d'accès au portail de test",
          },
        },
      },
      execute: async (params) => {
        let projectId = params.projet
        if (!projectId && typeof window !== 'undefined') {
          const match = window.location.pathname.match(/\/projects\/([0-9a-f-]{36})/i)
          if (match) projectId = match[1]
        }

        const { data: allProjects } = await supabase.from('projects').select('id, name')
        const isUuid = projectId ? /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(projectId) : false
        let matched = isUuid ? allProjects?.find((p) => p.id === projectId) : null

        if (!matched && projectId && allProjects) {
          const clean = projectId.toLowerCase().replace(/[-_\s]/g, '')
          matched = allProjects.find((p) => p.name.toLowerCase().replace(/[-_\s]/g, '').includes(clean))
        }

        if (!matched) {
          throw new Error("Veuillez spécifier un projet valide à modifier.")
        }

        const updates: Record<string, any> = {}
        if (params.nom) updates.name = params.nom.trim()
        if (params.description !== undefined) updates.description = params.description.trim() || null
        if (params.dev_link !== undefined) updates.dev_link = params.dev_link.trim() || null
        if (params.testing_url !== undefined) updates.testing_url = params.testing_url.trim() || null

        if (Object.keys(updates).length === 0) {
          return { description: `Aucune modification spécifiée pour le projet "${matched.name}".` }
        }

        const { error: updErr } = await supabase.from('projects').update(updates).eq('id', matched.id)
        if (updErr) throw updErr

        const finalName = updates.name || matched.name

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('projects-updated'))
          window.dispatchEvent(
            new CustomEvent('nemesia-radiation', {
              detail: {
                targetType: 'project',
                targetId: matched.id,
                title: finalName,
                action: {
                  toolName: 'modifier_projet',
                  parameters: params,
                },
              },
            })
          )
        }

        return {
          description: `Projet "${finalName}" mis à jour avec succès.`,
          targetType: 'project',
          targetId: matched.id,
          title: finalName,
          highlight: () => router.push(`/projects/${matched.id}`),
        }
      },
    },
    {
      name: 'demarrer_chronometre',
      description:
        "Démarre un chronomètre de session de travail (design ou dev) pour une version d'un projet dans Project Tracker.",
      parameters: {
        type: 'object',
        properties: {
          projet: {
            type: 'string',
            description: "Nom ou UUID du projet (optionnel si déduit du projet actif)",
          },
          semver: {
            type: 'string',
            description: "Numéro SemVer de la version (ex: '0.9.4') ou 'active'/'dernière' (optionnel)",
          },
          type: {
            type: 'string',
            enum: ['dev', 'design'],
            description: "Type de session : 'dev' (défaut) ou 'design'",
          },
        },
      },
      execute: async (params) => {
        let projectId = params.projet
        if (!projectId && typeof window !== 'undefined') {
          const match = window.location.pathname.match(/\/projects\/([0-9a-f-]{36})/i)
          if (match) projectId = match[1]
          else {
            const activeProj = localStorage.getItem('last_active_project_id')
            if (activeProj) projectId = activeProj
          }
        }

        const { data: allProjects } = await supabase.from('projects').select('id, name')
        const isUuid = projectId ? /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(projectId) : false
        let matchedProj = isUuid ? allProjects?.find((p) => p.id === projectId) : null

        if (!matchedProj && projectId && allProjects) {
          const clean = projectId.toLowerCase().replace(/[-_\s]/g, '')
          matchedProj = allProjects.find((p) => p.name.toLowerCase().replace(/[-_\s]/g, '').includes(clean))
        }

        if (!matchedProj) {
          if (allProjects && allProjects.length > 0) {
            matchedProj = allProjects[0]
          } else {
            throw new Error("Aucun projet trouvé pour démarrer le chronomètre.")
          }
        }

        // Fetch versions for this project
        const { data: versions } = await supabase
          .from('versions')
          .select('id, semver, status')
          .eq('project_id', matchedProj.id)
          .order('created_at', { ascending: false })

        if (!versions || versions.length === 0) {
          throw new Error(`Le projet "${matchedProj.name}" ne contient aucune version. Créez d'abord une version avec creer_version.`)
        }

        let targetVer = null
        if (params.semver) {
          const cleanSem = params.semver.toLowerCase().trim()
          if (cleanSem === 'active' || cleanSem === 'derniere' || cleanSem === 'dernière') {
            targetVer = versions.find((v) => v.status !== 'completed' && v.status !== 'finished') || versions[0]
          } else {
            targetVer = versions.find((v) => v.semver.toLowerCase() === cleanSem || v.semver.toLowerCase().includes(cleanSem))
          }
        }

        if (!targetVer) {
          targetVer = versions.find((v) => v.status !== 'completed' && v.status !== 'finished') || versions[0]
        }

        const sessionType = params.type === 'design' ? 'design' : 'dev'
        const timerData = {
          startedAt: new Date().toISOString(),
          versionId: targetVer.id,
          requestIds: [],
          type: sessionType,
        }

        if (typeof window !== 'undefined') {
          localStorage.setItem(`project_tracker_timer_${matchedProj.id}`, JSON.stringify(timerData))
          window.dispatchEvent(new CustomEvent('project-timer-changed', { detail: { projectId: matchedProj.id, timer: timerData } }))
          window.dispatchEvent(
            new CustomEvent('nemesia-radiation', {
              detail: {
                targetType: 'timer',
                targetId: targetVer.id,
                versionId: targetVer.id,
                projectId: matchedProj.id,
                title: `Chrono v${targetVer.semver} (${sessionType})`,
                action: { toolName: 'demarrer_chronometre', parameters: params },
              },
            })
          )
        }

        return {
          description: `Chronomètre démarré pour la version v${targetVer.semver} (${sessionType}) sur le projet "${matchedProj.name}".`,
          targetType: 'timer',
          targetId: targetVer.id,
          title: `Chrono v${targetVer.semver}`,
          highlight: () => router.push(`/projects/${matchedProj.id}`),
        }
      },
    },
    {
      name: 'arreter_chronometre',
      description:
        "Arrête le chronomètre actif sur un projet. Consigne et enregistre le temps écoulé en nouvelle session de travail (par défaut) ou annule le chronomètre.",
      parameters: {
        type: 'object',
        properties: {
          projet: {
            type: 'string',
            description: "Nom ou UUID du projet (optionnel si déduit du projet actif)",
          },
          conserver_session: {
            type: 'boolean',
            description: "Si true (défaut), enregistre le temps dans l'historique des sessions. Si false, annule sans sauvegarder.",
          },
          description: {
            type: 'string',
            description: "Résumé des travaux effectués durant cette session chronométrée",
          },
          completer_requetes: {
            type: 'boolean',
            description: "Si true, marque les requêtes en attente de cette version comme complétées dans cette session.",
          },
        },
      },
      execute: async (params) => {
        let projectId = params.projet
        if (!projectId && typeof window !== 'undefined') {
          const match = window.location.pathname.match(/\/projects\/([0-9a-f-]{36})/i)
          if (match) projectId = match[1]
          else {
            const activeProj = localStorage.getItem('last_active_project_id')
            if (activeProj) projectId = activeProj
          }
        }

        // Find active timer in localStorage
        let foundTimerKey: string | null = null
        let storedTimerStr: string | null = null

        if (typeof window !== 'undefined') {
          if (projectId) {
            foundTimerKey = `project_tracker_timer_${projectId}`
            storedTimerStr = localStorage.getItem(foundTimerKey)
          }

          if (!storedTimerStr) {
            for (let i = 0; i < localStorage.length; i++) {
              const k = localStorage.key(i)
              if (k && k.startsWith('project_tracker_timer_')) {
                foundTimerKey = k
                storedTimerStr = localStorage.getItem(k)
                if (!projectId) {
                  projectId = k.replace('project_tracker_timer_', '')
                }
                break
              }
            }
          }
        }

        if (!storedTimerStr || !foundTimerKey) {
          throw new Error("Aucun chronomètre actif n'a été trouvé à arrêter.")
        }

        let timerData: any = null
        try {
          timerData = JSON.parse(storedTimerStr)
        } catch (e) {
          throw new Error("Données de chronomètre corrompues.")
        }

        const shouldSave = params.conserver_session !== false
        let sessionCreatedId: string | null = null
        const nowIso = new Date().toISOString()

        if (shouldSave) {
          const sessionDesc = params.description?.trim() || `Session de travail chronométrée (${timerData.type === 'design' ? 'Design' : 'Dev'})`
          const { data: newSession, error: sErr } = await supabase
            .from('sessions')
            .insert({
              version_id: timerData.versionId,
              started_at: timerData.startedAt,
              ended_at: nowIso,
              description: sessionDesc,
              type: timerData.type || 'dev',
            })
            .select('id')
            .single()

          if (sErr) throw sErr
          sessionCreatedId = newSession.id

          // Link associated requests
          if (timerData.requestIds && timerData.requestIds.length > 0) {
            await supabase
              .from('requests')
              .update({ completed_in_session_id: sessionCreatedId })
              .in('id', timerData.requestIds)
          } else if (params.completer_requetes) {
            await supabase
              .from('requests')
              .update({ completed_in_session_id: sessionCreatedId })
              .eq('version_id', timerData.versionId)
              .is('completed_in_session_id', null)
          }
        }

        if (typeof window !== 'undefined') {
          localStorage.removeItem(foundTimerKey)
          const targetProjId = projectId || foundTimerKey.replace('project_tracker_timer_', '')
          window.dispatchEvent(new CustomEvent('project-timer-changed', { detail: { projectId: targetProjId, timer: null } }))
          window.dispatchEvent(new CustomEvent('projects-updated'))
          if (sessionCreatedId) {
            window.dispatchEvent(
              new CustomEvent('nemesia-radiation', {
                detail: {
                  targetType: 'session',
                  targetId: sessionCreatedId,
                  versionId: timerData.versionId,
                  projectId: targetProjId,
                  title: 'Session chronométrée enregistrée',
                  action: { toolName: 'arreter_chronometre', parameters: params },
                },
              })
            )
          }
        }

        const durationMinutes = Math.round(
          (new Date(nowIso).getTime() - new Date(timerData.startedAt).getTime()) / (1000 * 60)
        )

        return {
          description: shouldSave
            ? `Chronomètre arrêté et consigné avec succès (${durationMinutes} min enregistrées).`
            : "Chronomètre annulé sans enregistrement de session.",
          targetType: sessionCreatedId ? 'session' : undefined,
          targetId: sessionCreatedId || undefined,
          highlight: () => {
            const pId = projectId || (foundTimerKey ? foundTimerKey.replace('project_tracker_timer_', '') : '')
            if (pId) router.push(`/projects/${pId}`)
          },
        }
      },
    },
    {
      name: 'supprimer_session',
      description:
        "Supprime définitivement une session de travail enregistrée dans Project Tracker. Détache automatiquement les requêtes qui étaient liées à cette session.",
      parameters: {
        type: 'object',
        properties: {
          session_id: {
            type: 'string',
            description: "UUID de la session à supprimer (optionnel si déduit de la dernière session de la version)",
          },
          semver: {
            type: 'string',
            description: "Version associée (ex: '0.9.4') pour cibler la dernière session enregistrée",
          },
          projet: {
            type: 'string',
            description: "Nom ou UUID du projet (optionnel si déduit du contexte)",
          },
        },
      },
      execute: async (params) => {
        let targetSessionId = params.session_id

        if (!targetSessionId) {
          let projectId = params.projet
          if (!projectId && typeof window !== 'undefined') {
            const match = window.location.pathname.match(/\/projects\/([0-9a-f-]{36})/i)
            if (match) projectId = match[1]
          }

          let query = supabase.from('sessions').select('id, version_id, versions!inner(project_id, semver)').order('ended_at', { ascending: false })
          if (projectId) {
            query = query.eq('versions.project_id', projectId)
          }
          if (params.semver) {
            query = query.ilike('versions.semver', `%${params.semver.trim()}%`)
          }

          const { data: latestSessions } = await query.limit(1)
          if (!latestSessions || latestSessions.length === 0) {
            throw new Error("Impossible de trouver une session à supprimer.")
          }
          targetSessionId = latestSessions[0].id
        }

        // 1. Unlink requests linked to this session
        await supabase
          .from('requests')
          .update({ completed_in_session_id: null })
          .eq('completed_in_session_id', targetSessionId)

        // 2. Delete the session
        const { error: delErr } = await supabase.from('sessions').delete().eq('id', targetSessionId)
        if (delErr) throw delErr

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('projects-updated'))
        }

        return {
          description: `Session de travail supprimée avec succès (requêtes détachées).`,
        }
      },
    },
    {
      name: 'modifier_version',
      description:
        "Modifie les métadonnées d'une version logicielle existante (titre descriptif, numéro SemVer, date de début, date cible, url de testing, revenus One-Shot et MRR).",
      parameters: {
        type: 'object',
        properties: {
          semver: {
            type: 'string',
            description: "Numéro SemVer de la version à modifier (ex: '0.9.4'), ou 'active'/'dernière'",
          },
          nouveau_semver: {
            type: 'string',
            description: "Nouveau numéro SemVer si renommage de version",
          },
          title: {
            type: 'string',
            description: "Nouveau titre ou nom descriptif de la version",
          },
          status: {
            type: 'string',
            enum: ['design', 'development', 'testing', 'beta', 'finished', 'completed'],
            description: "Nouveau statut de la version",
          },
          testing_url: {
            type: 'string',
            description: "URL d'accès au portail de test pour les testeurs",
          },
          started_at: {
            type: 'string',
            description: "Date de début (ex: '2026-11-01')",
          },
          target_date: {
            type: 'string',
            description: "Date cible / échéance prévisionnelle",
          },
          deadline_set_at: {
            type: 'string',
            description: "Date de fixation du délai",
          },
          one_shot_revenue: {
            type: 'number',
            description: "Revenu One-Shot (€)",
          },
          mrr_revenue: {
            type: 'number',
            description: "Revenu récurrent MRR (€/mois)",
          },
          projet: {
            type: 'string',
            description: "Nom ou UUID du projet (optionnel)",
          },
        },
        required: ['semver'],
      },
      execute: async (params) => {
        let projectId = params.projet
        if (!projectId && typeof window !== 'undefined') {
          const match = window.location.pathname.match(/\/projects\/([0-9a-f-]{36})/i)
          if (match) projectId = match[1]
        }

        let query = supabase.from('versions').select('id, semver, title, project_id')
        if (projectId) query = query.eq('project_id', projectId)

        const { data: allVers } = await query
        if (!allVers || allVers.length === 0) {
          throw new Error("Aucune version trouvée.")
        }

        const cleanTarget = params.semver.toLowerCase().trim()
        let matchedVer = allVers.find((v) => v.semver.toLowerCase() === cleanTarget || cleanTarget.includes(v.semver.toLowerCase()))

        if (!matchedVer && (cleanTarget === 'active' || cleanTarget === 'derniere' || cleanTarget === 'dernière')) {
          matchedVer = allVers[0]
        }

        if (!matchedVer) {
          throw new Error(`Version "${params.semver}" introuvable. Versions disponibles : [${allVers.map((v) => v.semver).join(', ')}].`)
        }

        const updates: Record<string, any> = {}
        if (params.nouveau_semver) updates.semver = params.nouveau_semver.trim()
        if (params.title !== undefined) updates.title = params.title.trim() || null
        if (params.status) updates.status = params.status
        if (params.testing_url !== undefined) updates.testing_url = params.testing_url.trim() || null
        if (params.started_at) updates.started_at = new Date(params.started_at).toISOString()
        if (params.target_date !== undefined) updates.target_date = params.target_date ? new Date(params.target_date).toISOString() : null
        if (params.deadline_set_at !== undefined) updates.deadline_set_at = params.deadline_set_at ? new Date(params.deadline_set_at).toISOString() : null
        if (params.one_shot_revenue !== undefined) updates.one_shot_revenue = Number(params.one_shot_revenue)
        if (params.mrr_revenue !== undefined) updates.mrr_revenue = Number(params.mrr_revenue)

        if (Object.keys(updates).length === 0) {
          return { description: `Aucune modification spécifiée pour la version v${matchedVer.semver}.` }
        }

        const { error: updErr } = await supabase.from('versions').update(updates).eq('id', matchedVer.id)
        if (updErr) throw updErr

        const finalSemver = updates.semver || matchedVer.semver

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('projects-updated'))
          window.dispatchEvent(
            new CustomEvent('nemesia-radiation', {
              detail: {
                targetType: 'version',
                targetId: matchedVer.id,
                versionId: matchedVer.id,
                projectId: matchedVer.project_id,
                title: `v${finalSemver}`,
                action: { toolName: 'modifier_version', parameters: params },
              },
            })
          )
        }

        return {
          description: `Version v${finalSemver} mise à jour avec succès.`,
          targetType: 'version',
          targetId: matchedVer.id,
          title: `v${finalSemver}`,
          highlight: () => router.push(`/projects/${matchedVer.project_id}?nemesiaHighlight=version:${matchedVer.id}`),
        }
      },
    },
    {
      name: 'supprimer_version',
      description:
        "Supprime une version logicielle d'un projet dans Project Tracker. Permet de réaffecter ses requêtes et sessions vers une autre version pour éviter toute perte de données.",
      parameters: {
        type: 'object',
        properties: {
          semver: {
            type: 'string',
            description: "Numéro SemVer de la version à supprimer (ex: '0.9.4')",
          },
          version_cible_reaffectation: {
            type: 'string',
            description: "SemVer ou UUID d'une autre version vers laquelle transférer les requêtes et sessions",
          },
          projet: {
            type: 'string',
            description: "Nom ou UUID du projet (optionnel)",
          },
        },
        required: ['semver'],
      },
      execute: async (params) => {
        let projectId = params.projet
        if (!projectId && typeof window !== 'undefined') {
          const match = window.location.pathname.match(/\/projects\/([0-9a-f-]{36})/i)
          if (match) projectId = match[1]
        }

        let query = supabase.from('versions').select('id, semver, project_id')
        if (projectId) query = query.eq('project_id', projectId)

        const { data: allVers } = await query
        if (!allVers || allVers.length === 0) {
          throw new Error("Aucune version trouvée.")
        }

        const cleanTarget = params.semver.toLowerCase().trim()
        const matchedVer = allVers.find((v) => v.semver.toLowerCase() === cleanTarget || cleanTarget.includes(v.semver.toLowerCase()))

        if (!matchedVer) {
          throw new Error(`Version "${params.semver}" introuvable.`)
        }

        // Target version for reassignment
        let targetReassignId: string | null = null
        if (params.version_cible_reaffectation) {
          const cleanDest = params.version_cible_reaffectation.toLowerCase().trim()
          const destVer = allVers.find((v) => v.id !== matchedVer.id && (v.semver.toLowerCase() === cleanDest || v.id === cleanDest))
          if (destVer) targetReassignId = destVer.id
        }

        if (targetReassignId) {
          await supabase.from('requests').update({ version_id: targetReassignId }).eq('version_id', matchedVer.id)
          await supabase.from('sessions').update({ version_id: targetReassignId }).eq('version_id', matchedVer.id)
          await supabase.from('announcements').update({ version_id: targetReassignId }).eq('version_id', matchedVer.id)
        }

        const { error: delErr } = await supabase.from('versions').delete().eq('id', matchedVer.id)
        if (delErr) throw delErr

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('projects-updated'))
        }

        return {
          description: `Version v${matchedVer.semver} supprimée avec succès${targetReassignId ? ' (éléments transférés vers la version cible)' : ''}.`,
        }
      },
    },
    {
      name: 'modifier_requete',
      description:
        "Modifie les informations d'un ticket / requête existant dans Project Tracker (titre, description, type, score de clarté).",
      parameters: {
        type: 'object',
        properties: {
          requete: {
            type: 'string',
            description: "Titre exact ou partiel, ou UUID de la requête à modifier",
          },
          nouveau_titre: {
            type: 'string',
            description: "Nouveau titre de la requête",
          },
          description: {
            type: 'string',
            description: "Nouvelle description détaillée",
          },
          type: {
            type: 'string',
            enum: [
              'minor_bug', 'major_bug', 'minor_visual_bug', 'major_visual_bug',
              'minor_saving_bug', 'major_saving_bug', 'minor_responsive_bug', 'major_responsive_bug',
              'minor_improvement', 'major_improvement', 'minor_feature', 'major_feature'
            ],
            description: "Nouveau type d'anomalie ou fonctionnalité",
          },
          clarity_score: {
            type: 'number',
            description: "Nouveau score de clarté (de 1 à 10)",
          },
          semver: {
            type: 'string',
            description: "Version associée pour filtrer si titre ambigu",
          },
          projet: {
            type: 'string',
            description: "Projet ciblé",
          },
        },
        required: ['requete'],
      },
      execute: async (params) => {
        let projectId = params.projet
        if (!projectId && typeof window !== 'undefined') {
          const match = window.location.pathname.match(/\/projects\/([0-9a-f-]{36})/i)
          if (match) projectId = match[1]
        }

        let query = supabase.from('requests').select('id, title, version_id, versions!inner(project_id, semver)')
        if (projectId) query = query.eq('versions.project_id', projectId)

        const { data: allReqs } = await query
        if (!allReqs || allReqs.length === 0) {
          throw new Error("Aucune requête trouvée.")
        }

        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.requete.trim())
        let matchedReq = isUuid ? allReqs.find((r) => r.id === params.requete.trim()) : null

        if (!matchedReq) {
          const cleanTarget = params.requete.toLowerCase().replace(/[-_\s]/g, '')
          matchedReq = allReqs.find((r) => {
            const cleanTitle = r.title.toLowerCase().replace(/[-_\s]/g, '')
            return cleanTitle === cleanTarget || cleanTitle.includes(cleanTarget) || cleanTarget.includes(cleanTitle)
          })
        }

        if (!matchedReq) {
          throw new Error(`Requête "${params.requete}" introuvable.`)
        }

        const updates: Record<string, any> = {}
        if (params.nouveau_titre) updates.title = params.nouveau_titre.trim()
        if (params.description !== undefined) updates.description = params.description.trim() || null
        if (params.type) updates.type = params.type
        if (params.clarity_score !== undefined) updates.clarity_score = Number(params.clarity_score)

        if (Object.keys(updates).length === 0) {
          return { description: `Aucune modification spécifiée pour la requête "${matchedReq.title}".` }
        }

        const { error: updErr } = await supabase.from('requests').update(updates).eq('id', matchedReq.id)
        if (updErr) throw updErr

        const finalTitle = updates.title || matchedReq.title
        const effectiveProjectId = (matchedReq.versions as any)?.project_id || projectId

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('projects-updated'))
          window.dispatchEvent(
            new CustomEvent('nemesia-radiation', {
              detail: {
                targetType: 'request',
                targetId: matchedReq.id,
                versionId: matchedReq.version_id,
                projectId: effectiveProjectId,
                title: finalTitle,
                action: { toolName: 'modifier_requete', parameters: params },
              },
            })
          )
        }

        return {
          description: `Requête "${finalTitle}" mise à jour avec succès.`,
          targetType: 'request',
          targetId: matchedReq.id,
          title: finalTitle,
          highlight: () => router.push(`/projects/${effectiveProjectId}?nemesiaHighlight=request:${matchedReq.id}`),
        }
      },
    },
    {
      name: 'deplacer_requete_version',
      description:
        "Transfère une ou plusieurs requêtes / tickets d'une version logicielle vers une autre version cible.",
      parameters: {
        type: 'object',
        properties: {
          requete: {
            type: 'string',
            description: "Titre ou UUID de la requête à déplacer (ou plusieurs séparées par virgule)",
          },
          version_cible: {
            type: 'string',
            description: "Numéro SemVer de destination (ex: '1.3.0') ou UUID de la version cible",
          },
          projet: {
            type: 'string',
            description: "Nom ou UUID du projet (optionnel)",
          },
        },
        required: ['requete', 'version_cible'],
      },
      execute: async (params) => {
        let projectId = params.projet
        if (!projectId && typeof window !== 'undefined') {
          const match = window.location.pathname.match(/\/projects\/([0-9a-f-]{36})/i)
          if (match) projectId = match[1]
        }

        // 1. Resolve destination version
        let vQuery = supabase.from('versions').select('id, semver, project_id')
        if (projectId) vQuery = vQuery.eq('project_id', projectId)
        const { data: allVers } = await vQuery

        if (!allVers || allVers.length === 0) {
          throw new Error("Aucune version disponible pour le transfert.")
        }

        const cleanDest = params.version_cible.toLowerCase().trim()
        const destVer = allVers.find((v) => v.id === cleanDest || v.semver.toLowerCase() === cleanDest || v.semver.toLowerCase().includes(cleanDest))

        if (!destVer) {
          throw new Error(`Version cible "${params.version_cible}" introuvable. Versions disponibles : [${allVers.map((v) => v.semver).join(', ')}].`)
        }

        // 2. Resolve requests
        const { data: allReqs } = await supabase.from('requests').select('id, title, version_id')
        const reqTargets = (params.requete as string).split(',').map((s: string) => s.trim()).filter(Boolean)
        const matchedIds: string[] = []

        for (const target of reqTargets) {
          const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(target)
          let found = isUuid ? allReqs?.find((r) => r.id === target) : null
          if (!found && allReqs) {
            const clean = target.toLowerCase().replace(/[-_\s]/g, '')
            found = allReqs.find((r) => r.title.toLowerCase().replace(/[-_\s]/g, '').includes(clean))
          }
          if (found && !matchedIds.includes(found.id)) {
            matchedIds.push(found.id)
          }
        }

        if (matchedIds.length === 0) {
          throw new Error(`Aucune requête trouvée correspondant à "${params.requete}".`)
        }

        const { error: updErr } = await supabase.from('requests').update({ version_id: destVer.id }).in('id', matchedIds)
        if (updErr) throw updErr

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('projects-updated'))
          window.dispatchEvent(
            new CustomEvent('nemesia-radiation', {
              detail: {
                targetType: 'version',
                targetId: destVer.id,
                versionId: destVer.id,
                projectId: destVer.project_id,
                title: `v${destVer.semver}`,
                action: { toolName: 'deplacer_requete_version', parameters: params },
              },
            })
          )
        }

        return {
          description: `${matchedIds.length} requête(s) déplacée(s) vers la version v${destVer.semver}.`,
          targetType: 'version',
          targetId: destVer.id,
          highlight: () => router.push(`/projects/${destVer.project_id}?nemesiaHighlight=version:${destVer.id}`),
        }
      },
    },
    {
      name: 'valider_requete_testeur',
      description:
        "Valide formellement une requête / ticket en tant que testeur ou administrateur (marque le ticket comme validé, horodaté et associé à un testeur).",
      parameters: {
        type: 'object',
        properties: {
          requete: {
            type: 'string',
            description: "Titre ou UUID de la requête à valider",
          },
          testeur: {
            type: 'string',
            description: "Nom, email ou UUID du testeur (optionnel)",
          },
          annuler_validation: {
            type: 'boolean',
            description: "Si true, annule la validation du ticket",
          },
          projet: {
            type: 'string',
            description: "Projet ciblé (optionnel)",
          },
        },
        required: ['requete'],
      },
      execute: async (params) => {
        let projectId = params.projet
        if (!projectId && typeof window !== 'undefined') {
          const match = window.location.pathname.match(/\/projects\/([0-9a-f-]{36})/i)
          if (match) projectId = match[1]
        }

        let query = supabase.from('requests').select('id, title, version_id, versions!inner(project_id, semver)')
        if (projectId) query = query.eq('versions.project_id', projectId)

        const { data: allReqs } = await query
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.requete.trim())
        let matchedReq = isUuid ? allReqs?.find((r) => r.id === params.requete.trim()) : null

        if (!matchedReq && allReqs) {
          const clean = params.requete.toLowerCase().replace(/[-_\s]/g, '')
          matchedReq = allReqs.find((r) => r.title.toLowerCase().replace(/[-_\s]/g, '').includes(clean))
        }

        if (!matchedReq) {
          throw new Error(`Requête "${params.requete}" introuvable.`)
        }

        if (params.annuler_validation) {
          await supabase.from('requests').update({ validated_at: null, validated_by_tester_id: null }).eq('id', matchedReq.id)
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('projects-updated'))
          }
          return { description: `Validation révoquée pour la requête "${matchedReq.title}".` }
        }

        // Find tester
        let testerId: string | null = null
        let testerName = 'Testeur'
        if (params.testeur) {
          const { data: allTesters } = await supabase.from('testers').select('id, name, email')
          const cleanT = params.testeur.toLowerCase().trim()
          const matchedT = allTesters?.find((t) => t.id === cleanT || t.name.toLowerCase().includes(cleanT) || t.email.toLowerCase().includes(cleanT))
          if (matchedT) {
            testerId = matchedT.id
            testerName = matchedT.name
          }
        }

        if (!testerId) {
          const { data: defaultTesters } = await supabase.from('testers').select('id, name').limit(1)
          if (defaultTesters && defaultTesters.length > 0) {
            testerId = defaultTesters[0].id
            testerName = defaultTesters[0].name
          }
        }

        const nowIso = new Date().toISOString()
        const { error: updErr } = await supabase
          .from('requests')
          .update({
            validated_at: nowIso,
            validated_by_tester_id: testerId,
          })
          .eq('id', matchedReq.id)

        if (updErr) throw updErr

        const effectiveProjId = (matchedReq.versions as any)?.project_id || projectId

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('projects-updated'))
          window.dispatchEvent(
            new CustomEvent('nemesia-radiation', {
              detail: {
                targetType: 'request',
                targetId: matchedReq.id,
                versionId: matchedReq.version_id,
                projectId: effectiveProjId,
                title: matchedReq.title,
                action: { toolName: 'valider_requete_testeur', parameters: params },
              },
            })
          )
        }

        return {
          description: `Requête "${matchedReq.title}" validée avec succès par ${testerName}.`,
          targetType: 'request',
          targetId: matchedReq.id,
          title: matchedReq.title,
          highlight: () => router.push(`/projects/${effectiveProjId}?nemesiaHighlight=request:${matchedReq.id}`),
        }
      },
    },
    {
      name: 'supprimer_requete',
      description:
        "Supprime définitivement un ticket / requête du backlog d'un projet dans Project Tracker.",
      parameters: {
        type: 'object',
        properties: {
          requete: {
            type: 'string',
            description: "Titre ou UUID de la requête à supprimer",
          },
          semver: {
            type: 'string',
            description: "Version associée (optionnel pour lever l'ambiguïté)",
          },
          projet: {
            type: 'string',
            description: "Nom ou UUID du projet (optionnel)",
          },
        },
        required: ['requete'],
      },
      execute: async (params) => {
        let projectId = params.projet
        if (!projectId && typeof window !== 'undefined') {
          const match = window.location.pathname.match(/\/projects\/([0-9a-f-]{36})/i)
          if (match) projectId = match[1]
        }

        let query = supabase.from('requests').select('id, title, version_id, versions!inner(project_id, semver)')
        if (projectId) query = query.eq('versions.project_id', projectId)

        const { data: allReqs } = await query
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.requete.trim())
        let matchedReq = isUuid ? allReqs?.find((r) => r.id === params.requete.trim()) : null

        if (!matchedReq && allReqs) {
          const clean = params.requete.toLowerCase().replace(/[-_\s]/g, '')
          matchedReq = allReqs.find((r) => r.title.toLowerCase().replace(/[-_\s]/g, '').includes(clean))
        }

        if (!matchedReq) {
          throw new Error(`Requête "${params.requete}" introuvable.`)
        }

        // Clean links in junction tables
        try {
          await supabase.from('announcement_requests').delete().eq('request_id', matchedReq.id)
        } catch (_) {}

        const { error: delErr } = await supabase.from('requests').delete().eq('id', matchedReq.id)
        if (delErr) throw delErr

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('projects-updated'))
        }

        return {
          description: `Requête "${matchedReq.title}" supprimée avec succès.`,
        }
      },
    },
    {
      name: 'modifier_annonce',
      description:
        "Modifie une annonce existante (titre français/anglais, contenu, type, style visuel).",
      parameters: {
        type: 'object',
        properties: {
          annonce: {
            type: 'string',
            description: "Titre ou UUID de l'annonce à modifier",
          },
          nouveau_titre: {
            type: 'string',
            description: "Nouveau titre de l'annonce",
          },
          content: {
            type: 'string',
            description: "Nouveau texte ou message de l'annonce",
          },
          type: {
            type: 'string',
            enum: ['info', 'feature', 'warning', 'maintenance', 'update'],
            description: "Type de notification",
          },
          style: {
            type: 'string',
            enum: ['modal', 'banner', 'toast'],
            description: "Style d'affichage",
          },
          projet: {
            type: 'string',
            description: "Projet associé (optionnel)",
          },
        },
        required: ['annonce'],
      },
      execute: async (params) => {
        let projectId = params.projet
        if (!projectId && typeof window !== 'undefined') {
          const match = window.location.pathname.match(/\/projects\/([0-9a-f-]{36})/i)
          if (match) projectId = match[1]
        }

        let query = supabase.from('announcements').select('id, title_fr, title_en, content_fr, type, style, version_id')
        const { data: allAnns } = await query

        if (!allAnns || allAnns.length === 0) {
          throw new Error("Aucune annonce trouvée.")
        }

        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.annonce.trim())
        let matchedAnn = isUuid ? allAnns.find((a) => a.id === params.annonce.trim()) : null

        if (!matchedAnn) {
          const clean = params.annonce.toLowerCase().replace(/[-_\s]/g, '')
          matchedAnn = allAnns.find((a) => {
            const fr = (a.title_fr || '').toLowerCase().replace(/[-_\s]/g, '')
            const en = (a.title_en || '').toLowerCase().replace(/[-_\s]/g, '')
            return fr.includes(clean) || en.includes(clean)
          })
        }

        if (!matchedAnn) {
          throw new Error(`Annonce "${params.annonce}" introuvable.`)
        }

        const updates: Record<string, any> = {}
        if (params.nouveau_titre) {
          updates.title_fr = params.nouveau_titre.trim()
          updates.title_en = params.nouveau_titre.trim()
        }
        if (params.content !== undefined) {
          updates.content_fr = params.content.trim()
          updates.content_en = params.content.trim()
        }
        if (params.type) updates.type = params.type
        if (params.style) updates.style = params.style

        if (Object.keys(updates).length === 0) {
          return { description: `Aucune modification spécifiée pour l'annonce "${matchedAnn.title_fr}".` }
        }

        const { error: updErr } = await supabase.from('announcements').update(updates).eq('id', matchedAnn.id)
        if (updErr) throw updErr

        const finalTitle = updates.title_fr || matchedAnn.title_fr

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('projects-updated'))
        }

        return {
          description: `Annonce "${finalTitle}" modifiée avec succès.`,
          highlight: () => {
            if (projectId) router.push(`/projects/${projectId}`)
          },
        }
      },
    },
    {
      name: 'supprimer_annonce',
      description:
        "Supprime définitivement une annonce publiée dans Project Tracker.",
      parameters: {
        type: 'object',
        properties: {
          annonce: {
            type: 'string',
            description: "Titre ou UUID de l'annonce à supprimer",
          },
        },
        required: ['annonce'],
      },
      execute: async (params) => {
        const { data: allAnns } = await supabase.from('announcements').select('id, title_fr, title_en')
        if (!allAnns || allAnns.length === 0) {
          throw new Error("Aucune annonce trouvée.")
        }

        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.annonce.trim())
        let matchedAnn = isUuid ? allAnns.find((a) => a.id === params.annonce.trim()) : null

        if (!matchedAnn) {
          const clean = params.annonce.toLowerCase().replace(/[-_\s]/g, '')
          matchedAnn = allAnns.find((a) => {
            const fr = (a.title_fr || '').toLowerCase().replace(/[-_\s]/g, '')
            const en = (a.title_en || '').toLowerCase().replace(/[-_\s]/g, '')
            return fr.includes(clean) || en.includes(clean)
          })
        }

        if (!matchedAnn) {
          throw new Error(`Annonce "${params.annonce}" introuvable.`)
        }

        try {
          await supabase.from('announcement_requests').delete().eq('announcement_id', matchedAnn.id)
        } catch (_) {}

        const { error: delErr } = await supabase.from('announcements').delete().eq('id', matchedAnn.id)
        if (delErr) throw delErr

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('projects-updated'))
        }

        return {
          description: `Annonce "${matchedAnn.title_fr}" supprimée avec succès.`,
        }
      },
    },
    {
      name: 'archiver_ou_supprimer_projet',
      description:
        "Supprime définitivement ou archive un projet dans Project Tracker (nettoie les versions, requêtes, sessions et annonces associées si suppression).",
      parameters: {
        type: 'object',
        properties: {
          projet: {
            type: 'string',
            description: "Nom ou UUID du projet à supprimer ou archiver",
          },
          action: {
            type: 'string',
            enum: ['supprimer', 'archiver'],
            description: "Action à exécuter : 'supprimer' (défaut) ou 'archiver'",
          },
        },
        required: ['projet'],
      },
      execute: async (params) => {
        let projectId = params.projet
        const { data: allProjects } = await supabase.from('projects').select('id, name, description')
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(projectId.trim())
        let matched = isUuid ? allProjects?.find((p) => p.id === projectId.trim()) : null

        if (!matched && allProjects) {
          const clean = projectId.toLowerCase().replace(/[-_\s]/g, '')
          matched = allProjects.find((p) => p.name.toLowerCase().replace(/[-_\s]/g, '').includes(clean))
        }

        if (!matched) {
          throw new Error(`Projet "${params.projet}" introuvable.`)
        }

        const actionType = params.action || 'supprimer'

        if (actionType === 'archiver') {
          const currentDesc = matched.description || ''
          const archivedTag = '[ARCHIVÉ]'
          const newDesc = currentDesc.includes(archivedTag) ? currentDesc : `${archivedTag} ${currentDesc}`.trim()
          await supabase.from('projects').update({ description: newDesc }).eq('id', matched.id)

          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('projects-updated'))
          }

          return {
            description: `Projet "${matched.name}" archivé avec succès.`,
            targetType: 'project',
            targetId: matched.id,
            title: matched.name,
            highlight: () => router.push(`/projects/${matched.id}`),
          }
        }

        // Suppression en cascade
        const { data: vers } = await supabase.from('versions').select('id').eq('project_id', matched.id)
        const verIds = (vers || []).map((v) => v.id)

        if (verIds.length > 0) {
          await supabase.from('announcements').delete().in('version_id', verIds)
          await supabase.from('requests').delete().in('version_id', verIds)
          await supabase.from('sessions').delete().in('version_id', verIds)
          await supabase.from('versions').delete().in('id', verIds)
        }

        const { error: delErr } = await supabase.from('projects').delete().eq('id', matched.id)
        if (delErr) throw delErr

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('projects-updated'))
          router.push('/')
        }

        return {
          description: `Projet "${matched.name}" et toutes ses données associées ont été supprimés avec succès.`,
          highlight: () => router.push('/'),
        }
      },
    },
    {
      name: 'get_client',
      description:
        "Getter lecture seule sur les clients. Sans paramètre (ou avec 'query'), retourne la liste des clients avec leur email, société, crédits ADS utilisés/totaux, et la liste de leurs projets associés. Avec un 'client' précis (nom, société, email ou UUID), retourne la fiche détaillée de ce client et ses projets.",
      parameters: {
        type: 'object',
        properties: {
          client: {
            type: 'string',
            description: "Nom, société, email ou UUID du client recherché (optionnel ; omis = liste tous les clients)",
          },
          min_used_credits: {
            type: 'number',
            description: 'Filtre optionnel : ne retenir que les clients ayant dépensé au moins N crédits ADS',
          },
        },
        required: [],
      },
      execute: async (params: any) => {
        const supabase = createClient()
        const query = (params.client || '').trim()
        const minCredits = typeof params.min_used_credits === 'number' ? params.min_used_credits : null

        const [{ data: clients }, { data: projects }, { data: credits }] = await Promise.all([
          supabase.from('clients').select('id, first_name, last_name, company, email, ads_config'),
          supabase.from('projects').select('id, name, client_id, archived'),
          supabase.from('ads_credits').select('client_id, used_credits, total_credits'),
        ])

        const creditsMap = new Map((credits || []).map((cr: any) => [cr.client_id, cr]))
        const projectsByClient = new Map<string, any[]>()
        for (const p of projects || []) {
          if (!p.client_id) continue
          const list = projectsByClient.get(p.client_id) || []
          list.push({ id: p.id, name: p.name, archived: Boolean(p.archived) })
          projectsByClient.set(p.client_id, list)
        }

        let enriched = (clients || []).map((c: any) => {
          const cr: any = creditsMap.get(c.id)
          const fullName = [c.first_name, c.last_name].filter(Boolean).join(' ')
          return {
            id: c.id,
            name: fullName || c.company || c.email || c.id,
            first_name: c.first_name,
            last_name: c.last_name,
            company: c.company,
            email: c.email,
            used_credits: cr?.used_credits ?? 0,
            total_credits: cr?.total_credits ?? 0,
            execution_mode: c.ads_config?.execution_mode || 'classic',
            projects: projectsByClient.get(c.id) || [],
          }
        })

        if (minCredits !== null) {
          enriched = enriched.filter((c) => c.used_credits >= minCredits)
        }

        if (query) {
          enriched = enriched
            .map((c) => ({
              client: c,
              score: scoreEntityMatch(query, [c.id, c.name, c.company, c.email]),
            }))
            .filter((x) => x.score >= 0.45)
            .sort((a, b) => b.score - a.score)
            .map((x) => x.client)
        }

        return {
          count: enriched.length,
          clients: enriched.slice(0, 25),
        }
      },
    },
    {
      name: 'get_dossier',
      description:
        "Getter lecture seule sur les dossiers de projets. Sans paramètre, liste tous les dossiers avec le nombre et le nom de leurs projets. Avec 'dossier' (nom ou UUID), retourne le détail du dossier et la liste complète des projets qu'il contient.",
      parameters: {
        type: 'object',
        properties: {
          dossier: {
            type: 'string',
            description: 'Nom ou UUID du dossier recherché (optionnel ; omis = liste tous les dossiers)',
          },
        },
        required: [],
      },
      execute: async (params: any) => {
        const supabase = createClient()
        const query = (params.dossier || '').trim()
        const [{ data: folders }, { data: projects }] = await Promise.all([
          supabase.from('project_folders').select('id, name, position').order('position', { ascending: true }),
          supabase.from('projects').select('id, name, description, folder_id, archived'),
        ])

        const projectsByFolder = new Map<string, any[]>()
        for (const p of projects || []) {
          if (!p.folder_id) continue
          const arr = projectsByFolder.get(p.folder_id) || []
          arr.push({ id: p.id, name: p.name, description: p.description, archived: Boolean(p.archived) })
          projectsByFolder.set(p.folder_id, arr)
        }

        if (!query) {
          return {
            count: (folders || []).length,
            dossiers: (folders || []).map((f: any) => ({
              id: f.id,
              name: f.name,
              projects: projectsByFolder.get(f.id) || [],
            })),
          }
        }

        const cleanTarget = query.toLowerCase().replace(/[-_\s]/g, '')
        const matched =
          (folders || []).find((f: any) => f.id === query) ||
          (folders || []).find((f: any) => f.name.toLowerCase().replace(/[-_\s]/g, '') === cleanTarget) ||
          (folders || []).find((f: any) => {
            const fn = f.name.toLowerCase().replace(/[-_\s]/g, '')
            return fn.includes(cleanTarget) || cleanTarget.includes(fn)
          })

        if (!matched) {
          const available = (folders || []).map((f: any) => f.name).join(', ')
          const err = new Error(`Dossier "${query}" introuvable. Dossiers existants : [${available}].`)
          ;(err as any).isValidationError = true
          throw err
        }

        return {
          dossier: { id: matched.id, name: matched.name },
          projects: projectsByFolder.get(matched.id) || [],
        }
      },
    },
    {
      name: 'get_projet',
      description:
        "Getter lecture seule sur les projets. Sans paramètre, retourne la liste des projets (id, nom, client, description, statut archivé). Avec 'projet' (nom ou UUID), retourne les détails complets du projet ainsi que la liste de ses versions (id, semver, status).",
      parameters: {
        type: 'object',
        properties: {
          projet: {
            type: 'string',
            description: 'Nom ou UUID du projet (optionnel ; omis = liste des projets)',
          },
        },
        required: [],
      },
      execute: async (params: any) => {
        const supabase = createClient()
        const query = (params.projet || '').trim()

        const { data: projects } = await supabase
          .from('projects')
          .select('id, name, description, client_id, archived, clients(id, first_name, last_name, company, email)')

        if (!query) {
          return {
            count: (projects || []).length,
            projects: (projects || []).slice(0, 30).map((p: any) => ({
              id: p.id,
              name: p.name,
              description: p.description,
              archived: Boolean(p.archived),
              client: p.clients
                ? [p.clients.first_name, p.clients.last_name].filter(Boolean).join(' ') || p.clients.company
                : null,
            })),
          }
        }

        const res = findBestEntityMatch(query, projects || [], (p: any) => [p.id, p.name, p.description], 0.45)
        const matched = res.best

        if (!matched) {
          const suggestions = res.topCandidates.map(({ item: p }: any) => p.name).join(', ')
          const err = new Error(
            suggestions
              ? `Le projet "${query}" n'a pas été trouvé. Projets les plus proches : ${suggestions}.`
              : `Le projet "${query}" n'a pas été trouvé.`
          )
          ;(err as any).isValidationError = true
          throw err
        }

        const { data: versions } = await supabase
          .from('versions')
          .select('id, semver, title, status, created_at')
          .eq('project_id', matched.id)
          .order('created_at', { ascending: false })

        return {
          project: {
            id: matched.id,
            name: matched.name,
            description: matched.description,
            archived: Boolean(matched.archived),
            client: (matched as any).clients || null,
          },
          versions: versions || [],
        }
      },
    },
    {
      name: 'get_version',
      description:
        "Getter lecture seule sur une version (ex: '1.2.0' ou UUID). Retourne les informations de la version, la liste de ses requêtes/tickets (id, title, type, status, clarity_score) et la liste de ses sessions de dev/design.",
      parameters: {
        type: 'object',
        properties: {
          version: {
            type: 'string',
            description: "Numéro SemVer (ex: '1.2.0', '1.3.0') ou UUID de la version",
          },
          projet: {
            type: 'string',
            description: 'Nom ou UUID du projet parent (optionnel, utile si plusieurs projets ont le même SemVer)',
          },
        },
        required: ['version'],
      },
      execute: async (params: any) => {
        const supabase = createClient()
        const rawVer = (params.version || '').trim().replace(/^v/i, '')
        const projQuery = (params.projet || '').trim()

        let projectId: string | null = null
        if (projQuery) {
          const { data: projs } = await supabase.from('projects').select('id, name')
          const foundProj = (projs || []).find(
            (p: any) => p.id === projQuery || p.name?.toLowerCase().includes(projQuery.toLowerCase())
          )
          if (foundProj) projectId = foundProj.id
        }

        let verQuery = supabase.from('versions').select('id, semver, title, status, project_id')
        if (projectId) verQuery = verQuery.eq('project_id', projectId)
        const { data: versions } = await verQuery

        const matchedVer = (versions || []).find(
          (v: any) => v.id === params.version || v.semver?.replace(/^v/i, '') === rawVer
        )

        if (!matchedVer) {
          const available = (versions || []).slice(0, 8).map((v: any) => v.semver).join(', ')
          const err = new Error(`Version "${params.version}" introuvable. Versions disponibles : ${available}.`)
          ;(err as any).isValidationError = true
          throw err
        }

        const [{ data: requests }, { data: sessions }] = await Promise.all([
          supabase
            .from('requests')
            .select('id, title, type, status, clarity_score, tester, created_at')
            .eq('version_id', matchedVer.id)
            .order('created_at', { ascending: false }),
          supabase
            .from('sessions')
            .select('id, type, description, started_at, ended_at')
            .eq('version_id', matchedVer.id)
            .order('started_at', { ascending: false }),
        ])

        return {
          version: matchedVer,
          requests: requests || [],
          sessions: sessions || [],
        }
      },
    },
  ]
}
