import React from 'react';
import { useLanguage } from '../contexts/LanguageContext.tsx';

export function BrandMark({ light = false }: { light?: boolean }) {
  const { t } = useLanguage();
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient
            id={light ? 'bs-shield-light' : 'bs-shield-dark'}
            x1="4"
            y1="2"
            x2="28"
            y2="30"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor={light ? '#0F766E' : '#0A192F'} />
            <stop offset="100%" stopColor={light ? '#115E59' : '#0F4C5C'} />
          </linearGradient>
        </defs>
        <path
          d="M16 2.5L27.5 6.8V15.4C27.5 22.1 22.6 27.6 16 29.7C9.4 27.6 4.5 22.1 4.5 15.4V6.8L16 2.5Z"
          fill={`url(#${light ? 'bs-shield-light' : 'bs-shield-dark'})`}
          stroke={light ? 'rgba(94,234,212,0.45)' : 'rgba(15,118,110,0.4)'}
          strokeWidth="1.25"
        />
        <path
          d="M17.3 8.2L11.2 16.9H15.6L14.5 23.8L20.8 15.1H16.4L17.3 8.2Z"
          fill={light ? '#FFFFFF' : '#5EEAD4'}
        />
      </svg>
      <span
        className={`font-display text-[17px] font-bold tracking-tight ${
          light ? 'text-white' : 'text-[#0A192F] dark:text-white'
        }`}
      >
        {t('BijliSense AI', 'बिजलीसेन्स एआई')}
      </span>
    </span>
  );
}
