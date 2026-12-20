import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Copy,
  Crown,
  Eye,
  EyeOff,
  Flame,
  KeyRound,
  Lock,
  ShieldCheck,
  Sparkles,
  User,
  UserCog,
  Wrench,
  X,
} from 'lucide-react';
import bmaSemarangIcon from '../assets/images/bma_semarang_icon.png';
import { ROLE_DEFINITIONS, ROLE_LIST } from '../lib/authRoles';
import {
  AuthSession,
  AuthStatusResponse,
  fetchAuthStatus,
  forgotResetPassword,
  loginWithRole,
  setupRolePassword,
} from '../services/wmsService';
import { UserRole } from '../types/wms';

interface RoleLoginViewProps {
  onAuthenticated: (session: AuthSession) => void;
}

const ROLE_ICON: Record<UserRole, React.ComponentType<{ className?: string }>> = {
  KEPALA_GUDANG: Crown,
  WAKIL_KEPALA: ShieldCheck,
  ADMIN: UserCog,
  FORKLIFT: Wrench,
  KERANI: ClipboardList,
  OB: Sparkles,
  SATPAM: Flame,
  VENDOR_KEBERSIHAN: Sparkles,
  VENDOR_SECURITY: ShieldCheck,
};

const ROLE_CARD_STYLE: Record<
  UserRole,
  { iconBg: string; topBar: string; hoverBorder: string; actionText: string }
> = {
  KEPALA_GUDANG: {
    iconBg: 'bg-gradient-to-br from-blue-700 to-indigo-700 text-white shadow-sm',
    topBar: 'from-blue-600 via-indigo-500 to-sky-400',
    hoverBorder: 'hover:border-blue-400',
    actionText: 'text-blue-700',
  },
  WAKIL_KEPALA: {
    iconBg: 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm',
    topBar: 'from-emerald-500 to-teal-400',
    hoverBorder: 'hover:border-emerald-400',
    actionText: 'text-teal-700',
  },
  ADMIN: {
    iconBg: 'bg-gradient-to-br from-sky-600 to-blue-700 text-white shadow-xs',
    topBar: 'from-sky-500 to-blue-600',
    hoverBorder: 'hover:border-sky-400',
    actionText: 'text-sky-800',
  },
  FORKLIFT: {
    iconBg: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-xs',
    topBar: 'from-amber-400 to-orange-500',
    hoverBorder: 'hover:border-orange-300',
    actionText: 'text-orange-800',
  },
  KERANI: {
    iconBg: 'bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-xs',
    topBar: 'from-indigo-500 to-violet-500',
    hoverBorder: 'hover:border-indigo-300',
    actionText: 'text-indigo-800',
  },
  OB: {
    iconBg: 'bg-gradient-to-br from-teal-500 to-emerald-600 text-white shadow-xs',
    topBar: 'from-teal-400 to-emerald-500',
    hoverBorder: 'hover:border-teal-300',
    actionText: 'text-teal-800',
  },
  SATPAM: {
    iconBg: 'bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-xs',
    topBar: 'from-rose-500 to-orange-500',
    hoverBorder: 'hover:border-rose-300',
    actionText: 'text-rose-800',
  },
  VENDOR_KEBERSIHAN: {
    iconBg: 'bg-gradient-to-br from-cyan-600 to-emerald-600 text-white shadow-xs',
    topBar: 'from-cyan-500 to-emerald-500',
    hoverBorder: 'hover:border-emerald-300',
    actionText: 'text-emerald-800',
  },
  VENDOR_SECURITY: {
    iconBg: 'bg-gradient-to-br from-slate-700 to-blue-800 text-white shadow-xs',
    topBar: 'from-slate-600 to-blue-600',
    hoverBorder: 'hover:border-blue-300',
    actionText: 'text-blue-900',
  },
};

type ProtectedRole = 'KEPALA_GUDANG' | 'WAKIL_KEPALA' | 'ADMIN';

