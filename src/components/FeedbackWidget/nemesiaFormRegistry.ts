'use client'

import { useEffect, useRef } from 'react'

export interface NemesIAFieldDescriptor {
  id: string
  label: string
  type?: 'text' | 'number' | 'boolean' | 'select' | 'textarea' | 'custom'
  value?: any
  placeholder?: string
  section?: string
  options?: Array<{ label: string; value: any }>
  /** Callback to automatically unfold an accordion, tab, or card if collapsed */
  unfold?: () => void
  /** Callback to update the state in React */
  onUpdate: (newValue: any) => void | Promise<void>
}

export interface NemesIAFormRegistration {
  formId: string
  formTitle: string
  fields: NemesIAFieldDescriptor[]
  onSave?: () => void | Promise<void>
}

interface ScannedDOMField {
  id: string
  label: string
  type: 'text' | 'number' | 'boolean' | 'select' | 'textarea' | 'custom'
  currentValue: any
  element: HTMLElement
}

function isElementVisible(el: HTMLElement): boolean {
  if (!el || el.offsetParent === null) return false
  const style = window.getComputedStyle(el)
  return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0'
}

function getDOMFieldLabel(el: HTMLElement): string {
  // 1. Explicit data attributes
  const nemesiaLabel = el.getAttribute('data-nemesia-label')
  if (nemesiaLabel?.trim()) return nemesiaLabel.trim()

  // 2. Native label elements linked to input
  if ('labels' in el && (el as any).labels && (el as any).labels.length > 0) {
    const lblText = (el as any).labels[0].innerText?.trim()
    if (lblText) return lblText
  }

  // 3. Label with 'for' attribute matching id
  if (el.id) {
    try {
      const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`) as HTMLElement | null
      if (lbl && lbl.innerText?.trim()) return lbl.innerText.trim()
    } catch {}
  }

  // 4. Aria label
  const ariaLabel = el.getAttribute('aria-label')
  if (ariaLabel?.trim()) return ariaLabel.trim()

  // 5. Placeholder
  const placeholder = el.getAttribute('placeholder')
  if (placeholder?.trim()) return placeholder.trim()

  // 6. Preceding text/label elements
  let prev = el.previousElementSibling as HTMLElement | null
  while (prev) {
    if (prev.tagName === 'LABEL' || prev.tagName === 'SPAN' || prev.tagName === 'P') {
      const txt = prev.innerText?.trim()
      if (txt && txt.length <= 60) return txt
    }
    prev = prev.previousElementSibling as HTMLElement | null
  }

  // 7. Parent label or header container
  const parent = el.parentElement
  if (parent) {
    const parentLabel = parent.querySelector('label')
    if (parentLabel && parentLabel !== el && parentLabel.innerText?.trim()) {
      return parentLabel.innerText.trim()
    }
  }

  // 8. Fallback to name or id
  return (el as any).name || el.id || 'Champ'
}

function scanDOMFields(registeredIds: Set<string>): ScannedDOMField[] {
  if (typeof document === 'undefined') return []

  const results: ScannedDOMField[] = []
  const elements = Array.from(
    document.querySelectorAll<HTMLElement>(
      'input:not([type="hidden"]):not([type="password"]):not([type="file"]):not([type="submit"]):not([type="button"]):not([disabled]):not([readonly]), textarea:not([disabled]):not([readonly]), select:not([disabled])'
    )
  )

  for (const el of elements) {
    // Exclude NemesIA widget itself
    if (
      el.closest('[data-nemesia-widget]') ||
      el.closest('.nemesia-widget') ||
      el.id?.startsWith('nemesia-')
    ) {
      continue
    }

    if (!isElementVisible(el)) continue

    const id = el.getAttribute('data-nemesia-field') || (el as any).name || el.id || ''
    if (id && registeredIds.has(id)) continue

    const label = getDOMFieldLabel(el)
    const rawType = (el as any).type
    const type: 'text' | 'number' | 'boolean' | 'select' | 'textarea' | 'custom' =
      el.tagName === 'SELECT'
        ? 'select'
        : el.tagName === 'TEXTAREA'
        ? 'textarea'
        : rawType === 'number'
        ? 'number'
        : rawType === 'checkbox'
        ? 'boolean'
        : 'text'
    const currentValue = (el as any).value ?? ''

    results.push({
      id: id || `field_${results.length + 1}`,
      label,
      type,
      currentValue,
      element: el,
    })
  }

  return results
}

function setNativeInputValue(element: HTMLElement, value: any) {
  if (element.tagName === 'SELECT') {
    const select = element as HTMLSelectElement
    const strVal = String(value).trim().toLowerCase()
    let found = false
    for (let i = 0; i < select.options.length; i++) {
      const opt = select.options[i]
      if (opt.value.toLowerCase() === strVal || opt.text.toLowerCase() === strVal) {
        select.selectedIndex = i
        found = true
        break
      }
    }
    if (!found) {
      select.value = String(value)
    }
    select.dispatchEvent(new Event('change', { bubbles: true }))
    return
  }

  const el = element as HTMLInputElement | HTMLTextAreaElement
  const valueSetter = Object.getOwnPropertyDescriptor(el, 'value')?.set
  const proto = Object.getPrototypeOf(el)
  const protoSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set

  if (protoSetter && valueSetter !== protoSetter) {
    protoSetter.call(el, value)
  } else if (valueSetter) {
    valueSetter.call(el, value)
  } else {
    el.value = value
  }

  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
  el.dispatchEvent(new Event('blur', { bubbles: true }))
}

function triggerDOMAutoSave(): boolean {
  if (typeof document === 'undefined') return false

  // 1. Submit button
  const submitBtn = document.querySelector('button[type="submit"]:not([disabled])') as HTMLButtonElement | null
  if (submitBtn && isElementVisible(submitBtn)) {
    submitBtn.click()
    return true
  }

  // 2. Buttons matching common save terms
  const buttons = Array.from(document.querySelectorAll('button:not([disabled])')) as HTMLButtonElement[]
  const saveKeywords = [
    'enregistrer',
    'sauvegarder',
    'sauvegarder les modifications',
    'save',
    'valider',
    'mettre à jour',
    'sauvegarder la configuration',
  ]

  for (const btn of buttons) {
    if (!isElementVisible(btn)) continue
    if (btn.closest('[data-nemesia-widget]')) continue

    const text = (btn.innerText || btn.getAttribute('aria-label') || '').trim().toLowerCase()
    if (saveKeywords.some((kw) => text === kw || text.includes(kw))) {
      btn.click()
      return true
    }
  }

  return false
}

class FormRegistry {
  private forms = new Map<string, NemesIAFormRegistration>()
  private listeners = new Set<() => void>()

  public register(form: NemesIAFormRegistration) {
    this.forms.set(form.formId, form)
    this.notify()
  }

  public unregister(formId: string) {
    this.forms.delete(formId)
    this.notify()
  }

  public getActiveForms(): NemesIAFormRegistration[] {
    return Array.from(this.forms.values())
  }

  public getFieldsSummary(): Array<{
    formId: string
    formTitle: string
    fields: Array<{ id: string; label: string; type: string; currentValue: any; section?: string }>
  }> {
    const registered = Array.from(this.forms.values()).map((f) => ({
      formId: f.formId,
      formTitle: f.formTitle,
      fields: f.fields.map((fld) => ({
        id: fld.id,
        label: fld.label,
        type: fld.type || 'text',
        currentValue: fld.value,
        section: fld.section,
      })),
    }))

    // Collect registered field IDs to prevent duplicate scanning
    const registeredIds = new Set<string>()
    for (const f of this.forms.values()) {
      for (const fld of f.fields) {
        if (fld.id) registeredIds.add(fld.id)
      }
    }

    // Auto-discover DOM inputs that haven't been manually declared
    const scanned = scanDOMFields(registeredIds)
    if (scanned.length > 0) {
      registered.push({
        formId: 'auto_dom_form',
        formTitle: 'Champs détectés sur la page',
        fields: scanned.map((s) => ({
          id: s.id,
          label: s.label,
          type: s.type,
          currentValue: s.currentValue,
          section: 'Formulaire de la page',
        })),
      })
    }

    return registered
  }

  public subscribe(listener: () => void) {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private notify() {
    this.listeners.forEach((l) => {
      try {
        l()
      } catch {}
    })
  }

  /**
   * Execute universal field updates on registered active forms or auto-discovered DOM inputs
   */
  public async updateFields(
    rawUpdates: Record<string, any>,
    saveAfter?: boolean
  ): Promise<{ updatedCount: number; updatedFields: string[]; saved: boolean; highlight?: () => void }> {
    const updatedFields: string[] = []
    const formsToSave = new Set<NemesIAFormRegistration>()
    const matchedFieldIds: string[] = []

    const sanitizeValue = (val: any) =>
      typeof val === 'string' ? val.replace(/<[^>]*>/g, '').trim() : val

    // 1. Normalize updates
    const updates: Record<string, any> = {}
    if (rawUpdates.champs && typeof rawUpdates.champs === 'object') {
      for (const [ck, cv] of Object.entries(rawUpdates.champs)) {
        updates[sanitizeValue(ck)] = sanitizeValue(cv)
      }
    }
    const targetKey =
      rawUpdates.cible || rawUpdates.target || rawUpdates.old_value || rawUpdates.ancienne_valeur
    const targetVal =
      rawUpdates.nouvelle_valeur !== undefined
        ? rawUpdates.nouvelle_valeur
        : rawUpdates.new_value !== undefined
        ? rawUpdates.new_value
        : rawUpdates.valeur !== undefined
        ? rawUpdates.valeur
        : rawUpdates.value
    if (targetKey && targetVal !== undefined) {
      updates[String(sanitizeValue(targetKey))] = sanitizeValue(targetVal)
    }

    const reserved = new Set([
      'champs',
      'cible',
      'target',
      'nouvelle_valeur',
      'new_value',
      'valeur',
      'value',
      'sauvegarder',
      'save',
      'saveAfter',
    ])
    for (const [k, v] of Object.entries(rawUpdates)) {
      if (!reserved.has(k) && typeof v !== 'object') {
        updates[sanitizeValue(k)] = sanitizeValue(v)
      }
    }

    // Collect registered candidate fields
    const candidates: Array<{ form: NemesIAFormRegistration; field: NemesIAFieldDescriptor }> = []
    for (const form of this.forms.values()) {
      for (const field of form.fields) {
        candidates.push({ form, field })
      }
    }

    let domSaveTriggered = false

    for (const [key, value] of Object.entries(updates)) {
      const cleanKey = key.trim().toLowerCase().replace(/[-_\s"']/g, '')
      if (!cleanKey) continue

      let bestScore = 0
      let matchedCandidate: { form: NemesIAFormRegistration; field: NemesIAFieldDescriptor } | null = null

      for (const cand of candidates) {
        const { field } = cand
        const cleanId = (field.id || '').trim().toLowerCase().replace(/[-_\s"']/g, '')
        const cleanLabel = (field.label || '').trim().toLowerCase().replace(/[-_\s"']/g, '')
        const cleanVal =
          typeof field.value === 'string'
            ? field.value.trim().toLowerCase().replace(/[-_\s"']/g, '')
            : ''

        let score = 0
        if (cleanId === cleanKey) {
          score = 100
        } else if (cleanVal && cleanVal === cleanKey) {
          score = 95
        } else if (cleanLabel === cleanKey) {
          score = 90
        } else if (cleanLabel.includes(cleanKey)) {
          score = 75
        } else if (cleanKey.includes(cleanLabel)) {
          score = 65
        } else if (cleanVal && (cleanVal.includes(cleanKey) || cleanKey.includes(cleanVal))) {
          score = 60
        } else if (cleanId.includes(cleanKey)) {
          score = 45
        } else if (cleanKey.includes(cleanId)) {
          score = 35
        }

        if (score > bestScore) {
          bestScore = score
          matchedCandidate = cand
        }
      }

      if (matchedCandidate && bestScore >= 35) {
        const { form: matchedForm, field: matchedField } = matchedCandidate

        // Unfold accordion if needed
        if (typeof matchedField.unfold === 'function') {
          try {
            matchedField.unfold()
          } catch (e) {
            console.warn('[NemesIA Form] Unfold callback error:', e)
          }
        }

        await new Promise((r) => setTimeout(r, 60))

        try {
          await matchedField.onUpdate(sanitizeValue(value))
          updatedFields.push(matchedField.label || matchedField.id)
          formsToSave.add(matchedForm)
          matchedFieldIds.push(matchedField.id)

          // Highlight in DOM
          if (typeof document !== 'undefined') {
            const el = document.querySelector(
              `[data-nemesia-field="${matchedField.id}"]`
            ) as HTMLElement | null
            if (el) {
              el.scrollIntoView({ behavior: 'smooth', block: 'center' })
              el.style.outline = '2px solid #818cf8'
              el.style.boxShadow = '0 0 15px rgba(129, 140, 248, 0.5)'
              el.style.transition = 'all 0.3s ease'
              setTimeout(() => {
                el.style.outline = ''
                el.style.boxShadow = ''
              }, 2500)
            }
          }
        } catch (err) {
          console.error(`[NemesIA Form] Error updating field ${matchedField.id}:`, err)
        }
      } else {
        // Fallback: Automatic DOM scanner match!
        const scannedDOM = scanDOMFields(new Set())
        let bestDOMScore = 0
        let matchedDOM: ScannedDOMField | null = null

        for (const item of scannedDOM) {
          const cleanId = item.id.toLowerCase().replace(/[-_\s"']/g, '')
          const cleanLabel = item.label.toLowerCase().replace(/[-_\s"']/g, '')
          const cleanVal = String(item.currentValue || '').toLowerCase().replace(/[-_\s"']/g, '')

          let score = 0
          if (cleanId === cleanKey) score = 100
          else if (cleanVal && cleanVal === cleanKey) score = 95
          else if (cleanLabel === cleanKey) score = 90
          else if (cleanLabel.includes(cleanKey)) score = 75
          else if (cleanKey.includes(cleanLabel)) score = 65
          else if (cleanId.includes(cleanKey)) score = 45

          if (score > bestDOMScore) {
            bestDOMScore = score
            matchedDOM = item
          }
        }

        if (matchedDOM && bestDOMScore >= 35) {
          try {
            setNativeInputValue(matchedDOM.element, sanitizeValue(value))
            updatedFields.push(matchedDOM.label)

            // Highlight in DOM
            const el = matchedDOM.element
            el.scrollIntoView({ behavior: 'smooth', block: 'center' })
            el.style.outline = '2px solid #818cf8'
            el.style.boxShadow = '0 0 15px rgba(129, 140, 248, 0.5)'
            el.style.transition = 'all 0.3s ease'
            setTimeout(() => {
              el.style.outline = ''
              el.style.boxShadow = ''
            }, 2500)

            if (saveAfter) {
              domSaveTriggered = true
            }
          } catch (err) {
            console.error(`[NemesIA Form] Error updating auto DOM field ${matchedDOM.id}:`, err)
          }
        }
      }
    }

    let saved = false
    if (saveAfter && formsToSave.size > 0) {
      await new Promise((r) => setTimeout(r, 50))
      for (const form of formsToSave) {
        if (typeof form.onSave === 'function') {
          try {
            await form.onSave()
            saved = true
          } catch (err) {
            console.error(`[NemesIA Form] Error saving form ${form.formId}:`, err)
          }
        }
      }
    }

    if (domSaveTriggered && !saved) {
      await new Promise((r) => setTimeout(r, 100))
      saved = triggerDOMAutoSave()
    }

    const highlight = () => {
      if (typeof document === 'undefined') return
      for (const fId of matchedFieldIds) {
        const el = document.querySelector(`[data-nemesia-field="${fId}"]`) as HTMLElement | null
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' })
          el.style.outline = '2px solid #818cf8'
          el.style.boxShadow = '0 0 18px rgba(129, 140, 248, 0.6)'
          setTimeout(() => {
            el.style.outline = ''
            el.style.boxShadow = ''
          }, 3000)
        }
      }
    }

    return {
      updatedCount: updatedFields.length,
      updatedFields,
      saved,
      highlight,
    }
  }
}

export const nemesiaFormRegistry = new FormRegistry()

/**
 * Hook for any page or modal to register its editable fields with NemesIA
 */
export function useNemesIAPageForm(formConfig: NemesIAFormRegistration) {
  const formRef = useRef(formConfig)
  formRef.current = formConfig

  useEffect(() => {
    nemesiaFormRegistry.register(formRef.current)
    return () => {
      nemesiaFormRegistry.unregister(formConfig.formId)
    }
  }, [formConfig.formId])

  // Re-register if fields update
  useEffect(() => {
    nemesiaFormRegistry.register(formConfig)
  }, [formConfig])
}
