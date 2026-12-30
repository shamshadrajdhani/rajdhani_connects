import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireAdmin } from '@/lib/server/auth'
import { queryOne } from '@/lib/server/db'
import { getInvoice } from '@/lib/server/billing'
import { formatINR } from '@/lib/retail/money'
import { adminLogoutAction } from '../../../actions'
export const dynamic='force-dynamic'
export default async function StaffReceipt({params}:{params:Promise<{id:string}>}){
 const admin=await requireAdmin({staffCapability:'sell'})
 const id=Number((await params).id)
 if(!Number.isSafeInteger(id)||id<=0||!await queryOne('SELECT id FROM invoices WHERE id=? AND created_by_admin_id=?',[id,admin.adminId]))notFound()
 const invoice=await getInvoice(id)
 if(!invoice)notFound()
 return <main className="mx-auto max-w-xl p-4 space-y-4 min-h-screen bg-lux-canvas">
 <h1 className="text-2xl font-extrabold">बिल {invoice.invoiceNumber}</h1><p className="font-bold">{invoice.status==='cancelled'?'रद्द':'बिल बन गया'}</p>
 <section className="rounded-2xl border p-4 space-y-3 bg-lux-card">{invoice.items.map(i=><div key={i.id} className="flex justify-between gap-3 border-b pb-2"><span>{i.productName}<br/>{i.quantity} {i.unit} · {i.areaRateSqft!=null?`${i.coverageSqft} वर्ग फुट`:''} × {formatINR(i.areaRateSqft??i.rate)}{i.areaRateSqft!=null?' / वर्ग फुट':''}</span><b>{formatINR(i.lineAmount)}</b></div>)}
 {([['लोडिंग',invoice.loadingCharge],['ट्रांसपोर्ट',invoice.transportCharge],['उतराई',invoice.unloadingCharge]] as const).filter(([,v])=>v>0).map(([label,v])=><div key={label} className="flex justify-between"><span>{label}</span><b>{formatINR(v)}</b></div>)}
 <div className="flex justify-between text-xl font-extrabold"><span>कुल</span><span>{formatINR(invoice.totalAmount)}</span></div><p>मिले: {formatINR(invoice.receivedAmount)}</p></section>
 <Link href="/admin/staff-counter" className="block rounded-2xl bg-lux-ink text-white text-center p-4 font-bold">नया बिल बनाएं</Link>
 <form action={adminLogoutAction}><button className="rounded-xl border px-4 py-2 font-bold">बाहर निकलें</button></form></main>
}
