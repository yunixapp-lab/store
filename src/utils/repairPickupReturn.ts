export const REPAIR_PICKUP_RETURN_FEE_MXN = 100;
export const REPAIR_PICKUP_RETURN_FREE_THRESHOLD_MXN = 2000;

export function isTapachulaServiceCity(city: string): boolean {
  const normalized = city
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es-MX');

  return normalized.startsWith('tapachula');
}

export function getRepairPickupReturnFeeMxn(subtotalMxn: number): number {
  return subtotalMxn > REPAIR_PICKUP_RETURN_FREE_THRESHOLD_MXN
    ? 0
    : REPAIR_PICKUP_RETURN_FEE_MXN;
}
