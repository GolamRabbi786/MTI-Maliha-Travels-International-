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
  const [tier, setTier] = useState<'local' | 'proxy' | 'cdn1' | 'cdn2' | 'badge'>(cleanCode ? 'local' : 'badge');

  React.useEffect(() => {
    setTier(cleanCode ? 'local' : 'badge');
  }, [cleanCode]);

  const src =
    tier === 'local'
      ? paths.local
      : tier === 'proxy'
        ? `/api/airline-logo/${cleanCode}`
        : tier === 'cdn1'
          ? paths.cdnPrimary
          : tier === 'cdn2'
            ? paths.cdnSecondary
            : '';

  const showImg = tier !== 'badge' && Boolean(src);

  return (
    <div
      className={`mti-airline-badge inline-flex items-center justify-center shrink-0 ${
        showImg
          ? 'bg-gradient-to-br from-white via-slate-50 to-blue-50/40 border border-slate-200/90 shadow-xs'
          : 'bg-gradient-to-br from-[#00026E] to-[#1D4ED8] border border-[#FCCD03]/70 shadow-xs'
      } ${SIZE_CLASSES[size]} ${className}`}
      title={name || meta?.name || cleanCode}
    >
      {showImg ? (
        <img
          src={src}
          alt={name || meta?.name || cleanCode}
          className="h-full w-full object-contain relative z-10 transition-transform duration-200"
          referrerPolicy="no-referrer"
          onError={() => {
            setTier((prev) =>
              prev === 'local' ? 'proxy' : prev === 'proxy' ? 'cdn1' : prev === 'cdn1' ? 'cdn2' : 'badge',
            );
          }}
        />
      ) : (
        <span
          className={`font-mono font-black text-[#FCCD03] leading-none tracking-tight relative z-10 ${
            size === 'xs' ? 'text-[9px]' : size === 'sm' ? 'text-[10px]' : 'text-xs'
          }`}
        >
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
        className={`mti-flag-badge items-center justify-center shrink-0 text-sm leading-none rounded-[3px] px-0.5 ${className}`}
        title={countryName || clean}
      >
        {countryCodeToFlag(clean)}
      </span>
    );
  }

  return (
    <span
      className={`mti-flag-badge ${dims} rounded-[3px] border border-slate-200/90 shrink-0 shadow-xs bg-slate-100 ${className}`}
      title={countryName || clean}
    >
      <img
        src={url}
        alt={countryName || clean}
        className="h-full w-full object-cover"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    </span>
  );
}
