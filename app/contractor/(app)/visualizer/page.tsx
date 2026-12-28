import type { Metadata } from 'next'
import { PageHeader } from '@/components/contractor/layout/page-header'
import { VisualizerModes } from '@/components/contractor/visualizer/visualizer-modes'
import { CartHeaderButton } from '@/components/contractor/cart/cart-controls'
import { getProductCatalogue } from '@/lib/server/contractor-app'

export const metadata: Metadata = { title: 'Visualizer – Rajdhani Connects' }

export default async function VisualizerPage() {
  const { products } = await getProductCatalogue()
  return (
    <>
      <PageHeader title="Visualizer" subtitle="Explore 3D rooms or try tiles on your own photo" action={<CartHeaderButton />} />
      <VisualizerModes products={products.filter((p) => p.texture)} />
    </>
  )
}
