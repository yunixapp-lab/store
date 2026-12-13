export type AppRoute =
  | 'catalog'
  | 'repairs'
  | 'detail'
  | 'cart'
  | 'checkout'
  | 'stp-gateway'
  | 'conekta-return'
  | 'account'
  | 'legal';

export type AccountRole = 'customer' | 'admin' | 'technician' | 'supplier';

export interface AuthSession {
  email: string;
  name: string;
  role: AccountRole;
  permissions: string[];
}

export interface GeoMetricEntry {
  name: string;
  country?: string;
  visits: number;
}

export interface RouteMetricEntry {
  path: string;
  label: string;
  visits: number;
}

export interface MonthlyUsersMetric {
  monthKey: string;
  label: string;
  registeredUsers: number;
  uniqueVisitors: number;
  totalUsers: number;
}

export interface AnalyticsCampaignMetric {
  source: string;
  medium: string;
  campaign: string;
  visits: number;
  uniqueVisitors: number;
}

export interface AnalyticsEventMetric {
  eventType: string;
  total: number;
}

export interface SiteAnalyticsSnapshot {
  totalVisits: number;
  uniqueVisitors: number;
  totalRegisteredUsers: number;
  monthlyUsers: MonthlyUsersMetric[];
  countries: GeoMetricEntry[];
  cities: GeoMetricEntry[];
  routes: RouteMetricEntry[];
  campaigns?: AnalyticsCampaignMetric[];
  eventCounts?: AnalyticsEventMetric[];
  lastUpdatedAt: number;
}

export type Brand = 'Apple';

export type AppleSeries =
  | 'iPhone 15'
  | 'iPhone 14'
  | 'iPhone 13'
  | 'iPhone 12';

export type Category =
  | 'Pantalla OLED'
  | 'Tapa trasera'
  | 'Batería'
  | 'Flex de carga';

export type ScreenTechnology = 'incell' | 'oled' | 'soft_oled' | 'remanufactured';

export const SCREEN_TECHNOLOGY_LABELS: Record<ScreenTechnology, string> = {
  incell: 'Incell',
  oled: 'OLED',
  soft_oled: 'Soft OLED',
  remanufactured: 'Remanufacturada',
};

export type ConektaBnplProvider = 'azteca_bnpl' | 'aplazo_bnpl' | 'coppel_bnpl' | 'creditea_bnpl';
export type PaymentMethod = 'stp' | 'card' | 'cash' | 'conekta_bnpl';

export type OrderStatus =
  | 'Pendiente de pago'
  | 'Preparando envío'
  | 'En camino'
  | 'Entregado'
  | 'Cancelado';

export interface ProductImageAsset {
  src: string;
  alt: string;
}

export interface ProductSpec {
  label: string;
  value: string;
}

export interface Product {
  id: string;
  slug?: string;
  name: string;
  brand: Brand;
  series?: AppleSeries;
  category: Category;
  screenInventoryId?: string;
  storeScreenProductId?: string;
  screenTechnology?: ScreenTechnology;
  deviceModel?: string;
  price: number;
  compareAtPrice?: number;
  discountPercent?: number;
  stock: number;
  published: boolean;
  shortNote: string;
  gallery: ProductImageAsset[];
  specs: ProductSpec[];
  installationTip: string;
}

export type ShippingDeliveryMethod = 'express_24h' | 'tapachula_1h';

export interface DistanceShippingTier {
  id: string;
  label: string;
  maxKm: number;
  priceMxn: number;
}

