'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { cn } from '@/lib/utils';

interface NavItem {
  label: string;
  href?: string;
  icon: string; // Simple text icon for now
  comingSoon?: boolean;
}

const navItems: NavItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: '📊' },
  { label: 'Searches', href: '/searches', icon: '🔍' },
  { label: 'Opportunities', href: '/opportunities', icon: '⭐' },
  { label: 'Compare', href: '/compare', icon: '⚖️' },
  { label: 'Tracker', href: '/tracker', icon: '📋', comingSoon: true },
  { label: 'Settings', href: '/settings', icon: '⚙️' },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <nav className="fixed left-0 top-header-height h-[calc(100vh-var(--header-height))] w-sidebar-width border-r border-border bg-sidebar text-sidebar-foreground overflow-y-auto">
      <div className="flex flex-col gap-1 p-4">
        {navItems.map((item) => {
          const isActive = item.href && (pathname === item.href || pathname.startsWith(item.href + '/'));

          if (item.comingSoon) {
            return (
              <div
                key={item.label}
                className={cn(
                  'flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors cursor-not-allowed opacity-50 text-muted-foreground'
                )}
                aria-disabled="true"
              >
                <span className="text-base">{item.icon}</span>
                <span className="flex-1">{item.label}</span>
                <span className="text-xs font-medium bg-muted text-muted-foreground px-2 py-0.5 rounded">
                  Coming soon
                </span>
              </div>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href!}
              className={cn(
                'flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors',
                isActive
                  ? 'bg-sidebar-accent text-sidebar-accent-foreground font-semibold'
                  : 'text-sidebar-foreground hover:bg-sidebar-accent hover:bg-opacity-50'
              )}
            >
              <span className="text-base">{item.icon}</span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
