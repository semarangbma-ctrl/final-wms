import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  ChevronRight,
  Info,
  KeyRound,
  LogOut,
  Menu,
  QrCode,
  RefreshCw,
  Shield,
} from 'lucide-react';
import { WmsNotification } from '../lib/notifications';
import { MenuId } from './Sidebar';

interface TopBarProps {
  title: string;
  subtitle: string;
  groupLabel?: string;
  groupColorClass?: string;
  roleLabel: string;
  userName?: string;
  canChangePassword?: boolean;
  onOpenChangePassword?: () => void;
  onLogout: () => void;
  notifications: WmsNotification[];
  onNavigate: (menu: MenuId) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  onOpenMobileMenu: () => void;
  onOpenScanner?: () => void;
  showNotifications?: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  title,
  subtitle,
  groupLabel,
  groupColorClass,
  roleLabel,
  userName,
  canChangePassword,
  onOpenChangePassword,
  onLogout,
  notifications,
  onNavigate,
  onRefresh,
  isRefreshing,
  onOpenMobileMenu,
  onOpenScanner,
  showNotifications = false,
}) => {
  const [notifOpen, setNotifOpen] = useState(false);

  const criticalCount = notifications.filter((n) => n.severity === 'kritis').length;

  return (
    <header className="h-14 sm:h-16 bg-white/90 backdrop-blur-md border-b border-slate-200/80 shadow-xs px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-3 shrink-0">
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-blue-50 hover:border-blue-200 shrink-0 transition-colors"
          aria-label="Buka navigasi"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            {groupLabel && (
              <span
                className={`hidden sm:inline-flex items-center px-2 py-0.5 rounded-md border text-[10.5px] font-semibold whitespace-nowrap shrink-0 ${
                  groupColorClass || 'text-indigo-700 bg-indigo-50 border-indigo-200/80'
                }`}
              >
                {groupLabel}
              </span>
            )}
            <h1 className="text-sm sm:text-base lg:text-[17px] font-bold text-slate-900 truncate tracking-tight">
              {title}
            </h1>
          </div>
          <p className="text-[11.5px] text-slate-500 truncate hidden md:block mt-0.5">{subtitle}</p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 relative">
        <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200/80 whitespace-nowrap shrink-0 max-w-[260px] truncate">
          <Shield className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
          <span className="truncate">{userName ? `${userName} · ${roleLabel}` : roleLabel}</span>
        </span>

        {onOpenScanner && (
          <button
            type="button"
            onClick={onOpenScanner}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-blue-600 to-cyan-600 text-white hover:from-blue-700 hover:to-cyan-700 shadow-xs transition-all whitespace-nowrap shrink-0"
            title="Scan Barcode / QR Code"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Scan</span>
          </button>
        )}

        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-2 rounded-xl text-xs font-medium border border-slate-200 bg-white text-slate-700 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          title="Sinkronkan Data"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-blue-600 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span className="hidden xl:inline">Sinkron</span>
        </button>

        {showNotifications && (
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
              criticalCount > 0
                ? 'bg-rose-50 border-rose-200 text-rose-800 hover:bg-rose-100'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-amber-50 hover:border-amber-200'
            }`}
            title="Notifikasi WMS"
          >
            <Bell className={`w-4 h-4 ${criticalCount > 0 ? 'text-rose-600' : 'text-amber-500'}`} />
            <span className="hidden lg:inline">Notifikasi</span>
            <span
              className={`font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded-md font-bold ${
                criticalCount > 0
                  ? 'bg-rose-600 text-white'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {notifications.length}
            </span>
          </button>
        )}

        {canChangePassword && onOpenChangePassword && (
          <button
            type="button"
            onClick={onOpenChangePassword}
            className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-2 rounded-xl text-xs font-medium border border-slate-200 bg-white text-slate-700 hover:bg-violet-50 hover:border-violet-200 hover:text-violet-700 transition-colors whitespace-nowrap shrink-0"
            title="Ganti Password & Kode Pemulihan"
          >
            <KeyRound className="w-3.5 h-3.5 text-violet-600" />
            <span className="hidden xl:inline">Password</span>
          </button>
        )}

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 bg-white text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition-colors whitespace-nowrap shrink-0"
          title="Ganti Akun Jabatan"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Keluar</span>
        </button>

        {showNotifications && notifOpen && (
          <>
            <div
              className="fixed inset-0 z-30"
              onClick={() => setNotifOpen(false)}
              aria-hidden="true"
            />
            <div className="fixed sm:absolute right-3 sm:right-0 top-16 sm:top-12 z-40 w-[calc(100vw-1.5rem)] sm:w-96 bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden">
              <div className="px-4 py-3 bg-gradient-to-r from-[#0E1B36] to-[#1D3B72] text-white flex items-center justify-between">
                <span className="text-sm font-semibold">Notifikasi Otomatis WMS</span>
                <span className="text-xs text-sky-200 font-mono tabular-nums font-semibold">
                  {notifications.length} item
                </span>
              </div>
              <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
                {notifications.length === 0 ? (
                  <div className="p-6 text-center text-sm text-slate-500">
                    Semua kondisi gudang, FIFO stok, dan inspeksi dalam keadaan aman.
                  </div>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        onNavigate(n.targetMenu as MenuId);
                        setNotifOpen(false);
                      }}
                      className="w-full text-left px-4 py-3 hover:bg-blue-50/60 transition-colors flex items-start gap-3"
                    >
                      <div className="mt-0.5 shrink-0">
                        {n.severity === 'kritis' ? (
                          <AlertCircle className="w-4 h-4 text-rose-600" />
                        ) : n.severity === 'peringatan' ? (
                          <AlertTriangle className="w-4 h-4 text-amber-500" />
                        ) : (
                          <Info className="w-4 h-4 text-blue-600" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[11px] font-medium text-slate-500">{n.kategori}</div>
                        <div className="text-xs font-semibold text-slate-900 mt-0.5">{n.judul}</div>
                        <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{n.pesan}</p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                    </button>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </header>
  );
};
