import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { requireTenant, UnauthorizedError } from '@/lib/tenant';
import { Header } from '@/components/shell/header';
import { Sidebar } from '@/components/shell/sidebar';
import { PlanBadge } from '@/components/shell/plan-badge';
import { UsageMeter } from '@/components/shell/usage-meter';
import { Toaster } from '@/components/ui/sonner';

interface AppLayoutProps {
  children: React.ReactNode;
}

export default async function AppLayout({ children }: AppLayoutProps) {
  let tenantId: string | null = null;
  let userEmail: string | null = null;

  try {
    // Get tenant and user info
    const { tenantId: tid } = await requireTenant();
    tenantId = tid;

    // Get user email from session
    const session = await getServerSession(authOptions);
    userEmail = session?.user?.email ?? null;
  } catch (error) {
    // If user is not authenticated, redirect to signin
    if (error instanceof UnauthorizedError || !tenantId) {
      redirect('/signin');
    }
    // Re-throw other errors
    throw error;
  }

  // Defensive check (should not reach here due to redirect above)
  if (!tenantId || !userEmail) {
    redirect('/signin');
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header with plan and usage info rendered server-side */}
      <Header
        userEmail={userEmail}
        planContent={<PlanBadge tenantId={tenantId} />}
        usageContent={<UsageMeter tenantId={tenantId} />}
      />

      <div className="flex">
        {/* Sidebar */}
        <Sidebar />

        {/* Main content */}
        <main
          className="flex-1 overflow-auto"
          style={{
            marginLeft: 'var(--sidebar-width)',
            minHeight: 'calc(100vh - var(--header-height))',
          }}
        >
          {children}
        </main>
      </div>
      <Toaster />
    </div>
  );
}
