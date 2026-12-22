import { useState } from 'react';
import { Shirt } from 'lucide-react';

interface StudioImageProps {
  src: string;
  alt: string;
  className?: string;
  objectFit?: 'cover' | 'contain';
}

export function StudioImage({
  src,
  alt,
  className = '',
  objectFit = 'cover',
}: StudioImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#f2ebed] via-[#f7f4f3] to-[#e9dde0] text-[#410711]/55 p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Shirt className="w-7 h-7 mb-2 stroke-[1.4]" />
        <span className="text-xs font-medium tracking-wide text-[#410711]/70 line-clamp-2">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${objectFit === 'contain' ? 'object-contain' : 'object-cover'} ${className}`}
    />
  );
}
