import { makeSpace, ROOM_PRESETS, type RoomType, type SpaceInput } from '@/lib/retail/estimate'
import { classifyVoiceTokens, extractNumbers } from './numbers'
import { normalizeVoiceText } from './text'

type Subject = RoomType | 'house'

const ROOM_WORDS: [Subject, string][] = [
  ['house', 'मकान घर प्लॉट प्लाट हाउस house plot makaan makan ghar'],
  ['bathroom', 'बाथरूम बाथरुम बाथरूम्स बाथरुम्स बाथ गुसलखाना bathroom bathrooms bath'],
  ['toilet', 'टॉयलेट टायलेट लैट्रिन शौचालय toilet toilets'],
  ['kitchen', 'किचन किचेन रसोई रसोईघर kitchen rasoi rasoyi rasoni'],
  ['bedroom', 'कमरे कमरा कमरों बेडरूम बेडरुम बेड रूम रुम bedroom bedrooms bed room rooms'],
  ['living', 'बैठक लिविंग लॉबी हॉल हाल living hall lobby'],
  ['drawing', 'ड्राइंग ड्राइंगरूम ड्रॉइंग drawing'],
  ['dining', 'डाइनिंग भोजन dining'],
  ['balcony', 'बालकनी बाल्कनी छज्जा balcony'],
  ['porch', 'पोर्च बरामदा बरांडा porch'],
  ['garage', 'गैराज गैरेज garage'],
  ['parking', 'पार्किंग parking'],
  ['terrace', 'छत टेरेस terrace'],
  ['store', 'स्टोर भंडार store'],
  ['utility', 'यूटिलिटी utility'],
  ['corridor', 'गलियारा कॉरिडोर गैलरी corridor gallery'],
  ['staircase', 'सीढी सीढियां सीढियों सीढियाँ सिढी जीना stair stairs staircase'],
  ['other', 'जगह एरिया area'],
]
const SUBJECTS = new Map<string, Subject>()
for (const [type, words] of ROOM_WORDS) for (const word of words.split(' ')) SUBJECTS.set(normalizeVoiceText(word), type)

const words = (list: string) => new Set(list.split(' ').map(normalizeVoiceText))
/** "ड्राइंग रूम", "बाथ रूम", "store room": the second word only completes the first. */
const ROOM_SUFFIX = words('रूम रुम room rooms कमरा कमरे')
const BY = words('बाई by x गुणा')
const FEET = words('फीट फिट फुट feet foot ft')
const METRE = words('मीटर meter metre meters m')
const INCH = words('इंच inch inches')
const LONG = words('लंबा लंबी लम्बा लम्बी लंबाई लम्बाई long length')
const WIDE = words('चौड़ा चौड़ी चौड़ाई wide width')
const HIGH = words('ऊंचा ऊंची ऊंचाई ऊँचाई height high तक')
const STEP = words('स्टेप स्टेप्स पायदान सीढ़ी सीढ़ियां step steps')
const LINK = words('का के की वाला वाले वाली ka ke ki')
const FILLER = words('ka ke ki mein hai aur का के की में है हैं हो नाप साइज size लगभग करीब और वो यह बड़ा बड़े बड़ी छोटा छोटे छोटी मेन अटैच')
const GROUND = words('ग्राउंड ground नीचे')
const STOREY = words('मंजिल मंज़िल फ्लोर floor तल')
const ORDINALS = new Map([['पहली', 1], ['पहले', 1], ['first', 1], ['दूसरी', 2], ['दूसरे', 2], ['second', 2], ['तीसरी', 3], ['तीसरे', 3], ['third', 3]])

export interface HouseParseResult {
  houseLengthFt: number | null
  houseWidthFt: number | null
  spaces: SpaceInput[]
  warnings: string[]
  matched: boolean
}

interface Measure { feet: number; raw: number; start: number; end: number; unit: boolean }
interface Mention { type: Subject; start: number; end: number; count: number; dims: [number, number] | null; tileHeight: number | null; floorNo: number; stairWidth?: number; stairSteps?: number; tread?: number; riser?: number }

/**
 * Turns a spoken house description into rooms with dimensions. Speech engines return no
 * punctuation, so rooms are found from word order alone; full stops help only when typed.
 * Values that were not spoken use room-type defaults and are flagged as assumed.
 */
