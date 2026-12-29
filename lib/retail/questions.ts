import type { SpaceInput } from './estimate'

export type Diagram = 'length' | 'width' | 'wall-height' | 'door' | 'steps' | 'stair-width' | 'counter' | 'skirting' | 'riser'

export interface GuidedQuestion {
  id: string
  spaceId: string
  spaceName: string
  text: string
  diagram: Diagram
  kind: 'number' | 'yesno'
  unit: string
  shortcuts: number[]
  value: number
  max: number
  apply: (space: SpaceInput, answer: number) => SpaceInput
}

/** Follow-up questions for whatever the description left open, most important first. Yes = 1, no = 0. */
export function guidedQuestions(spaces: SpaceInput[]): GuidedQuestion[] {
  const out: GuidedQuestion[] = []
  for (const s of spaces) {
    const add = (key: string, q: Omit<GuidedQuestion, 'id' | 'spaceId' | 'spaceName' | 'kind' | 'max'> & Partial<Pick<GuidedQuestion, 'kind' | 'max'>>) =>
      out.push({ kind: 'number', max: 200, ...q, id: `${s.id}:${key}`, spaceId: s.id, spaceName: s.name })
    if (s.type === 'staircase' && s.stairs) {
      const stairs = (patch: Partial<NonNullable<SpaceInput['stairs']>>) => (x: SpaceInput): SpaceInput => ({ ...x, assumed: false, stairs: { ...x.stairs!, ...patch } })
      if (s.assumed) {
        add('width', { text: 'सीढ़ी कितने फुट चौड़ी है?', diagram: 'stair-width', unit: 'फुट', shortcuts: [3, 3.5, 4, 5], value: s.stairs.widthFt, max: 50, apply: (x, n) => stairs({ widthFt: n })(x) })
        add('steps', { text: 'सीढ़ी में कितने स्टेप हैं?', diagram: 'steps', unit: 'स्टेप', shortcuts: [12, 16, 18, 20], value: s.stairs.steps, apply: (x, n) => stairs({ steps: Math.round(n), risers: Math.round(n) + 1 })(x) })
      }
      add('riser', { text: 'सीढ़ियों के सामने भी मार्बल लगाना है?', diagram: 'riser', kind: 'yesno', unit: '', shortcuts: [], value: s.stairs.risers > 0 ? 1 : 0, apply: (x, n) => ({ ...x, stairs: { ...x.stairs!, risers: n ? x.stairs!.risers || x.stairs!.steps + 1 : 0 } }) })
      continue
    }
    if (s.assumed) {
      add('length', { text: `${s.name} की लंबाई कितने फुट है?`, diagram: 'length', unit: 'फुट', shortcuts: [6, 8, 10, 12, 14], value: s.lengthFt, max: 500, apply: (x, n) => ({ ...x, lengthFt: n }) })
      add('width', { text: `${s.name} की चौड़ाई कितने फुट है?`, diagram: 'width', unit: 'फुट', shortcuts: [5, 8, 10, 12, 14], value: s.widthFt, max: 500, apply: (x, n) => ({ ...x, widthFt: n, assumed: false }) })
    }
    if (s.type === 'bathroom' || s.type === 'toilet' || (s.type === 'kitchen' && s.wallMode !== 'none')) {
      add('tile-height', { text: `${s.name} में कितनी ऊंचाई तक टाइल लगानी है?`, diagram: 'wall-height', unit: 'फुट', shortcuts: [4, 7, 8, 10], value: s.wallHeightFt, max: 50, apply: (x, n) => ({ ...x, wallHeightFt: n, wallMode: n > 0 ? 'full' : 'none' }) })
      add('door', { text: `${s.name} का दरवाज़ा कितने फुट चौड़ा है?`, diagram: 'door', unit: 'फुट', shortcuts: [2.5, 3, 3.5], value: s.deductions.find((d) => d.kind === 'door')?.widthFt ?? 2.5, max: 20, apply: (x, n) => ({ ...x, deductions: [...x.deductions.filter((d) => d.kind !== 'door'), ...(n > 0 ? [{ kind: 'door' as const, widthFt: n, heightFt: 7, count: 1 }] : [])] }) })
    }
    if (s.type === 'kitchen') {
      add('counter', { text: 'किचन का प्लेटफॉर्म कुल कितने फुट लंबा है?', diagram: 'counter', unit: 'फुट', shortcuts: [6, 8, 10, 14], value: s.counterLengthFt, apply: (x, n) => ({ ...x, counter: n > 0, counterLengthFt: n, backsplash: n > 0, backsplashLengthFt: n }) })
    }
    if (['bedroom', 'living', 'drawing', 'dining'].includes(s.type)) {
      add('skirting', { text: `${s.name} में दीवार के नीचे स्कर्टिंग लगानी है?`, diagram: 'skirting', kind: 'yesno', unit: '', shortcuts: [], value: s.skirting ? 1 : 0, apply: (x, n) => ({ ...x, skirting: n === 1 }) })
    }
  }
  return out
}
