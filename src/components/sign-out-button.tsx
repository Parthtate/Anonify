'use client';

import { signOut } from 'next-auth/react';
import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { headerGhostClass } from '@/components/site-header';
import { cn } from '@/lib/utils';

export function SignOutButton() {
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => signOut({ callbackUrl: '/' })}
      // No background on hover; the icon and label redden together. red-300, not a
      // deeper red, because a darker red on the olive header falls below 3:1 contrast.
      className={cn(
        headerGhostClass,
        'transition-colors hover:bg-transparent hover:text-red-300 focus-visible:text-red-300'
      )}
    >
      <LogOut
        className="mr-2 h-4 w-4"
        aria-hidden="true"
      />
      Sign out
    </Button>
  );
}
