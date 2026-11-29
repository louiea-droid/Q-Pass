import { requireStaff } from '@/lib/guard'
import { listEvents } from '@/lib/store'
import Scanner from './Scanner'
import AdminHeader from '../admin/AdminHeader'
import ScannerShare from '../admin/ScannerShare'

export default async function ScanPage() {
  const staff = await requireStaff('scanner')
  const open = (await listEvents()).filter((e) => e.status === 'open')
  const events = open.map((e) => e.name)
  const categories = Object.fromEntries(open.filter((e) => e.categories.length).map((e) => [e.name, e.categories]))
  return (
    <>
      {/* On computers admins get the usual admin header; phones keep the scanner's own compact bar. */}
      {staff.role === 'admin' && (
        <div className="hidden lg:block">
          <AdminHeader staff={staff} />
        </div>
      )}
      <Scanner events={events} categories={categories} staff={staff} share={staff.role === 'admin' && <ScannerShare iconOnly />} />
    </>
  )
}
