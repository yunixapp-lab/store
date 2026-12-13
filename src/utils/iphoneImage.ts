const MACSTORE_IPHONE_IMAGE_BASE =
  'https://azure-cdn.macstoreonline.com.mx/macstoreonline/cx/media/all-products/iPhone/iPhone_';

export function getIPhoneModelNumber(
  ...values: Array<string | null | undefined>
): string | null {
  for (const value of values) {
    if (!value) continue;
    const match = value.match(/\biphone[\s-]*(1[1-8])\b/i);
    if (match?.[1]) return match[1];
  }
  return null;
}

export function getIPhoneModelImageUrl(
  ...values: Array<string | null | undefined>
): string | null {
  const modelNumber = getIPhoneModelNumber(...values);
  return modelNumber ? `${MACSTORE_IPHONE_IMAGE_BASE}${modelNumber}.webp` : null;
}
