import { useEffect, useRef, useState } from 'react';
import { Smartphone } from 'lucide-react';
import { getIPhoneModelNumber, getIPhoneModelImageUrl } from '../utils/iphoneImage';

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
  const modelNumber = getIPhoneModelNumber(alt, fallbackLabel);
  const preferredSrc = getIPhoneModelImageUrl(alt, fallbackLabel) ?? src;
  const [activeSrc, setActiveSrc] = useState(preferredSrc);
  const [hasError, setHasError] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    setActiveSrc(preferredSrc);
    setHasError(false);
    setIsLoaded(false);
  }, [preferredSrc]);

  useEffect(() => {
    if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
      setIsLoaded(true);
    }
  }, [activeSrc]);

  const handleImageError = () => {
    if (activeSrc !== src && src) {
      setActiveSrc(src);
      setIsLoaded(false);
      return;
    }
    setHasError(true);
  };

  if (hasError || !activeSrc) {
    return (
      <div
        role="img"
        aria-label={modelNumber ? `Imagen de referencia del iPhone ${modelNumber}` : alt}
        className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-transparent p-2 text-center text-[#86868B]"
      >
        <Smartphone className="h-7 w-7 text-[#86868B]" strokeWidth={1.5} aria-hidden="true" />
        {fallbackLabel && (
          <span className="text-[11px] font-medium leading-tight text-[#6E6E73]">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-transparent">
      <img
        ref={imgRef}
        src={activeSrc}
        alt={modelNumber ? `Imagen de referencia del iPhone ${modelNumber}` : alt}
        loading={loading}
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setIsLoaded(true)}
        onError={handleImageError}
        className={`max-h-full max-w-full bg-transparent object-contain transition-opacity duration-200 ${className} ${isLoaded ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  );
}
