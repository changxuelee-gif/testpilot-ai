import type { Metadata } from 'next';
import { prisma } from '@/lib/db/prisma';
import { requirePageAuth } from '@/lib/auth/context';
import { ConsoleShell } from '@/components/domain/console-shell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { default: '控制台', template: '%s - TestPilot AI' },
  robots: { index: false, follow: false },
};

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const auth = await requirePageAuth();
  const memberships = await prisma.membership.findMany({
    where: { userId: auth.user.id },
    include: { team: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'asc' },
  });
  const projects = await prisma.project.findMany({
    where: { teamId: auth.teamId },
    select: { id: true, name: true, key: true },
    orderBy: { createdAt: 'asc' },
  });

  return (
    <ConsoleShell
      user={{ id: auth.user.id, name: auth.user.name, email: auth.user.email }}
      team={{ id: auth.team.id, name: auth.team.name, plan: auth.team.plan }}
      role={auth.role}
      teams={memberships.map((membership) => ({ id: membership.team.id, name: membership.team.name, role: membership.role }))}
      projects={projects}
      isPlatformAdmin={auth.user.isPlatformAdmin}
    >
      {children}
    </ConsoleShell>
  );
}
