import React from 'react';
import { Lang } from '../types';

interface FlagIconProps {
  lang: Lang;
  size?: number;
}

export const FlagIcon: React.FC<FlagIconProps> = ({ lang, size = 26 }) => {
  const height = Math.round((size * 2) / 3);
  const style: React.CSSProperties = {
    width: size,
    height,
    borderRadius: 4,
    flexShrink: 0,
    boxShadow: '0 2px 6px rgba(0,0,0,0.45)',
    border: '1px solid rgba(255,255,255,0.22)',
    display: 'inline-block',
    verticalAlign: 'middle',
  };

  if (lang === 'PT') {
    // Brazil
    return (
      <svg viewBox="0 0 30 20" style={style} aria-label="Brasil">
        <rect width="30" height="20" fill="#009c3b" />
        <polygon points="15,2 28,10 15,18 2,10" fill="#ffdf00" />
        <circle cx="15" cy="10" r="4.6" fill="#002776" />
        <path d="M10.7 9.4 Q15 7.7 19.3 10.6" stroke="#ffffff" strokeWidth="0.9" fill="none" />
      </svg>
    );
  }

  if (lang === 'ES') {
    // Spain
    return (
      <svg viewBox="0 0 30 20" style={style} aria-label="España">
        <rect width="30" height="5" y="0" fill="#aa151b" />
        <rect width="30" height="10" y="5" fill="#f1bf00" />
        <rect width="30" height="5" y="15" fill="#aa151b" />
        <rect x="6" y="7" width="3.5" height="5" rx="0.8" fill="#aa151b" stroke="#78350f" strokeWidth="0.4" />
      </svg>
    );
  }

  // United Kingdom (Union Jack)
  return (
    <svg viewBox="0 0 30 20" style={style} aria-label="United Kingdom">
      <rect width="30" height="20" fill="#012169" />
      <path d="M0,0 L30,20 M30,0 L0,20" stroke="#ffffff" strokeWidth="3.6" />
      <path d="M0,0 L30,20 M30,0 L0,20" stroke="#c8102e" strokeWidth="1.8" />
      <path d="M15,0 V20 M0,10 H30" stroke="#ffffff" strokeWidth="5.4" />
      <path d="M15,0 V20 M0,10 H30" stroke="#c8102e" strokeWidth="3" />
    </svg>
  );
};
