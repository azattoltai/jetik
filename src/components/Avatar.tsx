/* eslint-disable @next/next/no-img-element */
export function Avatar({ url, name, size = 40 }: { url?: string | null; name?: string | null; size?: number }) {
  const initials = (name || '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join('');
  if (url) {
    return (
      <img
        src={url}
        alt={name || ''}
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        className="shrink-0 rounded-full object-cover ring-2 ring-lav-200 dark:ring-night-600"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-full bg-lav-200 font-semibold text-lav-800 ring-2 ring-lav-100 dark:bg-night-600 dark:text-lav-100 dark:ring-night-700"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {initials || '?'}
    </div>
  );
}
