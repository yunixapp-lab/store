import React from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ShoppingBag,
  Smartphone,
  Store,
  User,
  Wrench,
} from 'lucide-react';
import { AppRoute } from '../types';

interface AppShellProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  cartCount: number;
  storePhone?: string;
  headerTitle?: string;
  headerSubtitle?: string;
  backRoute?: AppRoute;
  backLabel?: string;
  children: React.ReactNode;
}

export function AppShell({
  route,
  onNavigate,
  cartCount,
  storePhone,
  headerTitle,
  headerSubtitle,
  backRoute = 'catalog',
  backLabel = 'Volver',
  children,
}: AppShellProps) {
  const legalLinks = [
    { href: '/aviso-de-privacidad', label: 'Aviso de privacidad' },
    { href: '/terminos-y-condiciones', label: 'Términos y condiciones' },
    { href: '/envios-y-entregas', label: 'Envíos y entregas' },
    { href: '/cambios-y-devoluciones', label: 'Cambios y devoluciones' },
    { href: '/garantias', label: 'Garantías' },
  ];

  const isFlowHeader =
    route === 'cart' || route === 'checkout' || route === 'stp-gateway';
  const hideBottomNav = route === 'checkout' || route === 'stp-gateway';

  const navItems: { id: AppRoute; label: string; icon: React.ReactNode }[] = [
    {
      id: 'catalog',
      label: 'Tienda',
      icon: <Store className="w-5 h-5" strokeWidth={1.5} aria-hidden="true" />,
    },
    {
      id: 'repairs',
      label: 'Reparaciones',
      icon: <Wrench className="w-5 h-5" strokeWidth={1.5} aria-hidden="true" />,
    },
    {
      id: 'cart',
      label: 'Bolsa',
      icon: <ShoppingBag className="w-5 h-5" strokeWidth={1.5} aria-hidden="true" />,
    },
    {
      id: 'account',
      label: 'Cuenta',
      icon: <User className="w-5 h-5" strokeWidth={1.5} aria-hidden="true" />,
    },
  ];

  const routeHref = (target: AppRoute) => {
    switch (target) {
      case 'catalog':
        return '/';
      case 'repairs':
        return '/reparaciones';
      case 'cart':
        return '/carrito';
      case 'checkout':
        return '/envio';
      case 'account':
        return '/cuenta';
      default:
        return '/';
    }
  };

  const handleLinkClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    target: AppRoute
  ) => {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      onNavigate(target);
    }
  };

  const isNavActive = (itemId: AppRoute) => {
    if (itemId === 'catalog' && (route === 'catalog' || route === 'detail')) {
      return true;
    }
    if (
      itemId === 'cart' &&
      (route === 'cart' || route === 'checkout' || route === 'stp-gateway')
    ) {
      return true;
    }
    return route === itemId;
  };

  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] flex flex-col">
      {/* Brand masthead: edge-to-edge background, inset brand and mark */}
      <header className="sticky top-0 z-30 w-full border-b border-black/[0.06] bg-[#F0F0F2] text-[#111111] shadow-[0_4px_18px_rgba(0,0,0,.045)]">
        {isFlowHeader ? (
          <>
          <div className="md:hidden flex items-center justify-between gap-3 px-[6%] py-3">
            <div className="flex items-center gap-3 min-w-0">
              <button type="button" onClick={() => onNavigate(backRoute)} aria-label={backLabel} className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-white text-[#111111] shrink-0">
                <ArrowLeft className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </button>
              <div className="flex flex-col min-w-0">
                <h1 className="font-headline text-[17px] font-semibold leading-tight">{headerTitle}</h1>
                {headerSubtitle && <span className="text-[12px] font-medium text-[#55555B] tabular-nums">{headerSubtitle}</span>}
              </div>
            </div>
            <button type="button" onClick={() => onNavigate('catalog')} aria-label="Inicio Tapachula Store" className="inline-flex items-center justify-center w-10 h-10 text-[#111111] shrink-0">
              <svg viewBox="0 0 24 24" className="w-7 h-7" fill="currentColor" aria-hidden="true"><path d="M16.7 12.8c0-2.1 1.7-3.1 1.8-3.2-1-1.5-2.6-1.7-3.2-1.7-1.4-.1-2.7.8-3.4.8-.7 0-1.8-.8-3-.8-1.5 0-2.9.9-3.7 2.2-1.6 2.8-.4 6.9 1.1 9.1.7 1.1 1.5 2.3 2.6 2.2 1-.1 1.4-.7 2.7-.7s1.7.7 2.8.7c1.2 0 1.9-1.1 2.6-2.2.8-1.2 1.1-2.4 1.1-2.5-.1 0-2.4-.9-2.4-3.9ZM14.5 6.5c.6-.7 1-1.7.9-2.7-.9 0-2 .6-2.7 1.3-.6.7-1.1 1.6-1 2.6 1 .1 2.1-.5 2.8-1.2Z"/></svg>
            </button>
          </div>
          <div className="hidden md:flex items-center justify-between gap-6 px-[5%] py-5">
            <div className="flex items-center gap-4 min-w-0">
              <button type="button" onClick={() => onNavigate(backRoute)} aria-label={backLabel} className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-white text-[#111111] shrink-0"><ArrowLeft className="w-5 h-5" aria-hidden="true" /></button>
              <div className="min-w-0"><h1 className="font-headline text-[22px] font-semibold">{headerTitle}</h1>{headerSubtitle && <span className="text-[13px] text-[#55555B]">{headerSubtitle}</span>}</div>
            </div>
            <button type="button" onClick={() => onNavigate('catalog')} aria-label="Inicio Tapachula Store" className="text-[#111111]"><svg viewBox="0 0 24 24" className="w-9 h-9" fill="currentColor" aria-hidden="true"><path d="M16.7 12.8c0-2.1 1.7-3.1 1.8-3.2-1-1.5-2.6-1.7-3.2-1.7-1.4-.1-2.7.8-3.4.8-.7 0-1.8-.8-3-.8-1.5 0-2.9.9-3.7 2.2-1.6 2.8-.4 6.9 1.1 9.1.7 1.1 1.5 2.3 2.6 2.2 1-.1 1.4-.7 2.7-.7s1.7.7 2.8.7c1.2 0 1.9-1.1 2.6-2.2.8-1.2 1.1-2.4 1.1-2.5-.1 0-2.4-.9-2.4-3.9ZM14.5 6.5c.6-.7 1-1.7.9-2.7-.9 0-2 .6-2.7 1.3-.6.7-1.1 1.6-1 2.6 1 .1 2.1-.5 2.8-1.2Z"/></svg></button>
          </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-6 px-[5%] py-5 md:py-7">
              <a href="/" onClick={(e) => handleLinkClick(e, 'catalog')} aria-label="Tapachula Store, inicio" className="font-headline text-[clamp(34px,6.2vw,76px)] font-semibold tracking-[-.055em] leading-none text-[#800B3B] whitespace-nowrap">
                Tapachula Store
              </a>
              <a href="/" onClick={(e) => handleLinkClick(e, 'catalog')} aria-label="Tapachula Store, inicio" className="inline-flex items-center justify-center text-[#111111] shrink-0">
                <svg viewBox="0 0 24 24" className="w-[clamp(54px,8vw,104px)] h-[clamp(54px,8vw,104px)]" fill="currentColor" aria-hidden="true"><path d="M16.7 12.8c0-2.1 1.7-3.1 1.8-3.2-1-1.5-2.6-1.7-3.2-1.7-1.4-.1-2.7.8-3.4.8-.7 0-1.8-.8-3-.8-1.5 0-2.9.9-3.7 2.2-1.6 2.8-.4 6.9 1.1 9.1.7 1.1 1.5 2.3 2.6 2.2 1-.1 1.4-.7 2.7-.7s1.7.7 2.8.7c1.2 0 1.9-1.1 2.6-2.2.8-1.2 1.1-2.4 1.1-2.5-.1 0-2.4-.9-2.4-3.9ZM14.5 6.5c.6-.7 1-1.7.9-2.7-.9 0-2 .6-2.7 1.3-.6.7-1.1 1.6-1 2.6 1 .1 2.1-.5 2.8-1.2Z"/></svg>
              </a>
            </div>
            <div className="hidden md:flex items-center justify-between px-[5%] pb-4">
              <nav aria-label="Navegación principal" className="flex items-center gap-8 text-[13px] font-medium">
                {navItems.map((item) => {
                  const active = isNavActive(item.id);
                  return <a key={item.id} href={routeHref(item.id)} rel={item.id !== 'catalog' ? 'nofollow' : undefined} onClick={(e) => handleLinkClick(e, item.id)} aria-current={active ? 'page' : undefined} className={`relative py-1.5 transition-colors whitespace-nowrap ${active ? 'text-[#111111] font-semibold' : 'text-[#55555B] hover:text-[#111111]'}`}>
                    <span>{item.label}</span>
                    {active && <motion.span layoutId="desktop-nav-underline" transition={{ duration: 0.22, ease: [0.25, 0.1, 0.25, 1] }} className="absolute inset-x-0 -bottom-[1px] h-[2px] bg-[#111111] rounded-full" />}
                  </a>;
                })}
              </nav>
              <a href="/carrito" rel="nofollow" onClick={(e) => handleLinkClick(e, 'cart')} aria-label={`Bolsa de compras, ${cartCount} artículos`} className="inline-flex items-center gap-2 min-h-[38px] px-4 py-1.5 rounded-full bg-[#111111] hover:bg-[#333333] text-white text-[13px] font-semibold">
                <ShoppingBag className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" /><span>Bolsa</span>{cartCount > 0 && <span className="tabular-nums">{cartCount}</span>}
              </a>
            </div>
            <div className="md:hidden flex items-center justify-between px-[6%] pb-2">
              <span className="text-[11px] font-medium text-[#55555B]">Tapachula, Chiapas</span>
              <button type="button" onClick={() => onNavigate('cart')} aria-label={`Bolsa de compras, ${cartCount} artículos`} className="relative inline-flex items-center justify-center w-10 h-10 rounded-full bg-white text-[#111111]">
                <ShoppingBag className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                {cartCount > 0 && <span className="absolute -top-0.5 -right-0.5 min-w-5 h-5 px-1 rounded-full bg-[#111111] text-white text-[11px]">{cartCount}</span>}
              </button>
            </div>
          </>
        )}
      </header>

      {!hideBottomNav && (
        <nav aria-label="Navegación principal móvil" className="md:hidden sticky bottom-0 z-30 bg-white/85 backdrop-blur-[20px] border-t border-black/[0.08] px-2 py-1 grid grid-cols-4 gap-1">
          {navItems.map((item) => {
            const active = isNavActive(item.id);
            return <a key={item.id} href={routeHref(item.id)} rel={item.id !== 'catalog' ? 'nofollow' : undefined} onClick={(e) => handleLinkClick(e, item.id)} aria-current={active ? 'page' : undefined} className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl ${active ? 'text-[#0071E3] font-semibold' : 'text-[#6E6E73] font-medium'}`}>
              <span className="relative inline-flex">{item.icon}{item.id === 'cart' && cartCount > 0 && <span className="absolute -top-1.5 -right-2.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#0071E3] text-white text-[10px] font-bold">{cartCount}</span>}</span>
              <span className="text-[11px] leading-4 whitespace-nowrap">{item.label}</span>
            </a>;
          })}
        </nav>
      )}
      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-md md:max-w-6xl mx-auto px-4 sm:px-5 md:px-6 py-6 md:py-10">
        {children}
      </main>


      <footer className="mt-auto border-t border-[#DCDCE2] bg-white">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 py-9 md:grid-cols-[1.2fr_2fr] md:px-9">
          <div className="max-w-sm">
            <a href="/" className="inline-flex flex-col leading-none">
              <span className="font-headline text-[23px] font-semibold tracking-[-.045em] text-[#17212B]">Tapachula<span className="text-[#A66B22]">.</span></span>
              <span className="mt-1 text-[9px] font-semibold tracking-[.25em] text-[#6B7077]">STORE · CHIAPAS</span>
            </a>
            <p className="mt-4 text-[13px] leading-6 text-[#626269]">Refacciones y tecnología con atención local en Tapachula, Chiapas.</p>
            {storePhone && <p className="mt-2 text-[13px] font-medium text-[#34343A]">Atención: {storePhone}</p>}
          </div>
          <div>
            <h2 className="text-[11px] font-bold uppercase tracking-[.15em] text-[#6B7077]">Información y políticas</h2>
            <nav aria-label="Información legal" className="mt-4 grid grid-cols-2 gap-x-5 gap-y-3 sm:grid-cols-3">
              {legalLinks.map((link) => <a key={link.href} href={link.href} className="text-[12px] leading-5 text-[#4C5057] underline-offset-4 transition hover:text-[#17212B] hover:underline">{link.label}</a>)}
            </nav>
          </div>
        </div>
        <div className="border-t border-[#E8E8ED]">
          <div className="mx-auto flex max-w-7xl flex-col gap-1 px-5 py-4 text-[11px] leading-5 text-[#707078] sm:flex-row sm:items-center sm:justify-between md:px-9">
            <span>© 2026 Tapachula Store. Todos los derechos reservados.</span>
            <span>Tapachula, Chiapas, México</span>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar */}
      {!hideBottomNav && (
        <nav
          aria-label="Navegación principal móvil"
          className="md:hidden sticky bottom-0 z-30 bg-white/85 backdrop-blur-[20px] backdrop-saturate-[180%] border-t border-black/[0.08] px-2 py-1 grid grid-cols-4 gap-1"
        >
          {navItems.map((item) => {
            const active = isNavActive(item.id);
            return (
              <a
                key={item.id}
                href={routeHref(item.id)}
                rel={item.id !== 'catalog' ? 'nofollow' : undefined}
                onClick={(e) => handleLinkClick(e, item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] ${
                  active
                    ? 'text-[#0071E3] font-semibold'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F] font-medium'
                }`}
              >
                <span className="relative inline-flex">
                  {item.icon}
                  {item.id === 'cart' && cartCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#0071E3] text-white text-[10px] font-bold tabular-nums border border-white">
                      {cartCount}
                    </span>
                  )}
                </span>
                <span className="text-[11px] leading-4 whitespace-nowrap">
                  {item.label}
                </span>
              </a>
            );
          })}
        </nav>
      )}
    </div>
  );
}