export const RoleLoginView: React.FC<RoleLoginViewProps> = ({ onAuthenticated }) => {
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [authStatusLoading, setAuthStatusLoading] = useState<boolean>(true);
  const [authStatusError, setAuthStatusError] = useState<string>('');
  const [selectedProtectedRole, setSelectedProtectedRole] = useState<ProtectedRole | null>(null);
  const [userName, setUserName] = useState('');
  const [nameError, setNameError] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loadingRole, setLoadingRole] = useState<UserRole | null>(null);
  const [error, setError] = useState('');

  // Simpan sesi sementara agar user bisa menyalin Kode Pemulihan setelah Setup Awal
  const [pendingSetupSession, setPendingSetupSession] = useState<AuthSession | null>(null);
  const [copiedSetupCode, setCopiedSetupCode] = useState(false);

  // Modal Lupa Password
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotRole, setForgotRole] = useState<ProtectedRole>('ADMIN');
  const [forgotMethod, setForgotMethod] = useState<'recovery_code' | 'kepala_gudang_auth'>(
    'recovery_code',
  );
  const [verificationCode, setVerificationCode] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [forgotShowPassword, setForgotShowPassword] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [forgotSuccess, setForgotSuccess] = useState('');
  const [rotatedRecoveryCode, setRotatedRecoveryCode] = useState('');
  const [copiedRotatedCode, setCopiedRotatedCode] = useState(false);

  const loadAuthStatus = useCallback(async (): Promise<AuthStatusResponse | null> => {
    setAuthStatusLoading(true);
    setAuthStatusError('');
    try {
      const status = await fetchAuthStatus();
      setAuthStatus(status);
      return status;
    } catch (err) {
      setAuthStatus(null);
      setAuthStatusError(
        err instanceof Error && err.message
          ? err.message
          : 'Gagal terhubung ke server untuk memeriksa status login.',
      );
      return null;
    } finally {
      setAuthStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAuthStatus();
  }, [loadAuthStatus]);

  const openForgotModal = (initialRole: ProtectedRole = 'ADMIN') => {
    setSelectedProtectedRole(null);
    setError('');
    setForgotRole(initialRole);
    setForgotMethod('recovery_code');
    setVerificationCode('');
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    setForgotShowPassword(false);
    setForgotError('');
    setForgotSuccess('');
    setRotatedRecoveryCode('');
    setCopiedRotatedCode(false);
    setForgotOpen(true);
  };

  const validateUserName = (): string | null => {
    const clean = userName.trim().replace(/\s+/g, ' ');
    if (clean.length < 2) {
      setNameError('Nama pengguna wajib diisi minimal 2 huruf sebelum masuk.');
      return null;
    }
    setNameError('');
    return clean;
  };

  const handleSelectRole = async (role: UserRole) => {
    setError('');
    const def = ROLE_DEFINITIONS[role];
    if (def.requiresPassword) {
      if (!authStatus) {
        setLoadingRole(role);
        const latest = await loadAuthStatus();
        setLoadingRole(null);
        if (!latest) {
          setError('Tidak dapat memeriksa status password. Klik "Coba Lagi" lalu ulangi.');
          return;
        }
      }
      setNameError('');
      setSelectedProtectedRole(role as ProtectedRole);
      setPassword('');
      setConfirmPassword('');
      setShowPassword(false);
      setPendingSetupSession(null);
      setCopiedSetupCode(false);
      return;
    }

    const validName = validateUserName();
    if (!validName) {
      setError('Mohon isi Nama Lengkap Anda terlebih dahulu pada kolom di atas.');
      return;
    }

    setLoadingRole(role);
    try {
      const session = await loginWithRole(role, validName);
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke sistem.');
    } finally {
      setLoadingRole(null);
    }
  };

  const handleProtectedSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProtectedRole) return;
    setError('');

    const validName = validateUserName();
    if (!validName) {
      setError('Nama pengguna wajib diisi minimal 2 huruf.');
      return;
    }

    const roleStatus = authStatus?.protectedRoles[selectedProtectedRole];
    const needsSetup = Boolean(roleStatus?.needsSetup);

    if (needsSetup) {
      if (password.length < 6) {
        setError('Password minimal 6 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Konfirmasi password tidak sama.');
        return;
      }
      setLoadingRole(selectedProtectedRole);
      try {
        const session = await setupRolePassword(selectedProtectedRole, validName, password);
        if (session.recoveryCode) {
          setPendingSetupSession(session);
          await loadAuthStatus();
        } else {
          onAuthenticated(session);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal menyimpan password awal.');
      } finally {
        setLoadingRole(null);
      }
      return;
    }

    if (!password) {
      setError('Masukkan password terlebih dahulu.');
      return;
    }

    setLoadingRole(selectedProtectedRole);
    try {
      const session = await loginWithRole(selectedProtectedRole, validName, password);
      onAuthenticated(session);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Password salah.';
      if (/belum diatur/i.test(message)) {
        await loadAuthStatus();
        setPassword('');
        setConfirmPassword('');
        setError('Password jabatan ini belum diatur. Silakan buat password awal di bawah ini.');
      } else {
        setError(message);
      }
    } finally {
      setLoadingRole(null);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    setForgotSuccess('');
    setRotatedRecoveryCode('');

    if (!verificationCode.trim()) {
      setForgotError(
        forgotMethod === 'kepala_gudang_auth'
          ? 'Masukkan password Kepala Gudang untuk verifikasi.'
          : 'Masukkan Kode Pemulihan akun.',
      );
      return;
    }
    if (forgotNewPassword.length < 6) {
      setForgotError('Password baru minimal 6 karakter.');
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      setForgotError('Konfirmasi password baru tidak sama.');
      return;
    }

    setForgotLoading(true);
    try {
      const res = await forgotResetPassword({
        role: forgotRole,
        method: forgotRole !== 'KEPALA_GUDANG' ? forgotMethod : 'recovery_code',
        verificationCode: verificationCode.trim(),
        newPassword: forgotNewPassword,
      });
      setForgotSuccess(
        `Password untuk ${ROLE_DEFINITIONS[forgotRole].label} berhasil direset. Silakan masuk menggunakan password baru Anda.`,
      );
      if (res.newRecoveryCode) {
        setRotatedRecoveryCode(res.newRecoveryCode);
      }
      setVerificationCode('');
      setForgotNewPassword('');
      setForgotConfirmPassword('');
      await loadAuthStatus();
    } catch (err) {
      setForgotError(err instanceof Error ? err.message : 'Gagal mereset password.');
    } finally {
      setForgotLoading(false);
    }
  };

  const copyText = async (text: string, onDone: (ok: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(text);
      onDone(true);
    } catch {
      onDone(false);
    }
  };

  const activeProtectedDef = selectedProtectedRole ? ROLE_DEFINITIONS[selectedProtectedRole] : null;
  const activeProtectedNeedsSetup = selectedProtectedRole
    ? Boolean(authStatus?.protectedRoles[selectedProtectedRole]?.needsSetup)
    : false;
  const activeProtectedViaEnv = selectedProtectedRole
    ? Boolean(authStatus?.protectedRoles[selectedProtectedRole]?.viaEnv)
    : false;

  const forgotRoleStatus = authStatus?.protectedRoles[forgotRole];

  return (
    <div className="min-h-screen bg-transparent flex flex-col justify-between">
      <div className="bg-gradient-to-r from-[#0E1B36] via-[#173063] to-[#0E4A6E] text-white shadow-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <img
              src={bmaSemarangIcon}
              alt="Logo BMA Semarang"
              className="w-13 h-13 rounded-2xl object-cover shrink-0 shadow-lg ring-1 ring-white/20 bg-[#0E1B36]"
            />
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">BMA Semarang</h1>
              <p className="text-xs text-sky-200 mt-0.5">Sistem WMS &amp; Operasional Gudang · FIFO, Bongkar Muat, &amp; Pelaporan</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => openForgotModal('ADMIN')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs text-white font-semibold transition-colors whitespace-nowrap"
            >
              <KeyRound className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span>Lupa Password?</span>
            </button>
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/10 border border-white/15 text-xs text-sky-100 font-medium">
              <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>Akses Berbasis Jabatan</span>
            </div>
          </div>
        </div>
      </div>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8">
        <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">Pilih Akun Jabatan</h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Setiap jabatan memiliki akses menu sesuai tugasnya. Kepala Gudang, Wakil Kepala, dan Admin wajib menggunakan password.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openForgotModal('ADMIN')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-900 underline underline-offset-4 self-start sm:self-auto whitespace-nowrap"
          >
            <KeyRound className="w-3.5 h-3.5" />
            Reset Password Akun Terkunci
          </button>
        </div>

        {authStatusError && (
          <div className="mb-4 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900">
            <span>{authStatusError}</span>
            <button
              type="button"
              disabled={authStatusLoading}
              onClick={() => void loadAuthStatus()}
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold whitespace-nowrap self-start sm:self-auto disabled:opacity-60"
            >
              {authStatusLoading ? 'Memeriksa...' : 'Coba Lagi'}
            </button>
          </div>
        )}

        {error && !selectedProtectedRole && (
          <div className="mb-4 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-800">
            {error}
          </div>
        )}

        <div className="mb-5 bg-white border border-blue-200 rounded-2xl p-4 sm:p-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                <User className="w-5 h-5" />
              </div>
              <div>
                <label htmlFor="login-user-name" className="block text-sm font-bold text-slate-900">
                  Nama Lengkap Pengguna <span className="text-rose-600">*</span>
                </label>
                <p className="text-xs text-slate-600 mt-0.5">
                  Wajib diisi untuk setiap akun sebelum masuk. Nama tercatat di riwayat aktivitas &amp; watermark foto inspeksi.
                </p>
              </div>
            </div>
            <div className="w-full sm:w-80 shrink-0">
              <input
                id="login-user-name"
                type="text"
                value={userName}
                onChange={(e) => {
                  setUserName(e.target.value);
                  if (nameError) setNameError('');
                }}
                maxLength={60}
                placeholder="Contoh: Budi Santoso / CV Bersih Jaya"
                className={`w-full px-3.5 py-2.5 text-sm border rounded-xl focus:outline-none focus:ring-2 transition-colors ${
                  nameError
                    ? 'border-rose-400 focus:ring-rose-200 bg-rose-50/40'
                    : 'border-slate-300 focus:border-blue-600 focus:ring-blue-100'
                }`}
              />
              {nameError && (
                <p className="text-[11px] font-medium text-rose-700 mt-1">{nameError}</p>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {ROLE_LIST.filter((r) => !r.isVendor).map((roleDef) => {
            const Icon = ROLE_ICON[roleDef.role];
            const isLoading = loadingRole === roleDef.role;
            const isProtected = roleDef.requiresPassword;
            const roleSetup =
              roleDef.role === 'KEPALA_GUDANG' ||
              roleDef.role === 'WAKIL_KEPALA' ||
              roleDef.role === 'ADMIN'
                ? authStatus?.protectedRoles[roleDef.role]?.needsSetup
                : false;

            const roleStyle = ROLE_CARD_STYLE[roleDef.role];
            return (
              <button
                key={roleDef.role}
                type="button"
                disabled={Boolean(loadingRole)}
                onClick={() => void handleSelectRole(roleDef.role)}
                className={`group relative overflow-hidden text-left bg-white border border-slate-200/90 ${roleStyle.hoverBorder} rounded-xl p-5 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-4 disabled:opacity-60`}
              >
                <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${roleStyle.topBar}`} />
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${roleStyle.iconBg}`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                        isProtected ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {isProtected ? (
                        <>
                          <Lock className="w-3 h-3" />
                          {roleSetup ? 'Atur Password' : 'Wajib Password'}
                        </>
                      ) : (
                        'Akses Langsung'
                      )}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 mt-3.5 group-hover:text-blue-900">
                    {roleDef.label}
                  </h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{roleDef.shortDesc}</p>
                </div>

                <div className={`pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold ${roleStyle.actionText}`}>
                  <span>{roleDef.allowedMenus.length} menu tersedia</span>
                  <span className="inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                    {isLoading ? 'Memproses...' : 'Masuk'}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Bagian Akun Vendor (Hanya Baca Laporan) */}
        <div className="mt-8">
          <div className="mb-3">
            <h3 className="text-sm sm:text-base font-bold text-slate-900">
              Akun Vendor (Akses Hanya Lihat Laporan)
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Akses terbatas hanya untuk melihat &amp; mengunduh laporan sesuai bidang vendor tanpa hak ubah data.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {ROLE_LIST.filter((r) => r.isVendor).map((roleDef) => {
              const Icon = ROLE_ICON[roleDef.role];
              const isLoading = loadingRole === roleDef.role;
              const roleStyle = ROLE_CARD_STYLE[roleDef.role];
              return (
                <button
                  key={roleDef.role}
                  type="button"
                  disabled={Boolean(loadingRole)}
                  onClick={() => void handleSelectRole(roleDef.role)}
                  className={`group relative overflow-hidden text-left bg-white border border-slate-200/90 ${roleStyle.hoverBorder} rounded-xl p-5 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-4 disabled:opacity-60`}
                >
                  <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${roleStyle.topBar}`} />
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div
                        className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${roleStyle.iconBg}`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700">
                        <Eye className="w-3 h-3" />
                        Hanya Baca
                      </span>
                    </div>

                    <h3 className="text-base font-bold text-slate-900 mt-3.5 group-hover:text-blue-900">
                      {roleDef.label}
                    </h3>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{roleDef.shortDesc}</p>
                  </div>

                  <div className={`pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold ${roleStyle.actionText}`}>
                    <span>Portal laporan khusus vendor</span>
                    <span className="inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                      {isLoading ? 'Memproses...' : 'Masuk'}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </main>

      <footer className="py-4 px-6 border-t border-slate-200 bg-white text-center text-xs text-slate-500">
        BMA Semarang · Sistem WMS dan Operasional · Kontrol Akses Per Jabatan
      </footer>

      {/* Modal Login / Setup Password untuk Kepala Gudang & Admin */}
      {selectedProtectedRole && activeProtectedDef && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden shadow-xl">
            <div className="px-5 py-4 bg-gradient-to-r from-[#0E1B36] to-[#1D3B72] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-5 h-5 text-sky-300" />
                <div>
                  <h3 className="text-sm font-bold">
                    {pendingSetupSession
                      ? `Simpan Kode Pemulihan · ${activeProtectedDef.label}`
                      : activeProtectedNeedsSetup
                        ? `Buat Password Awal · ${activeProtectedDef.label}`
                        : `Login ${activeProtectedDef.label}`}
                  </h3>
                  <p className="text-[11px] text-sky-200">
                    {pendingSetupSession
                      ? 'Catat kode ini untuk mereset password jika suatu saat lupa.'
                      : activeProtectedNeedsSetup
                        ? 'Password belum pernah diatur. Buat password baru untuk mengunci akses jabatan ini.'
                        : 'Masukkan password untuk membuka akses jabatan.'}
                  </p>
                </div>
              </div>
              {!pendingSetupSession && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedProtectedRole(null);
                    setError('');
                  }}
                  className="p-1 rounded-lg text-sky-200 hover:bg-white/15"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {pendingSetupSession ? (
              <div className="p-5 space-y-4">
                <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 space-y-2">
                  <div className="text-xs font-semibold text-emerald-950">
                    Password berhasil disimpan! Berikut Kode Pemulihan Anda:
                  </div>
                  <div className="flex items-center justify-between gap-2 bg-white border border-emerald-300 rounded-lg px-3 py-2">
                    <span className="font-mono text-sm font-bold tracking-wider text-slate-900 select-all">
                      {pendingSetupSession.recoveryCode}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void copyText(pendingSetupSession.recoveryCode || '', setCopiedSetupCode)
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copiedSetupCode ? 'Tersalin' : 'Salin'}
                    </button>
                  </div>
                  <p className="text-[11px] text-emerald-900 leading-relaxed">
                    Simpan kode ini dengan aman. Kode hanya ditampilkan sekali dan dapat digunakan pada menu{' '}
                    <strong>Lupa Password</strong>.
                  </p>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onAuthenticated(pendingSetupSession)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Saya Sudah Simpan, Masuk ke Sistem
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleProtectedSubmit(e)} className="p-5 space-y-4">
                {error && (
                  <div className="px-3 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-800">
                    {error}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Lengkap Pengguna <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={userName}
                    onChange={(e) => {
                      setUserName(e.target.value);
                      if (nameError) setNameError('');
                    }}
                    maxLength={60}
                    placeholder="Masukkan nama Anda..."
                    required
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {activeProtectedNeedsSetup ? 'Password Baru (min. 6 karakter)' : 'Password'}
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan password..."
                      autoFocus
                      required
                      className="w-full pl-3 pr-10 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-blue-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700"
                      aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {activeProtectedNeedsSetup && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Ulangi Password Baru
                    </label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ketik ulang password..."
                      required
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-blue-600"
                    />
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-1">
                  {!activeProtectedNeedsSetup && !activeProtectedViaEnv ? (
                    <button
                      type="button"
                      onClick={() => openForgotModal(selectedProtectedRole)}
                      className="text-xs font-semibold text-blue-700 hover:text-blue-900 underline underline-offset-2"
                    >
                      Lupa password?
                    </button>
                  ) : (
                    <span />
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProtectedRole(null);
                        setError('');
                      }}
                      className="px-4 py-2 rounded-xl text-xs font-medium border border-slate-200 text-slate-700 hover:bg-slate-50"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={Boolean(loadingRole)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs disabled:opacity-60"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      {loadingRole
                        ? 'Memverifikasi...'
                        : activeProtectedNeedsSetup
                          ? 'Simpan & Masuk'
                          : 'Masuk'}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal Lupa Password (Admin Gudang, Wakil Kepala & Kepala Gudang) */}
      {forgotOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 bg-gradient-to-r from-[#0E1B36] to-[#1D3B72] text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-5 h-5 text-sky-300" />
                <div>
                  <h3 className="text-sm font-bold">Lupa Password Akun Jabatan</h3>
                  <p className="text-[11px] text-sky-200">
                    Reset password Admin Gudang, Wakil Kepala, atau Kepala Gudang secara terverifikasi.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                className="p-1 rounded-lg text-sky-200 hover:bg-white/15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleForgotSubmit(e)} className="p-5 space-y-4 overflow-y-auto">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Pilih Akun yang Lupa Password
                </label>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
                  {(['ADMIN', 'WAKIL_KEPALA', 'KEPALA_GUDANG'] as ProtectedRole[]).map((role) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => {
                        setForgotRole(role);
                        setForgotMethod('recovery_code');
                        setForgotError('');
                        setForgotSuccess('');
                        setRotatedRecoveryCode('');
                      }}
                      className={`py-2 px-2 rounded-md text-xs font-semibold transition-colors ${
                        forgotRole === role
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {ROLE_DEFINITIONS[role].label}
                    </button>
                  ))}
                </div>
              </div>

              {forgotRole !== 'KEPALA_GUDANG' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Metode Verifikasi Reset {ROLE_DEFINITIONS[forgotRole].label}
                  </label>
                  <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => {
                        setForgotMethod('recovery_code');
                        setVerificationCode('');
                        setForgotError('');
                      }}
                      className={`py-1.5 px-2.5 rounded-md text-xs font-medium transition-colors ${
                        forgotMethod === 'recovery_code'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Kode Pemulihan
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotMethod('kepala_gudang_auth');
                        setVerificationCode('');
                        setForgotError('');
                      }}
                      className={`py-1.5 px-2.5 rounded-md text-xs font-medium transition-colors ${
                        forgotMethod === 'kepala_gudang_auth'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Otorisasi Kepala Gudang
                    </button>
                  </div>
                </div>
              )}

              {forgotRoleStatus?.viaEnv ? (
                <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                  Password <strong>{ROLE_DEFINITIONS[forgotRole].label}</strong> dikelola melalui{' '}
                  <strong>Secrets lingkungan server</strong>. Perbarui langsung melalui pengaturan Secrets{' '}
                  (<span className="font-mono font-semibold">
                    {forgotRole === 'KEPALA_GUDANG'
                      ? 'KEPALA_GUDANG_PASSWORD'
                      : forgotRole === 'WAKIL_KEPALA'
                        ? 'WAKIL_KEPALA_PASSWORD'
                        : 'ADMIN_PASSWORD'}
                  </span>
                  ).
                </div>
              ) : forgotRoleStatus?.needsSetup ? (
                <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 leading-relaxed">
                  Akun <strong>{ROLE_DEFINITIONS[forgotRole].label}</strong> belum memiliki password awal. Tutup jendela ini dan klik langsung kartu{' '}
                  <strong>{ROLE_DEFINITIONS[forgotRole].label}</strong> untuk membuat password baru.
                </div>
              ) : (
                <>
                  {forgotError && (
                    <div className="px-3 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-800">
                      {forgotError}
                    </div>
                  )}

                  {forgotSuccess && (
                    <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-2">
                      <div className="flex items-start gap-2 font-medium">
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                        <span>{forgotSuccess}</span>
                      </div>
                      {rotatedRecoveryCode && (
                        <div className="pt-2 border-t border-emerald-200 space-y-1.5">
                          <div className="font-semibold text-emerald-950">
                            Kode Pemulihan Baru (Simpan!):
                          </div>
                          <div className="flex items-center justify-between gap-2 bg-white border border-emerald-300 rounded-lg px-3 py-2">
                            <span className="font-mono text-xs font-bold text-slate-900 select-all">
                              {rotatedRecoveryCode}
                            </span>
                            <button
                              type="button"
                              onClick={() => void copyText(rotatedRecoveryCode, setCopiedRotatedCode)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap"
                            >
                              <Copy className="w-3 h-3" />
                              {copiedRotatedCode ? 'Tersalin' : 'Salin'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {!forgotSuccess && (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          {forgotRole !== 'KEPALA_GUDANG' && forgotMethod === 'kepala_gudang_auth'
                            ? 'Password Kepala Gudang'
                            : 'Kode Pemulihan (contoh: WMS-XXXX-XXXX-XXXX)'}
                        </label>
                        <input
                          type={
                            forgotRole !== 'KEPALA_GUDANG' && forgotMethod === 'kepala_gudang_auth'
                              ? 'password'
                              : 'text'
                          }
                          value={verificationCode}
                          onChange={(e) => setVerificationCode(e.target.value)}
                          placeholder={
                            forgotRole !== 'KEPALA_GUDANG' && forgotMethod === 'kepala_gudang_auth'
                              ? 'Masukkan password Kepala Gudang...'
                              : 'Masukkan Kode Pemulihan...'
                          }
                          required
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl font-mono focus:outline-none focus:border-blue-600"
                        />
                        {forgotRoleStatus && !forgotRoleStatus.hasRecoveryCode && forgotMethod === 'recovery_code' && (
                          <p className="text-[11px] text-amber-800 mt-1">
                            {forgotRole !== 'KEPALA_GUDANG'
                              ? 'Kode pemulihan belum dibuat. Gunakan tab "Otorisasi Kepala Gudang" di atas.'
                              : 'Kode pemulihan belum dibuat. Atur WMS_RECOVERY_CODE di Secrets server (atau jalankan resetPasswordJabatan di Apps Script).'}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Password Baru (min. 6 karakter)
                        </label>
                        <div className="relative">
                          <input
                            type={forgotShowPassword ? 'text' : 'password'}
                            value={forgotNewPassword}
                            onChange={(e) => setForgotNewPassword(e.target.value)}
                            placeholder="Masukkan password baru..."
                            required
                            minLength={6}
                            className="w-full pl-3 pr-10 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-blue-600"
                          />
                          <button
                            type="button"
                            onClick={() => setForgotShowPassword((p) => !p)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700"
                            aria-label={forgotShowPassword ? 'Sembunyikan password' : 'Lihat password'}
                          >
                            {forgotShowPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Konfirmasi Password Baru
                        </label>
                        <input
                          type={forgotShowPassword ? 'text' : 'password'}
                          value={forgotConfirmPassword}
                          onChange={(e) => setForgotConfirmPassword(e.target.value)}
                          placeholder="Ketik ulang password baru..."
                          required
                          minLength={6}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-blue-600"
                        />
                      </div>
                    </>
                  )}
                </>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setForgotOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium border border-slate-200 text-slate-700 hover:bg-slate-50"
                >
                  {forgotSuccess ? 'Tutup & Login' : 'Batal'}
                </button>
                {!forgotSuccess && !forgotRoleStatus?.viaEnv && !forgotRoleStatus?.needsSetup && (
                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs disabled:opacity-60"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    {forgotLoading ? 'Mereset...' : 'Reset Password'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
