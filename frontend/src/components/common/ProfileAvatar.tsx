import React, { useState, useEffect, useMemo } from 'react';
import { User } from 'lucide-react';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | number;

export interface ProfileAvatarProps {
  name?: string | null;
  imageUrl?: string | null;
  size?: AvatarSize;
  className?: string;
  alt?: string;
  showBorder?: boolean;
  title?: string;
}

const PREFIXES = new Set([
  'dr',
  'dr.',
  'doctor',
  'prof',
  'prof.',
  'professor',
  'mr',
  'mr.',
  'mrs',
  'mrs.',
  'ms',
  'ms.',
  'miss',
]);

/**
 * Extracts clean, clinical initials from a person's name.
 * - Dr. Sarah Connor -> SC
 * - Meet Patel -> MP
 * - John -> J
 * - Mary Jane Watson -> MW
 */
export function getInitials(name?: string | null): string {
  if (!name || typeof name !== 'string') return '';
  const trimmed = name.trim();
  if (!trimmed) return '';

  const rawTokens = trimmed.split(/\s+/).filter(Boolean);
  if (rawTokens.length === 0) return '';

  // Filter out leading title / courtesy prefix tokens
  let tokens = rawTokens.filter((token) => !PREFIXES.has(token.toLowerCase()));
  if (tokens.length === 0) {
    tokens = rawTokens;
  }

  // Filter to tokens containing alphabetic characters if available
  const alphaTokens = tokens.filter((token) => /[a-zA-Z]/.test(token));
  const finalTokens = alphaTokens.length > 0 ? alphaTokens : tokens;

  if (finalTokens.length === 1) {
    const firstChar = finalTokens[0].match(/[a-zA-Z0-9]/)?.[0] || finalTokens[0][0];
    return firstChar.toUpperCase();
  }

  const firstToken = finalTokens[0];
  const lastToken = finalTokens[finalTokens.length - 1];
  const firstChar = firstToken.match(/[a-zA-Z0-9]/)?.[0] || firstToken[0];
  const lastChar = lastToken.match(/[a-zA-Z0-9]/)?.[0] || lastToken[0];

  return (firstChar + lastChar).toUpperCase();
}

/**
 * Professional, accessible color palettes mapped deterministically from person's name.
 */
const AVATAR_PALETTES = [
  {
    bg: 'bg-indigo-100 dark:bg-indigo-950/80',
    text: 'text-indigo-700 dark:text-indigo-300',
    border: 'border-indigo-200 dark:border-indigo-800',
  },
  {
    bg: 'bg-sky-100 dark:bg-sky-950/80',
    text: 'text-sky-700 dark:text-sky-300',
    border: 'border-sky-200 dark:border-sky-800',
  },
  {
    bg: 'bg-emerald-100 dark:bg-emerald-950/80',
    text: 'text-emerald-700 dark:text-emerald-300',
    border: 'border-emerald-200 dark:border-emerald-800',
  },
  {
    bg: 'bg-teal-100 dark:bg-teal-950/80',
    text: 'text-teal-700 dark:text-teal-300',
    border: 'border-teal-200 dark:border-teal-800',
  },
  {
    bg: 'bg-purple-100 dark:bg-purple-950/80',
    text: 'text-purple-700 dark:text-purple-300',
    border: 'border-purple-200 dark:border-purple-800',
  },
  {
    bg: 'bg-blue-100 dark:bg-blue-950/80',
    text: 'text-blue-700 dark:text-blue-300',
    border: 'border-blue-200 dark:border-blue-800',
  },
  {
    bg: 'bg-amber-100 dark:bg-amber-950/80',
    text: 'text-amber-700 dark:text-amber-300',
    border: 'border-amber-200 dark:border-amber-800',
  },
  {
    bg: 'bg-rose-100 dark:bg-rose-950/80',
    text: 'text-rose-700 dark:text-rose-300',
    border: 'border-rose-200 dark:border-rose-800',
  },
];

export function getPaletteForName(name?: string | null) {
  if (!name || typeof name !== 'string') return AVATAR_PALETTES[0];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash << 5) - hash + name.charCodeAt(i);
    hash |= 0;
  }
  const index = Math.abs(hash) % AVATAR_PALETTES.length;
  return AVATAR_PALETTES[index];
}

const SIZE_CLASSES: Record<string, { container: string; text: string; icon: string }> = {
  xs: { container: 'w-6 h-6 min-w-6 min-h-6', text: 'text-[10px] font-bold', icon: 'w-3 h-3' },
  sm: { container: 'w-8 h-8 min-w-8 min-h-8', text: 'text-xs font-bold', icon: 'w-4 h-4' },
  md: { container: 'w-10 h-10 min-w-10 min-h-10', text: 'text-sm font-semibold', icon: 'w-5 h-5' },
  lg: { container: 'w-12 h-12 min-w-12 min-h-12', text: 'text-base font-bold', icon: 'w-6 h-6' },
  xl: { container: 'w-14 h-14 min-w-14 min-h-14', text: 'text-lg font-bold', icon: 'w-7 h-7' },
};

/**
 * Reusable ProfileAvatar component.
 * Supports image URLs with automatic fallback to dynamic initials or generic person icon.
 */
export const ProfileAvatar: React.FC<ProfileAvatarProps> = ({
  name,
  imageUrl,
  size = 'md',
  className = '',
  alt,
  showBorder = true,
  title,
}) => {
  const [imageError, setImageError] = useState(false);

  // Reset imageError state if imageUrl changes
  useEffect(() => {
    setImageError(false);
  }, [imageUrl]);

  const initials = useMemo(() => getInitials(name), [name]);
  const palette = useMemo(() => getPaletteForName(name), [name]);

  const hasValidImage = Boolean(imageUrl && imageUrl.trim().length > 0 && !imageError);

  const sizeConfig = typeof size === 'string' ? SIZE_CLASSES[size] || SIZE_CLASSES.md : null;

  const inlineStyle: React.CSSProperties =
    typeof size === 'number'
      ? {
          width: `${size}px`,
          height: `${size}px`,
          minWidth: `${size}px`,
          minHeight: `${size}px`,
          fontSize: `${Math.max(10, Math.floor(size * 0.38))}px`,
        }
      : {};

  const borderClass = showBorder ? `border ${palette.border}` : '';

  return (
    <div
      style={inlineStyle}
      title={title || (name ? String(name) : undefined)}
      aria-label={alt || (name ? String(name) : 'User Avatar')}
      role="img"
      className={`relative inline-flex items-center justify-center rounded-full overflow-hidden select-none shrink-0 transition-all ${
        sizeConfig ? sizeConfig.container : ''
      } ${palette.bg} ${borderClass} ${className}`}
    >
      {hasValidImage ? (
        <img
          src={imageUrl!}
          alt={alt || (name ? `${name}'s profile avatar` : 'Profile avatar')}
          onError={() => setImageError(true)}
          className="w-full h-full object-cover rounded-full"
        />
      ) : initials ? (
        <span
          className={`leading-none uppercase tracking-wider font-mono ${palette.text} ${
            sizeConfig ? sizeConfig.text : ''
          }`}
        >
          {initials}
        </span>
      ) : (
        <User
          className={`${palette.text} ${sizeConfig ? sizeConfig.icon : 'w-1/2 h-1/2'}`}
          aria-hidden="true"
        />
      )}
    </div>
  );
};

