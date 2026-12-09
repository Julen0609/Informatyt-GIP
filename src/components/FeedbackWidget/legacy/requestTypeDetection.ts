export type AppRequestType =
  | 'minor_improvement'
  | 'major_improvement'
  | 'minor_feature'
  | 'major_feature'
  | 'minor_bug'
  | 'major_bug'
  | 'minor_visual_bug'
  | 'major_visual_bug'
  | 'minor_saving_bug'
  | 'major_saving_bug'
  | 'minor_responsive_bug'
  | 'major_responsive_bug'

export type DetectableRequestType =
  | 'minor_feature'
  | 'minor_improvement'
  | 'minor_bug'
  | 'minor_responsive_bug'
  | 'minor_visual_bug'
  | 'minor_saving_bug'

/**
 * Automatically detects the appropriate request type from the title string based on keywords.
 * Defaults to minor severity per project specifications.
 * Returns null if no specific pattern matches.
 */
export function detectRequestTypeFromTitle(title: string): DetectableRequestType | null {
  if (!title || typeof title !== 'string') return null

  const trimmed = title.trim()
  if (!trimmed) return null

  // Strip optional leading badge/tag (e.g., "[Feat]", "(Bug)", etc.)
  const normalized = trimmed.replace(/^(\[[^\]]+\]|\([^)]+\))\s*/i, '').trim().toLowerCase()

  // 1. "Ajout / Add conjugé ou non au début de la requête = Feature"
  const startsWithAdd = /^(ajout(er|es?|é[eé]?s?|s)?|add(s|ed|ing)?|cr[eé]at(ion|e|ed|ing)?|cr[eé]er)\b/i.test(normalized)
  if (startsWithAdd) {
    return 'minor_feature'
  }

  // 2. "Amélioration / Upgrade au début = Amélioration"
  const startsWithImprovement = /^(am[eé]lior(ation|er|es?|é[eé]?s?|ations)?|upgrade(s|d|ing)?|optimis(ation|er|es?|é[eé]?s?|ations)?)\b/i.test(normalized)
  if (startsWithImprovement) {
    return 'minor_improvement'
  }

  // 3. "Responsive dans le titre = responsive"
  const hasResponsive = /\b(responsive(ness)?|mobiles?|tablettes?|smartphones?|breakpoint)\b/i.test(normalized)
  if (hasResponsive) {
    return 'minor_responsive_bug'
  }

  // 4. Visual bug indicators
  const hasVisual = /\b(visuel(le)?s?|visual|design|css|layout|alignement|alignment|couleur|palette|police|font|glitch)\b/i.test(normalized)

  // 5. Saving bug indicators
  const hasSaving = /\b(sauvegard(e|er|es?|é[eé]?s?)|enregistr(er|ement|es?|é[eé]?s?)|save|saving|persistence|persist)\b/i.test(normalized)

  // 6. "Fix ou Bug dans le titre = Bug"
  const hasBug = /\b(bug(s)?|fix(es|ed|ing)?|erreur(s)?|error(s)?|crash(es|ed)?|probl[eè]me(s)?|bloqu(é|e|ant)|cass[eé](e)?|dysfonctionnement)\b/i.test(normalized)

  if (hasVisual && (hasBug || !hasSaving)) {
    return 'minor_visual_bug'
  }

  if (hasSaving) {
    return 'minor_saving_bug'
  }

  if (hasBug) {
    return 'minor_bug'
  }

  return null
}
