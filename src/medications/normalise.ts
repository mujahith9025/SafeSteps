// STUDENT PROJECT DATA. Values must be verified against a trusted reference (for example WHO Essential Medicines, national formulary, or a licensed interaction database) by a qualified person before any real use.

import { Medicine } from './types'
import { MEDICINES } from './data/medicines'

/**
 * Computes classic Levenshtein distance between two strings.
 */
export function levenshteinDistance(s1: string, s2: string): number {
  const m = s1.length
  const n = s2.length
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0))

  for (let i = 0; i <= m; i++) dp[i][0] = i
  for (let j = 0; j <= n; j++) dp[0][j] = j

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (s1[i - 1] === s2[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1]
      } else {
        dp[i][j] = 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1])
      }
    }
  }

  return dp[m][n]
}

/**
 * Cleans user-entered medication names by removing dosage forms, strengths, and punctuation.
 */
export function cleanMedicineQuery(raw: string): string {
  if (!raw) return ''

  return raw
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/_/g, ' ')
    // Remove strengths (e.g. 500mg, 650, 10 mg)
    .replace(/\b\d+\s*(?:mg|mcg|ml|g|gm)?\b/gi, ' ')
    // Remove dosage forms & modifiers
    .replace(
      /\b(?:tablets?|tabs?|capsules?|caps?|syrups?|syps?|suspension|drops?|ointments?|creams?|gels?|injections?|inj|sr|cr|xr|er|ds|dt|plus|forte)\b/gi,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Normalises an input string into a verified Medicine entry from the catalog.
 * Handles case, spacing, dosage form removal, brand-to-generic aliases,
 * and common misspellings via strict Levenshtein edit distance.
 *
 * SAFETY INVARIANT: Returns null when unsure rather than guessing.
 */
export function normaliseMedicineName(
  input: string,
  catalog: Medicine[] = MEDICINES
): Medicine | null {
  if (!input || typeof input !== 'string') return null

  const cleaned = cleanMedicineQuery(input)
  if (cleaned.length < 2) return null

  const rawLower = input.toLowerCase().trim()

  // 1. Exact match against Generic Name
  const exactGeneric = catalog.find(
    (m) =>
      m.genericName.toLowerCase() === cleaned ||
      m.genericName.toLowerCase() === rawLower
  )
  if (exactGeneric) return exactGeneric

  // 2. Exact match against Brand-Name Aliases
  const exactAlias = catalog.find((m) =>
    m.aliases.some(
      (a) =>
        a.toLowerCase() === cleaned ||
        a.toLowerCase() === rawLower ||
        cleanMedicineQuery(a) === cleaned
    )
  )
  if (exactAlias) return exactAlias

  // 3. Strict Levenshtein Misspelling Match (Strict threshold: distance 1 for len 4-7, 2 for len >= 8)
  if (cleaned.length >= 4) {
    const maxThreshold = cleaned.length >= 8 ? 2 : 1

    let bestMatch: Medicine | null = null
    let minDistance = Infinity
    let secondMinDistance = Infinity

    for (const med of catalog) {
      // Test distance against generic name
      const genericClean = cleanMedicineQuery(med.genericName)
      const distGeneric = levenshteinDistance(cleaned, genericClean)

      // Test distance against all aliases
      let bestAliasDist = Infinity
      for (const alias of med.aliases) {
        const aliasClean = cleanMedicineQuery(alias)
        const d = levenshteinDistance(cleaned, aliasClean)
        if (d < bestAliasDist) {
          bestAliasDist = d
        }
      }

      const effectiveDist = Math.min(distGeneric, bestAliasDist)

      if (effectiveDist < minDistance) {
        secondMinDistance = minDistance
        minDistance = effectiveDist
        bestMatch = med
      } else if (effectiveDist === minDistance) {
        // Ambiguous tie between two different medicines
        secondMinDistance = minDistance
      } else if (effectiveDist < secondMinDistance) {
        secondMinDistance = effectiveDist
      }
    }

    // Only accept if strictly within threshold AND completely unambiguous (no tie)
    if (minDistance <= maxThreshold && minDistance < secondMinDistance && bestMatch) {
      return bestMatch
    }
  }

  // When unsure, return null rather than making an unsafe medical guess
  return null
}
