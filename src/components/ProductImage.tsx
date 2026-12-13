import { useEffect, useRef, useState } from 'react';
import { Smartphone } from 'lucide-react';

interface ProductImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  loading?: 'eager' | 'lazy';
}

export function ProductImage({
  src,
  alt,
  className = 'w-full h-full object-contain',
  fallbackLabel,
  loading = 'lazy',
}: ProductImageProps) {
  const [hasError, setHasError] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    setHasError(false);
    if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
      setIsLoaded(true);
    } else {
      setIsLoaded(false);
    }
  }, [src]);

  if (hasError || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-[#F5F5F7] text-[#86868B] p-2 text-center rounded-[12px]"
      >
        <Smartphone className="w-7 h-7 text-[#86868B]" strokeWidth={1.5} aria-hidden="true" />
        {fallbackLabel && (
          <span className="text-[11px] font-medium leading-tight text-[#6E6E73]">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="relative flex h-full w-full items-center justify-center bg-transparent">
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        loading={loading}
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setIsLoaded(true)}
        onError={() => setHasError(true)}
        className={`${className} bg-transparent transition-opacity duration-200 ${
          isLoaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}
