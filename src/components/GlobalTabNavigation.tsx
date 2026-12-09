"use client";

import { useEffect } from "react";

const TEXT_FIELD_SELECTOR = [
  'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="file"]):not([disabled]):not([readonly])',
  'textarea:not([disabled]):not([readonly])',
  'select:not([disabled])'
].join(", ");

function isTextField(el: Element | null): el is HTMLElement {
  if (!el || !(el instanceof HTMLElement)) return false;
  const tag = el.tagName.toLowerCase();
  if (tag === "textarea" || tag === "select") {
    return !el.hasAttribute("disabled") && !el.hasAttribute("readonly");
  }
  if (tag === "input") {
    const input = el as HTMLInputElement;
    const type = (input.type || "text").toLowerCase();
    const ignoredTypes = ["hidden", "checkbox", "radio", "button", "submit", "reset", "file"];
    return !ignoredTypes.includes(type) && !input.disabled && !input.readOnly;
  }
  return false;
}

function isElementVisible(el: HTMLElement): boolean {
  if (el.offsetWidth === 0 && el.offsetHeight === 0) return false;
  if (el.hasAttribute("hidden")) return false;
  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden") return false;
  return true;
}

export default function GlobalTabNavigation() {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Only process standard Tab or Shift+Tab
      if (e.key !== "Tab" || e.altKey || e.ctrlKey || e.metaKey) {
        return;
      }

      const activeEl = document.activeElement;
      if (!isTextField(activeEl)) {
        // If not in a text field, let normal browser behavior take place
        return;
      }

      // Determine the active scope (modal / dialog if active, or document body)
      const modalScope = activeEl.closest(
        '[role="dialog"], .fixed.inset-0, [data-modal="true"], .modal-container'
      );
      const rootScope: Element = modalScope || document.body;

      // Query all visible eligible text fields in document order
      const allFields = Array.from(
        rootScope.querySelectorAll<HTMLElement>(TEXT_FIELD_SELECTOR)
      ).filter(isElementVisible);

      if (allFields.length <= 1) {
        return;
      }

      const currentIndex = allFields.indexOf(activeEl);
      if (currentIndex === -1) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      let targetIndex: number;
      if (e.shiftKey) {
        // Shift+Tab: move to previous field
        targetIndex = (currentIndex - 1 + allFields.length) % allFields.length;
      } else {
        // Tab: move to next field
        targetIndex = (currentIndex + 1) % allFields.length;
      }

      const targetField = allFields[targetIndex];
      if (targetField) {
        targetField.focus();
        if (targetField instanceof HTMLInputElement) {
          try {
            targetField.select();
          } catch {}
        }
      }
    };

    // Use capture phase to ensure it intercepts before local preventDefault or custom handlers
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, []);

  return null;
}
