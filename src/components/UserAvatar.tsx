import React, { useState } from 'react';
import { Crown } from 'lucide-react';
import { UserRole } from '../types/research';

export const AVATAR_COLOR_PRESETS = [
  { id: 'cobalt', bg: 'bg-blue-700', ring: 'ring-blue-500/30', label: 'Cobalt' },
  { id: 'emerald', bg: 'bg-emerald-700', ring: 'ring-emerald-500/30', label: 'Emerald' },
  { id: 'indigo', bg: 'bg-indigo-700', ring: 'ring-indigo-500/30', label: 'Indigo' },
  { id: 'slate', bg: 'bg-slate-700', ring: 'ring-slate-500/30', label: 'Slate' },
  { id: 'amber', bg: 'bg-amber-700', ring: 'ring-amber-500/30', label: 'Amber' },
  { id: 'rose', bg: 'bg-rose-700', ring: 'ring-rose-500/30', label: 'Crimson' },
] as const;

export function getInitials(fullName: string): string {
  const clean = (fullName || '').trim();
  if (!clean) return 'AF';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

export function isSafeAvatarDataUrl(src?: string): boolean {
  if (!src) return false;
  return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+$/i.test(src.trim());
}

/**
 * Resizes and center-crops an uploaded image file into a lightweight 160x160 JPEG Data URL
 * suitable for crisp local profile avatars without inflating localStorage.
 */
export async function resizeImageFileToAvatarDataUrl(file: File, size = 160): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, WebP).');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('Image file is too large (max 8 MB).');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image file.'));
      el.src = objectUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    const minDim = Math.min(img.naturalWidth || size, img.naturalHeight || size);
    const sx = Math.max(0, ((img.naturalWidth || size) - minDim) / 2);
    const sy = Math.max(0, ((img.naturalHeight || size) - minDim) / 2);

    ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
    return canvas.toDataURL('image/jpeg', 0.86);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

interface UserAvatarProps {
  name: string;
  avatar?: string;
  avatarColor?: string;
  role?: UserRole;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showOwnerBadge?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-12 w-12 text-base',
  xl: 'h-16 w-16 text-lg',
};

export const UserAvatar: React.FC<UserAvatarProps> = ({
  name,
  avatar,
  avatarColor = 'cobalt',
  role,
  size = 'sm',
  showOwnerBadge = false,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const preset = AVATAR_COLOR_PRESETS.find((c) => c.id === avatarColor) || AVATAR_COLOR_PRESETS[0];
  const validPhoto = !imgFailed && isSafeAvatarDataUrl(avatar);

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      <div
        className={`flex items-center justify-center overflow-hidden rounded-full font-bold text-white ring-2 ring-white dark:ring-slate-900 select-none ${
          SIZE_CLASSES[size]
        } ${validPhoto ? 'bg-slate-200 dark:bg-slate-800' : preset.bg}`}
      >
        {validPhoto ? (
          <img
            src={avatar}
            alt={name || 'User Avatar'}
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <span>{getInitials(name)}</span>
        )}
      </div>

      {showOwnerBadge && role === 'owner' && (
        <span
          title="Program Owner"
          className="absolute -bottom-0.5 -end-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-white ring-2 ring-white dark:ring-slate-900"
        >
          <Crown className="h-2.5 w-2.5" />
        </span>
      )}
    </div>
  );
};
