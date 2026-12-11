import React from 'react';
import { useTheme } from '../../context/ThemeContext';

interface MedicalLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'full' | 'icon-only' | 'compact' | 'white';
  subtitle?: string;
  showTagline?: boolean;
}

export const MedicalLogo: React.FC<MedicalLogoProps> = ({
  className = '',
  size = 'md',
  variant = 'full',
}) => {
  const widthMap = { sm: 140, md: 240, lg: 320, xl: 390 };
  const width = widthMap[size];
  const height = Math.round(width / 3.545);

  let isDark = false;
  try {
    const themeContext = useTheme();
    isDark = themeContext?.isDark ?? false;
  } catch {
    if (typeof document !== 'undefined') {
      isDark = document.documentElement.classList.contains('dark');
    }
  }

  const isWhiteText = isDark || variant === 'white';

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 780 220"
      width={width}
      height={height}
      className={`inline-block h-auto max-w-full select-none ${className}`}
      style={{ maxWidth: '100%', ...(variant === 'icon-only' ? { width: widthMap.sm } : {}) }}
      role="img"
      aria-label="Inbox Healthcare"
    >
      {/* Envelope Icon */}
      <g id="envelope" transform="translate(10, 10)">
        {/* Top Green Flap */}
        <polygon points="35,80 115,10 195,80" fill="#75B431" stroke="#548C20" strokeWidth="2.5" strokeLinejoin="round" />

        {/* White Paper with Blue Text Lines */}
        <rect x="42" y="32" width="146" height="120" rx="3" fill="#FFFFFF" stroke="#CCD2D9" strokeWidth="2.5" />
        <line x1="58" y1="56" x2="105" y2="56" stroke="#009EDB" strokeWidth="5.5" strokeLinecap="round" />
        <line x1="58" y1="74" x2="172" y2="74" stroke="#009EDB" strokeWidth="5" strokeLinecap="round" />
        <line x1="58" y1="92" x2="158" y2="92" stroke="#009EDB" strokeWidth="4.5" strokeLinecap="round" />

        {/* Left Orange Flap */}
        <polygon points="15,74 15,195 115,130" fill="#E53A1B" />

        {/* Front Cyan/Blue Envelope Pouch */}
        <polygon points="15,195 215,195 215,74 115,130" fill="#009EDB" />
      </g>

      {/* Wordmark Text & Badge */}
      <g id="wordmark" transform="translate(250, 20)">
        {/* "Inbox" - Only text color changes to #FFFFFF in Dark Theme */}
        <text
          x="0"
          y="105"
          fontFamily="'Segoe UI', Arial, Helvetica, -apple-system, sans-serif"
          fontSize="118"
          fontWeight="800"
          letterSpacing="-1"
          fill={isWhiteText ? '#FFFFFF' : '#0A0F1D'}
          className="fill-[#0A0F1D] dark:fill-[#FFFFFF]"
        >
          Inbox
        </text>

        {/* "HEALTHCARE" Badge (instead of STORE) */}
        <g transform="translate(345, 30)">
          <rect x="0" y="0" width="175" height="52" rx="10" fill="#FFF2E8" stroke="#FFD8BF" strokeWidth="1.5" />
          <text
            x="87.5"
            y="35"
            fontFamily="'Segoe UI', Arial, Helvetica, -apple-system, sans-serif"
            fontSize="24"
            fontWeight="800"
            fill="#16803C"
            letterSpacing="1.5"
            textAnchor="middle"
          >
            HEALTHCARE
          </text>
        </g>

        {/* Orange Divider Line */}
        <line x1="0" y1="124" x2="520" y2="124" stroke="#E53A1B" strokeWidth="6" strokeLinecap="butt" />

        {/* "Infotech Pvt. Ltd." - Only text color changes to #FFFFFF in Dark Theme */}
        <text
          x="0"
          y="172"
          fontFamily="'Segoe UI', Arial, Helvetica, -apple-system, sans-serif"
          fontSize="52"
          fontWeight="500"
          letterSpacing="-0.5"
          fill={isWhiteText ? '#FFFFFF' : '#1E293B'}
          className="fill-[#1E293B] dark:fill-[#FFFFFF]"
        >
          Infotech Pvt. Ltd.
        </text>
      </g>
    </svg>
  );
};
