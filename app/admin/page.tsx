import { getAdminSession } from '@/lib/server/auth'
import { staffHome } from '@/lib/retail/access'
import { redirect } from 'next/navigation'

export default async function AdminIndexPage() {
  const admin=await getAdminSession()
  if(admin?.retailAccess && admin.retailAccess!=='full')redirect(staffHome(admin.retailAccess))
  redirect('/admin/contractors')
}
