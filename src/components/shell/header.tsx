'use client';

import { useState, ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';

interface HeaderProps {
  userEmail: string | null;
  planContent: ReactNode;
  usageContent: ReactNode;
}

export function Header({ userEmail, planContent, usageContent }: HeaderProps) {
  const [isOpen, setIsOpen] = useState(false);
  const router = useRouter();

  const handleNavigate = (href: string) => {
    setIsOpen(false);
    router.push(href);
  };

  return (
    <header className="sticky top-0 z-40 flex h-header-height items-center border-b border-border bg-background px-4">
      {/* Product name/logo */}
      <div className="flex-1">
        <Link href="/dashboard" className="font-semibold text-foreground hover:opacity-80 transition-opacity">
          Career Intelligence
        </Link>
      </div>

      {/* Plan badge and usage meter in the middle */}
      <div className="flex flex-col gap-1 text-center">
        {planContent}
        {usageContent}
      </div>

      {/* User menu */}
      <div className="flex-1 text-right">
        <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
          <DropdownMenuTrigger render={<Button variant="ghost" size="sm" className="h-8" />}>
            {userEmail || 'Account'}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>{userEmail || 'Account'}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => handleNavigate('/settings')}>
              Settings
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => handleNavigate('/signout')}>
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
