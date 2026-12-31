import { requirePagePlatformAdmin } from '@/lib/platform-admin';
import { AdminShell } from '@/components/domain/admin-shell';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requirePagePlatformAdmin();
  return <AdminShell user={{ name: admin.user.name, email: admin.user.email }}>{children}</AdminShell>;
}
