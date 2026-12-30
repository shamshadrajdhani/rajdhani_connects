
import Link from 'next/link'
import { requireAdmin } from '@/lib/server/auth'
import { listInventory } from '@/lib/server/retail-products'
import { inventoryLossTotal,listInventoryLots,listInventoryLosses } from '@/lib/server/retail-lots'
import { InventoryLotsWorkspace } from '@/components/admin/retail/inventory-lots-workspace'
import { formatINR } from '@/lib/retail/money'

export const metadata={title:'बैच, स्लैब और खराब माल — Rajdhani Admin'}
export default async function InventoryLotsPage(){
  await requireAdmin()
  const [inventory,lots,losses,total]=await Promise.all([listInventory(),listInventoryLots(),listInventoryLosses(),inventoryLossTotal()])
  return <div className="flex flex-col gap-4">
    <Link href="/admin/inventory" className="font-bold text-lux-gold">← स्टॉक</Link>
    <header><h1 className="text-3xl font-extrabold text-lux-ink">बैच, शेड और स्लैब</h1><p className="mt-1 text-sm text-lux-muted">अलग-अलग रंग और नाप का हिसाब</p></header>
    <section className="grid grid-cols-2 gap-3"><div className="rounded-2xl bg-lux-card border border-lux-line p-4"><p className="text-sm text-lux-muted">चालू बैच/स्लैब</p><p className="text-2xl font-extrabold">{lots.filter(l=>l.remainingQty>0).length}</p></div><div className="rounded-2xl bg-lux-rose-soft p-4"><p className="text-sm font-bold text-lux-rose">कुल नुकसान (खरीद भाव)</p><p className="text-2xl font-extrabold text-lux-rose">{formatINR(total.lossPaise/100)}</p><p className="text-xs text-lux-muted">{total.count} दर्ज मामले</p></div></section>
    <InventoryLotsWorkspace inventory={inventory} lots={lots} losses={losses}/>
  </div>
}

