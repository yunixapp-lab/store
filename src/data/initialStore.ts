import iphoneBatteryImg from '../assets/images/iphone_battery_part_1797104095396.jpg';
import iphoneChargingFlexImg from '../assets/images/iphone_charging_flex_1797104095694.jpg';
import iphoneNotchOledImg from '../assets/images/iphone_notch_oled_1797104106557.jpg';
import iphoneOledDisplayImg from '../assets/images/iphone_oled_display_1797104094757.jpg';
import { CartItem, OrderRecord, Product, StoreConfig, UserProfile } from '../types';

export const IMAGE_URLS = {
  iphoneProOled: iphoneOledDisplayImg,
  iphoneNotchOled: iphoneNotchOledImg,
  iphoneBattery: iphoneBatteryImg,
  iphoneChargingFlex: iphoneChargingFlexImg,
  screenBackFlex: iphoneChargingFlexImg,
  screenKitAdhesive: iphoneNotchOledImg,
  backCoverIphone14: iphoneOledDisplayImg,
};


export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'iphone-15-pro-oled',
    slug: 'pantalla-oled-super-retina-iphone-15-pro',
    name: 'Pantalla OLED Super Retina XDR iPhone 15 Pro',
    brand: 'Apple',
    series: 'iPhone 15',
    category: 'Pantalla OLED',
    price: 2980.0,
    stock: 14,
    published: true,
    shortNote: '120Hz ProMotion · Sello impermeable incluido',
    gallery: [
      {
        src: IMAGE_URLS.iphoneProOled,
        alt: 'Vista frontal de la Pantalla OLED Super Retina XDR iPhone 15 Pro con Dynamic Island',
      },
      {
        src: IMAGE_URLS.screenBackFlex,
        alt: 'Vista posterior con conector flex de la Pantalla OLED iPhone 15 Pro',
      },
      {
        src: IMAGE_URLS.screenKitAdhesive,
        alt: 'Kit de montaje con sello perimetral para iPhone 15 Pro',
      },
    ],
    specs: [
      {
        label: 'Compatibilidad',
        value: 'Apple iPhone 15 Pro 6.1" (modelos A2848, A3101 y A3102).',
      },
      {
        label: 'Calidad',
        value: 'Panel OLED LTPO 120Hz ProMotion con brillo HDR y soporte True Tone.',
      },
      {
        label: 'Incluye sellado',
        value: 'Sí, junta impermeable pre-cortada y adhesivo de montaje.',
      },
    ],
    installationTip:
      'Desconecta la batería antes de acoplar el flex de pantalla y transfiere el módulo de sensor ambiental para conservar Face ID y brillo automático.',
  },
  {
    id: 'iphone-14-pro-back',
    slug: 'tapa-trasera-cristal-magsafe-iphone-14-pro',
    name: 'Tapa Trasera Cristal MagSafe iPhone 14 Pro',
    brand: 'Apple',
    series: 'iPhone 14',
    category: 'Tapa trasera',
    price: 690.0,
    stock: 12,
    published: true,
    shortNote: 'Cristal mate con anillo MagSafe y adhesivo',
    gallery: [
      {
        src: IMAGE_URLS.backCoverIphone14,
        alt: 'Tapa Trasera Cristal MagSafe para Apple iPhone 14 Pro',
      },
      {
        src: IMAGE_URLS.iphoneBattery,
        alt: 'Vista de componentes internos y blindaje de la Tapa iPhone 14 Pro',
      },
      {
        src: IMAGE_URLS.iphoneChargingFlex,
        alt: 'Adhesivo perimetral de alta fijación incluido',
      },
    ],
    specs: [
      {
        label: 'Compatibilidad',
        value: 'Apple iPhone 14 Pro (modelos A2650, A2889 y A2890).',
      },
      {
        label: 'Calidad',
        value: 'Cristal templado mate de alta resistencia con orificio amplio de cámara.',
      },
      {
        label: 'Incluye pegamento',
        value: 'Sí, lámina adhesiva pre-cortada de alta fijación.',
      },
    ],
    installationTip:
      'Calienta uniformemente la tapa original antes de retirarla para proteger la bobina de carga inalámbrica y los imanes MagSafe.',
  },
  {
    id: 'iphone-14-oled',
    slug: 'pantalla-oled-apple-iphone-14',
    name: 'Pantalla OLED Super Retina Apple iPhone 14',
    brand: 'Apple',
    series: 'iPhone 14',
    category: 'Pantalla OLED',
    price: 1880.0,
    stock: 16,
    published: true,
    shortNote: 'Calibración True Tone · Sello perimetral',
    gallery: [
      {
        src: IMAGE_URLS.iphoneNotchOled,
        alt: 'Vista frontal de la Pantalla OLED Super Retina Apple iPhone 14',
      },
      {
        src: IMAGE_URLS.screenBackFlex,
        alt: 'Conectores flex traseros de la Pantalla OLED iPhone 14',
      },
      {
        src: IMAGE_URLS.screenKitAdhesive,
        alt: 'Adhesivo de sellado incluido para iPhone 14',
      },
    ],
    specs: [
      {
        label: 'Compatibilidad',
        value: 'Apple iPhone 14 6.1" (modelos A2649, A2881 y A2882).',
      },
      {
        label: 'Calidad',
        value: 'Display OLED de alto contraste, respuesta táctil OEM y True Tone.',
      },
      {
        label: 'Incluye sellado',
        value: 'Sí, junta resistente al polvo y adhesivo perimetral.',
      },
    ],
    installationTip:
      'Prueba imagen y respuesta táctil durante 2 minutos sin retirar las micas protectoras antes de sellar el chasis.',
  },
  {
    id: 'iphone-14-pro-battery',
    slug: 'bateria-alta-capacidad-iphone-14-pro',
    name: 'Batería Alta Capacidad Apple iPhone 14 Pro',
    brand: 'Apple',
    series: 'iPhone 14',
    category: 'Batería',
    price: 760.0,
    stock: 18,
    published: true,
    shortNote: '3200 mAh · Cero ciclos con tiras adhesivas',
    gallery: [
      {
        src: IMAGE_URLS.iphoneBattery,
        alt: 'Batería interna de reemplazo para Apple iPhone 14 Pro con tiras adhesivas',
      },
      {
        src: IMAGE_URLS.iphoneChargingFlex,
        alt: 'Conector de alta precisión y circuito de control térmico',
      },
      {
        src: IMAGE_URLS.iphoneNotchOled,
        alt: 'Kit de tiras adhesivas de extracción fácil incluidas',
      },
    ],
    specs: [
      {
        label: 'Compatibilidad',
        value: 'Apple iPhone 14 Pro (modelos A2650, A2889 y A2890).',
      },
      {
        label: 'Capacidad',
        value: '3200 mAh Li-Ion de 0 ciclos con chip de control térmico.',
      },
      {
        label: 'Incluye adhesivo',
        value: 'Sí, juego de tiras adhesivas de extracción fácil.',
      },
    ],
    installationTip:
      'Descarga la batería por debajo del 25% antes de iniciar el reemplazo y tira lentamente de las lengüetas adhesivas en ángulo bajo.',
  },
  {
    id: 'iphone-15-usb-c-flex',
    slug: 'flex-puerto-carga-usb-c-iphone-15-pro',
    name: 'Flex Puerto de Carga USB-C iPhone 15 / 15 Pro',
    brand: 'Apple',
    series: 'iPhone 15',
    category: 'Flex de carga',
    price: 570.0,
    stock: 9,
    published: true,
    shortNote: 'Conector USB-C con micrófono integrado',
    gallery: [
      {
        src: IMAGE_URLS.iphoneChargingFlex,
        alt: 'Módulo flex puerto de carga USB-C para Apple iPhone 15 y 15 Pro',
      },
      {
        src: IMAGE_URLS.iphoneBattery,
        alt: 'Vista de blindaje inferior y componentes de audio',
      },
      {
        src: IMAGE_URLS.iphoneNotchOled,
        alt: 'Junta de sellado impermeable preinstalada en el puerto',
      },
    ],
    specs: [
      {
        label: 'Compatibilidad',
        value: 'Apple iPhone 15 y iPhone 15 Pro (USB-C de alta velocidad).',
      },
      {
        label: 'Calidad',
        value: 'Módulo flex OEM con micrófono inferior y blindaje metálico.',
      },
      {
        label: 'Incluye sellado',
        value: 'Junta de goma alrededor del puerto USB-C preinstalada.',
      },
    ],
    installationTip:
      'Verifica la alineación de los tornillos pentalobe y el sello del puerto antes de fijar el altavoz inferior.',
  },
  {
    id: 'iphone-13-battery',
    slug: 'bateria-oem-apple-iphone-13',
    name: 'Batería OEM Apple iPhone 13',
    brand: 'Apple',
    series: 'iPhone 13',
    category: 'Batería',
    price: 650.0,
    stock: 15,
    published: true,
    shortNote: '3227 mAh · Cero ciclos con adhesivo',
    gallery: [
      {
        src: IMAGE_URLS.iphoneBattery,
        alt: 'Batería de reemplazo OEM para Apple iPhone 13',
      },
      {
        src: IMAGE_URLS.iphoneChargingFlex,
        alt: 'Conector flex reforzado de celda de litio',
      },
      {
        src: IMAGE_URLS.iphoneNotchOled,
        alt: 'Adhesivos originales de montaje de alta sujeción',
      },
    ],
    specs: [
      {
        label: 'Compatibilidad',
        value: 'Apple iPhone 13 6.1" (modelos A2482, A2631 y A2633).',
      },
      {
        label: 'Capacidad',
        value: '3227 mAh de alta densidad energética, 0 ciclos de uso.',
      },
      {
        label: 'Incluye adhesivo',
        value: 'Sí, tiras adhesivas originales de montaje.',
      },
    ],
    installationTip:
      'Calibra la batería nueva realizando una carga completa al 100% y manteniéndola conectada 1 hora adicional tras el primer encendido.',
  },
  {
    id: 'iphone-12-oled',
    slug: 'pantalla-oled-apple-iphone-12-12-pro',
    name: 'Pantalla OLED Super Retina iPhone 12 / 12 Pro',
    brand: 'Apple',
    series: 'iPhone 12',
    category: 'Pantalla OLED',
    price: 1580.0,
    stock: 11,
    published: true,
    shortNote: 'Display 6.1" con kit de sellado incluido',
    gallery: [
      {
        src: IMAGE_URLS.iphoneNotchOled,
        alt: 'Pantalla OLED Super Retina para Apple iPhone 12 y 12 Pro',
      },
      {
        src: IMAGE_URLS.screenKitAdhesive,
        alt: 'Kit de sellado y montaje para iPhone 12 y 12 Pro',
      },
    ],
    specs: [
      {
        label: 'Compatibilidad',
        value: 'Apple iPhone 12 y iPhone 12 Pro 6.1" (A2172, A2402, A2341).',
      },
      {
        label: 'Calidad',
        value: 'Panel OLED de precisión con recubrimiento oleofóbico.',
      },
      {
        label: 'Incluye sellado',
        value: 'Sí, sello impermeable de marco incluido.',
      },
    ],
    installationTip:
      'Aplica calor suave en el borde superior antes de abrir para proteger el flex del auricular y sensores Face ID del iPhone 12.',
  },
];

