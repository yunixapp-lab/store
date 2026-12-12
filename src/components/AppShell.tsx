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
      {/* Desktop Frosted Minimalist Bar */}
      <header className="hidden md:block sticky top-0 z-30 w-full border-b border-black/[0.06] bg-[#F0F0F2] text-[#111111] shadow-[0_5px_20px_rgba(0,0,0,.06)]">
        <div className="w-full px-6 lg:px-10 h-[82px] flex items-center justify-between gap-8">
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, 'catalog')}
            className="inline-flex items-center gap-3 text-[#111111] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] rounded-lg"
          >
            <span className="flex flex-col leading-none"><span className="font-headline text-[27px] font-semibold tracking-[-.05em] text-[#111111]">Tapachula<span className="text-[#111111]">.</span></span><span className="mt-1 text-[9px] font-semibold tracking-[.27em] text-[#55555B]">STORE · CHIAPAS</span></span>
          </a>

          <nav
            aria-label="Navegación principal"
            className="flex items-center gap-8 text-[13px] font-medium"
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
                  className={`relative py-1.5 transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] rounded-xs ${
                    active
                      ? 'text-[#111111] font-semibold'
                      : 'text-[#55555B] hover:text-[#111111]'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && (
                    <motion.span
                      layoutId="desktop-nav-underline"
                      transition={{ duration: 0.22, ease: [0.25, 0.1, 0.25, 1] }}
                      className="absolute inset-x-0 -bottom-[1px] h-[2px] bg-[#111111] rounded-full"
                    />
                  )}
                </a>
              );
            })}
          </nav>

          <div className="shrink-0 flex items-center gap-5">
            <a href="/" onClick={(e) => handleLinkClick(e, "catalog")} aria-label="Tapachula Store, inicio" className="inline-flex items-center justify-center w-10 h-10 text-[#111111]"><svg viewBox="0 0 24 24" className="w-[30px] h-[30px]" fill="currentColor" aria-hidden="true"><path d="M16.7 12.8c0-2.1 1.7-3.1 1.8-3.2-1-1.5-2.6-1.7-3.2-1.7-1.4-.1-2.7.8-3.4.8-.7 0-1.8-.8-3-.8-1.5 0-2.9.9-3.7 2.2-1.6 2.8-.4 6.9 1.1 9.1.7 1.1 1.5 2.3 2.6 2.2 1-.1 1.4-.7 2.7-.7s1.7.7 2.8.7c1.2 0 1.9-1.1 2.6-2.2.8-1.2 1.1-2.4 1.1-2.5-.1 0-2.4-.9-2.4-3.9ZM14.5 6.5c.6-.7 1-1.7.9-2.7-.9 0-2 .6-2.7 1.3-.6.7-1.1 1.6-1 2.6 1 .1 2.1-.5 2.8-1.2Z"/></svg></a>
            <a
              href="/carrito"
              rel="nofollow"
              onClick={(e) => handleLinkClick(e, 'cart')}
              aria-label={`Bolsa de compras, ${cartCount} artículos`}
              className="inline-flex items-center gap-2 min-h-[38px] px-4 py-1.5 rounded-full bg-[#111111] hover:bg-[#333333] text-white text-[13px] font-semibold transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] focus-visible:ring-offset-2"
            >
              <ShoppingBag className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Bolsa</span>
              {cartCount > 0 && (
                <motion.span
                  key={cartCount}
                  initial={{ scale: 0.75 }}
                  animate={{ scale: 1 }}
                  transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
                  className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-white text-[#0071E3] text-[11px] font-bold tabular-nums"
                >
                  {cartCount}
                </motion.span>
              )}
            </a>
          </div>
        </div>
      </header>

      {/* Mobile Frosted Sticky Header */}
      <header className="md:hidden sticky top-0 z-30 w-full border-b border-black/[0.06] bg-[#F0F0F2] text-[#111111] shadow-[0_4px_16px_rgba(0,0,0,.05)] px-4 py-3">
        {isFlowHeader ? (
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => onNavigate(backRoute)}
                aria-label={backLabel}
                className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-white text-[#111111] hover:bg-[#E5E5E7] transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
              >
                <ArrowLeft className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </button>
              <div className="flex flex-col min-w-0">
                <h1 className="font-headline text-[17px] font-semibold text-[#111111] leading-tight">
                  {headerTitle}
                </h1>
                {headerSubtitle && (
                  <span className="text-[12px] font-medium text-[#55555B] tabular-nums leading-snug">
                    {headerSubtitle}
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('catalog')}
              aria-label="Inicio Tapachula Store"
              className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-white text-[#111111] shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
            >
              <svg viewBox="0 0 24 24" className="w-[27px] h-[27px]" fill="currentColor" aria-hidden="true"><path d="M16.7 12.8c0-2.1 1.7-3.1 1.8-3.2-1-1.5-2.6-1.7-3.2-1.7-1.4-.1-2.7.8-3.4.8-.7 0-1.8-.8-3-.8-1.5 0-2.9.9-3.7 2.2-1.6 2.8-.4 6.9 1.1 9.1.7 1.1 1.5 2.3 2.6 2.2 1-.1 1.4-.7 2.7-.7s1.7.7 2.8.7c1.2 0 1.9-1.1 2.6-2.2.8-1.2 1.1-2.4 1.1-2.5-.1 0-2.4-.9-2.4-3.9ZM14.5 6.5c.6-.7 1-1.7.9-2.7-.9 0-2 .6-2.7 1.3-.6.7-1.1 1.6-1 2.6 1 .1 2.1-.5 2.8-1.2Z"/></svg>
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => onNavigate('catalog')}
              className="inline-flex items-center gap-2.5 min-h-[44px] text-[#111111] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] rounded-lg"
            >
              <span className="flex flex-col leading-none"><span className="font-headline text-[23px] font-semibold tracking-[-.05em] text-[#111111]">Tapachula<span className="text-[#111111]">.</span></span><span className="mt-1 text-[8px] font-semibold tracking-[.25em] text-[#55555B]">STORE · CHIAPAS</span></span>
            </button>

            <div className="flex items-center gap-2">
              <a href="/" onClick={(e) => handleLinkClick(e, "catalog")} aria-label="Tapachula Store, inicio" className="inline-flex items-center justify-center w-10 h-10 text-[#111111]"><svg viewBox="0 0 24 24" className="w-[30px] h-[30px]" fill="currentColor" aria-hidden="true"><path d="M16.7 12.8c0-2.1 1.7-3.1 1.8-3.2-1-1.5-2.6-1.7-3.2-1.7-1.4-.1-2.7.8-3.4.8-.7 0-1.8-.8-3-.8-1.5 0-2.9.9-3.7 2.2-1.6 2.8-.4 6.9 1.1 9.1.7 1.1 1.5 2.3 2.6 2.2 1-.1 1.4-.7 2.7-.7s1.7.7 2.8.7c1.2 0 1.9-1.1 2.6-2.2.8-1.2 1.1-2.4 1.1-2.5-.1 0-2.4-.9-2.4-3.9ZM14.5 6.5c.6-.7 1-1.7.9-2.7-.9 0-2 .6-2.7 1.3-.6.7-1.1 1.6-1 2.6 1 .1 2.1-.5 2.8-1.2Z"/></svg></a>
              <button
              type="button"
              onClick={() => onNavigate('cart')}
              aria-label={`Bolsa de compras, ${cartCount} artículos`}
              className="relative inline-flex items-center justify-center w-11 h-11 rounded-full bg-white text-[#1D1D1F] hover:bg-[#E8E8ED] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
            >
              <ShoppingBag className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              {cartCount > 0 && (
                <motion.span
                  key={cartCount}
                  initial={{ scale: 0.75 }}
                  animate={{ scale: 1 }}
                  transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
                  className="absolute -top-0.5 -right-0.5 inline-flex items-center justify-center min-w-[20px] h-5 px-1 rounded-full bg-[#F0C98D] text-[#17212B] text-[11px] font-semibold tabular-nums border-2 border-white"
                >
                  {cartCount}
                </motion.span>
              )}
            </button>
            </div>
          </div>
        )}
      </header>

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
