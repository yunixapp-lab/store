import { Product, StoreConfig } from '../types';

export interface ProductPricingInfo {
  salePrice: number;
  originalPrice: number;
  discountPercent: number;
  hasDiscount: boolean;
}

export function getProductPricing(
  product: Product,
  storeConfig: StoreConfig
): ProductPricingInfo {
  const salePrice = product.price;
  const customDiscount = product.discountPercent;
  const discountPercent =
    customDiscount !== undefined && customDiscount >= 0
      ? customDiscount
      : storeConfig.defaultDiscountPercent;

  let originalPrice = product.compareAtPrice;
  if (!originalPrice || originalPrice <= salePrice) {
    if (discountPercent > 0 && discountPercent < 100) {
      originalPrice = Math.round(salePrice / (1 - discountPercent / 100));
    } else {
      originalPrice = Math.round(salePrice * 1.3);
    }
  }

  const hasDiscount = discountPercent > 0 && originalPrice > salePrice;
  return {
    salePrice,
    originalPrice,
    discountPercent,
    hasDiscount,
  };
}