export function parseHouseDescription(text: string, idPrefix = 's'): HouseParseResult {
  const mentions: Mention[] = []
  let floorNo = 0
  const warnings: string[] = []
  const correcting = /(?:नहीं|नही|\bnot\b)/i.test(text)

  for (const sentence of text.split(/[।!?\n]+|\.(?!\d)/)) {
    const classified = classifyVoiceTokens(sentence)
    const t = classified.tokens
    if (t.length === 0) continue

    // Lengths, with feet + inches joined and metres converted.
    const measures: Measure[] = []
    for (const n of extractNumbers(classified)) {
      const next = t[n.end + 1] ?? ''
      const last = measures[measures.length - 1]
      if (INCH.has(next) && last?.unit && last.end === n.start - 1) {
        last.feet += n.value / 12
        last.end = n.end + 1
      } else if (METRE.has(next)) measures.push({ feet: n.value * 3.28084, raw: n.value, start: n.start, end: n.end + 1, unit: true })
      else if (INCH.has(next)) measures.push({ feet: n.value / 12, raw: n.value, start: n.start, end: n.end + 1, unit: true })
      else measures.push({ feet: n.value, raw: n.value, start: n.start, end: FEET.has(next) ? n.end + 1 : n.end, unit: FEET.has(next) })
    }

    // Size pairs: "12 बाई 10", or "12 फीट लंबा 10 फीट चौड़ा" in either order.
    const pairs: { dims: [number, number]; start: number; end: number; used: boolean }[] = []
    const inPair = new Set<Measure>()
    for (let i = 0; i < measures.length - 1; i++) {
      const [a, b] = [measures[i], measures[i + 1]]
      if (inPair.has(a)) continue
      const between = t.slice(a.end + 1, b.start)
      const afterA = t[a.end + 1] ?? ''
      const afterB = t[b.end + 1] ?? ''
      const beforeA = t[a.start - 1] ?? ''
      const beforeB = t[b.start - 1] ?? ''
      let dims: [number, number] | null = null
      let end = b.end
      if (between.length === 1 && BY.has(between[0])) dims = [a.feet, b.feet]
      else if (between.length <= 4 && LONG.has(afterA) && WIDE.has(afterB)) { dims = [a.feet, b.feet]; end++ }
      else if (between.length <= 4 && WIDE.has(afterA) && LONG.has(afterB)) { dims = [b.feet, a.feet]; end++ }
      else if (between.length <= 4 && LONG.has(beforeA) && WIDE.has(beforeB)) dims = [a.feet, b.feet]
      if (dims && dims[0] > 0 && dims[1] > 0) {
        pairs.push({ dims, start: a.start, end, used: false })
        inPair.add(a).add(b)
      }
    }
    const single = measures.filter((m) => !inPair.has(m))
    const isSize = (index: number) => pairs.some((p) => index >= p.start && index <= p.end)

    // Rooms, in the order spoken.
    const found: Mention[] = []
    for (let i = 0; i < t.length; i++) {
      if (GROUND.has(t[i])) floorNo = 0
      else if (STOREY.has(t[i + 1] ?? '') && ORDINALS.has(t[i])) floorNo = ORDINALS.get(t[i])!
      const type = SUBJECTS.get(t[i])
      if (!type || isSize(i)) continue
      const start = i
      if (type !== 'bedroom' && ROOM_SUFFIX.has(t[i + 1] ?? '')) i++
      else if (type === 'bedroom' && ROOM_SUFFIX.has(t[i + 1] ?? '') && !ROOM_SUFFIX.has(t[i])) i++
      found.push({ type, start, end: i, count: 1, dims: null, tileHeight: null, floorNo })
    }

    // Give each size to the room it belongs to.
    const onlyFiller = (from: number, to: number) => t.slice(from, to).every((w) => FILLER.has(w))
    for (const pair of pairs) {
      const before = [...found].reverse().find((r) => r.end < pair.start)
      const after = found.find((r) => r.start > pair.end)
      const touchesBefore = before && !before.dims && onlyFiller(before.end + 1, pair.start)
      const strictBefore = touchesBefore && !t.slice(before.end + 1, pair.start).some((w) => w === 'है' || w === 'हैं')
      const linkedAfter = after && LINK.has(t[pair.end + 1] ?? '') && !pairs.some((p) => p.start > pair.end && p.start < after.start)
      const target = correcting && before && t.slice(before.end + 1, pair.start).some((w) => words('नहीं नही not').has(w))
        ? before : strictBefore ? before : linkedAfter ? after : touchesBefore ? before : after && after.start - pair.end <= 3 ? after : before && !before.dims ? before : null
      if (target) {
        target.dims = pair.dims
        pair.used = true
        // "एक दस बाई दस का कमरा": the count comes before the size.
        const lead = single.find((m) => m.end === pair.start - 1 && !m.unit)
        if (target === after && lead) target.count = lead.raw
      }
    }
    for (const room of found) {
      const lead = single.find((m) => !m.unit && m.end < room.start && room.start - m.end <= 2 && onlyFiller(m.end + 1, room.start))
      if (lead) room.count = lead.raw
    }

    for (const m of single) {
      const near = t.slice(m.end + 1, m.end + 3)
      const lead = t.slice(Math.max(0, m.start - 3), m.start)
      const owner = [...found].reverse().find((r) => r.end < m.start)
      const widthWords = WIDE.has(near[0] ?? '') || lead.some((w) => WIDE.has(w))
      if (owner?.type === 'staircase') {
        const prior = t[m.start - 1] ?? ''
        if (STEP.has(near[0] ?? '') && Number.isInteger(m.raw) && m.raw > 0 && m.raw <= 200 && !m.unit) owner.stairSteps = m.raw
        else if (widthWords && m.unit) owner.stairWidth = m.feet
        else if (m.unit && words('पायदान ट्रेड tread').has(prior)) owner.tread = m.feet
        else if (m.unit && words('ऊंचाई ऊँचाई राइजर riser height').has(prior)) owner.riser = m.feet
      } else if (m.unit && (HIGH.has(near[0] ?? '') || lead.some((w) => HIGH.has(w))) && owner && owner.type !== 'house') owner.tileHeight = m.feet
    }
    mentions.push(...found)
  }

  const spaces: SpaceInput[] = []
  let seq = 0
  const nextId = () => `${idPrefix}${++seq}`
  let houseLengthFt: number | null = null
  let houseWidthFt: number | null = null
  const totalOf = new Map<Subject, number>()
  const rooms = mentions.filter((m) => {
    if (m.type === 'house') {
      if (m.dims && houseLengthFt === null) [houseLengthFt, houseWidthFt] = m.dims
      return false
    }
    // "जगह" is a room only when it was given a size.
    if (m.type === 'staircase' || (m.type === 'other' && !m.dims)) return false
    if (!Number.isInteger(m.count) || m.count < 1 || m.count > 80) { warnings.push('कमरों की संख्या ठीक से नहीं समझी — संख्या जांचें'); return false }
    totalOf.set(m.type, (totalOf.get(m.type) ?? 0) + m.count)
    return true
  })

  const numbered = new Map<Subject, number>()
  for (const room of rooms) {
    const type = room.type as RoomType
    for (let c = 0; c < room.count; c++) {
      if (spaces.length >= 80) {
        warnings.push('बहुत ज़्यादा कमरे हैं — कृपया अलग-अलग जोड़ें')
        break
      }
      const index = (numbered.get(type) ?? 0) + 1
      numbered.set(type, index)
      const name = (totalOf.get(type) ?? 1) > 1 ? `${ROOM_PRESETS[type].hi} ${index}` : ROOM_PRESETS[type].hi
      const round = (n: number) => n
      const space = room.dims
        ? makeSpace(type, { id: nextId(), name, lengthFt: round(room.dims[0]), widthFt: round(room.dims[1]), assumed: false })
        : makeSpace(type, { id: nextId(), name, assumed: true })
      space.floorNo = room.floorNo
      if (room.tileHeight && room.tileHeight <= 50) {
        space.wallMode = 'partial'
        space.wallHeightFt = round(room.tileHeight)
      }
      if (space.wallMode !== 'none' && room.tileHeight == null) { space.assumed = true; warnings.push(`${name}: दीवार की ऊंचाई अनुमानित है`) }
      spaces.push(space)
    }
  }

  for (const [index, room] of mentions.filter((m) => m.type === 'staircase').entries()) {
    const steps = room.stairSteps ?? 16
    const stair = makeSpace('staircase', { id: nextId(), name: `सीढ़ी ${index + 1}` })
    stair.stairs = { ...stair.stairs!, widthFt: room.stairWidth ?? 4, steps, risers: steps + 1, treadDepthFt: room.tread ?? 1, riserHeightFt: room.riser ?? 0.67 }
    stair.assumed = room.stairWidth == null || room.stairSteps == null || room.tread == null || room.riser == null
    if (stair.assumed) warnings.push(`${stair.name}: चौड़ाई, स्टेप, पायदान या राइजर की नाप अनुमानित है, जांचें`)
    stair.floorNo = room.floorNo
    spaces.push(stair)
  }

  const matched = spaces.length > 0 || houseLengthFt !== null
  if (!matched) warnings.push('कमरों की जानकारी नहीं मिली — नीचे से कमरा जोड़ें')
  if (spaces.some((s) => s.assumed)) warnings.push('जिन कमरों की नाप नहीं बोली गई, उनमें अनुमानित नाप लगी है — जांच कर ठीक करें')
  return { houseLengthFt, houseWidthFt, spaces, warnings, matched }
}