export const INITIAL_CART: CartItem[] = [
  { productId: 'iphone-14-oled', quantity: 1 },
  { productId: 'iphone-14-pro-back', quantity: 1 },
];

export const INITIAL_STORE_CONFIG: StoreConfig = {
  currencyCode: 'MXN',
  defaultDiscountPercent: 30,
  express24hEnabled: true,
  express24hLabel: 'Envío en 24 horas',
  express24hPriceMxn: 150,
  express24hFreeThresholdMxn: 1000,
  tapachula1hEnabled: true,
  tapachula1hLabel: 'Recíbelo en 1 hora en Tapachula',
  tapachulaMaxAutoKm: 10,
  tapachulaOverLimitMessage:
    'Para entregas mayores a 10 km en Tapachula y alrededores la tarifa se cotiza directamente con el vendedor.',
  // C.P. 30705 confirmado por la señalización física del gobierno en la calle.
  // La referencia cartográfica puede mostrar 30707; para atención y entregas prevalece la señalización local.
  storeOriginLatitude: 14.893683342531526,
  storeOriginLongitude: -92.25968225100445,
  storeOriginAddress: 'Quinceava Avenida Sur, Los Naranjos, colonia 16 de Septiembre, C.P. 30705, Tapachula de Córdova y Ordóñez, Chiapas, México',
  distanceTiers: [
    {
      id: 'tier-3km',
      label: 'Hasta 3 km',
      maxKm: 3,
      priceMxn: 50,
    },
    {
      id: 'tier-5km',
      label: 'De 3.1 a 5 km',
      maxKm: 5,
      priceMxn: 60,
    },
    {
      id: 'tier-10km',
      label: 'De 6 a 10 km',
      maxKm: 10,
      priceMxn: 100,
    },
  ],
  repairServiceEnabled: true,
  repairServiceTitle: 'Servicio de reparación e instalación profesional',
  repairWorkshopLocation: 'Quinceava Avenida Sur, Los Naranjos, colonia 16 de Septiembre, C.P. 30705, Tapachula de Córdova y Ordóñez, Chiapas, México',
  repairPricesByCategory: {
    'Pantalla OLED': 450,
    'Tapa trasera': 550,
    Batería: 300,
    'Flex de carga': 350,
  },
  warrantyGeneralText:
    'Garantía técnica de 90 días por defectos de fábrica en piezas sin instalar.',
  installedScreenWarrantyNotice:
    'Las pantallas instaladas o sin sus micas y sellos originales no aplican a garantía. Prueba imagen, brillo y táctil antes del montaje definitivo.',
  sellerName: 'Tapachula Store',
  sellerPhone: '+52 962 120 4500',
  sellerWhatsappNumber: '529621204500',
};

