import { makeSpace, ROOM_PRESETS, type RoomType, type SpaceInput } from '@/lib/retail/estimate'
import { classifyVoiceTokens, extractNumbers, type SpokenNumber } from './numbers'
import { normalizeVoiceText } from './text'

const ROOM_WORDS: { type: RoomType; words: string[] }[] = [
  { type: 'bathroom', words: ['बाथरूम', 'बाथरुम', 'बाथरुम्स', 'टॉयलेट', 'टायलेट', 'शौचालय', 'bathroom', 'toilet'] },
  { type: 'kitchen', words: ['किचन', 'किचेन', 'रसोई', 'kitchen'] },
  { type: 'bedroom', words: ['कमरे', 'कमरा', 'कमरों', 'बेडरूम', 'बेडरुम', 'रूम', 'bedroom', 'room'] },
  { type: 'living', words: ['बैठक', 'लिविंग', 'ड्राइंग', 'ड्राइंगरूम', 'drawing', 'living'] },
  { type: 'dining', words: ['डाइनिंग', 'भोजन', 'dining'] },
  { type: 'balcony', words: ['बालकनी', 'बाल्कनी', 'balcony'] },
  { type: 'porch', words: ['पोर्च', 'बरामदा', 'porch'] },
  { type: 'parking', words: ['पार्किंग', 'गैराज', 'गैरेज', 'parking', 'garage'] },
  { type: 'terrace', words: ['छत', 'टेरेस', 'terrace'] },
  { type: 'store', words: ['स्टोर', 'भंडार', 'store'] },
  { type: 'utility', words: ['यूटिलिटी', 'utility'] },
  { type: 'corridor', words: ['गलियारा', 'कॉरिडोर', 'corridor'] },
  { type: 'other', words: ['जगह', 'एरिया', 'area'] },
]

const STAIR_WORDS = ['सीढी', 'सीढियां', 'सीढियों', 'सिढी', 'स्टेप', 'स्टेप्स', 'सीढ', 'stair', 'stairs', 'staircase']

const FEET_WORDS = new Set(['फीट', 'फिट', 'feet', 'foot', 'ft'])

function isStairSegment(segment: string) {
  return STAIR_WORDS.some((w) => segment.includes(w))
}

function findRoomType(segmentTokens: string[]): { type: RoomType; index: number } | null {
  for (const group of ROOM_WORDS) {
    for (let i = 0; i < segmentTokens.length; i++) {
      if (group.words.includes(segmentTokens[i])) return { type: group.type, index: i }
    }
  }
  return null
}

function findDimPair(segmentTokens: string[], numbers: SpokenNumber[]): { pair: [number, number]; indices: Set<number> } | null {
  for (let i = 0; i < numbers.length - 1; i++) {
    const a = numbers[i]
    const b = numbers[i + 1]
    const between = segmentTokens.slice(a.end + 1, b.start)
    if (between.length <= 2 && between.some((t) => t === 'बाई' || t === 'by' || t === 'x') && a.value > 0 && b.value > 0) {
      const indices = new Set<number>()
      for (let k = a.start; k <= b.end; k++) indices.add(k)
      return { pair: [a.value, b.value], indices }
    }
  }
  return null
}

export interface HouseParseResult {
  houseLengthFt: number | null
  houseWidthFt: number | null
  spaces: SpaceInput[]
  warnings: string[]
  matched: boolean
}

/**
 * Turns a spoken house description into rooms with dimensions.
 * Values that were not spoken are created from the room-type defaults and flagged as assumed.
 */
