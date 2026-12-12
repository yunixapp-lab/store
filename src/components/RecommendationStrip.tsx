import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronRight, Plus, Truck } from 'lucide-react';
import { StoreConfig } from '../types';
import { formatMxn } from '../utils/currency';
import { getProductPricing } from '../utils/pricing';
import { ProductRecommendation } from '../utils/recommendations';
import { getProductPath } from '../utils/slug';
import { ProductImage } from './ProductImage';

interface RecommendationStripProps {
  title: string;
  subtitle?: string;
  recommendations: ProductRecommendation[];
  storeConfig: StoreConfig;
  onSelectProduct: (productId: string) => void;
  onAddToCart: (productId: string, quantity?: number) => boolean;
  compact?: boolean;
}

export function RecommendationStrip({
  title,
  subtitle,
  recommendations,
  storeConfig,
  onSelectProduct,
  onAddToCart,
  compact = false,
}: RecommendationStripProps) {
  const [recentlyAddedId, setRecentlyAddedId] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  if (recommendations.length === 0) return null;

  const handleQuickAdd = (productId: string) => {
    const added = onAddToCart(productId, 1);
    if (!added) return;
    setRecentlyAddedId(productId);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setRecentlyAddedId((prev) => (prev === productId ? null : prev));
    }, 1500);
  };

  return (
    <section
      aria-label={title}
      className="w-full flex flex-col gap-4 pt-2"
    >
      <div className="flex flex-col gap-0.5">
        <h2 className="font-headline text-[20px] md:text-[22px] font-semibold text-[#1D1D1F] tracking-[-0.02em]">
          {title}
        </h2>
        {subtitle && (
          <p className="text-[14px] leading-relaxed text-[#6E6E73] text-pretty">
            {subtitle}
          </p>
        )}
      </div>

      <div
        className={`grid gap-4 ${
          compact || recommendations.length === 1
            ? 'grid-cols-1'
            : 'grid-cols-1 md:grid-cols-2'
        }`}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          {recommendations.map(({ product, reason, unlocksExpress }) => {
            const productHref = getProductPath(product);
            const justAdded = recentlyAddedId === product.id;

            const handleLinkClick = (
              e: React.MouseEvent<HTMLAnchorElement>
            ) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                e.preventDefault();
                onSelectProduct(product.id);
              }
            };

            return (
              <motion.article
                key={product.id}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.22, ease: [0.25, 0.1, 0.25, 1] }}
                className="bg-white rounded-[18px] p-5 flex flex-col justify-between gap-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_32px_rgba(0,0,0,0.06)]"
              >
                <div className="flex items-start gap-4">
                  <a
                    href={productHref}
                    onClick={handleLinkClick}
                    aria-label={`Ver ${product.name}`}
                    className="w-20 h-20 rounded-[12px] bg-[#F5F5F7] p-2 shrink-0 overflow-hidden flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
                  >
                    <ProductImage
                      src={product.gallery[0]?.src ?? ''}
                      alt={product.name}
                      fallbackLabel={product.brand}
                    />
                  </a>

                  <div className="flex-1 min-w-0 flex flex-col gap-1">
                    <span className="inline-flex items-start gap-1.5 text-[12px] leading-[17px] font-medium text-[#0066CC] text-pretty">
                      {unlocksExpress && (
                        <Truck
                          className="w-3.5 h-3.5 shrink-0 mt-0.5"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      )}
                      <span>{reason}</span>
                    </span>

                    <a
                      href={productHref}
                      onClick={handleLinkClick}
                      className="text-[16px] leading-[22px] font-semibold text-[#1D1D1F] hover:text-[#0066CC] transition-colors text-pretty focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] rounded-sm"
                    >
                      {product.name}
                    </a>

                    <span className="text-[13px] leading-[18px] text-[#6E6E73]">
                      {product.series ? `${product.series} · ` : ''}
                      {product.shortNote}
                    </span>
                  </div>
                </div>

                <footer className="flex items-center justify-between gap-3 pt-3 border-t border-[#E5E5EA]">
                  <div className="flex flex-col">
                    {(() => {
                      const pricing = getProductPricing(product, storeConfig);
                      return pricing.hasDiscount ? (
                        <>
                          <span className="text-[11px] text-[#86868B] line-through tabular-nums">
                            de {formatMxn(pricing.originalPrice)}
                          </span>
                          <span className="text-[16px] font-semibold text-[#1D1D1F] tabular-nums">
                            a {formatMxn(pricing.salePrice)}
                          </span>
                        </>
                      ) : (
                        <span className="text-[17px] font-semibold text-[#1D1D1F] tabular-nums">
                          {formatMxn(product.price)}
                        </span>
                      );
                    })()}
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <a
                      href={productHref}
                      onClick={handleLinkClick}
                      className="inline-flex items-center gap-0.5 min-h-[44px] px-1 text-[#0066CC] hover:underline text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer"
                    >
                      <span>Ver detalle</span>
                      <ChevronRight className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    </a>

                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={() => handleQuickAdd(product.id)}
                      aria-label={`Agregar ${product.name} a tu bolsa`}
                      className={`inline-flex items-center justify-center gap-1 min-h-[44px] px-4 py-2 rounded-full text-[13px] font-medium whitespace-nowrap cursor-pointer transition-colors duration-200 ${
                        justAdded
                          ? 'bg-[#15803D] text-white'
                          : 'bg-[#0071E3] hover:bg-[#0077ED] text-white'
                      }`}
                    >
                      {justAdded ? (
                        <>
                          <Check className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          <span>Agregado</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          <span>Agregar</span>
                        </>
                      )}
                    </motion.button>
                  </div>
                </footer>
              </motion.article>
            );
          })}
        </AnimatePresence>
      </div>
    </section>
  );
}
