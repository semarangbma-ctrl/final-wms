import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Banknote,
  Boxes,
  BriefcaseMedical,
  Building2,
  CalendarArrowDown,
  CalendarArrowUp,
  CalendarOff,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Cog,
  FileSpreadsheet,
  Flame,
  FlaskConical,
  Fuel,
  Hash,
  History,
  KeyRound,
  Layers,
  LayoutDashboard,
  MapPin,
  PackageCheck,
  PackageMinus,
  PackagePlus,
  PanelLeftClose,
  PanelLeftOpen,
  QrCode,
  ReceiptText,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  Truck,
  Users,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import bmaSemarangIcon from '../assets/images/bma_semarang_icon.png';
import { MenuId } from '../types/wms';

export type { MenuId };

interface NavItemDef {
  id: MenuId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  iconClass: string;
  count?: number;
}

interface NavGroupDef {
  id: string;
  label: string;
  dotClass: string;
  accentText: string;
  activeBg: string;
  badgeClass: string;
  defaultOpen?: boolean;
  items: NavItemDef[];
}

const MENU_GROUP_MAP: Record<MenuId, { label: string; colorClass: string }> = {
  dashboard: { label: 'Utama', colorClass: 'text-sky-700 bg-sky-50 border-sky-200/80' },
  'laporan-bulanan': { label: 'Utama', colorClass: 'text-sky-700 bg-sky-50 border-sky-200/80' },
  'barcode-center': { label: 'Utama', colorClass: 'text-sky-700 bg-sky-50 border-sky-200/80' },
  'stok-fifo': { label: 'Stok Gudang', colorClass: 'text-emerald-700 bg-emerald-50 border-emerald-200/80' },
  'kartu-stok-barang': { label: 'Stok Gudang', colorClass: 'text-emerald-700 bg-emerald-50 border-emerald-200/80' },
  'stok-opname': { label: 'Stok Gudang', colorClass: 'text-emerald-700 bg-emerald-50 border-emerald-200/80' },
  'antrian-bongkar-muat': { label: 'Bongkar Muat', colorClass: 'text-blue-700 bg-blue-50 border-blue-200/80' },
  'jadwal-bongkar': { label: 'Bongkar Muat', colorClass: 'text-blue-700 bg-blue-50 border-blue-200/80' },
  'barang-masuk': { label: 'Bongkar Muat', colorClass: 'text-blue-700 bg-blue-50 border-blue-200/80' },
  'jadwal-muatan': { label: 'Bongkar Muat', colorClass: 'text-blue-700 bg-blue-50 border-blue-200/80' },
  'barang-keluar': { label: 'Bongkar Muat', colorClass: 'text-blue-700 bg-blue-50 border-blue-200/80' },
  'retur-barang': { label: 'Bongkar Muat', colorClass: 'text-blue-700 bg-blue-50 border-blue-200/80' },
  'rincian-transaksi': { label: 'Transaksi & Biaya', colorClass: 'text-violet-700 bg-violet-50 border-violet-200/80' },
  'over-stapel': { label: 'Transaksi & Biaya', colorClass: 'text-violet-700 bg-violet-50 border-violet-200/80' },
  pembayaran: { label: 'Transaksi & Biaya', colorClass: 'text-violet-700 bg-violet-50 border-violet-200/80' },
  'pemakaian-solar': { label: 'Solar & Perawatan', colorClass: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  'kartu-stok-operasional': { label: 'Solar & Perawatan', colorClass: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  'perawatan-unit': { label: 'Solar & Perawatan', colorClass: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  'cek-apar': { label: 'Inspeksi & K3', colorClass: 'text-rose-700 bg-rose-50 border-rose-200/80' },
  'cek-forklift': { label: 'Inspeksi & K3', colorClass: 'text-rose-700 bg-rose-50 border-rose-200/80' },
  'cek-genset': { label: 'Inspeksi & K3', colorClass: 'text-rose-700 bg-rose-50 border-rose-200/80' },
  'cek-mesin-wrapp': { label: 'Inspeksi & K3', colorClass: 'text-rose-700 bg-rose-50 border-rose-200/80' },
  'cek-bangunan': { label: 'Inspeksi & K3', colorClass: 'text-rose-700 bg-rose-50 border-rose-200/80' },
  'cek-kebersihan': { label: 'Inspeksi & K3', colorClass: 'text-rose-700 bg-rose-50 border-rose-200/80' },
  'inventory-p3k': { label: 'Inspeksi & K3', colorClass: 'text-rose-700 bg-rose-50 border-rose-200/80' },
  'inventory-alat-chemical': { label: 'Inspeksi & K3', colorClass: 'text-rose-700 bg-rose-50 border-rose-200/80' },
  'kpi-karyawan': { label: 'SDM & Absensi', colorClass: 'text-fuchsia-700 bg-fuchsia-50 border-fuchsia-200/80' },
  'cuti-ijin': { label: 'SDM & Absensi', colorClass: 'text-fuchsia-700 bg-fuchsia-50 border-fuchsia-200/80' },
  'master-sku': { label: 'Master & Akun', colorClass: 'text-teal-700 bg-teal-50 border-teal-200/80' },
  'master-lokasi': { label: 'Master & Akun', colorClass: 'text-teal-700 bg-teal-50 border-teal-200/80' },
  'master-lot': { label: 'Master & Akun', colorClass: 'text-teal-700 bg-teal-50 border-teal-200/80' },
  'master-customer': { label: 'Master & Akun', colorClass: 'text-teal-700 bg-teal-50 border-teal-200/80' },
  'vendor-kebersihan': { label: 'Vendor', colorClass: 'text-emerald-700 bg-emerald-50 border-emerald-200/80' },
  'vendor-security': { label: 'Vendor', colorClass: 'text-slate-700 bg-slate-100 border-slate-300/80' },
  'audit-trail': { label: 'Master & Akun', colorClass: 'text-teal-700 bg-teal-50 border-teal-200/80' },
  'ganti-password': { label: 'Master & Akun', colorClass: 'text-teal-700 bg-teal-50 border-teal-200/80' },
};

export function getMenuGroupMeta(menuId: MenuId): { label: string; colorClass: string } {
  return MENU_GROUP_MAP[menuId] ?? { label: 'WMS', colorClass: 'text-indigo-700 bg-indigo-50 border-indigo-200/80' };
}

interface SidebarProps {
  activeMenu: MenuId;
  allowedMenus: MenuId[];
  roleLabel: string;
  userName?: string;
  onSelectMenu: (menu: MenuId) => void;
  counts: {
    activeQueue: number;
    pendingUnload: number;
    pendingLoad: number;
    pendingReturns: number;
    pendingLeaves: number;
    pendingMaintenance: number;
    aparCount: number;
    forkliftCount: number;
    gensetCount: number;
    mesinWrappCount: number;
    buildingCount: number;
    cleaningCount: number;
    p3kInvCount?: number;
    alatChemInvCount?: number;
  };
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeMenu,
  allowedMenus,
  roleLabel,
  userName,
  onSelectMenu,
  counts,
  mobileOpen,
  onCloseMobile,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsed, setCollapsed] = useState(false);

  const groups: NavGroupDef[] = useMemo(
    () => [
      {
        id: 'utama',
        label: 'Utama',
        dotClass: 'bg-sky-400',
        accentText: 'text-sky-200/90',
        activeBg: 'from-blue-600 to-sky-500',
        badgeClass: 'bg-sky-400/20 text-sky-200',
        defaultOpen: true,
        items: [
          { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, iconClass: 'text-sky-300' },
          { id: 'laporan-bulanan', label: 'Laporan & Rekap', icon: FileSpreadsheet, iconClass: 'text-indigo-300' },
          { id: 'barcode-center', label: 'Barcode & QR', icon: QrCode, iconClass: 'text-cyan-300' },
        ],
      },
      {
        id: 'stok',
        label: 'Stok Gudang',
        dotClass: 'bg-emerald-400',
        accentText: 'text-emerald-200/90',
        activeBg: 'from-emerald-600 to-teal-500',
        badgeClass: 'bg-emerald-400/20 text-emerald-200',
        defaultOpen: true,
        items: [
          { id: 'stok-fifo', label: 'Stok FIFO', icon: Boxes, iconClass: 'text-emerald-300' },
          { id: 'kartu-stok-barang', label: 'Kartu Stok Barang', icon: ClipboardList, iconClass: 'text-teal-300' },
          { id: 'stok-opname', label: 'Stok Opname', icon: PackageCheck, iconClass: 'text-emerald-300' },
        ],
      },
      {
        id: 'bongkar-muat',
        label: 'Bongkar Muat',
        dotClass: 'bg-indigo-400',
        accentText: 'text-indigo-200/90',
        activeBg: 'from-blue-600 to-indigo-500',
        badgeClass: 'bg-indigo-400/25 text-indigo-100',
        items: [
          { id: 'antrian-bongkar-muat', label: 'Antrian Truk', icon: Truck, iconClass: 'text-sky-300', count: counts.activeQueue },
          { id: 'jadwal-bongkar', label: 'Jadwal Bongkar', icon: CalendarArrowDown, iconClass: 'text-cyan-300', count: counts.pendingUnload },
          { id: 'barang-masuk', label: 'Barang Masuk', icon: PackagePlus, iconClass: 'text-emerald-300' },
          { id: 'jadwal-muatan', label: 'Jadwal Muat', icon: CalendarArrowUp, iconClass: 'text-amber-300', count: counts.pendingLoad },
          { id: 'barang-keluar', label: 'Barang Keluar', icon: PackageMinus, iconClass: 'text-blue-300' },
          { id: 'retur-barang', label: 'Retur Customer', icon: RotateCcw, iconClass: 'text-rose-300', count: counts.pendingReturns },
        ],
      },
      {
        id: 'transaksi',
        label: 'Transaksi & Biaya',
        dotClass: 'bg-violet-400',
        accentText: 'text-violet-200/90',
        activeBg: 'from-violet-600 to-indigo-500',
        badgeClass: 'bg-violet-400/20 text-violet-200',
        items: [
          { id: 'rincian-transaksi', label: 'Rincian Transaksi', icon: ReceiptText, iconClass: 'text-violet-300' },
          { id: 'over-stapel', label: 'Over Stapel', icon: Layers, iconClass: 'text-purple-300' },
          { id: 'pembayaran', label: 'Pembayaran', icon: Banknote, iconClass: 'text-emerald-300' },
        ],
      },
      {
        id: 'armada',
        label: 'Solar & Perawatan',
        dotClass: 'bg-amber-400',
        accentText: 'text-amber-200/90',
        activeBg: 'from-amber-500 to-orange-500',
        badgeClass: 'bg-amber-400/25 text-amber-100',
        items: [
          { id: 'pemakaian-solar', label: 'Solar & HM', icon: Fuel, iconClass: 'text-amber-300' },
          { id: 'kartu-stok-operasional', label: 'Stok Operasional', icon: Layers, iconClass: 'text-yellow-300' },
          { id: 'perawatan-unit', label: 'Servis & Perawatan', icon: Wrench, iconClass: 'text-orange-300', count: counts.pendingMaintenance },
        ],
      },
      {
        id: 'inspeksi',
        label: 'Inspeksi & K3',
        dotClass: 'bg-rose-400',
        accentText: 'text-rose-200/90',
        activeBg: 'from-rose-600 to-pink-500',
        badgeClass: 'bg-rose-400/25 text-rose-100',
        items: [
          { id: 'cek-apar', label: 'Cek APAR', icon: Flame, iconClass: 'text-rose-300', count: counts.aparCount },
          { id: 'cek-forklift', label: 'Cek Forklift', icon: Wrench, iconClass: 'text-orange-300', count: counts.forkliftCount },
          { id: 'cek-genset', label: 'Cek Genset', icon: Zap, iconClass: 'text-amber-300', count: counts.gensetCount },
          { id: 'cek-mesin-wrapp', label: 'Cek Mesin Wrapp', icon: Cog, iconClass: 'text-sky-300', count: counts.mesinWrappCount },
          { id: 'cek-bangunan', label: 'Kelayakan Bangunan', icon: Building2, iconClass: 'text-teal-300', count: counts.buildingCount },
          { id: 'cek-kebersihan', label: 'Cek Kebersihan', icon: ClipboardCheck, iconClass: 'text-emerald-300', count: counts.cleaningCount },
          { id: 'inventory-p3k', label: 'Inventory P3K', icon: BriefcaseMedical, iconClass: 'text-rose-300', count: counts.p3kInvCount },
          { id: 'inventory-alat-chemical', label: 'Alat & Chemical', icon: FlaskConical, iconClass: 'text-emerald-300', count: counts.alatChemInvCount },
        ],
      },
      {
        id: 'sdm',
        label: 'SDM & Absensi',
        dotClass: 'bg-fuchsia-400',
        accentText: 'text-fuchsia-200/90',
        activeBg: 'from-fuchsia-600 to-purple-500',
        badgeClass: 'bg-fuchsia-400/25 text-fuchsia-100',
        items: [
          { id: 'kpi-karyawan', label: 'KPI Karyawan', icon: Award, iconClass: 'text-amber-300' },
          { id: 'cuti-ijin', label: 'Cuti & Ijin', icon: CalendarOff, iconClass: 'text-fuchsia-300', count: counts.pendingLeaves },
        ],
      },
      {
        id: 'vendor',
        label: 'Vendor',
        dotClass: 'bg-cyan-400',
        accentText: 'text-cyan-200/90',
        activeBg: 'from-cyan-600 to-emerald-600',
        badgeClass: 'bg-cyan-400/25 text-cyan-100',
        defaultOpen: true,
        items: [
          { id: 'vendor-kebersihan', label: 'Vendor Kebersihan', icon: Sparkles, iconClass: 'text-emerald-300' },
          { id: 'vendor-security', label: 'Vendor Security', icon: ShieldCheck, iconClass: 'text-sky-300' },
        ],
      },
      {
        id: 'master',
        label: 'Master & Akun',
        dotClass: 'bg-teal-400',
        accentText: 'text-teal-200/90',
        activeBg: 'from-teal-600 to-cyan-600',
        badgeClass: 'bg-teal-400/20 text-teal-100',
        items: [
          { id: 'master-sku', label: 'Master SKU', icon: Tag, iconClass: 'text-teal-300' },
          { id: 'master-lokasi', label: 'Master Lokasi', icon: MapPin, iconClass: 'text-cyan-300' },
          { id: 'master-lot', label: 'Master Lot', icon: Hash, iconClass: 'text-sky-300' },
          { id: 'master-customer', label: 'Master Customer', icon: Users, iconClass: 'text-indigo-300' },
          { id: 'audit-trail', label: 'Audit Trail', icon: History, iconClass: 'text-blue-300' },
          { id: 'ganti-password', label: 'Ganti Password', icon: KeyRound, iconClass: 'text-amber-300' },
        ],
      },
    ],
    [counts],
  );

  const visibleGroups = useMemo(
    () =>
      groups
        .map((group) => ({
          ...group,
          items: group.items.filter((item) => allowedMenus.includes(item.id)),
        }))
        .filter((group) => group.items.length > 0),
    [groups, allowedMenus],
  );

  const isSimpleRole = allowedMenus.length <= 6;

  const activeGroupId = useMemo(
    () => visibleGroups.find((g) => g.items.some((i) => i.id === activeMenu))?.id ?? '',
    [visibleGroups, activeMenu],
  );

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const g of groups) {
      if (g.defaultOpen) initial[g.id] = true;
    }
    if (activeGroupId) initial[activeGroupId] = true;
    return initial;
  });

  useEffect(() => {
    if (activeGroupId) {
      setOpenGroups((prev) => (prev[activeGroupId] ? prev : { ...prev, [activeGroupId]: true }));
    }
  }, [activeGroupId]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredGroups = useMemo(() => {
    if (!normalizedQuery) return visibleGroups;
    return visibleGroups
      .map((group) => ({
        ...group,
        items: group.items.filter(
          (item) =>
            item.label.toLowerCase().includes(normalizedQuery) ||
            group.label.toLowerCase().includes(normalizedQuery),
        ),
      }))
      .filter((group) => group.items.length > 0);
  }, [visibleGroups, normalizedQuery]);

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleNav = (id: MenuId) => {
    onSelectMenu(id);
    onCloseMobile();
  };

  const renderMenuButton = (item: NavItemDef, group: NavGroupDef, compact = false) => {
    const Icon = item.icon;
    const isActive = activeMenu === item.id;
    return (
      <button
        key={item.id}
        type="button"
        title={compact ? item.label : undefined}
        onClick={() => handleNav(item.id)}
        className={`w-full flex items-center ${
          compact ? 'justify-center px-0 py-2.5' : 'justify-between gap-2 px-2.5 py-2'
        } rounded-xl text-[13px] transition-all duration-150 ${
          isActive
            ? `bg-gradient-to-r ${group.activeBg} text-white font-semibold shadow-sm`
            : 'text-slate-200/90 hover:bg-white/10 hover:text-white font-medium'
        }`}
      >
        <span className={`flex items-center ${compact ? 'justify-center' : 'gap-2.5 min-w-0'}`}>
          <Icon
            className={`w-4 h-4 shrink-0 ${
              isActive ? 'text-white' : item.iconClass
            }`}
          />
          {!compact && <span className="truncate">{item.label}</span>}
        </span>
        {!compact && typeof item.count === 'number' && item.count > 0 && (
          <span
            className={`text-[11px] font-mono tabular-nums font-bold px-1.5 py-0.5 rounded-md shrink-0 ${
              isActive ? 'bg-white/25 text-white' : group.badgeClass
            }`}
          >
            {item.count}
          </span>
        )}
      </button>
    );
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-[1px] lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 ${
          collapsed ? 'w-[74px]' : 'w-64'
        } shrink-0 bg-gradient-to-b from-[#0E1B36] via-[#122449] to-[#0B162E] text-slate-100 flex flex-col border-r border-slate-800/80 shadow-xl lg:shadow-none transition-all duration-200 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Header Brand */}
        <div
          className={`h-16 ${
            collapsed ? 'px-2 justify-center' : 'px-4 justify-between'
          } flex items-center border-b border-white/10 bg-[#0B162E]/60 shrink-0`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={bmaSemarangIcon}
              alt="Logo BMA Semarang"
              className="w-9 h-9 rounded-xl object-cover shrink-0 shadow-md ring-1 ring-white/15 bg-[#0E1B36]"
            />
            {!collapsed && (
              <div className="min-w-0">
                <div className="font-display font-bold text-[15px] text-white truncate tracking-tight leading-tight">
                  BMA Semarang
                </div>
                <div className="text-[11px] text-sky-300 font-medium truncate leading-tight mt-0.5">
                  WMS &amp; Operasional
                </div>
              </div>
            )}
          </div>
          {!collapsed && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="lg:hidden p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"
              aria-label="Tutup menu"
            >
              <X className="w-5 h-5" />
            </button>
          )}
          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
              title="Ciutkan menu"
              aria-label="Ciutkan menu"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Expand button when collapsed on desktop */}
        {collapsed && (
          <div className="hidden lg:flex justify-center pt-3 pb-1 px-2">
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="p-2 rounded-xl text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
              title="Perluas menu"
              aria-label="Perluas menu"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Quick Search (only for roles with >6 menus and expanded) */}
        {!collapsed && !isSimpleRole && (
          <div className="px-3 pt-3 pb-1 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari menu..."
                className="w-full pl-8 pr-7 py-2 rounded-xl bg-white/8 border border-white/10 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:bg-white/12 focus:border-sky-400/70 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  aria-label="Hapus pencarian"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Navigation Links */}
        <nav className={`flex-1 overflow-y-auto ${collapsed ? 'px-2 py-3 space-y-1.5' : 'px-3 py-3 space-y-2'}`}>
          {collapsed ? (
            visibleGroups.map((group) => (
              <div key={group.id} className="space-y-1 pb-2 border-b border-white/10 last:border-b-0">
                {group.items.map((item) => renderMenuButton(item, group, true))}
              </div>
            ))
          ) : isSimpleRole ? (
            <div className="space-y-1">
              <div className="px-2.5 pb-1 text-[11px] font-semibold text-sky-300/80 uppercase tracking-wider">
                Menu Anda
              </div>
              {visibleGroups.flatMap((group) =>
                group.items.map((item) => (
                  <div key={item.id}>{renderMenuButton(item, group, false)}</div>
                )),
              )}
            </div>
          ) : filteredGroups.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-slate-400">
              Menu &ldquo;{searchQuery}&rdquo; tidak ditemukan.
            </div>
          ) : (
            filteredGroups.map((group) => {
              const isOpen = Boolean(normalizedQuery) || Boolean(openGroups[group.id]);
              const groupPendingCount = group.items.reduce(
                (sum, item) => sum + (typeof item.count === 'number' && item.count > 0 ? item.count : 0),
                0,
              );
              const containsActive = group.items.some((item) => item.id === activeMenu);
              return (
                <div key={group.id} className="rounded-xl">
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-[11.5px] font-semibold tracking-wide transition-colors ${
                      containsActive && !isOpen
                        ? 'bg-white/10 text-white'
                        : 'hover:bg-white/5 text-slate-300/90'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${group.dotClass}`} />
                      <span className={`truncate ${isOpen || containsActive ? 'text-white' : group.accentText}`}>
                        {group.label}
                      </span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      {!isOpen && groupPendingCount > 0 && (
                        <span className={`text-[10px] font-mono tabular-nums font-bold px-1.5 py-0.5 rounded-md ${group.badgeClass}`}>
                          {groupPendingCount}
                        </span>
                      )}
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
                          isOpen ? 'rotate-180 text-white' : ''
                        }`}
                      />
                    </span>
                  </button>

                  {isOpen && (
                    <ul className="mt-1 space-y-0.5 pl-1.5 border-l border-white/10 ml-3">
                      {group.items.map((item) => (
                        <li key={item.id}>{renderMenuButton(item, group, false)}</li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })
          )}
        </nav>

        {/* Footer Info */}
        <div
          className={`${
            collapsed ? 'px-2 py-3 text-center' : 'px-4 py-3'
          } border-t border-white/10 bg-[#081024]/80 text-[11px] shrink-0`}
        >
          {collapsed ? (
            <div
              className="w-8 h-8 mx-auto rounded-lg bg-indigo-500/20 border border-indigo-400/30 text-sky-200 font-bold flex items-center justify-center text-xs"
              title={userName ? `${userName} (${roleLabel})` : `Jabatan: ${roleLabel}`}
            >
              {(userName || roleLabel).slice(0, 2).toUpperCase()}
            </div>
          ) : (
            <>
              <div className="font-semibold text-white truncate">{userName || roleLabel}</div>
              <div className="text-slate-400 mt-0.5 truncate">
                {userName ? `${roleLabel} · BMA Semarang` : 'BMA Semarang · 1 Zak = 25 Kg'}
              </div>
            </>
          )}
        </div>
      </aside>
    </>
  );
};
