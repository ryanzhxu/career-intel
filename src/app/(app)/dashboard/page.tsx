import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireTenant } from '@/lib/tenant';
import { hasCompletedIntake } from '@/lib/onboarding-status';
import { Card, CardTitle, CardDescription, CardHeader } from '@/components/ui/card';

export default async function DashboardPage() {
  const { userId } = await requireTenant();

  // Check if the user has completed intake. If not, redirect to onboarding.
  const intakeComplete = await hasCompletedIntake(userId);
  if (!intakeComplete) {
    redirect('/onboarding');
  }

  // Define quick-link cards
  const quickLinks = [
    {
      href: '/searches',
      title: 'Searches',
      description: 'Create and run job searches',
    },
    {
      href: '/opportunities',
      title: 'Opportunities',
      description: 'Browse your eligibility-checked results',
    },
    {
      href: '/compare',
      title: 'Compare',
      description: 'Local vs. relocation side by side',
    },
    {
      href: '/settings',
      title: 'Settings',
      description: 'Manage your plan and privacy',
    },
  ];

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-3xl mx-auto px-4 py-8">
        <header className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight">Welcome Back</h1>
          <p className="text-muted-foreground mt-2">
            Your career intelligence dashboard. Get started below.
          </p>
        </header>

        {/* Quick Links Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {quickLinks.map((link) => (
            <Link key={link.href} href={link.href} className="no-underline">
              <Card className="h-full hover:ring-2 hover:ring-foreground/20 transition-all cursor-pointer">
                <CardHeader>
                  <CardTitle>{link.title}</CardTitle>
                  <CardDescription>{link.description}</CardDescription>
                </CardHeader>
              </Card>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
