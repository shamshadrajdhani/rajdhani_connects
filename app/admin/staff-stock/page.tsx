import Link from 'next/link'
import { requireAdmin } from '@/lib/server/auth'
import { staffCan } from '@/lib/retail/access'
import { listInventory } from '@/lib/server/retail-products'
import { UNIT_LABELS } from '@/lib/retail/types'
import { adminLogoutAction } from '../actions'
export const dynamic='force-dynamic'
export default async function StaffStock(){
 const admin=await requireAdmin({staffCapability:'stock'})
 const rows=await listInventory()
 return <main className="mx-auto max-w-3xl p-4 space-y-4 bg-lux-canvas min-h-screen">
 <nav className="flex justify-between items-center gap-2"><h1 className="text-2xl font-extrabold">स्टॉक</h1>{staffCan(admin.retailAccess??'full','sell')&&<Link href="/admin/staff-counter" className="font-bold underline">बिल बनाएं</Link>}<form action={adminLogoutAction}><button className="rounded-xl border px-4 py-2 font-bold">बाहर निकलें</button></form></nav>
 {rows.map((r,i)=><article key={i} className="rounded-xl border bg-lux-card p-3 flex items-center justify-between gap-3"><span>{r.name}</span><b>{r.stockQty} {UNIT_LABELS[r.pricingUnit].hi}</b></article>)}
 </main>
}
