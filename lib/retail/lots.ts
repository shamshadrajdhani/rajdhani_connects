
import type { PricingUnit } from './types'

export function lotMilli(value: number): number {
  if (!Number.isFinite(value) || value < 0 || value > 10_000_000) throw new Error('मात्रा ठीक नहीं है')
  return Math.round(value * 1000)
}

export function slabQuantity(lengthFt: number, widthFt: number, unit: PricingUnit) {
  if (!Number.isFinite(lengthFt) || !Number.isFinite(widthFt) || lengthFt <= 0 || widthFt <= 0 || lengthFt > 100 || widthFt > 100) throw new Error('स्लैब की नाप ठीक नहीं है')
  if (unit === 'piece' || unit === 'slab') return 1
  if (unit === 'sqft') return lotMilli(lengthFt * widthFt) / 1000
  if (unit === 'sqm') return lotMilli(lengthFt * widthFt * 0.09290304) / 1000
  throw new Error('मार्बल स्लैब के लिए वर्ग फुट, वर्ग मीटर या स्लैब इकाई चुनें')
}

type Lot = { id: number; remainingQty: number }

/** Returns exactly one eligible physical lot, or unassigned stock; never combines shades. */
export function planLotSale(current: number, quantity: number, lots: Lot[], requestedLotId?: number | null): { ok: true; lotId: number | null } | { ok: false; error: string } {
  const total = lotMilli(current)
  const qty = lotMilli(quantity)
  const assigned = lots.reduce((n, l) => n + lotMilli(l.remainingQty), 0)
  if (assigned > total) return { ok: false, error: 'बैच का हिसाब स्टॉक से नहीं मिल रहा — पहले स्टॉक जांचें' }
  if (qty <= 0 || qty > total) return { ok: false, error: 'इतना स्टॉक नहीं है' }
  if(requestedLotId!=null){const chosen=lots.find(l=>l.id===requestedLotId);return chosen&&lotMilli(chosen.remainingQty)>=qty?{ok:true,lotId:chosen.id}:{ok:false,error:'चुने हुए बैच / स्लैब में पर्याप्त माल नहीं है।'}}
  if (qty <= total - assigned) return { ok: true, lotId: null }
  const match = [...lots].sort((a, b) => a.id - b.id).find(l => lotMilli(l.remainingQty) >= qty)
  if (match) return { ok: true, lotId: match.id }
  return { ok: false, error: 'एक ही बैच/स्लैब में इतनी मात्रा नहीं है। अलग शेड मिलाने से बचें — स्टॉक जांचें।' }
}

