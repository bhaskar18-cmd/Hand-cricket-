interface PlayerAvatarProps {
  username: string;
  color: string;
  isOnline?: boolean;
  showPresence?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export function PlayerAvatar({
  username,
  color,
  isOnline = false,
  showPresence = false,
  size = 'md',
}: PlayerAvatarProps) {
  const initials = username
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
    .slice(0, 2) || 'P';

  const sizeClasses =
    size === 'sm'
      ? 'w-9 h-9 text-xs'
      : size === 'lg'
        ? 'w-14 h-14 text-lg'
        : 'w-11 h-11 text-sm';

  const dotSize = size === 'sm' ? 'w-2.5 h-2.5' : 'w-3 h-3';

  return (
    <div className="relative inline-flex shrink-0">
      <div
        className={`${sizeClasses} rounded-full flex items-center justify-center font-display font-bold text-white border border-white/15 select-none`}
        style={{ backgroundColor: color || '#10B981' }}
        aria-label={username}
      >
        {initials}
      </div>
      {showPresence && (
        <span
          className={`absolute -bottom-0.5 -right-0.5 ${dotSize} rounded-full border-2 border-[#131C26] ${
            isOnline ? 'bg-emerald-400' : 'bg-slate-500'
          }`}
          title={isOnline ? 'Online' : 'Offline'}
        />
      )}
    </div>
  );
}