export const INITIAL_USER: UserProfile = {
  initials: 'CM',
  name: 'Carlos Mendoza',
  email: 'carlos.mendoza@correo.mx',
  phone: '+52 55 4120 8890',
  address: 'Av. Reforma 245, Piso 3',
  city: 'Tapachula',
  postalCode: '30700',
};

export const INITIAL_ORDERS: OrderRecord[] = [
  {
    id: 'AR-4829',
    summary:
      'Pantalla OLED Super Retina Apple iPhone 14 + Tapa Trasera Cristal MagSafe iPhone 14 Pro',
    status: 'En camino',
    dateLabel: 'Entrega: 14 dic 2026',
    createdAt: Date.UTC(2026, 11, 10, 17, 30, 0),
    total: 2570.0,
    shippingCity: 'Tapachula',
    deliveryLabel: 'Envío en 24 horas',
    shippingCost: 0,
    repairTotal: 0,
    paymentMethod: 'card',
    items: [
      {
        productId: 'iphone-14-oled',
        name: 'Pantalla OLED Super Retina Apple iPhone 14',
        quantity: 1,
        unitPrice: 1880.0,
      },
      {
        productId: 'iphone-14-pro-back',
        name: 'Tapa Trasera Cristal MagSafe iPhone 14 Pro',
        quantity: 1,
        unitPrice: 690.0,
      },
    ],
  },
  {
    id: 'AR-4712',
    summary: 'Batería Alta Capacidad Apple iPhone 14 Pro',
    status: 'Entregado',
    dateLabel: 'Entregado: 28 nov 2026',
    createdAt: Date.UTC(2026, 10, 28, 15, 15, 0),
    total: 760.0,
    shippingCity: 'Tapachula',
    deliveryLabel: 'Recíbelo en 1 hora en Tapachula (3 km)',
    shippingCost: 50,
    repairTotal: 0,
    paymentMethod: 'cash',
    items: [
      {
        productId: 'iphone-14-pro-battery',
        name: 'Batería Alta Capacidad Apple iPhone 14 Pro',
        quantity: 1,
        unitPrice: 760.0,
      },
    ],
  },
];
