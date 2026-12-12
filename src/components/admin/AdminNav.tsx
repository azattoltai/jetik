'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function AdminNav({ tabs }: { tabs: { href: string; label: string }[] }) {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-lav-200 pb-2 dark:border-night-600">
      {tabs.map((tab) => {
        const on = tab.href === '/admin' ? path === '/admin' : path.startsWith(tab.href);
        return (
          <Link key={tab.href} href={tab.href} className={on ? 'btn-primary !py-2' : 'btn-ghost !py-2'}>
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
