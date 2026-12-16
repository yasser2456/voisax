import React from 'react';
import type { VoicePersona } from '../types/voisax';

interface PersonaAvatarProps {
  persona: VoicePersona;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const PersonaAvatar: React.FC<PersonaAvatarProps> = ({
  persona,
  size = 'md',
  className = '',
}) => {
  const [c1, c2, accent] = persona.palette;
  const dims =
    size === 'sm' ? 'w-10 h-10' : size === 'lg' ? 'w-16 h-16' : 'w-12 h-12';
  const gradId = `av-${persona.id}`;
  const isFemale = persona.gender === 'female';

  // Deterministic bar heights per persona id
  const hash = persona.id
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const b1 = 10 + (hash % 10);
  const b2 = 16 + ((hash * 3) % 14);
  const b3 = 12 + ((hash * 7) % 12);

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-2xl ${dims} ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="w-full h-full">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={c1} />
            <stop offset="100%" stopColor={c2} />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill={`url(#${gradId})`} />
        {isFemale ? (
          <>
            <circle cx="48" cy="16" r="18" fill={accent} fillOpacity="0.22" />
            <path
              d="M10 54 C20 34, 44 34, 54 54"
              stroke={accent}
              strokeWidth="3"
              strokeLinecap="round"
              fill="none"
              opacity="0.7"
            />
          </>
        ) : (
          <>
            <polygon points="44,4 62,22 44,40" fill={accent} fillOpacity="0.22" />
            <rect
              x="10"
              y="46"
              width="44"
              height="4"
              rx="2"
              fill={accent}
              fillOpacity="0.45"
            />
          </>
        )}
        {/* Stylized acoustic portrait bars */}
        <rect x="20" y={32 - b1 / 2} width="5" height={b1} rx="2.5" fill="#FFFFFF" fillOpacity="0.92" />
        <rect x="29.5" y={32 - b2 / 2} width="5" height={b2} rx="2.5" fill={accent} />
        <rect x="39" y={32 - b3 / 2} width="5" height={b3} rx="2.5" fill="#FFFFFF" fillOpacity="0.92" />
      </svg>
    </div>
  );
};
