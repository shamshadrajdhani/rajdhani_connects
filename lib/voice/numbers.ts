import { normalizeVoiceText, splitDigitLetterRuns } from './text'

export type NumberToken =
  | { kind: 'number'; value: number; raw: string }
  | { kind: 'modifier'; value: number; raw: string }
  | { kind: 'scale'; value: number; raw: string }
  | { kind: 'fraction'; value: number; raw: string }
  | { kind: 'word'; raw: string }

const WORDS_0_99: [number, string[]][] = [
  [0, ['शून्य', 'जीरो']],
  [1, ['एक']],
  [2, ['दो']],
  [3, ['तीन']],
  [4, ['चार']],
  [5, ['पांच', 'पच']],
  [6, ['छह', 'छः', 'छे']],
  [7, ['सात']],
  [8, ['आठ']],
  [9, ['नौ']],
  [10, ['दस']],
  [11, ['ग्यारह']],
  [12, ['बारह']],
  [13, ['तेरह']],
  [14, ['चौदह']],
  [15, ['पंद्रह', 'पन्द्रह']],
  [16, ['सोलह']],
  [17, ['सत्रह']],
  [18, ['अठारह']],
  [19, ['उन्नीस']],
  [20, ['बीस']],
  [21, ['इक्कीस']],
  [22, ['बाईस']],
  [23, ['तेईस']],
  [24, ['चौबीस']],
  [25, ['पच्चीस']],
  [26, ['छब्बीस']],
  [27, ['सत्ताईस']],
  [28, ['अट्ठाईस']],
  [29, ['उनतीस', 'उनतीस']],
  [30, ['तीस']],
  [31, ['इकतीस', 'इकत्तीस']],
  [32, ['बत्तीस']],
  [33, ['तैंतीस', 'तेंतीस']],
  [34, ['चौंतीस', 'चौतीस']],
  [35, ['पैंतीस', 'पैतीस']],
  [36, ['छत्तीस']],
  [37, ['सैंतीस', 'सैतीस']],
  [38, ['अड़तीस', 'अडतीस']],
  [39, ['उनतालीस', 'उनचालीस']],
  [40, ['चालीस']],
  [41, ['इकतालीस', 'इकतालीस']],
  [42, ['बयालीस']],
  [43, ['तैंतालीस', 'तेंतालीस']],
  [44, ['चवालीस', 'चौवालीस']],
  [45, ['पैंतालीस', 'पैतालीस']],
  [46, ['छियालीस']],
  [47, ['सैंतालीस', 'सैतालीस']],
  [48, ['अड़तालीस', 'अडतालीस']],
  [49, ['उनचास', 'उन्चास']],
  [50, ['पचास']],
  [51, ['इक्यावन']],
  [52, ['बावन']],
  [53, ['तिरपन']],
  [54, ['चौवन']],
  [55, ['पचपन']],
  [56, ['छप्पन']],
  [57, ['सत्तावन']],
  [58, ['अट्ठावन', 'अठावन']],
  [59, ['उनसठ']],
  [60, ['साठ']],
  [61, ['इकसठ']],
  [62, ['बासठ']],
  [63, ['तिरसठ']],
  [64, ['चौंसठ', 'चौसठ']],
  [65, ['पैंसठ', 'पैसठ']],
  [66, ['छियासठ']],
  [67, ['सड़सठ', 'सडसठ']],
  [68, ['अड़सठ', 'अडसठ']],
  [69, ['उनहत्तर']],
  [70, ['सत्तर']],
  [71, ['इकहत्तर']],
  [72, ['बहत्तर']],
  [73, ['तिहत्तर']],
  [74, ['चौहत्तर']],
  [75, ['पचहत्तर']],
  [76, ['छिहत्तर']],
  [77, ['सतहत्तर']],
  [78, ['अठहत्तर']],
  [79, ['उन्नासी', 'उन्यासी']],
  [80, ['अस्सी']],
  [81, ['इक्यासी']],
  [82, ['बयासी']],
  [83, ['तिरासी']],
  [84, ['चौरासी']],
  [85, ['पचासी']],
  [86, ['छियासी']],
  [87, ['सत्तासी']],
  [88, ['अट्ठासी', 'अठासी']],
  [89, ['नवासी']],
  [90, ['नब्बे']],
  [91, ['इक्यानबे', 'इक्यानवे']],
  [92, ['बानबे', 'बानवे']],
  [93, ['तिरानबे', 'तिरानवे']],
  [94, ['चौरानबे', 'चौरानवे']],
  [95, ['पंचानबे', 'पंचानवे']],
  [96, ['छियानबे', 'छियानवे']],
  [97, ['सत्तानबे', 'सत्तानवे']],
  [98, ['अट्ठानबे', 'अट्ठानवे']],
  [99, ['निन्यानबे', 'निन्यानवे']],
]

const NUMBER_WORDS = new Map<string, number>()
for (const [value, words] of WORDS_0_99) {
  for (const word of words) NUMBER_WORDS.set(normalizeVoiceText(word), value)
}

// Modifiers add to the following number: साढ़े तीन = 3.5, सवा दो = 2.25, पौने दो = 1.75.
const MODIFIERS = new Map<string, number>([
  ['साढे', 0.5],
  ['सवा', 0.25],
  ['पौने', -0.25],
])

