import { useEffect, useState } from 'react';
import type { Prospect } from '../types';

interface PlayerPortraitProps {
  prospect: Prospect;
  variant?: 'circle' | 'square';
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const SIZE_CLASSES: Record<NonNullable<PlayerPortraitProps['size']>, string> = {
  sm: 'w-11 h-11',
  md: 'w-16 h-16',
  lg: 'w-20 h-20',
  xl: 'w-32 h-32 sm:w-36 sm:h-36',
};

const INITIALS_TEXT: Record<NonNullable<PlayerPortraitProps['size']>, string> = {
  sm: 'text-base',
  md: 'text-xl',
  lg: 'text-2xl',
  xl: 'text-5xl',
};

const JERSEY_TEXT: Record<NonNullable<PlayerPortraitProps['size']>, string> = {
  sm: 'text-[10px]',
  md: 'text-[11px]',
  lg: 'text-xs',
  xl: 'text-xs',
};

export function PlayerPortrait({
  prospect,
  variant = 'circle',
  size = 'md',
}: PlayerPortraitProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [prospect.id, prospect.photoUrl]);

  const shapeClass = variant === 'circle' ? 'rounded-full' : 'rounded-xl';
  const hasExplicitNoPhoto = prospect.photoUrl === '';
  const photoUrl = prospect.photoUrl || `/assets/players/${prospect.id}.png`;

  return (
    <div
      className={`relative ${SIZE_CLASSES[size]} ${shapeClass} overflow-hidden shrink-0 select-none flex items-end justify-center border border-slate-200/80`}
      style={{
        background: `linear-gradient(160deg, ${prospect.teamPrimary}18 0%, ${prospect.teamPrimary}38 55%, ${prospect.teamPrimary}55 100%)`,
      }}
    >
      {/* Subtle geometric court arc accent behind transparent headshot */}
      <svg
        viewBox="0 0 100 100"
        className="absolute inset-0 w-full h-full opacity-25 pointer-events-none"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <circle
          cx="50"
          cy="108"
          r="54"
          fill="none"
          stroke={prospect.teamPrimary}
          strokeWidth="2.5"
        />
        <circle
          cx="50"
          cy="50"
          r="30"
          fill="none"
          stroke="#ffffff"
          strokeWidth="1.5"
        />
      </svg>

      {/* Top jersey accent bar for square profile card */}
      {variant === 'square' && (
        <div
          className="absolute top-0 inset-x-0 h-1 z-20"
          style={{ backgroundColor: prospect.teamPrimary }}
          aria-hidden="true"
        />
      )}

      {!imgFailed && !hasExplicitNoPhoto ? (
        <img
          src={photoUrl}
          alt={`${prospect.name}, ${prospect.school} ${prospect.position}`}
          referrerPolicy="no-referrer"
          loading={size === 'xl' ? 'eager' : 'lazy'}
          onError={() => setImgFailed(true)}
          className={`relative z-10 w-[124%] max-w-none h-[96%] object-contain object-bottom drop-shadow-sm transition-transform duration-200 ${
            size === 'xl' ? 'translate-y-0.5' : ''
          }`}
        />
      ) : (
        <div
          className="absolute inset-0 z-10 flex flex-col items-center justify-center leading-none"
          style={{
            background: `linear-gradient(145deg, ${prospect.teamPrimary} 0%, #0f172a 100%)`,
          }}
        >
          <span
            className={`font-display font-extrabold tracking-tight text-white ${INITIALS_TEXT[size]}`}
          >
            {prospect.initials}
          </span>
          {(size === 'lg' || size === 'xl') && (
            <span
              className={`font-mono-data font-semibold text-white/85 mt-1 ${JERSEY_TEXT[size]}`}
            >
              {prospect.jersey} · {prospect.schoolAbbr}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
