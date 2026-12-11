import type { WeaponDef } from '../game/types.ts';

interface WeaponIconProps {
  weapon: WeaponDef;
  size?: number;
}

export function WeaponIcon({ weapon, size = 28 }: WeaponIconProps) {
  const { bladeStyle, bladeColor, trailColor } = weapon;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      {bladeStyle === 'curved' && (
        <>
          <path
            d="M4 20L8.5 15.5M8.5 15.5L7 14L10 11L11.5 12.5M8.5 15.5C13 11 17.5 6.5 20.5 3.5C19 7.5 15 12 10 17"
            stroke="#070203"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M4 20L8.5 15.5M8.5 15.5C13 11 17 7 20.5 3.5"
            stroke={bladeColor}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path d="M7.2 13.8L10.2 16.8" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {bladeStyle === 'colossal' && (
        <>
          <path
            d="M4 20L8 16M6.5 13.5L10.5 17.5M9 15L19.5 4.5L20.5 6.5L11 17"
            stroke="#070203"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M8.5 14.5L19.5 3.5L20.5 6L10.5 16.5Z" fill={bladeColor} />
          <path d="M6.5 13.5L10.5 17.5" stroke={trailColor} strokeWidth="2.4" strokeLinecap="round" />
          <path d="M4 20L8 16" stroke="#9CA3AF" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {bladeStyle === 'twin' && (
        <>
          <path d="M4 19L12 5L9 13L4 19Z" fill={bladeColor} stroke="#070203" strokeWidth="1.4" />
          <path d="M11 20L20 9L16 16L11 20Z" fill={trailColor} stroke="#070203" strokeWidth="1.4" />
        </>
      )}
      {bladeStyle === 'crescent' && (
        <>
          <path d="M4 20L16 6" stroke="#71717A" strokeWidth="2.4" strokeLinecap="round" />
          <path
            d="M15 5.5C19.5 5 21 9.5 19.5 14.5C18.5 10.5 16.5 8.5 13.5 8.5Z"
            fill={bladeColor}
            stroke="#070203"
            strokeWidth="1.3"
          />
        </>
      )}
      {bladeStyle === 'energy' && (
        <>
          <path
            d="M7 4C14 5.5 17.5 10 17.5 12C17.5 14 14 18.5 7 20"
            stroke={bladeColor}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path d="M7 4L9 12L7 20" stroke={trailColor} strokeWidth="1.3" />
          <path d="M5 12H20" stroke="#F5ECEE" strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
      {bladeStyle === 'serrated' && (
        <>
          <path d="M4 20L14 10" stroke="#71717A" strokeWidth="2.6" strokeLinecap="round" />
          <rect
            x="11"
            y="4"
            width="8"
            height="10"
            rx="1"
            transform="rotate(45 15 9)"
            fill={bladeColor}
            stroke={trailColor}
            strokeWidth="1.6"
          />
        </>
      )}
    </svg>
  );
}
