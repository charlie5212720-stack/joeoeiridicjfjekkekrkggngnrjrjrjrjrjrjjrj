import { useEffect, useState } from 'react';

interface TeamLogoProps {
  abbr: string;
  school: string;
  src?: string;
  size?: 'xs' | 'sm' | 'md';
  framed?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<TeamLogoProps['size']>, string> = {
  xs: 'w-4 h-4',
  sm: 'w-5 h-5',
  md: 'w-9 h-9',
};

export function TeamLogo({
  abbr,
  school,
  src,
  size = 'xs',
  framed = false,
}: TeamLogoProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [abbr, src]);

  const logoUrl = src || `/assets/logos/${abbr.toLowerCase()}.png`;

  if (framed) {
    return (
      <span className="inline-flex items-center justify-center w-9 h-9 rounded-md bg-white p-1 shrink-0 shadow-xs">
        {!failed ? (
          <img
            src={logoUrl}
            alt={`${school} logo`}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="w-full h-full object-contain"
          />
        ) : (
          <span className="font-display font-extrabold text-xs text-slate-900">
            {abbr}
          </span>
        )}
      </span>
    );
  }

  if (failed) {
    return null;
  }

  return (
    <img
      src={logoUrl}
      alt={`${school} logo`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${SIZE_CLASSES[size]} object-contain shrink-0`}
    />
  );
}
