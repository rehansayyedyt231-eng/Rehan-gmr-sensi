import { useState } from 'react';

export const REHAN_GMR_LOGO_SRC =
  '/assets/aistudio/file_0000000033e48211bd46a18167ad052e_53ff0f5f.png';

export type CreatorAvatarSize = '2xs' | 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface CreatorAvatarProps {
  size?: CreatorAvatarSize;
  alt?: string;
  className?: string;
}

const SIZE_CLASSES: Record<CreatorAvatarSize, string> = {
  '2xs': 'w-5 h-5',
  xs: 'w-7 h-7',
  sm: 'w-9 h-9 sm:w-10 sm:h-10',
  md: 'w-11 h-11 sm:w-12 sm:h-12',
  lg: 'w-14 h-14 sm:w-16 sm:h-16',
  xl: 'w-20 h-20 sm:w-24 sm:h-24',
};

export function CreatorAvatar({
  size = 'sm',
  alt = 'REHAN GMR official logo',
  className = '',
}: CreatorAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className={`creator-avatar-ring relative rounded-full p-[1.5px] bg-gradient-to-tr from-violet-500 via-indigo-400 to-cyan-400 shrink-0 ${SIZE_CLASSES[size]} ${className}`}
    >
      <div className="w-full h-full rounded-full overflow-hidden bg-[#040714] ring-1 ring-[#03050b] flex items-center justify-center">
        {!imgFailed ? (
          <img
            src={REHAN_GMR_LOGO_SRC}
            alt={alt}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-top select-none"
          />
        ) : (
          <span className="font-display text-[10px] font-bold text-cyan-300">RG</span>
        )}
      </div>
    </div>
  );
}
