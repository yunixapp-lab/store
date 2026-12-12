import React from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ShoppingBag,
  Smartphone,
  Store,
  User,
} from 'lucide-react';
import { AppRoute } from '../types';

interface AppShellProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  cartCount: number;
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
  headerTitle,
  headerSubtitle,
  backRoute = 'catalog',
  backLabel = 'Volver',
  children,
}: AppShellProps) {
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
    <div className="min-h-screen bg-[#F7F4ED] text-[#304237] flex flex-col">
      {/* Desktop Frosted Minimalist Bar */}
      <header className="hidden md:block sticky top-0 z-30 bg-[#FBF8F2]/90 backdrop-blur-[22px] backdrop-saturate-[155%] border-b border-[#E5DED2]">
        <div className="max-w-7xl mx-auto px-6 h-[68px] flex items-center justify-between gap-8">
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, 'catalog')}
            className="inline-flex items-center gap-2.5 text-[#1D1D1F] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#789079] rounded-lg"
          >
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-[12px] bg-[#355442] text-[#F5E9CC]">
              <Smartphone className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <span className="font-headline text-[18px] font-semibold tracking-[-0.02em] whitespace-nowrap">
              Repara<span className="text-[#9C8060] font-bold">Cel</span>
            </span>
          </a>

          <nav
            aria-label="Navegación principal"
            className="flex items-center gap-8 text-[14px] font-medium"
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
                  className={`relative py-1.5 transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#789079] rounded-xs ${
                    active
                      ? 'text-[#355442] font-semibold'
                      : 'text-[#879084] hover:text-[#355442]'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && (
                    <motion.span
                      layoutId="desktop-nav-underline"
                      transition={{ duration: 0.22, ease: [0.25, 0.1, 0.25, 1] }}
                      className="absolute inset-x-0 -bottom-[1px] h-[2px] bg-[#9B8060] rounded-full"
                    />
                  )}
                </a>
              );
            })}
          </nav>

          <div className="shrink-0">
            <a
              href="/carrito"
              rel="nofollow"
              onClick={(e) => handleLinkClick(e, 'cart')}
              aria-label={`Bolsa de compras, ${cartCount} artículos`}
              className="inline-flex items-center gap-2 min-h-[38px] px-4 py-1.5 rounded-full bg-[#355442] hover:bg-[#263F30] text-white text-[13px] font-medium transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#789079] focus-visible:ring-offset-2"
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
      <header className="md:hidden sticky top-0 z-30 bg-[#FBF8F2]/90 backdrop-blur-[22px] backdrop-saturate-[155%] border-b border-[#E5DED2] px-4 py-2.5">
        {isFlowHeader ? (
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => onNavigate(backRoute)}
                aria-label={backLabel}
                className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#F7F4ED] text-[#304237] hover:bg-[#E8E8ED] transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#789079]"
              >
                <ArrowLeft className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </button>
              <div className="flex flex-col min-w-0">
                <h1 className="font-headline text-[17px] font-semibold text-[#1D1D1F] leading-tight">
                  {headerTitle}
                </h1>
                {headerSubtitle && (
                  <span className="text-[12px] font-medium text-[#6E6E73] tabular-nums leading-snug">
                    {headerSubtitle}
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('catalog')}
              aria-label="Inicio ReparaCel"
              className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#355442] text-white shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#789079]"
            >
              <Smartphone className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => onNavigate('catalog')}
              className="inline-flex items-center gap-2.5 min-h-[44px] text-[#1D1D1F] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#789079] rounded-lg"
            >
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-[12px] bg-[#355442] text-[#F5E9CC]">
                <Smartphone className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <span className="font-headline text-[18px] font-semibold tracking-[-0.02em]">
                Repara<span className="text-[#9C8060] font-bold">Cel</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('cart')}
              aria-label={`Bolsa de compras, ${cartCount} artículos`}
              className="relative inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#F7F4ED] text-[#304237] hover:bg-[#E8E8ED] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#789079]"
            >
              <ShoppingBag className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              {cartCount > 0 && (
                <motion.span
                  key={cartCount}
                  initial={{ scale: 0.75 }}
                  animate={{ scale: 1 }}
                  transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
                  className="absolute -top-0.5 -right-0.5 inline-flex items-center justify-center min-w-[20px] h-5 px-1 rounded-full bg-[#0071E3] text-white text-[11px] font-semibold tabular-nums border-2 border-white"
                >
                  {cartCount}
                </motion.span>
              )}
            </button>
          </div>
        )}
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-md md:max-w-7xl mx-auto px-4 sm:px-6 md:px-8 py-5 md:py-8">
        {children}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      {!hideBottomNav && (
        <nav
          aria-label="Navegación principal móvil"
          className="md:hidden sticky bottom-0 z-30 bg-[#FBF8F2]/90 backdrop-blur-[20px] backdrop-saturate-[155%] border-t border-[#E5DED2] px-2 py-1 grid grid-cols-3 gap-1"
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
                className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#789079] ${
                  active
                    ? 'text-[#0071E3] font-semibold'
                    : 'text-[#879084] hover:text-[#355442] font-medium'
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
