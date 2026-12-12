import { IMAGE_URLS } from '../data/initialStore';
import { AppRoute, Product } from '../types';
import { getProductPath, getProductSlug } from './slug';

const FALLBACK_IMAGE = IMAGE_URLS.backCoverIphone14;

function toAbsoluteUrl(origin: string, src: string): string {
  if (!src) return FALLBACK_IMAGE;
  if (src.startsWith('http://') || src.startsWith('https://')) {
    return src;
  }
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}${src.startsWith('/') ? '' : '/'}${src}`;
}

function upsertMetaByName(name: string, content: string) {
  let tag = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute('name', name);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

function upsertMetaByProperty(property: string, content: string) {
  let tag = document.querySelector<HTMLMetaElement>(
    `meta[property="${property}"]`
  );
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute('property', property);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

function removeMetaByProperty(property: string) {
  const tag = document.querySelector(`meta[property="${property}"]`);
  if (tag) tag.remove();
}

function upsertCanonical(href: string) {
  let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function upsertJsonLd(id: string, data: Record<string, unknown>) {
  let script = document.getElementById(id) as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = id;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(data);
}

function clampDescription(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= 160) return clean;
  return `${clean.slice(0, 157).trimEnd()}...`;
}

export function buildSitemapXml(origin: string, products: Product[]): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const today = new Date().toISOString().slice(0, 10);
  const published = products.filter((p) => p.published && p.brand === 'Apple');

  const staticLegalEntries = [
    'aviso-de-privacidad',
    'terminos-y-condiciones',
    'envios-y-entregas',
    'cambios-y-devoluciones',
    'garantias',
  ].map((slug) => `  <url>
    <loc>${cleanOrigin}/${slug}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>yearly</changefreq>
    <priority>0.3</priority>
  </url>`).join(String.fromCharCode(10));

  const productEntries = published
    .map(
      (p) => `  <url>
    <loc>${cleanOrigin}${getProductPath(p)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${cleanOrigin}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${cleanOrigin}/catalogo</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
  </url>
${staticLegalEntries}
${productEntries}
</urlset>`;
}

export interface RouteSeoInput {
  route: AppRoute;
  activeProduct?: Product;
  publishedProducts: Product[];
  searchTerm?: string;
}

export function applyRouteSeo({
  route,
  activeProduct,
  publishedProducts,
  searchTerm,
}: RouteSeoInput): void {
  const origin = window.location.origin;

  if (route === 'detail' && activeProduct) {
    const slug = getProductSlug(activeProduct);
    const canonicalUrl = `${origin}/repuesto/${encodeURIComponent(slug)}`;
    const primaryImage = toAbsoluteUrl(
      origin,
      activeProduct.gallery[0]?.src || ''
    );
    const title = `${activeProduct.name} | Tapachula Store`;
    const description = clampDescription(
      `${activeProduct.name} (Apple) por $${activeProduct.price.toFixed(2)} MXN. ${activeProduct.shortNote}. Envío 24 h o en 1 hora en Tapachula.`
    );

    document.title = title;
    upsertMetaByName('description', description);
    upsertMetaByName(
      'robots',
      activeProduct.published
        ? 'index, follow, max-image-preview:large, max-snippet:-1'
        : 'noindex, follow'
    );
    upsertCanonical(canonicalUrl);

    upsertMetaByProperty('og:type', 'product');
    upsertMetaByProperty('og:url', canonicalUrl);
    upsertMetaByProperty('og:title', title);
    upsertMetaByProperty('og:description', description);
    upsertMetaByProperty('og:image', primaryImage);
    upsertMetaByProperty('og:image:alt', activeProduct.name);
    upsertMetaByProperty('product:price:amount', activeProduct.price.toFixed(2));
    upsertMetaByProperty('product:price:currency', 'MXN');

    upsertMetaByName('twitter:title', title);
    upsertMetaByName('twitter:description', description);
    upsertMetaByName('twitter:image', primaryImage);

    upsertJsonLd('repumovil-dynamic-schema', {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            {
              '@type': 'ListItem',
              position: 1,
              name: 'Inicio',
              item: `${origin}/`,
            },
            {
              '@type': 'ListItem',
              position: 2,
              name: activeProduct.series ?? activeProduct.category,
              item: `${origin}/catalogo`,
            },
            {
              '@type': 'ListItem',
              position: 3,
              name: activeProduct.name,
              item: canonicalUrl,
            },
          ],
        },
        {
          '@type': 'Product',
          '@id': `${canonicalUrl}#product`,
          name: activeProduct.name,
          sku: activeProduct.id,
          mpn: slug,
          url: canonicalUrl,
          image: activeProduct.gallery.map((g) => toAbsoluteUrl(origin, g.src)),
          description,
          category: activeProduct.category,
          brand: {
            '@type': 'Brand',
            name: 'Apple',
          },
          additionalProperty: activeProduct.specs.map((spec) => ({
            '@type': 'PropertyValue',
            name: spec.label,
            value: spec.value,
          })),
          offers: {
            '@type': 'Offer',
            url: canonicalUrl,
            priceCurrency: 'MXN',
            price: activeProduct.price.toFixed(2),
            availability:
              activeProduct.published && activeProduct.stock > 0
                ? 'https://schema.org/InStock'
                : 'https://schema.org/OutOfStock',
            itemCondition: 'https://schema.org/NewCondition',
            seller: {
              '@type': 'Organization',
              name: 'Tapachula Store',
            },
          },
        },
        {
          '@type': 'FAQPage',
          mainEntity: [
            {
              '@type': 'Question',
              name: `¿Cómo instalar o probar ${activeProduct.name}?`,
              acceptedAnswer: {
                '@type': 'Answer',
                text: activeProduct.installationTip,
              },
            },
            {
              '@type': 'Question',
              name: '¿Qué garantía, envío y reparación incluye?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'Las pantallas instaladas o sin micas originales no aplican a garantía; prueba imagen y tacto antes del montaje. Envío en 24 horas y entrega en 1 hora en Tapachula, además de servicio de instalación profesional.',
              },
            },
          ],
        },
      ],
    });
    return;
  }

  removeMetaByProperty('product:price:amount');
  removeMetaByProperty('product:price:currency');

  if (route === 'legal') {
    const legalPath = '/' + window.location.pathname.split('/').filter(Boolean).join('/');
    const legalPages: Record<string, { title: string; description: string }> = {
      '/aviso-de-privacidad': { title: 'Aviso de privacidad | Tapachula Store', description: 'Conoce cómo Tapachula Store trata tus datos personales y cómo ejercer tus derechos ARCO.' },
      '/terminos-y-condiciones': { title: 'Términos y condiciones | Tapachula Store', description: 'Condiciones de compra, productos, pedidos, precios y atención de Tapachula Store.' },
      '/envios-y-entregas': { title: 'Envíos y entregas | Tapachula Store', description: 'Modalidades de entrega local en Tapachula, cobertura, tarifas y tiempos estimados.' },
      '/cambios-y-devoluciones': { title: 'Cambios y devoluciones | Tapachula Store', description: 'Cómo solicitar cambios, devoluciones, cancelaciones y atención postventa.' },
      '/garantias': { title: 'Garantías | Tapachula Store', description: 'Información de garantías de refacciones y servicios de Tapachula Store.' },
    };
    const page = legalPages[legalPath] ?? legalPages['/terminos-y-condiciones'];
    document.title = page.title;
    upsertMetaByName('description', page.description);
    upsertMetaByName('robots', 'index, follow');
    upsertCanonical(`${origin}${legalPath}`);
    upsertMetaByProperty('og:type', 'website');
    upsertMetaByProperty('og:url', `${origin}${legalPath}`);
    upsertMetaByProperty('og:title', page.title);
    upsertMetaByProperty('og:description', page.description);
    upsertJsonLd('repumovil-dynamic-schema', {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: page.title,
      description: page.description,
      url: `${origin}${legalPath}`,
      inLanguage: 'es-MX',
      publisher: { '@type': 'Organization', name: 'Tapachula Store' },
    });
    return;
  }
  if (route === 'catalog' || route === 'detail') {
    const cleanQuery = searchTerm?.trim();
    const canonicalUrl = `${origin}/`;
    const title = cleanQuery
      ? `${cleanQuery} – Repuestos Apple iPhone | Tapachula Store`
      : 'Tapachula Store – Pantallas OLED, Baterías y Refacciones iPhone';
    const description = clampDescription(
      'Compra refacciones Apple iPhone en MXN con servicio de reparación, envío en 24 horas y entrega en 1 hora en Tapachula. Pago SPEI STP o tarjeta.'
    );
    const defaultOgImage = toAbsoluteUrl(origin, IMAGE_URLS.iphoneProOled);

    document.title = title;
    upsertMetaByName('description', description);
    upsertMetaByName(
      'robots',
      'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
    );
    upsertCanonical(canonicalUrl);

    upsertMetaByProperty('og:type', 'website');
    upsertMetaByProperty('og:url', canonicalUrl);
    upsertMetaByProperty('og:title', title);
    upsertMetaByProperty('og:description', description);
    upsertMetaByProperty('og:image', defaultOgImage);

    upsertMetaByName('twitter:title', title);
    upsertMetaByName('twitter:description', description);
    upsertMetaByName('twitter:image', defaultOgImage);

    upsertJsonLd('repumovil-dynamic-schema', {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Store',
          '@id': `${origin}/#store`,
          name: 'Tapachula Store',
          url: canonicalUrl,
          description,
          priceRange: '$$',
          currenciesAccepted: 'MXN',
          areaServed: 'Tapachula, Chiapas, MX',
        },
        {
          '@type': 'WebSite',
          '@id': `${origin}/#website`,
          url: canonicalUrl,
          name: 'Tapachula Store',
          inLanguage: 'es-MX',
          potentialAction: {
            '@type': 'SearchAction',
            target: `${origin}/catalogo?q={search_term_string}`,
            'query-input': 'required name=search_term_string',
          },
        },
        {
          '@type': 'CollectionPage',
          '@id': `${origin}/#catalog`,
          url: canonicalUrl,
          name: 'Catálogo exclusivo de repuestos Apple iPhone',
          description,
          mainEntity: {
            '@type': 'ItemList',
            numberOfItems: publishedProducts.length,
            itemListElement: publishedProducts.map((product, index) => {
              const productUrl = `${origin}${getProductPath(product)}`;
              return {
                '@type': 'ListItem',
                position: index + 1,
                url: productUrl,
                item: {
                  '@type': 'Product',
                  name: product.name,
                  sku: product.id,
                  url: productUrl,
                  image: toAbsoluteUrl(origin, product.gallery[0]?.src || ''),
                  brand: {
                    '@type': 'Brand',
                    name: 'Apple',
                  },
                  offers: {
                    '@type': 'Offer',
                    url: productUrl,
                    priceCurrency: 'MXN',
                    price: product.price.toFixed(2),
                    availability:
                      product.stock > 0
                        ? 'https://schema.org/InStock'
                        : 'https://schema.org/OutOfStock',
                  },
                },
              };
            }),
          },
        },
      ],
    });
    return;
  }

  // Private / transactional routes: mark noindex, nofollow so crawl budget stays on catalog & product slugs
  const privateTitles: Record<
    Exclude<AppRoute, 'catalog' | 'detail' | 'legal'>,
    string
  > = {
    cart: 'Tu bolsa de compras | Tapachula Store',
    checkout: 'Envío y confirmación de pago | Tapachula Store',
    'stp-gateway': 'Pasarela de pago STP (SPEI) | Tapachula Store',
    account: 'Mi cuenta y pedidos | Tapachula Store',
  };

  const privateTitle = privateTitles[route];
  const privatePath =
    route === 'cart'
      ? '/carrito'
      : route === 'checkout'
        ? '/envio'
        : route === 'stp-gateway'
          ? '/pago-stp'
          : '/cuenta';

  document.title = privateTitle;
  upsertMetaByName('robots', 'noindex, nofollow');
  upsertCanonical(`${origin}${privatePath}`);
  upsertMetaByProperty('og:type', 'website');
  upsertMetaByProperty('og:url', `${origin}${privatePath}`);
  upsertMetaByProperty('og:title', privateTitle);
  upsertJsonLd('repumovil-dynamic-schema', {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: privateTitle,
    url: `${origin}${privatePath}`,
  });
}
), '') || '/';
    const legalPages: Record<string, { title: string; description: string }> = {
      '/aviso-de-privacidad': { title: 'Aviso de privacidad | Tapachula Store', description: 'Conoce cómo Tapachula Store trata tus datos personales y cómo ejercer tus derechos ARCO.' },
      '/terminos-y-condiciones': { title: 'Términos y condiciones | Tapachula Store', description: 'Condiciones de compra, productos, pedidos, precios y atención de Tapachula Store.' },
      '/envios-y-entregas': { title: 'Envíos y entregas | Tapachula Store', description: 'Modalidades de entrega local en Tapachula, cobertura, tarifas y tiempos estimados.' },
      '/cambios-y-devoluciones': { title: 'Cambios y devoluciones | Tapachula Store', description: 'Cómo solicitar cambios, devoluciones, cancelaciones y atención postventa.' },
      '/garantias': { title: 'Garantías | Tapachula Store', description: 'Información de garantías de refacciones y servicios de Tapachula Store.' },
    };
    const page = legalPages[legalPath] ?? legalPages['/terminos-y-condiciones'];
    document.title = page.title;
    upsertMetaByName('description', page.description);
    upsertMetaByName('robots', 'index, follow');
    upsertCanonical(`${origin}${legalPath}`);
    upsertMetaByProperty('og:type', 'website');
    upsertMetaByProperty('og:url', `${origin}${legalPath}`);
    upsertMetaByProperty('og:title', page.title);
    upsertMetaByProperty('og:description', page.description);
    upsertJsonLd('repumovil-dynamic-schema', {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: page.title,
      description: page.description,
      url: `${origin}${legalPath}`,
      inLanguage: 'es-MX',
      publisher: { '@type': 'Organization', name: 'Tapachula Store' },
    });
    return;
  }

  removeMetaByProperty('product:price:amount');
  removeMetaByProperty('product:price:currency');

  if (route === 'catalog' || route === 'detail') {
    const cleanQuery = searchTerm?.trim();
    const canonicalUrl = `${origin}/`;
    const title = cleanQuery
      ? `${cleanQuery} – Repuestos Apple iPhone | Tapachula Store`
      : 'Tapachula Store – Pantallas OLED, Baterías y Refacciones iPhone';
    const description = clampDescription(
      'Compra refacciones Apple iPhone en MXN con servicio de reparación, envío en 24 horas y entrega en 1 hora en Tapachula. Pago SPEI STP o tarjeta.'
    );
    const defaultOgImage = toAbsoluteUrl(origin, IMAGE_URLS.iphoneProOled);

    document.title = title;
    upsertMetaByName('description', description);
    upsertMetaByName(
      'robots',
      'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
    );
    upsertCanonical(canonicalUrl);

    upsertMetaByProperty('og:type', 'website');
    upsertMetaByProperty('og:url', canonicalUrl);
    upsertMetaByProperty('og:title', title);
    upsertMetaByProperty('og:description', description);
    upsertMetaByProperty('og:image', defaultOgImage);

    upsertMetaByName('twitter:title', title);
    upsertMetaByName('twitter:description', description);
    upsertMetaByName('twitter:image', defaultOgImage);

    upsertJsonLd('repumovil-dynamic-schema', {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Store',
          '@id': `${origin}/#store`,
          name: 'Tapachula Store',
          url: canonicalUrl,
          description,
          priceRange: '$$',
          paymentAccepted: 'SPEI STP, Tarjeta de crédito, Tarjeta de débito',
          currenciesAccepted: 'MXN',
          areaServed: 'Tapachula, Chiapas, MX',
        },
        {
          '@type': 'WebSite',
          '@id': `${origin}/#website`,
          url: canonicalUrl,
          name: 'Tapachula Store',
          inLanguage: 'es-MX',
          potentialAction: {
            '@type': 'SearchAction',
            target: `${origin}/catalogo?q={search_term_string}`,
            'query-input': 'required name=search_term_string',
          },
        },
        {
          '@type': 'CollectionPage',
          '@id': `${origin}/#catalog`,
          url: canonicalUrl,
          name: 'Catálogo exclusivo de repuestos Apple iPhone',
          description,
          mainEntity: {
            '@type': 'ItemList',
            numberOfItems: publishedProducts.length,
            itemListElement: publishedProducts.map((product, index) => {
              const productUrl = `${origin}${getProductPath(product)}`;
              return {
                '@type': 'ListItem',
                position: index + 1,
                url: productUrl,
                item: {
                  '@type': 'Product',
                  name: product.name,
                  sku: product.id,
                  url: productUrl,
                  image: toAbsoluteUrl(origin, product.gallery[0]?.src || ''),
                  brand: {
                    '@type': 'Brand',
                    name: 'Apple',
                  },
                  offers: {
                    '@type': 'Offer',
                    url: productUrl,
                    priceCurrency: 'MXN',
                    price: product.price.toFixed(2),
                    availability:
                      product.stock > 0
                        ? 'https://schema.org/InStock'
                        : 'https://schema.org/OutOfStock',
                  },
                },
              };
            }),
          },
        },
      ],
    });
    return;
  }

  // Private / transactional routes: mark noindex, nofollow so crawl budget stays on catalog & product slugs
  const privateTitles: Record<
    Exclude<AppRoute, 'catalog' | 'detail'>,
    string
  > = {
    cart: 'Tu bolsa de compras | Tapachula Store',
    checkout: 'Envío y confirmación de pago | Tapachula Store',
    'stp-gateway': 'Pasarela de pago STP (SPEI) | Tapachula Store',
    account: 'Mi cuenta y pedidos | Tapachula Store',
  };

  const privateTitle = privateTitles[route];
  const privatePath =
    route === 'cart'
      ? '/carrito'
      : route === 'checkout'
        ? '/envio'
        : route === 'stp-gateway'
          ? '/pago-stp'
          : '/cuenta';

  document.title = privateTitle;
  upsertMetaByName('robots', 'noindex, nofollow');
  upsertCanonical(`${origin}${privatePath}`);
  upsertMetaByProperty('og:type', 'website');
  upsertMetaByProperty('og:url', `${origin}${privatePath}`);
  upsertMetaByProperty('og:title', privateTitle);
  upsertJsonLd('repumovil-dynamic-schema', {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: privateTitle,
    url: `${origin}${privatePath}`,
  });
}
