import React, { useState } from 'react';
import {
  countryCodeToFlag,
  findAirlineByCode,
  getAirlineLogoPaths,
  getFlagImageUrl,
} from '../lib/iataDirectory';

interface AirlineLogoProps {
  code: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AirlineLogoProps['size']>, string> = {
  xs: 'h-6 w-6 rounded-md p-0.5',
  sm: 'h-9 w-9 rounded-lg p-1',
  md: 'h-12 w-12 rounded-xl p-1',
  lg: 'h-14 w-14 rounded-xl p-1.5',
  xl: 'h-16 w-16 rounded-2xl p-1.5',
};

export function AirlineLogo({ code, name, size = 'md', className = '' }: AirlineLogoProps) {
  const cleanCode = (code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const meta = findAirlineByCode(cleanCode);
  const paths = getAirlineLogoPaths(cleanCode);
  const [tier, setTier] = useState<'local' | 'cdn1' | 'cdn2' | 'badge'>(cleanCode ? 'local' : 'badge');

  React.useEffect(() => {
    setTier(cleanCode ? 'local' : 'badge');
  }, [cleanCode]);

  const src =
    tier === 'local'
      ? paths.local
      : tier === 'cdn1'
        ? paths.cdnPrimary
        : tier === 'cdn2'
          ? paths.cdnSecondary
          : '';

  return (
    <div
      className={`inline-flex items-center justify-center bg-white border border-slate-200 shadow-xs shrink-0 overflow-hidden ${SIZE_CLASSES[size]} ${className}`}
      title={name || meta?.name || cleanCode}
    >
      {tier !== 'badge' && src ? (
        <img
          src={src}
          alt={name || meta?.name || cleanCode}
          className="h-full w-full object-contain"
          referrerPolicy="no-referrer"
          onError={() => {
            setTier((prev) =>
              prev === 'local' ? 'cdn1' : prev === 'cdn1' ? 'cdn2' : 'badge',
            );
          }}
        />
      ) : (
        <span className="font-mono text-[10px] font-extrabold text-[#00026E] leading-none">
          {cleanCode || 'MTI'}
        </span>
      )}
    </div>
  );
}

interface CountryFlagProps {
  countryCode?: string;
  countryName?: string;
  size?: 'sm' | 'md';
  className?: string;
}

export function CountryFlag({
  countryCode = '',
  countryName = '',
  size = 'sm',
  className = '',
}: CountryFlagProps) {
  const clean = (countryCode || '').trim().toUpperCase();
  const [failed, setFailed] = useState(false);
  const url = getFlagImageUrl(clean);
  const dims = size === 'md' ? 'w-6 h-4' : 'w-5 h-3.5';

  if (!url || failed) {
    return (
      <span
        className={`inline-flex items-center justify-center shrink-0 text-sm leading-none ${className}`}
        title={countryName || clean}
      >
        {countryCodeToFlag(clean)}
      </span>
    );
  }

  return (
    <img
      src={url}
      alt={countryName || clean}
      className={`${dims} rounded-[3px] object-cover border border-slate-200 shrink-0 shadow-2xs ${className}`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}