// Fixed fractions: डेढ़ = 1.5, ढाई = 2.5, आधा = 0.5.
const FRACTIONS = new Map<string, number>([
  ['डेढ', 1.5],
  ['ढाई', 2.5],
  ['आधा', 0.5],
  ['आधी', 0.5],
  ['अाढा', 0.5],
])

const SCALES = new Map<string, number>([
  ['सौ', 100],
  ['सैकडा', 100],
  ['हजार', 1000],
  ['लाख', 100000],
  ['करोड', 10000000],
  ['hundred', 100],
  ['thousand', 1000],
  ['lakh', 100000],
  ['crore', 10000000],
])

// "जोड़ दो", "कर दो", "हटा दो" — here "दो" is the verb "give/do", not the number two.
const VERB_STEMS = new Set([
  'जोड', 'कर', 'हटा', 'रख', 'बता', 'दिखा', 'लगा', 'दे', 'ले', 'बना', 'छोड', 'भेज', 'जमा', 'काट', 'घटा', 'बढा', 'मिला', 'कम', 'ज्यादा', 'सुन', 'पढ', 'खोल', 'बंद',
])

function isVerbDo(prevWord: string | undefined, word: string) {
  if (word !== 'दो' && word !== 'दे' && word !== 'दोनो') return false
  if (!prevWord) return false
  return VERB_STEMS.has(prevWord)
}

function classifyWord(word: string, prevWord: string | undefined): NumberToken {
  if (/^\d+(\.\d+)?$/.test(word)) return { kind: 'number', value: Number(word), raw: word }
  if (isVerbDo(prevWord, word)) return { kind: 'word', raw: word }
  const modifier = MODIFIERS.get(word)
  if (modifier !== undefined) return { kind: 'modifier', value: modifier, raw: word }
  const fraction = FRACTIONS.get(word)
  if (fraction !== undefined) return { kind: 'fraction', value: fraction, raw: word }
  const scale = SCALES.get(word)
  if (scale !== undefined) return { kind: 'scale', value: scale, raw: word }
  const number = NUMBER_WORDS.get(word)
  if (number !== undefined) return { kind: 'number', value: number, raw: word }
  return { kind: 'word', raw: word }
}

export interface ClassifiedTokens {
  tokens: string[]
  classified: NumberToken[]
}

export function classifyVoiceTokens(text: string): ClassifiedTokens {
  const tokens = splitDigitLetterRuns(normalizeVoiceText(text)).split(' ').filter(Boolean)
  const classified = tokens.map((word, i) => classifyWord(word, i > 0 ? tokens[i - 1] : undefined))
  return { tokens, classified }
}

/** Evaluates a contiguous run of number words, e.g. [साढे, तीन, सौ] → 350. */
export function parseNumberRun(run: NumberToken[]): number | null {
  if (run.length === 0) return null
  let total = 0
  let current = 0
  let modifier: number | null = null
  let sawAny = false
  for (const token of run) {
    if (token.kind === 'word') continue
    if (token.kind === 'modifier') {
      modifier = token.value
      continue
    }
    if (token.kind === 'number') {
      if (modifier !== null) {
        const base = token.value + modifier
        if (base <= 0) return null
        if (current !== 0) {
          total += current
        }
        current = base
        modifier = null
      } else {
        if (current !== 0) {
          total += current
          current = 0
        }
        current = token.value
      }
      sawAny = true
      continue
    }
    if (token.kind === 'fraction') {
      if (current !== 0) {
        total += current
        current = 0
      }
      current = token.value
      modifier = null
      sawAny = true
      continue
    }
    if (token.kind === 'scale') {
      let base = current
      if (base === 0) base = 1
      if (modifier !== null) {
        base += modifier
        modifier = null
      }
      if (base <= 0) return null
      total += base * token.value
      current = 0
      sawAny = true
    }
  }
  if (!sawAny) return null
  if (current !== 0) total += current
  return total
}

export interface SpokenNumber {
  value: number
  raw: string
  /** Index range in the classified token array. */
  start: number
  end: number
}

/** Finds each number phrase in the transcript with the tokens it occupies. */
export function extractNumbers(classified: ClassifiedTokens): SpokenNumber[] {
  const out: SpokenNumber[] = []
  let run: NumberToken[] = []
  let start = 0
  const flush = (end: number) => {
    if (run.length === 0) return
    const value = parseNumberRun(run)
    if (value !== null) out.push({ value, raw: run.map((t) => t.raw).join(' '), start, end })
    run = []
  }
  classified.classified.forEach((token, i) => {
    if (token.kind === 'word') {
      flush(i - 1)
      return
    }
    // "एक दस बाई दस" = count 1 then size 10×10: two number words in a row without a scale
    // word between them are separate numbers, not one summed number.
    const last = run[run.length - 1]
    if (token.kind === 'number' && last && (last.kind === 'number' || last.kind === 'fraction')) {
      flush(i - 1)
    }
    if (run.length === 0) start = i
    run.push(token)
  })
  flush(classified.classified.length - 1)
  return out
}

/** Parses a standalone spoken number such as "साढ़े तीन सौ" or "पंद्रह सौ". */
export function parseSpokenNumber(text: string): number | null {
  const { classified } = classifyVoiceTokens(text)
  return parseNumberRun(classified)
}

/** Value of the first number in a phrase, or null. */
export function firstSpokenNumber(text: string): number | null {
  const numbers = extractNumbers(classifyVoiceTokens(text))
  return numbers[0]?.value ?? null
}