export interface StoreConfig {
  currencyCode: 'MXN';
  defaultDiscountPercent: number;
  express24hEnabled: boolean;
  express24hLabel: string;
  express24hPriceMxn: number;
  express24hFreeThresholdMxn: number;
  tapachula1hEnabled: boolean;
  tapachula1hLabel: string;
  tapachulaMaxAutoKm: number;
  tapachulaOverLimitMessage: string;
  storeOriginLatitude: number;
  storeOriginLongitude: number;
  storeOriginAddress: string;
  distanceTiers: DistanceShippingTier[];
  repairServiceEnabled: boolean;
  repairServiceTitle: string;
  repairWorkshopLocation: string;
  repairPricesByCategory: Record<Category, number>;
  warrantyGeneralText: string;
  installedScreenWarrantyNotice: string;
  sellerName: string;
  sellerPhone: string;
  sellerWhatsappNumber: string;
}

export interface RepairAssessment {
  category: Category;
  outcome: 'preliminary_quote' | 'diagnostic_required';
  preference: 'budget_daily_use' | 'oled_original_like' | 'not_sure';
  summary: string;
  answers: { question: string; answer: string }[];
  screenTechnology?: ScreenTechnology;
  screenInventoryId?: string;
  screenProductId?: string;
  completedAt: number;
}

export type CatalogCartPartKind = 'screen' | 'battery' | 'backglass';

export interface CatalogCartPart {
  catalogProductId: string;
  kind: CatalogCartPartKind;
  deviceModel: string;
  variant: string;
  title: string;
  description: string;
  imageUrl: string;
  unitPrice: number;
  availableAtSelection: boolean;
}

export interface CartItem {
  productId: string;
  quantity: number;
  withRepair?: boolean;
  repairAssessment?: RepairAssessment;
  catalogPart?: CatalogCartPart;
}

export interface CardPaymentInput {
  cardNumber: string;
  cardholderName: string;
  expiry: string;
  cvv: string;
}

export interface CardPaymentDetails {
  brand: 'Visa' | 'Mastercard' | 'Amex' | 'Tarjeta';
  last4: string;
  authorizationCode: string;
  cardholderName: string;
  paidAt: number;
}

export type RepairPickupReturnStatus =
  | 'requested'
  | 'scheduled'
  | 'picked_up'
  | 'received'
  | 'repairing'
  | 'returning'
  | 'delivered';

export interface RepairPickupReturnDetails {
  fullName: string;
  phone: string;
  address: string;
  city: string;
  postalCode: string;
  feeMxn: number;
  status: RepairPickupReturnStatus;
}

export interface ShippingInfo {
  fullName: string;
  phone: string;
  address: string;
  city: string;
  postalCode: string;
  paymentMethod: PaymentMethod;
  conektaProvider?: ConektaBnplProvider;
  deliveryMethod: ShippingDeliveryMethod;
  deliveryLabel: string;
  distanceKm?: number;
  shippingCost: number;
  repairTotal: number;
  repairPickupReturn?: RepairPickupReturnDetails;
  cardDetails?: CardPaymentDetails;
}

export interface StpPaymentDetails {
  clabe: string;
  beneficiary: string;
  bankName: string;
  reference: string;
  concept: string;
  trackingKey?: string;
  paymentStatus: 'pending' | 'accredited' | 'expired' | 'cancelled';
  expiresAt: number;
  accreditedAt?: number;
}

export interface OrderLineItem {
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  withRepair?: boolean;
  repairUnitPrice?: number;
  repairAssessment?: RepairAssessment;
  screenInventoryId?: string;
  screenProductId?: string;
  screenTechnology?: ScreenTechnology;
  deviceModel?: string;
}

export interface OrderRecord {
  id: string;
  summary: string;
  status: OrderStatus;
  dateLabel: string;
  createdAt?: number;
  total: number;
  shippingCity: string;
  deliveryLabel?: string;
  shippingCost?: number;
  repairTotal?: number;
  repairPickupReturn?: RepairPickupReturnDetails;
  paymentMethod: PaymentMethod;
  items?: OrderLineItem[];
  stpDetails?: StpPaymentDetails;
  cardDetails?: CardPaymentDetails;
}

export interface UserProfile {
  initials: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  postalCode: string;
}
