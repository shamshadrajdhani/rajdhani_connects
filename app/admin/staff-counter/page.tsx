import { listBillingLots } from '@/lib/server/retail-lots'
import Link from 'next/link'
import { requireAdmin } from '@/lib/server/auth'
import { staffCan } from '@/lib/retail/access'
import { listSellableProducts,listCategories } from '@/lib/server/retail-products'
import { getRetailSettings } from '@/lib/server/retail-settings'
import { QuickBilling } from '@/components/admin/retail/quick-billing'
import { adminLogoutAction } from '../actions'
export const dynamic='force-dynamic'
export default async function StaffCounterPage(){
 const admin=await requireAdmin({staffCapability:'sell'})
 const [products,categories,settings]=await Promise.all([listSellableProducts(),listCategories(),getRetailSettings()])
 const safe=products.map(p=>({...p,purchasePrice:0,rewardPoints:null,textureUrl:null,description:null,schemeLabel:null}))
 return <main className="mx-auto max-w-4xl p-4 space-y-4 bg-lux-canvas min-h-screen">
 <nav className="flex flex-wrap items-center gap-3 justify-between"><b>{admin.name}</b>{staffCan(admin.retailAccess??'full','stock')&&<Link href="/admin/staff-stock" className="font-bold underline">स्टॉक</Link>}<form action={adminLogoutAction}><button className="rounded-xl border px-4 py-2 font-bold">बाहर निकलें</button></form></nav>
 <QuickBilling defaultLoadingCharge={settings.defaultLoadingCharge} staffMode lots={await listBillingLots()} products={safe} categories={categories.filter(c=>c.status==='active')} defaultTaxRatePct={settings.taxEnabled?settings.defaultTaxRatePct:null} initialProductId={null}/>
 </main>
}
