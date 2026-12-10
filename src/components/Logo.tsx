import Link from 'next/link';
import { Star } from './Star';

export function Logo({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2">
      <span className="relative inline-flex h-9 w-9 items-center justify-center">
        <Star size={36} points={12} className="absolute text-lav-500" />
        <span className="relative font-display text-sm font-bold text-white">J</span>
      </span>
      <span className="font-display text-xl font-bold tracking-tight text-lav-900 dark:text-white">
        Jet<span className="text-lav-500">ik</span>
      </span>
    </Link>
  );
}
