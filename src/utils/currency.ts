const mxnFormatter = new Intl.NumberFormat('es-MX', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMxn(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `$${mxnFormatter.format(safe)} MXN`;
}
