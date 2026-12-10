/** Суреттегідей жұлдыз (starburst) пішіні */
export function Star({ points = 12, size = 48, className = '', inner = 0.62 }: { points?: number; size?: number; className?: string; inner?: number }) {
  const c = 50;
  const pts: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? 50 : 50 * inner;
    const a = (Math.PI * i) / points - Math.PI / 2;
    pts.push(`${(c + r * Math.cos(a)).toFixed(2)},${(c + r * Math.sin(a)).toFixed(2)}`);
  }
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} aria-hidden="true">
      <polygon points={pts.join(' ')} fill="currentColor" />
    </svg>
  );
}

/** Нөмірі бар жұлдыз белгі: 01, 02, 03 */
export function StarBadge({ n, size = 64 }: { n: string; size?: number }) {
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <Star size={size} points={14} className="absolute inset-0 text-lav-500 dark:text-lav-400" />
      <span className="relative font-display text-lg font-bold text-white">{n}</span>
    </div>
  );
}

/** Үш шеңбер (суреттің оң жақ жоғарғы бұрышындағы белгі) */
export function Rings({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 20" width={48} height={16} className={className} aria-hidden="true">
      {[10, 30, 50].map((x) => (
        <circle key={x} cx={x} cy={10} r={8} fill="none" stroke="currentColor" strokeWidth={1.6} />
      ))}
    </svg>
  );
}

/** Төрт бұрышты жарқыл */
export function Sparkle({ size = 18, className = '' }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} className={className} aria-hidden="true">
      <path d="M10 0 C11 7 13 9 20 10 C13 11 11 13 10 20 C9 13 7 11 0 10 C7 9 9 7 10 0Z" fill="currentColor" />
    </svg>
  );
}
