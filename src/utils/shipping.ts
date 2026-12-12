import { DistanceShippingTier, StoreConfig } from '../types';

export interface DistanceShippingQuote {
  requiresSellerContact: boolean;
  priceMxn: number | null;
  matchedTier: DistanceShippingTier | null;
  isFreeThreshold?: boolean;
}

export function calculateDistanceShipping(
  distanceKm: number,
  config: StoreConfig,
  merchandiseSubtotal = 0
): DistanceShippingQuote {
  const safeKm = Number.isFinite(distanceKm) ? Math.max(0, distanceKm) : 0;

  if (safeKm > config.tapachulaMaxAutoKm) {
    return {
      requiresSellerContact: true,
      priceMxn: null,
      matchedTier: null,
      isFreeThreshold: false,
    };
  }

  const isFreeThreshold =
    config.express24hFreeThresholdMxn > 0 &&
    merchandiseSubtotal >= config.express24hFreeThresholdMxn;

  const sortedTiers = [...config.distanceTiers].sort(
    (a, b) => a.maxKm - b.maxKm
  );

  for (const tier of sortedTiers) {
    if (safeKm <= tier.maxKm) {
      return {
        requiresSellerContact: false,
        priceMxn: isFreeThreshold ? 0 : tier.priceMxn,
        matchedTier: tier,
        isFreeThreshold,
      };
    }
  }

  return {
    requiresSellerContact: true,
    priceMxn: null,
    matchedTier: null,
    isFreeThreshold: false,
  };
}

export function calculateExpress24hCost(
  merchandiseSubtotal: number,
  config: StoreConfig
): { costMxn: number; isFree: boolean; remainingForFree: number; progressPct: number } {
  const safeSubtotal = Math.max(0, merchandiseSubtotal);
  const threshold = Math.max(0, config.express24hFreeThresholdMxn);
  const isFree = threshold > 0 && safeSubtotal >= threshold;
  const remainingForFree = Math.max(0, threshold - safeSubtotal);
  const progressPct =
    threshold > 0
      ? Math.min(100, Math.round((safeSubtotal / threshold) * 100))
      : 100;

  return {
    costMxn: isFree ? 0 : config.express24hPriceMxn,
    isFree,
    remainingForFree: Number(remainingForFree.toFixed(2)),
    progressPct,
  };
}

export function buildSellerContactHref(
  config: StoreConfig,
  message: string
): string {
  const digits = config.sellerWhatsappNumber.replace(/\D/g, '');
  if (digits.length >= 10) {
    return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
  }
  const telDigits = config.sellerPhone.replace(/[^\d+]/g, '');
  return `tel:${telDigits}`;
}

export interface UserCoordinates {
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
}

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Great-circle distance between two GPS coordinates adjusted by a realistic
 * urban road network factor (default 1.25 for typical city street grid).
 */
export function calculateHaversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
  roadFactor = 1.25
): number {
  const R = 6371; // Earth's mean radius in km
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const straightDistance = R * c;
  return Number((straightDistance * roadFactor).toFixed(1));
}

/**
 * Free turn-by-turn driving distance using public OSRM navigation service
 * with zero paid Maps API keys, with immediate automatic fallback to Haversine.
 */
export async function calculateNavigationRouteDistanceKm(
  originLat: number,
  originLon: number,
  destLat: number,
  destLon: number
): Promise<{ distanceKm: number; source: 'navigation' | 'haversine' }> {
  const fallbackKm = calculateHaversineDistanceKm(
    originLat,
    originLon,
    destLat,
    destLon,
    1.25
  );

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3500);

    const url = `https://router.project-osrm.org/route/v1/driving/${originLon},${originLat};${destLon},${destLat}?overview=false`;
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (response.ok) {
      const data = (await response.json()) as {
        code?: string;
        routes?: Array<{ distance?: number }>;
      };

      if (
        data.code === 'Ok' &&
        Array.isArray(data.routes) &&
        typeof data.routes[0]?.distance === 'number'
      ) {
        const roadKm = Number((data.routes[0].distance / 1000).toFixed(1));
        return {
          distanceKm: Math.max(0.5, roadKm),
          source: 'navigation',
        };
      }
    }
  } catch {
    // Graceful fallback to haversine with road curvature factor
  }

  return {
    distanceKm: Math.max(0.5, fallbackKm),
    source: 'haversine',
  };
}

/**
 * Requests device GPS coordinates via native browser Geolocation API.
 * Free, standard, no paid APIs.
 */
export function getCurrentUserCoordinates(): Promise<UserCoordinates> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(
        new Error(
          'Tu navegador o dispositivo no cuenta con soporte para geolocalización GPS.'
        )
      );
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracyMeters: pos.coords.accuracy,
        });
      },
      (err) => {
        let msg = 'No se pudo obtener tu ubicación actual.';
        if (err.code === err.PERMISSION_DENIED) {
          msg =
            'Permiso de ubicación denegado en tu navegador. Puedes ingresar los km manualmente o activar el permiso.';
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          msg = 'La señal GPS no está disponible en este momento.';
        } else if (err.code === err.TIMEOUT) {
          msg = 'Tiempo de espera agotado al conectar con el sensor GPS.';
        }
        reject(new Error(msg));
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      }
    );
  });
}

/**
 * Requests user location, checks distance from the store origin defined by admin,
 * and calculates the driving navigation distance.
 */
export async function calculateUserDeliveryDistance(
  config: StoreConfig
): Promise<{
  distanceKm: number;
  source: 'navigation' | 'haversine';
  coords: UserCoordinates;
}> {
  const coords = await getCurrentUserCoordinates();
  const route = await calculateNavigationRouteDistanceKm(
    config.storeOriginLatitude,
    config.storeOriginLongitude,
    coords.latitude,
    coords.longitude
  );

  return {
    distanceKm: route.distanceKm,
    source: route.source,
    coords,
  };
}
