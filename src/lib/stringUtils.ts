/**
 * Utility functions for standardizing text formatting across the application.
 */

/**
 * Formats first names with title case (Capitalize first letter of each word/part, rest lowercase).
 * Examples: "cathy" -> "Cathy", "jean-luc" -> "Jean-Luc", "marie claire" -> "Marie Claire"
 */
export function formatPrenom(val: string): string {
  if (!val) return "";
  // Keep original leading/trailing spaces if typing, capitalize words
  return val.replace(/(^|[\s\-'])([a-zà-öø-ÿ])/gi, (_, prefix, letter) => prefix + letter.toUpperCase());
}

/**
 * Formats strings in FULL UPPERCASE.
 * Used for: Nom client, Société client, Référence interne matériel.
 */
export function formatUppercase(val: string): string {
  if (!val) return "";
  return val.toUpperCase();
}
