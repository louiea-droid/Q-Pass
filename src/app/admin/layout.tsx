import { requireStaff } from '@/lib/guard'
import AdminHeader from './AdminHeader'
import AdminSidebar from './AdminSidebar'

// Phones and tablets: header on top, menu floating at the bottom. Computers: the sidebar beside the page.
export default async function AdminLayout({ children }: LayoutProps<'/admin'>) {
  const staff = await requireStaff('admin')
  return (
    <>
      <AdminHeader staff={staff} />
      <div className="flex flex-1">
        <AdminSidebar staff={staff} />
        <main className="mx-auto flex w-full min-w-0 max-w-6xl flex-1 flex-col gap-5 px-4 pt-4 pb-32 sm:px-6 sm:pt-6 lg:pb-12">{children}</main>
      </div>
    </>
  )
}
