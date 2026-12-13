import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { QRCode } from '../vendor/qrcode-generator/QRCode';
import { ErrorCorrectLevel } from '../vendor/qrcode-generator/ErrorCorrectLevel';
import type { AuthSession } from '../types';

type TotpStatus = {
  enabled: boolean;
  pending: boolean;
  stepUpUntil?: string | null;
  stepUpActive: boolean;
};

function qrMatrix(value: string): boolean[][] | null {
  for (let type = 5; type <= 12; type += 1) {
    try {
      const qr = new QRCode();
      qr.setTypeNumber(type);
      qr.setErrorCorrectLevel(ErrorCorrectLevel.M);
      qr.addData(value);
      qr.make();
      const size = qr.getModuleCount();
      return Array.from({ length: size }, (_, row) =>
        Array.from({ length: size }, (_, col) => qr.isDark(row, col))
      );
    } catch {
      // A later QR version can hold a longer provisioning URI.
    }
  }
  return null;
}

export function AdminSecurityPanel({
  session,
  onSignOut,
}: {
  session: AuthSession;
  onSignOut: () => void;
}) {
  const [status, setStatus] = useState<TotpStatus | null>(null);
  const [provisioningUri, setProvisioningUri] = useState('');
  const [secret, setSecret] = useState('');
  const [code, setCode] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [recoveryRequested, setRecoveryRequested] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const matrix = useMemo(
    () => provisioningUri ? qrMatrix(provisioningUri) : null,
    [provisioningUri]
  );
  const qrPath = useMemo(() => {
    if (!matrix) return '';
    const commands: string[] = [];
    matrix.forEach((row, y) => row.forEach((dark, x) => {
      if (dark) commands.push('M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z');
    }));
    return commands.join('');
  }, [matrix]);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/admin/security/totp', {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'No pudimos consultar la seguridad de la cuenta.');
      setStatus(data as TotpStatus);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No pudimos consultar la seguridad de la cuenta.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, [session.email]);

  const startSetup = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/admin/security/totp/setup', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'No se pudo crear el QR de seguridad.');
      setSecret(String(data.secret || ''));
      setProvisioningUri(String(data.provisioningUri || ''));
      setCode('');
      setNotice('Escanea el QR con tu aplicación autenticadora y escribe el código que aparece.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo iniciar la configuración.');
    } finally {
      setBusy(false);
    }
  };

  const verifyCode = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const endpoint = status?.enabled ? '/api/admin/security/totp/step-up' : '/api/admin/security/totp/enable';
      const response = await fetch(endpoint, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'El código no pudo verificarse.');
      setCode('');
      if (data.enabled) {
        setSecret('');
        setProvisioningUri('');
        setNotice('Autenticación en dos pasos activada. Las acciones administrativas quedan autorizadas durante 15 minutos.');
      } else {
        setNotice('Identidad verificada. Puedes realizar operaciones administrativas durante 15 minutos.');
      }
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'El código no pudo verificarse.');
    } finally {
      setBusy(false);
    }
  };

  const requestRecovery = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/auth/admin/recovery/request', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: session.email }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'No se pudo solicitar la recuperación por correo.');
      setRecoveryRequested(true);
      setNotice(data.message || 'Revisa tu correo para recuperar el acceso.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo solicitar la recuperación por correo.');
    } finally {
      setBusy(false);
    }
  };

  const verifyRecovery = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/auth/admin/recovery/verify', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: session.email, code: recoveryCode }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'El código de recuperación no es válido.');
      setNotice(data.message || 'El autenticador se restableció. Inicia sesión nuevamente.');
      onSignOut();
      window.location.assign('/cuenta');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'El código de recuperación no es válido.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Seguridad del propietario" className="rounded-[18px] border border-[#D9E4F1] bg-white p-5 md:p-6 flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EEF5FC] text-[#235B8B]">
            <ShieldCheck className="h-5 w-5"/>
          </span>
          <div>
            <h2 className="text-[18px] font-semibold text-[#1D1D1F]">Seguridad del propietario</h2>
            <p className="mt-1 text-[13px] leading-5 text-[#6E6E73]">Autenticador TOTP y verificación adicional para acciones sensibles.</p>
          </div>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading || busy} className="min-h-9 rounded-full border border-[#D2D2D7] px-3 text-xs font-medium text-[#303038] disabled:opacity-50">Actualizar</button>
      </div>

      {error && <p role="alert" className="flex gap-2 rounded-xl bg-[#FEF2F2] px-3 py-2 text-sm text-[#A32626]"><AlertCircle className="h-4 w-4 shrink-0 mt-0.5"/>{error}</p>}
      {notice && <p role="status" className="flex gap-2 rounded-xl bg-[#EFF8F2] px-3 py-2 text-sm text-[#18734F]"><CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5"/>{notice}</p>}

      {loading ? (
        <p className="text-sm text-[#6E6E73]">Consultando el estado de seguridad…</p>
      ) : !status?.enabled ? (
        <div className="rounded-xl bg-[#F5F8FC] p-4 flex flex-col gap-3">
          <div>
            <p className="text-sm font-semibold text-[#1D1D1F]">Activa tu aplicación autenticadora</p>
            <p className="mt-1 text-xs leading-5 text-[#596A7B]">Usa una aplicación compatible con TOTP. Escanea el QR desde el mismo dispositivo donde abrirás el autenticador. La semilla se cifra en Neon y no se guarda en cookies.</p>
          </div>
          {!provisioningUri ? (
            <button type="button" onClick={() => void startSetup()} disabled={busy} className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-full bg-[#1D1D1F] px-5 text-xs font-semibold text-white disabled:opacity-50">
              <KeyRound className="h-4 w-4"/> Generar QR de seguridad
            </button>
          ) : (
            <div className="grid gap-4 md:grid-cols-[190px_1fr] md:items-center">
              <div className="mx-auto w-[190px] rounded-xl border border-[#E5E5EA] bg-white p-3">
                {matrix ? (
                  <svg viewBox={'0 0 ' + (matrix.length + 8) + ' ' + (matrix.length + 8)} role="img" aria-label="Código QR para registrar el autenticador" className="h-full w-full">
                    <rect x="0" y="0" width={matrix.length + 8} height={matrix.length + 8} fill="#fff"/>
                    <path d={qrPath} fill="#111"/>
                  </svg>
                ) : <p className="text-xs text-[#A32626]">No pudimos generar el QR. Usa la clave manual.</p>}
              </div>
              <div className="flex flex-col gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#303038]">Clave manual de configuración</p>
                  <code className="mt-1 block break-all rounded-lg bg-white p-3 text-xs text-[#1D1D1F]">{secret}</code>
                  <p className="mt-1 text-[11px] leading-4 text-[#6E6E73]">No compartas esta clave. Solo debe estar en tu aplicación autenticadora.</p>
                </div>
                <form onSubmit={verifyCode} className="flex flex-col gap-2">
                  <label htmlFor="admin-totp-enroll-code" className="text-xs font-semibold text-[#303038]">Código de seis dígitos</label>
                  <input id="admin-totp-enroll-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={event => setCode(event.target.value.replace(/\D/g,'').slice(0,6))} className="h-11 rounded-lg border border-[#D2D2D7] px-3 font-mono text-lg tracking-[.3em]" placeholder="000000" required/>
                  <button type="submit" disabled={busy || code.length!==6} className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#0071E3] px-5 text-xs font-semibold text-white disabled:opacity-50">Activar autenticador</button>
                </form>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-[#D7E8DC] bg-[#F5FAF6] p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-[#1D1D1F]">Autenticación en dos pasos activa</p>
              <p className="mt-1 text-xs text-[#54705E]">{status.stepUpActive ? 'Tu sesión administrativa está verificada por 15 minutos.' : 'Verifica un código nuevo para autorizar operaciones administrativas.'}</p>
            </div>
            <span className="rounded-full bg-[#E3F2E7] px-3 py-1 text-xs font-semibold text-[#18734F]">TOTP activo</span>
          </div>
                      <form onSubmit={verifyCode} className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
              <div>
                <label htmlFor="admin-totp-step-code" className="text-xs font-semibold text-[#303038]">Código de tu autenticador</label>
                <input id="admin-totp-step-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={event => setCode(event.target.value.replace(/\D/g,'').slice(0,6))} className="mt-1 h-11 w-full rounded-lg border border-[#D2D2D7] bg-white px-3 font-mono text-lg tracking-[.3em]" placeholder="000000" required/>
              </div>
              <button type="submit" disabled={busy || code.length!==6} className="min-h-11 rounded-full bg-[#1D1D1F] px-5 text-xs font-semibold text-white disabled:opacity-50">
                {status.stepUpActive ? 'Renovar verificación' : 'Verificar identidad'}
              </button>
            </form>
          <div className="border-t border-[#D7E8DC] pt-3">
            <p className="text-xs font-semibold text-[#303038]">¿Perdiste el teléfono?</p>
            {!recoveryRequested ? (
              <button type="button" onClick={() => void requestRecovery()} disabled={busy} className="mt-2 inline-flex min-h-10 items-center gap-2 rounded-full border border-[#B8CDBF] bg-white px-4 text-xs font-semibold text-[#315B40] disabled:opacity-50">
                <Mail className="h-4 w-4"/> Enviar código de recuperación a {session.email}
              </button>
            ) : (
              <form onSubmit={verifyRecovery} className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
                <div>
                  <label htmlFor="admin-totp-recovery-code" className="text-xs text-[#54705E]">Código enviado al correo (caduca en 10 minutos)</label>
                  <input id="admin-totp-recovery-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={recoveryCode} onChange={event=>setRecoveryCode(event.target.value.replace(/\D/g,'').slice(0,6))} className="mt-1 h-11 w-full rounded-lg border border-[#D2D2D7] bg-white px-3 font-mono text-lg tracking-[.3em]" placeholder="000000" required/>
                </div>
                <button type="submit" disabled={busy || recoveryCode.length!==6} className="min-h-11 rounded-full border border-[#B8CDBF] bg-white px-4 text-xs font-semibold text-[#315B40] disabled:opacity-50">Restablecer autenticador</button>
              </form>
            )}
            <p className="mt-2 text-[11px] leading-4 text-[#6E6E73]">Al recuperar, se cerrarán las sesiones activas y tendrás que iniciar sesión y registrar nuevamente el autenticador.</p>
          </div>
        </div>
      )}
    </section>
  );
}
