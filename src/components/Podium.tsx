import { Avatar } from './Avatar';
import { Star } from './Star';
import { fullName, type LeaderRow } from '@/lib/types';

// «Баллы» → 1 балл, 2 балла, 5 баллов; «Ұпай» → ұпай
function unit(n: number, label: string) {
  if (label !== 'Баллы') return label.toLowerCase();
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return 'балл';
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'балла';
  return 'баллов';
}

const COLORS = ['text-amber-400', 'text-slate-300', 'text-orange-400'];

export function Podium({ rows, empty, pointsLabel }: { rows: LeaderRow[]; empty: string; pointsLabel: string }) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-lav-700/70 dark:text-lav-200/60">{empty}</p>;
  // 2-орын | 1-орын | 3-орын
  const order = [rows[1], rows[0], rows[2]];
  const heights = ['h-20', 'h-28', 'h-14'];
  return (
    <div className="flex items-end justify-center gap-3">
      {order.map((r, i) =>
        r ? (
          <div key={r.user_id} className="flex w-1/3 flex-col items-center text-center">
            <div className="relative">
              <Avatar url={r.avatar_url} name={fullName(r)} size={i === 1 ? 64 : 52} />
              <span className="absolute -bottom-2 -right-2 inline-flex h-7 w-7 items-center justify-center">
                <Star size={28} points={10} className={`absolute ${COLORS[r.rank - 1] ?? 'text-lav-400'}`} />
                <span className="relative text-xs font-bold text-white">{r.rank}</span>
              </span>
            </div>
            <div className="mt-3 line-clamp-2 text-sm font-semibold">{fullName(r)}</div>
            <div className="text-xs text-lav-600 dark:text-lav-300">{r.points} {unit(r.points, pointsLabel)}</div>
            <div className={`mt-2 w-full rounded-t-xl bg-gradient-to-b from-lav-400 to-lav-600 ${heights[i]}`} />
          </div>
        ) : (
          <div key={i} className="w-1/3" />
        ),
      )}
    </div>
  );
}
