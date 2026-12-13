import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Landmark,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Package,
  Search,
  ShieldCheck,
  Truck,
  UserCheck,
  UserPlus,
  Wrench,
} from 'lucide-react';
import { AuthSession, OrderRecord, StoreConfig, UserProfile } from '../types';
import { formatMxn } from '../utils/currency';
import { CustomerRepairOrders } from './CustomerRepairOrders';
import { AccountHistoryPanel } from './AccountHistoryPanel';

interface AccountViewProps {
  session: AuthSession | null;
  user: UserProfile;
  orders: OrderRecord[];
  storeConfig: StoreConfig;
  onAuthenticated: (session: AuthSession) => void;
  onSignOut: () => void;
  onUpdateAddress: (address: string, city: string, postalCode: string) => void;
  onQuickSearch: (term: string) => void;
  onOpenStpGateway: (orderId: string) => void;
}

export function AccountView({
  session,
  user,
  orders,
  storeConfig,
  onAuthenticated,
  onSignOut,
  onUpdateAddress,
  onQuickSearch,
  onOpenStpGateway,
}: AccountViewProps) {
  const [authMode, setAuthMode] = useState<'login' | 'staff-login' | 'register' | 'admin-claim'>('login');
  const [emailInput, setEmailInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [bootstrapTokenInput, setBootstrapTokenInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [isEditingAddress, setIsEditingAddress] = useState(false);
  const [addressDraft, setAddressDraft] = useState(user.address);
  const [cityDraft, setCityDraft] = useState(user.city);
  const [postalDraft, setPostalDraft] = useState(user.postalCode);
  const [showWarrantyGuide, setShowWarrantyGuide] = useState(false);

  useEffect(() => {
    setAddressDraft(user.address);
    setCityDraft(user.city);
    setPostalDraft(user.postalCode);
  }, [user.address, user.city, user.postalCode]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setAuthError(null);

    const cleanEmail = emailInput.trim().toLowerCase();
    if (!cleanEmail) {
      setAuthError('Ingresa tu correo electrónico.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          password: passwordInput,
        }),
      });
      const data = (await response.json()) as Partial<AuthSession> & {
        code?: string;
        error?: string;
      };

      if (response.status === 409 && data.code === 'ADMIN_SETUP_REQUIRED') {
        setAuthMode('admin-claim');
        setPasswordInput('');
        setConfirmPasswordInput('');
        setAuthError(null);
        return;
      }

      if (!response.ok || !data.token || !data.role || !data.email) {
        setAuthError(data.error || 'No se pudo iniciar sesión.');
        return;
      }

      onAuthenticated({
        token: data.token,
        email: data.email,
        name: data.name || cleanEmail,
        role: data.role,
        permissions: Array.isArray(data.permissions) ? data.permissions : [],
      });
      setPasswordInput('');
    } catch {
      setAuthError('Error de conexión al validar tu cuenta.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setAuthError(null);

    setIsSubmitting(true);
    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: nameInput.trim(),
          email: emailInput.trim().toLowerCase(),
          password: passwordInput,
        }),
      });
      const data = (await response.json()) as Partial<AuthSession> & {
        error?: string;
      };

      if (!response.ok || !data.token || !data.role || !data.email) {
        setAuthError(data.error || 'No se pudo crear la cuenta.');
        return;
      }

      onAuthenticated({
        token: data.token,
        email: data.email,
        name: data.name || nameInput.trim(),
        role: data.role,
        permissions: Array.isArray(data.permissions) ? data.permissions : [],
      });
      setPasswordInput('');
    } catch {
      setAuthError('Error de conexión al registrar tu cuenta.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAdminClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setAuthError(null);

    if (passwordInput.length < 12) {
      setAuthError('La contraseña debe tener al menos 12 caracteres.');
      return;
    }
    if (bootstrapTokenInput.trim().length < 20) {
      setAuthError('Ingresa el código privado de activación entregado al propietario.');
      return;
    }
    if (passwordInput !== confirmPasswordInput) {
      setAuthError('Las contraseñas no coinciden.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch('/api/auth/admin/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: emailInput.trim().toLowerCase(),
          password: passwordInput,
          bootstrapToken: bootstrapTokenInput.trim(),
        }),
      });
      const data = (await response.json()) as Partial<AuthSession> & {
        error?: string;
      };

      if (!response.ok || !data.token || !data.role || !data.email) {
        setAuthError(data.error || 'No se pudo activar la cuenta.');
        return;
      }

      onAuthenticated({
        token: data.token,
        email: data.email,
        name: data.name || 'Administrador ReparaCel',
        role: data.role,
        permissions: Array.isArray(data.permissions) ? data.permissions : [],
      });
      setPasswordInput('');
      setConfirmPasswordInput('');
      setBootstrapTokenInput('');
      setAuthMode('login');
    } catch {
      setAuthError('Error de conexión al configurar la cuenta.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickCustomerSession = async () => {
    if (isSubmitting) return;
    setAuthError(null);
    setIsSubmitting(true);
    try {
      const response = await fetch('/api/auth/customer-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: user.name,
          email: user.email,
        }),
      });
      const data = (await response.json()) as Partial<AuthSession> & {
        error?: string;
      };
      if (!response.ok || !data.token || !data.role || !data.email) {
        setAuthError(data.error || 'No se pudo iniciar la sesión de cliente.');
        return;
      }
      onAuthenticated({
        token: data.token,
        email: data.email,
        name: data.name || user.name,
        role: 'customer',
        permissions: Array.isArray(data.permissions) ? data.permissions : [],
      });
    } catch {
      setAuthError('Error de conexión al abrir tu cuenta de cliente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onQuickSearch(searchQuery.trim());
  };

  const handleSaveAddress = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateAddress(
      addressDraft.trim() || user.address,
      cityDraft.trim() || user.city,
      postalDraft.trim() || user.postalCode
    );
    setIsEditingAddress(false);
  };

  // Unauthenticated: clean unified sign-in screen (Customer or Admin via same form)
  if (!session) {
    return (
      <div className="max-w-md mx-auto py-4 md:py-8 flex flex-col gap-6">
        <div className="bg-white rounded-[24px] p-6 md:p-8 flex flex-col gap-6 shadow-[0_4px_24px_rgba(0,0,0,0.03)]">
          <div className="flex flex-col gap-1.5 text-center">
            <div className="w-12 h-12 rounded-full bg-[#F5F5F7] text-[#1D1D1F] flex items-center justify-center mx-auto mb-1">
              <Lock className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <h1 className="font-headline text-[24px] font-bold text-[#1D1D1F] tracking-[-0.022em]">
              {authMode === 'register'
                ? 'Crear cuenta de cliente'
                : authMode === 'admin-claim'
                  ? 'Activar acceso del propietario'
                  : authMode === 'staff-login'
                    ? 'Acceso de equipo'
                    : 'Inicia sesión en tu cuenta'}
            </h1>
            <p className="text-[14px] text-[#6E6E73] text-pretty">
              {authMode === 'register'
                ? 'Regístrate para guardar tus direcciones y seguir tus pedidos.'
                : authMode === 'admin-claim'
                  ? 'Usa el correo de propietario y el código privado de configuración para activar tu panel.'
                  : authMode === 'staff-login'
                    ? 'Propietario, técnicos y proveedores: entra con el correo y contraseña que te asignaron. El sistema abrirá tu panel automáticamente.'
                    : 'Accede con tu correo y contraseña para consultar tus pedidos y reparaciones.'}
            </p>
          </div>

          {authMode === 'register' && (
            <p className="rounded-xl bg-[#F5F5F7] px-3.5 py-3 text-[12px] leading-5 text-[#55555D]">
              Usaremos tus datos para administrar tu cuenta, atender pedidos y coordinar entregas. Consulta el{' '}
              <a href="/aviso-de-privacidad" className="font-semibold text-[#155E9A] underline underline-offset-2">aviso de privacidad integral</a>.
            </p>
          )}

          {authMode !== 'admin-claim' && (
            <div
              role="tablist"
              aria-label="Modo de acceso"
              className="grid grid-cols-3 gap-1 p-1 bg-[#F5F5F7] rounded-full"
            >
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'login'}
                onClick={() => {
                  setAuthMode('login');
                  setAuthError(null);
                }}
                className={`min-h-[44px] px-4 rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
                  authMode === 'login'
                    ? 'bg-white text-[#1D1D1F] shadow-xs'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'staff-login'}
                onClick={() => {
                  setAuthMode('staff-login');
                  setAuthError(null);
                  setPasswordInput('');
                }}
                className={`min-h-[44px] px-3 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                  authMode === 'staff-login'
                    ? 'bg-white text-[#1D1D1F] shadow-xs'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                Acceso de equipo
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'register'}
                onClick={() => {
                  setAuthMode('register');
                  setAuthError(null);
                }}
                className={`min-h-[44px] px-4 rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
                  authMode === 'register'
                    ? 'bg-white text-[#1D1D1F] shadow-xs'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                Crear cuenta
              </button>
            </div>
          )}

          {(authMode === 'login' || authMode === 'staff-login') && (
            <form onSubmit={handleLoginSubmit} noValidate className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-[#6E6E73]">
                  Correo electrónico
                </span>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="nombre@correo.mx"
                  className="w-full min-h-[48px] px-4 rounded-[12px] bg-white border border-[#D2D2D7] text-[15px] text-[#1D1D1F] placeholder:text-[#66666D] focus:outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-[#6E6E73]">
                  Contraseña
                </span>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Tu contraseña"
                  className="w-full min-h-[48px] px-4 rounded-[12px] bg-white border border-[#D2D2D7] text-[15px] text-[#1D1D1F] placeholder:text-[#66666D] focus:outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20"
                />
              </label>

              {authError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 px-3.5 py-2.5 rounded-[12px] bg-[#FEF2F2] text-[#C81E1E] text-[13px] font-medium"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-[12px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[15px] font-medium transition-colors cursor-pointer disabled:opacity-60"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                    <span>Verificando cuenta...</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>{authMode === 'staff-login' ? 'Acceder al panel de equipo' : 'Continuar'}</span>
                  </>
                )}
              </button>
            </form>
          )}

          {authMode === 'register' && (
            <form onSubmit={handleRegisterSubmit} noValidate className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-[#6E6E73]">
                  Nombre completo
                </span>
                <input
                  type="text"
                  required
                  autoComplete="name"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Tu nombre y apellido"
                  className="w-full min-h-[48px] px-4 rounded-[12px] bg-white border border-[#D2D2D7] text-[15px] text-[#1D1D1F] placeholder:text-[#66666D] focus:outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-[#6E6E73]">
                  Correo electrónico
                </span>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="tu@correo.mx"
                  className="w-full min-h-[48px] px-4 rounded-[12px] bg-white border border-[#D2D2D7] text-[15px] text-[#1D1D1F] placeholder:text-[#66666D] focus:outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-[#6E6E73]">
                  Contraseña (mínimo 8 caracteres)
                </span>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Elige una contraseña"
                  className="w-full min-h-[48px] px-4 rounded-[12px] bg-white border border-[#D2D2D7] text-[15px] text-[#1D1D1F] placeholder:text-[#66666D] focus:outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20"
                />
              </label>

              {authError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 px-3.5 py-2.5 rounded-[12px] bg-[#FEF2F2] text-[#C81E1E] text-[13px] font-medium"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-[12px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[15px] font-medium transition-colors cursor-pointer disabled:opacity-60"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                    <span>Creando cuenta...</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>Crear cuenta de cliente</span>
                  </>
                )}
              </button>
            </form>
          )}

          {authMode === 'admin-claim' && (
            <form onSubmit={handleAdminClaimSubmit} noValidate className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-[#6E6E73]">
                  Correo electrónico del propietario
                </span>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="tu-correo@dominio.com"
                  className="w-full min-h-[48px] px-4 rounded-[12px] bg-white border border-[#D2D2D7] text-[15px] text-[#1D1D1F] placeholder:text-[#66666D] focus:outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-[#6E6E73]">
                  Código privado de activación del propietario
                </span>
                <input
                  type="password"
                  required
                  autoComplete="off"
                  value={bootstrapTokenInput}
                  onChange={(e) => setBootstrapTokenInput(e.target.value)}
                  placeholder="Pega el código privado"
                  className="w-full min-h-[48px] px-4 rounded-[12px] bg-white border border-[#D2D2D7] text-[15px] text-[#1D1D1F] placeholder:text-[#66666D] focus:outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-[#6E6E73]">
                  Nueva contraseña (mínimo 12 caracteres)
                </span>
                <input
                  type="password"
                  required
                  minLength={12}
                  autoComplete="new-password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Contraseña segura"
                  className="w-full min-h-[48px] px-4 rounded-[12px] bg-white border border-[#D2D2D7] text-[15px] text-[#1D1D1F] placeholder:text-[#66666D] focus:outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-[#6E6E73]">
                  Confirmar contraseña
                </span>
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  placeholder="Repite la contraseña"
                  className="w-full min-h-[48px] px-4 rounded-[12px] bg-white border border-[#D2D2D7] text-[15px] text-[#1D1D1F] placeholder:text-[#66666D] focus:outline-none focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20"
                />
              </label>

              {authError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 px-3.5 py-2.5 rounded-[12px] bg-[#FEF2F2] text-[#C81E1E] text-[13px] font-medium"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>{authError}</span>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-[12px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[15px] font-medium transition-colors cursor-pointer disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                      <span>Guardando acceso...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                      <span>Activar acceso y entrar</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthError(null);
                    setPasswordInput('');
                    setConfirmPasswordInput('');
                  }}
                  className="w-full min-h-[44px] px-4 py-2 rounded-[12px] text-[13px] font-medium text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
                >
                  Volver al inicio de sesión
                </button>
              </div>
            </form>
          )}

          {(authMode === 'login' || authMode === 'staff-login') && (
            <button
              type="button"
              onClick={() => {
                setAuthMode('admin-claim');
                setAuthError(null);
                setPasswordInput('');
                setConfirmPasswordInput('');
              }}
              className="w-full min-h-[44px] rounded-[12px] border border-[#D2D2D7] px-4 py-2 text-[13px] font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
            >
              Configurar acceso inicial del propietario
            </button>
          )}

          {authMode === 'login' && !import.meta.env.PROD && (
            <div className="pt-4 border-t border-[#E5E5EA] flex flex-col gap-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleQuickCustomerSession}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-full bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] text-[13px] font-medium transition-colors cursor-pointer disabled:opacity-50"
              >
                <UserCheck className="w-4 h-4 text-[#0071E3]" strokeWidth={1.75} aria-hidden="true" />
                <span>Continuar como cliente ({user.name})</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const displayName = session.name || user.name;
  const displayEmail = session.email || user.email;
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || user.initials;

  // Authenticated Customer Account View with explicit Role & Permissions
  return (
    <div className="flex flex-col gap-8 pb-10">
      {/* Spotlight Search Bar */}
      <form
        role="search"
        onSubmit={handleSearchSubmit}
        className="w-full flex items-center gap-2 bg-[#E8E8ED]/80 rounded-[10px] px-4 min-h-[48px] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#0071E3]/40 transition-all"
      >
        <Search
          className="w-[18px] h-[18px] text-[#6E6E73] shrink-0"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          aria-label="Buscar repuesto Apple iPhone"
          placeholder="Buscar pantalla, batería o tapa iPhone (ej. iPhone 15 Pro)..."
          className="w-full bg-transparent border-0 p-0 text-[15px] text-[#1D1D1F] placeholder:text-[#66666D] focus:outline-none"
        />
        {searchQuery.trim() && (
          <button
            type="submit"
            className="min-h-[38px] px-4 py-1.5 rounded-full bg-[#0071E3] hover:bg-[#0077ED] text-white text-[13px] font-medium whitespace-nowrap cursor-pointer"
          >
            Buscar
          </button>
        )}
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Profile + Role Permissions + Account Settings + Sign Out */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          <section aria-label="Perfil y permisos de cuenta">
            <article className="w-full bg-white rounded-[18px] p-6 flex flex-col gap-4">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-full bg-[#1D1D1F] text-white flex items-center justify-center shrink-0">
                  <span className="font-headline text-[18px] font-semibold">
                    {initials}
                  </span>
                </div>

                <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h1 className="font-headline text-[20px] font-semibold text-[#1D1D1F] break-words">
                      {displayName}
                    </h1>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F0FDF4] text-[#15803D] text-[12px] font-medium">
                      <UserCheck className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>Cuenta Cliente</span>
                    </span>
                  </div>
                  <p className="text-[14px] text-[#6E6E73] break-words">
                    {displayEmail}
                  </p>
                  <p className="text-[13px] font-medium text-[#66666D] tabular-nums">
                    {user.phone}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-[#E5E5EA] flex flex-col gap-2">
                <span className="text-[11px] uppercase tracking-[0.04em] font-semibold text-[#66666D]">
                  Permisos de tu cuenta
                </span>
                <ul className="flex flex-col gap-1.5">
                  {session.permissions.map((perm) => (
                    <li
                      key={perm}
                      className="flex items-start gap-2 text-[13px] text-[#6E6E73]"
                    >
                      <CheckCircle2
                        className="w-4 h-4 text-[#008009] shrink-0 mt-0.5"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>{perm}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          </section>

          <section
            aria-label="Configuración y ayuda"
            className="flex flex-col gap-3"
          >
            <h2 className="font-headline text-[19px] font-semibold text-[#1D1D1F]">
              Mi cuenta
            </h2>

            <div className="flex flex-col gap-3">
              <div className="w-full bg-white rounded-[18px] p-5 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <MapPin
                      className="w-5 h-5 text-[#0071E3] shrink-0 mt-0.5"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[15px] font-semibold text-[#1D1D1F]">
                        Dirección principal
                      </span>
                      <span className="text-[14px] text-[#6E6E73]">
                        {user.address}, {user.city} ({user.postalCode})
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsEditingAddress((v) => !v)}
                    className="inline-flex items-center min-h-[44px] px-2 -my-2 text-[13px] font-medium text-[#0066CC] hover:underline shrink-0 cursor-pointer"
                  >
                    {isEditingAddress ? 'Cancelar' : 'Editar'}
                  </button>
                </div>

                {isEditingAddress && (
                  <form
                    onSubmit={handleSaveAddress}
                    className="flex flex-col gap-2.5 pt-3 border-t border-[#E5E5EA]"
                  >
                    <input
                      type="text"
                      required
                      value={addressDraft}
                      onChange={(e) => setAddressDraft(e.target.value)}
                      placeholder="Dirección"
                      className="w-full min-h-[44px] px-3.5 rounded-[12px] bg-white border border-[#D2D2D7] text-[14px] text-[#1D1D1F] focus:outline-none focus:border-[#0071E3]"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        required
                        value={cityDraft}
                        onChange={(e) => setCityDraft(e.target.value)}
                        placeholder="Ciudad"
                        className="w-full min-h-[44px] px-3.5 rounded-[12px] bg-white border border-[#D2D2D7] text-[14px] text-[#1D1D1F] focus:outline-none focus:border-[#0071E3]"
                      />
                      <input
                        type="text"
                        required
                        value={postalDraft}
                        onChange={(e) => setPostalDraft(e.target.value)}
                        placeholder="C.P."
                        className="w-full min-h-[44px] px-3.5 rounded-[12px] bg-white border border-[#D2D2D7] text-[14px] text-[#1D1D1F] tabular-nums focus:outline-none focus:border-[#0071E3]"
                      />
                    </div>
                    <button
                      type="submit"
                      className="self-end min-h-[44px] px-5 py-2 rounded-full bg-[#0071E3] hover:bg-[#0077ED] text-white text-[13px] font-medium cursor-pointer"
                    >
                      Guardar dirección
                    </button>
                  </form>
                )}
              </div>

              <div className="w-full bg-white rounded-[18px] p-5 flex flex-col gap-3">
                <button
                  type="button"
                  onClick={() => setShowWarrantyGuide((v) => !v)}
                  aria-expanded={showWarrantyGuide}
                  className="w-full min-h-[44px] flex items-start justify-between gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] rounded-lg"
                >
                  <div className="flex items-start gap-3">
                    <Wrench
                      className="w-5 h-5 text-[#0071E3] shrink-0 mt-0.5"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[15px] font-semibold text-[#1D1D1F]">
                        Garantía y soporte técnico
                      </span>
                      <span className="text-[14px] text-[#6E6E73]">
                        Guía para probar pantallas antes de instalar
                      </span>
                    </div>
                  </div>
                  {showWarrantyGuide ? (
                    <ChevronUp
                      className="w-5 h-5 text-[#6E6E73] shrink-0 mt-0.5"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  ) : (
                    <ChevronDown
                      className="w-5 h-5 text-[#6E6E73] shrink-0 mt-0.5"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  )}
                </button>

                {showWarrantyGuide && (
                  <div className="pt-3 border-t border-[#E5E5EA] text-[14px] leading-relaxed text-[#6E6E73] flex flex-col gap-2">
                    <p>
                      1. Desconecta la batería antes de acoplar el flex de la
                      pantalla nueva.
                    </p>
                    <p>
                      2. Verifica imagen, brillo y respuesta táctil sin retirar
                      las micas protectoras ni aplicar adhesivo.
                    </p>
                    <p className="font-medium text-[#B45309] bg-[#FFFBEB] px-3 py-2 rounded-[10px]">
                      {storeConfig.installedScreenWarrantyNotice}
                    </p>
                    <p>{storeConfig.warrantyGeneralText}</p>
                  </div>
                )}
              </div>
            </div>
          </section>

          <section aria-label="Sesión" className="pt-1">
            <button
              type="button"
              onClick={onSignOut}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-2.5 rounded-[12px] bg-white text-[#C81E1E] hover:bg-[#FEF2F2] transition-colors text-[15px] font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C81E1E]"
            >
              <LogOut className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Cerrar sesión</span>
            </button>
          </section>
        </div>

        {/* Right Column: Recent Orders */}
        <section
          aria-label="Mis pedidos recientes"
          className="lg:col-span-7 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-headline text-[20px] font-semibold text-[#1D1D1F]">
              Mis pedidos
            </h2>
            <span className="text-[14px] font-medium text-[#6E6E73] tabular-nums">
              {orders.length === 1 ? '1 pedido' : `${orders.length} pedidos`}
            </span>
          </div>

          {orders.length === 0 ? (
            <div className="w-full bg-white rounded-[18px] p-10 text-center flex flex-col items-center gap-2">
              <Package className="w-8 h-8 text-[#66666D]" strokeWidth={1.5} aria-hidden="true" />
              <p className="text-[16px] font-semibold text-[#1D1D1F]">
                Aún no tienes pedidos
              </p>
              <p className="text-[14px] text-[#6E6E73]">
                Tus compras confirmadas aparecerán aquí con su estado de envío.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {orders.map((order) => {
                const isDelivered = order.status === 'Entregado';
                const isPendingStp = order.status === 'Pendiente de pago';
                const isCancelled = order.status === 'Cancelado';
                const canPayStp =
                  isPendingStp &&
                  order.stpDetails?.paymentStatus === 'pending';

                const paymentLabel =
                  order.paymentMethod === 'stp'
                    ? 'Transferencia SPEI (STP)'
                    : order.paymentMethod === 'card'
                      ? order.cardDetails
                        ? 'Tarjeta online'
                        : 'Tarjeta'
                      : 'Contra entrega';

                return (
                  <article
                    key={order.id}
                    className="w-full bg-white rounded-[18px] p-5 flex flex-col gap-3"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-mono text-[13px] font-semibold text-[#1D1D1F]">
                        Pedido #{order.id}
                      </span>

                      {isPendingStp ? (
                        <span
                          role="status"
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFFBEB] text-[#B45309] text-[12px] font-medium"
                        >
                          <Landmark className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                          <span>{order.status}</span>
                        </span>
                      ) : isCancelled ? (
                        <span
                          role="status"
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FEF2F2] text-[#C81E1E] text-[12px] font-medium"
                        >
                          <span>{order.status}</span>
                        </span>
                      ) : isDelivered ? (
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#F5F5F7] text-[#6E6E73] text-[12px] font-medium">
                          <span>{order.status}</span>
                        </span>
                      ) : (
                        <span
                          role="status"
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F0FDF4] text-[#15803D] text-[12px] font-medium"
                        >
                          <Truck className="w-3.5 h-3.5 text-[#008009]" strokeWidth={1.75} aria-hidden="true" />
                          <span>{order.status}</span>
                        </span>
                      )}
                    </div>

                    <p className="text-[16px] font-medium text-[#1D1D1F] text-pretty">
                      {order.summary}
                    </p>

                    {order.paymentMethod === 'stp' &&
                      order.stpDetails?.trackingKey && (
                        <p className="text-[12px] font-mono text-[#6E6E73]">
                          Rastreo SPEI: {order.stpDetails.trackingKey}
                        </p>
                      )}

                    {order.cardDetails && (
                      <p className="text-[12px] font-mono text-[#6E6E73] tabular-nums">
                        {order.cardDetails.brand} ••••{' '}
                        {order.cardDetails.last4} · Aut.{' '}
                        {order.cardDetails.authorizationCode}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E5E5EA]">
                      <span className="text-[13px] text-[#6E6E73]">
                        {order.dateLabel} · {order.shippingCity}
                        {order.deliveryLabel ? ` · ${order.deliveryLabel}` : ''} ·{' '}
                        {paymentLabel}
                      </span>
                      <span className="text-[18px] font-semibold text-[#1D1D1F] tabular-nums">
                        {formatMxn(order.total)}
                      </span>
                    </div>

                    {canPayStp && (
                      <button
                        type="button"
                        onClick={() => onOpenStpGateway(order.id)}
                        className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2 rounded-[12px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[14px] font-medium transition-colors cursor-pointer"
                      >
                        <Landmark className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                        <span>Completar transferencia SPEI (STP)</span>
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
      <CustomerRepairOrders session={session} />
      {session?.role === 'customer' && <AccountHistoryPanel session={session} />}
    </div>
  );
}
