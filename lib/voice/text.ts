const DEVANAGARI_DIGITS = '०१२३४५६७८९'

/**
 * Prepares a Hindi / Hinglish voice transcript for keyword matching:
 * Devanagari digits → ASCII, nukta letters → base letters (साढ़े = साढे), lowercase, punctuation removed.
 */
export function normalizeVoiceText(input: string): string {
  if (!input) return ''
  let s = input.normalize('NFC')
  s = s.replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)))
  s = s
    .replace(/ड़/g, 'ड')
    .replace(/ढ़/g, 'ढ')
    .replace(/फ़/g, 'फ')
    .replace(/ज़/g, 'ज')
    .replace(/क़/g, 'क')
    .replace(/ख़/g, 'ख')
    .replace(/ग़/g, 'ग')
    .replace(/थ़/g, 'थ')
    .replace(/द़/g, 'द')
    .replace(/य़/g, 'य')
  s = s.replace(/ँ/g, 'ं').replace(/ॅ/g, '')
  s = s.replace(/[|।,!?;:"“”()\[\]{}\-–—]/g, ' ')
  // A full stop inside a number (2.5) stays; at the end of a word it becomes a separator.
  s = s.replace(/\.(?=\s|$)/g, ' ')
  return s.toLowerCase().replace(/\s+/g, ' ').trim()
}

/** Speech engines sometimes glue digits to words ("2by2", "100sqft"); split them apart. */
export function splitDigitLetterRuns(text: string): string {
  return text
    .replace(/(\d)([a-z\u0900-\u097F])/g, '$1 $2')
    .replace(/([a-z\u0900-\u097F])(\d)/g, '$1 $2')
}

export function voiceTokens(text: string): string[] {
  const normalized = splitDigitLetterRuns(normalizeVoiceText(text))
  return normalized.split(' ').filter(Boolean)
}

const CLAUSE_BREAK = /[।.!?\n]+|\bऔर\b|\bतथा\b/g

/**
 * Splits a spoken house description into clauses. Commas are kept because a single clause may
 * describe the house size and then a room ("मकान 40 फीट लंबा, 45 फीट चौड़ा").
 */
export function splitClauses(input: string): string[] {
  return input
    .split(CLAUSE_BREAK)
    .map((part) => part.replace(/[,;]/g, ' ').trim())
    .filter((part) => part.length > 0)
}

const NUMBER_TRAILING_WORDS = new Set(['बाई', 'by', 'x'])

export { NUMBER_TRAILING_WORDS }