export function parseHouseDescription(text: string, idPrefix = 's'): HouseParseResult {
  const warnings: string[] = []
  const spaces: SpaceInput[] = []
  let idSeq = 0
  const nextId = () => `${idPrefix}${++idSeq}`

  const full = classifyVoiceTokens(text)
  const fullTokens = full.tokens
  const fullNumbers = extractNumbers(full)

  // Overall house length and width: numbers next to लंबा / चौड़ा.
  let houseLengthFt: number | null = null
  let houseWidthFt: number | null = null
  for (const n of fullNumbers) {
    const following = fullTokens.slice(n.end + 1, n.end + 3)
    if (houseLengthFt === null && following.some((t) => t === 'लंबा' || t === 'लंबी' || t === 'लम्बा')) houseLengthFt = n.value
    if (houseWidthFt === null && following.some((t) => t === 'चौडा' || t === 'चौडी' || t === 'चौड़ा' || t === 'चौड़ी')) houseWidthFt = n.value
  }

  // Split into sentences, then into room segments.
  const sentences = text
    .split(/[।.!?\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)

  let stairWidth: number | null = null
  let stairSteps: number | null = null
  let stairMentioned = false

  for (const sentence of sentences) {
    const normalizedSentence = normalizeVoiceText(sentence)
    // Skip the sentence that only describes overall house dimensions.
    const mentionsHouseOnly = (normalizedSentence.includes('मकान') || normalizedSentence.includes('घर')) && (normalizedSentence.includes('लंबा') || normalizedSentence.includes('लंबी') || normalizedSentence.includes('चौडा')) && !normalizedSentence.includes('कमर') && !normalizedSentence.includes('किचन') && !normalizedSentence.includes('रसोई') && !normalizedSentence.includes('बाथरूम') && !normalizedSentence.includes('पोर्च') && !normalizedSentence.includes('सीढ')
    if (mentionsHouseOnly) continue

    const segments = sentence
      .split(/[,;]|\bऔर\b|\bतथा\b|\bफिर\b/)
      .map((s) => s.trim())
      .filter(Boolean)

    for (const segment of segments) {
      const seg = classifyVoiceTokens(segment)
      const segTokens = seg.tokens
      const segNumbers = extractNumbers(seg)
      if (segTokens.length === 0) continue

      if (isStairSegment(segTokens.join(' '))) {
        stairMentioned = true
        for (const n of segNumbers) {
          const after = segTokens.slice(n.end + 1, n.end + 3)
          const before = segTokens.slice(Math.max(0, n.start - 2), n.start)
          const mentionsWidth = segTokens.some((t) => t === 'चौडाई' || t === 'चौड़ाई')
          if (after.some((t) => FEET_WORDS.has(t)) && mentionsWidth && stairWidth === null) stairWidth = n.value
          if (after.some((t) => t === 'स्टेप' || t === 'स्टेप्स' || t.startsWith('सीढ')) || before.some((t) => t === 'स्टेप' || t === 'स्टेप्स')) {
            if (stairSteps === null && Number.isInteger(n.value) && n.value > 0) stairSteps = n.value
          }
        }
        continue
      }

      const room = findRoomType(segTokens)
      if (!room) continue
      if (room.type === 'other' && segTokens.length <= 2) continue

      const dims = findDimPair(segTokens, segNumbers)
      // Count: a leftover number that is not part of the dimension pair, close to the room word.
      const leftovers = segNumbers.filter((n) => !dims?.indices.has(n.start))
      let count = 1
      if (leftovers.length === 1) {
        const n = leftovers[0]
        const distance = Math.min(Math.abs(n.end - room.index), Math.abs(room.index - n.start))
        if (distance <= 4 && n.value >= 1 && n.value <= 20 && Number.isInteger(n.value)) count = n.value
      }
      const preset = ROOM_PRESETS[room.type]
      for (let c = 0; c < Math.min(count, 20); c++) {
        if (spaces.length >= 40) {
          warnings.push('बहुत ज़्यादा कमरे हैं — कृपया अलग-अलग जोड़ें')
          break
        }
        const label = count > 1 ? `${preset.hi} ${c + 1}` : preset.hi
        const space = dims
          ? makeSpace(room.type, { id: nextId(), name: label, lengthFt: dims.pair[0], widthFt: dims.pair[1], assumed: false })
          : makeSpace(room.type, { id: nextId(), name: label, assumed: true })
        if (dims) space.assumed = false
        spaces.push(space)
      }
    }
  }

  if (stairMentioned) {
    const widthFt = stairWidth ?? 4
    const steps = stairSteps ?? 16
    if (stairWidth === null || stairSteps === null) warnings.push('सीढ़ी की चौड़ाई या स्टेप की संख्या नहीं मिली — अनुमानित नाप लगाई है, ठीक करें')
    const stair = makeSpace('staircase', { id: nextId(), name: ROOM_PRESETS.staircase.hi })
    stair.stairs = {
      ...stair.stairs!,
      widthFt,
      steps,
      risers: steps + 1,
    }
    stair.assumed = stairWidth === null || stairSteps === null
    spaces.push(stair)
  }

  const matched = spaces.length > 0 || houseLengthFt !== null || houseWidthFt !== null
  if (!matched) warnings.push('कमरों की जानकारी नहीं मिली — नीचे से कमरा जोड़ें')
  if (spaces.some((s) => s.assumed)) warnings.push('जिन कमरों की नाप नहीं बोली गई, उनमें अनुमानित नाप लगी है — जांच कर ठीक करें')

  return { houseLengthFt, houseWidthFt, spaces, warnings, matched }
}
