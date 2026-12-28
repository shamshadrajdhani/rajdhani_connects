import { settings,shared } from '@/lib/server/studio'
import { requireContractor } from '@/lib/server/auth'
import type { Metadata } from 'next'
import { PageHeader } from '@/components/contractor/layout/page-header'
import { VisualizerModes } from '@/components/contractor/visualizer/visualizer-modes'
import { CartHeaderButton } from '@/components/contractor/cart/cart-controls'
import { getProductCatalogue } from '@/lib/server/contractor-app'

export const metadata: Metadata = { title: 'Visualizer – Rajdhani Connects' }

export default async function VisualizerPage() {
  const session=await requireContractor()
  const {products}=await getProductCatalogue()
  const store=await Promise.all([settings(),shared(session.contractorId)]).catch(()=>null)
  const [{specs,templates},saved]=store??[{specs:{} as Record<string,import('@/lib/server/studio').Spec>,templates:[]},[]]
  return (
    <>
      <PageHeader title="Visualizer" subtitle="Explore 3D rooms or try tiles on your own photo" action={<CartHeaderButton />} />
      {!store&&<p>Store sync unavailable. Local editing still works.</p>}<VisualizerModes templates={templates} saved={saved.map(s=>s.plan)} products={products.filter((p) => p.texture).map(p=>({...p,studio:specs[p.id]}))} />
    </>
  )
}
