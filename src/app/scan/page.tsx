import { requireStaff } from '@/lib/guard'
import { listEvents } from '@/lib/store'
import Scanner from './Scanner'
import AdminSidebar from '../admin/AdminSidebar'
import ScannerShare from '../admin/ScannerShare'
import RememberName from '../RememberName'

export default async function ScanPage() {
  const staff = await requireStaff('scanner')
  const open = (await listEvents()).filter((e) => e.status === 'open')
  const events = open.map((e) => e.name)
  const categories = Object.fromEntries(open.filter((e) => e.categories.length).map((e) => [e.name, e.categories]))
  return (
    // On computers admins get the admin sidebar (it hides itself below lg); phones keep the scanner's own compact bar.
    <div className="flex flex-1">
      <RememberName name={staff.name} />
      {staff.role === 'admin' && <AdminSidebar staff={staff} />}
      <div className="min-w-0 flex-1">
        <Scanner events={events} categories={categories} staff={staff} share={staff.role === 'admin' && <ScannerShare iconOnly />} />
      </div>
    </div>
  )
}
