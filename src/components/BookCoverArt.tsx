import { useState } from 'react';

interface BookCoverArtProps {
  title: string;
  author: string;
  categoryName: string;
  coverImageUrl: string | null;
  coverPalette?: string;
  className?: string;
}

const PALETTES: Record<
  string,
  { bg: string; accent: string; ink: string; border: string }
> = {
  navy: {
    bg: 'bg-[#162338]',
    accent: 'text-[#D4AF37]',
    ink: 'text-[#F5F2EB]',
    border: 'border-[#2B3E5E]',
  },
  emerald: {
    bg: 'bg-[#0F3D2E]',
    accent: 'text-[#D9B978]',
    ink: 'text-[#F7F5EF]',
    border: 'border-[#1E5945]',
  },
  amber: {
    bg: 'bg-[#EFECE4]',
    accent: 'text-[#9A3412]',
    ink: 'text-[#1C1917]',
    border: 'border-[#D6D0C4]',
  },
  olive: {
    bg: 'bg-[#F4F1EA]',
    accent: 'text-[#4D5D36]',
    ink: 'text-[#1C1917]',
    border: 'border-[#DBD5C7]',
  },
  crimson: {
    bg: 'bg-[#F5F3EE]',
    accent: 'text-[#991B1B]',
    ink: 'text-[#18181B]',
    border: 'border-[#DED9CE]',
  },
  slate: {
    bg: 'bg-[#1E293B]',
    accent: 'text-[#CBD5E1]',
    ink: 'text-[#F8FAFC]',
    border: 'border-[#334155]',
  },
  bronze: {
    bg: 'bg-[#2C221E]',
    accent: 'text-[#D97706]',
    ink: 'text-[#FAF6F0]',
    border: 'border-[#44352F]',
  },
};

export function BookCoverArt({
  title,
  author,
  categoryName,
  coverImageUrl,
  coverPalette = 'slate',
  className = '',
}: BookCoverArtProps) {
  const [imgError, setImgError] = useState(false);

  if (coverImageUrl && !imgError) {
    return (
      <div
        className={`relative aspect-[3/4] w-full overflow-hidden bg-[#ECE9E1] border border-[#E5E2DC] ${className}`}
      >
        <img
          src={coverImageUrl}
          alt={`${title} by ${author}`}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />
      </div>
    );
  }

  const palette = PALETTES[coverPalette] ?? PALETTES.slate;

  return (
    <div
      className={`relative aspect-[3/4] w-full overflow-hidden border ${palette.bg} ${palette.border} ${palette.ink} p-5 flex flex-col justify-between select-none ${className}`}
    >
      {/* Subtle spine crease */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-3 w-px bg-current opacity-15"
      />
      <div className="pl-2">
        <p className={`text-[11px] font-medium tracking-wide ${palette.accent} truncate`}>
          {categoryName}
        </p>
        <div className="mt-3 h-px w-8 bg-current opacity-25" />
      </div>

      <div className="pl-2 my-auto py-3">
        <h4 className="font-display text-lg sm:text-xl font-semibold leading-snug line-clamp-4">
          {title}
        </h4>
      </div>

      <div className="pl-2 border-t border-current/15 pt-3 flex items-center justify-between gap-2">
        <span className="text-xs opacity-80 truncate">{author}</span>
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          className={`shrink-0 ${palette.accent}`}
          aria-hidden="true"
        >
          <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
        </svg>
      </div>
    </div>
  );
}
