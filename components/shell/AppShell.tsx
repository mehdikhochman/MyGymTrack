'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Dumbbell, History, House, TrendingUp, UserRound, WifiOff } from 'lucide-react';
import type { ReactNode } from 'react';
import { useApp } from '@/components/app/AppProvider';
import { cn } from '@/components/ui';
import { Logo } from './Logo';
import { useOnline } from '@/lib/browser';

const TABS = [
  { href: '/', key: 'home', icon: House },
  { href: '/train', key: 'train', icon: Dumbbell },
  { href: '/progress', key: 'progress', icon: TrendingUp },
  { href: '/history', key: 'history', icon: History },
  { href: '/profile', key: 'profile', icon: UserRound },
] as const;

/** Full-screen flows without navigation. */
const BARE = ['/onboarding', '/train/active'];

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { t } = useApp();
  const online = useOnline();
  const offlineBar = !online && (
    <p role="status" className="sticky top-0 z-30 -mx-4 mb-2 flex items-center justify-center gap-2 bg-surface-2 px-4 py-1.5 text-center text-xs font-medium text-muted lg:-mx-8">
      <WifiOff className="size-3.5 shrink-0" aria-hidden="true" />{t('common.offline')}
    </p>
  );
  const active = (href: string) => (href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`));
  if (BARE.some((p) => path === p)) return <main className="mx-auto min-h-dvh w-full max-w-2xl px-4 pt-safe">{offlineBar}{children}</main>;

  return (
    <div className="min-h-dvh lg:flex">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-6 border-r border-border bg-surface px-4 py-6 lg:flex">
        <Logo />
        <nav className="flex flex-col gap-1" aria-label="Main">
          {TABS.map(({ href, key, icon: Icon }) => (
            <Link key={href} href={href} aria-current={active(href) ? 'page' : undefined}
              className={cn('flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium', active(href) ? 'bg-accent-soft text-accent-text' : 'text-muted hover:bg-surface-2')}>
              <Icon className="size-5" aria-hidden="true" />
              {t(`nav.${key}`)}
            </Link>
          ))}
        </nav>
      </aside>
      <main className="mx-auto w-full max-w-2xl px-4 pb-28 pt-safe lg:max-w-3xl lg:px-8 lg:pb-12 lg:pt-6">{offlineBar}{children}</main>
      <nav aria-label="Main" className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 backdrop-blur lg:hidden">
        <div className="mx-auto grid max-w-2xl grid-cols-5">
          {TABS.map(({ href, key, icon: Icon }) => (
            <Link key={href} href={href} aria-current={active(href) ? 'page' : undefined}
              className={cn('flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium', active(href) ? 'text-accent-text' : 'text-muted')}>
              <Icon className={cn('size-6', active(href) && 'stroke-[2.4]')} aria-hidden="true" />
              <span className="max-w-full truncate px-1">{t(`nav.${key}`)}</span>
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
