import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  BriefcaseMedical,
  CheckCircle2,
  FlaskConical,
  History,
  Package,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { formatDateShort } from '../lib/dateUtils';
import {
  mutateFacilityInventoryStock,
  removeFacilityInventoryItem,
  saveFacilityInventoryItem,
  seedFacilityInventoryTemplate,
} from '../services/wmsService';
import {
  ALAT_CHEMICAL_CATEGORIES,
  FACILITY_INVENTORY_CONDITION_LIST,
  FACILITY_INVENTORY_META,
  FacilityInventoryCategory,
  FacilityInventoryItem,
  FacilityInventoryLog,
  FacilityItemCondition,
  P3K_CATEGORIES,
} from '../types/wms';

interface FacilityInventoryViewProps {
  mode: 'p3k' | 'alat-chemical';
  items: FacilityInventoryItem[];
  logs: FacilityInventoryLog[];
  canDelete: boolean;
  canSeedTemplate: boolean;
  readOnly?: boolean;
  defaultPicName?: string;
  onReload: (forceRefresh?: boolean) => Promise<void>;
}

const CAT_ICON: Record<FacilityInventoryCategory, React.ComponentType<{ className?: string }>> = {
  P3K: BriefcaseMedical,
  ALAT_KEBERSIHAN: Sparkles,
  CHEMICAL_KEBERSIHAN: FlaskConical,
};

const CAT_STYLE: Record<
  FacilityInventoryCategory,
  { badge: string; cardBorder: string; iconBg: string }
> = {
  P3K: {
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    cardBorder: 'border-rose-300 ring-1 ring-rose-300',
    iconBg: 'bg-rose-100 text-rose-700',
  },
  ALAT_KEBERSIHAN: {
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    cardBorder: 'border-emerald-300 ring-1 ring-emerald-300',
    iconBg: 'bg-emerald-100 text-emerald-700',
  },
  CHEMICAL_KEBERSIHAN: {
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
    cardBorder: 'border-sky-300 ring-1 ring-sky-300',
    iconBg: 'bg-sky-100 text-sky-700',
  },
};

function getExpiryStatus(dateStr: string, todayStr: string): 'expired' | 'soon' | 'ok' | 'none' {
  if (!dateStr) return 'none';
  if (dateStr < todayStr) return 'expired';
  const diffMs = new Date(`${dateStr}T00:00:00`).getTime() - new Date(`${todayStr}T00:00:00`).getTime();
  const diffDays = Math.ceil(diffMs / 86400000);
  if (diffDays <= 30) return 'soon';
  return 'ok';
}

export const FacilityInventoryView: React.FC<FacilityInventoryViewProps> = ({
  mode,
  items,
  logs,
  canDelete,
  canSeedTemplate,
  readOnly = false,
  defaultPicName = '',
  onReload,
}) => {
  const isP3kMode = mode === 'p3k';
  const allowedCategories = useMemo(
    () => (isP3kMode ? P3K_CATEGORIES : ALAT_CHEMICAL_CATEGORIES),
    [isP3kMode],
  );
  const modeLabel = isP3kMode ? 'Inventory P3K' : 'Alat & Chemical Kebersihan';

  const scopedItems = useMemo(
    () => items.filter((item) => allowedCategories.includes(item.kategori)),
    [items, allowedCategories],
  );
  const scopedLogs = useMemo(
    () => logs.filter((log) => allowedCategories.includes(log.kategori)),
    [logs, allowedCategories],
  );

  const [tab, setTab] = useState<'stok' | 'riwayat'>('stok');
  const [catFilter, setCatFilter] = useState<FacilityInventoryCategory | 'ALL'>('ALL');
  const [alertOnly, setAlertOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Modal Tambah / Edit Item
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<FacilityInventoryItem | null>(null);
  const [kodeBarang, setKodeBarang] = useState('');
  const [namaBarang, setNamaBarang] = useState('');
  const [kategori, setKategori] = useState<FacilityInventoryCategory>(
    isP3kMode ? 'P3K' : 'ALAT_KEBERSIHAN',
  );
  const [satuan, setSatuan] = useState('pcs');
  const [stokSaatIni, setStokSaatIni] = useState('0');
  const [stokMinimum, setStokMinimum] = useState('2');
  const [lokasi, setLokasi] = useState('');
  const [kondisi, setKondisi] = useState<FacilityItemCondition>('Baik');
  const [tanggalKadaluarsa, setTanggalKadaluarsa] = useState('');
  const [keterangan, setKeterangan] = useState('');

  // Modal Mutasi Masuk / Keluar / Penyesuaian
  const [mutatingItem, setMutatingItem] = useState<FacilityInventoryItem | null>(null);
  const [mutTipe, setMutTipe] = useState<'Masuk' | 'Keluar' | 'Penyesuaian'>('Keluar');
  const [mutTanggal, setMutTanggal] = useState(() => new Date().toISOString().slice(0, 10));
  const [mutJumlah, setMutJumlah] = useState('1');
  const [mutPic, setMutPic] = useState('');
  const [mutLokasi, setMutLokasi] = useState('');
  const [mutKondisi, setMutKondisi] = useState<FacilityItemCondition>('Baik');
  const [mutExpiry, setMutExpiry] = useState('');
  const [mutKeterangan, setMutKeterangan] = useState('');
  const [mutError, setMutError] = useState('');

  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const summary = useMemo(() => {
    const byCat: Record<FacilityInventoryCategory, { count: number; low: number; expired: number }> = {
      P3K: { count: 0, low: 0, expired: 0 },
      ALAT_KEBERSIHAN: { count: 0, low: 0, expired: 0 },
      CHEMICAL_KEBERSIHAN: { count: 0, low: 0, expired: 0 },
    };
    let totalAlert = 0;
    let totalLow = 0;
    let totalExpired = 0;
    let totalSafe = 0;

    for (const item of scopedItems) {
      const b = byCat[item.kategori];
      b.count += 1;
      const isLow = item.stokSaatIni <= item.stokMinimum;
      const exp = FACILITY_INVENTORY_META[item.kategori].hasExpiry
        ? getExpiryStatus(item.tanggalKadaluarsa, todayStr)
        : 'none';
      const isExpIssue = exp === 'expired' || exp === 'soon' || item.kondisi === 'Kadaluarsa';
      const isBadCond = item.kondisi === 'Rusak' || item.kondisi === 'Perlu Penggantian';
      if (isLow) {
        b.low += 1;
        totalLow += 1;
      }
      if (exp === 'expired' || item.kondisi === 'Kadaluarsa') {
        b.expired += 1;
        totalExpired += 1;
      }
      if (isLow || isExpIssue || isBadCond) {
        totalAlert += 1;
      } else {
        totalSafe += 1;
      }
    }

    return { total: scopedItems.length, byCat, totalAlert, totalLow, totalExpired, totalSafe };
  }, [scopedItems, todayStr]);

  const filteredItems = useMemo(() => {
    const q = search.toLowerCase().trim();
    return scopedItems.filter((item) => {
      if (catFilter !== 'ALL' && item.kategori !== catFilter) return false;
      if (alertOnly) {
        const isLow = item.stokSaatIni <= item.stokMinimum;
        const exp = FACILITY_INVENTORY_META[item.kategori].hasExpiry
          ? getExpiryStatus(item.tanggalKadaluarsa, todayStr)
          : 'none';
        const hasIssue =
          isLow ||
          exp === 'expired' ||
          exp === 'soon' ||
          item.kondisi !== 'Baik';
        if (!hasIssue) return false;
      }
      if (
        q &&
        !item.kodeBarang.toLowerCase().includes(q) &&
        !item.namaBarang.toLowerCase().includes(q) &&
        !item.lokasi.toLowerCase().includes(q) &&
        !item.keterangan.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [scopedItems, catFilter, alertOnly, search, todayStr]);

  const filteredLogs = useMemo(() => {
    const q = search.toLowerCase().trim();
    return scopedLogs.filter((log) => {
      if (catFilter !== 'ALL' && log.kategori !== catFilter) return false;
      if (
        q &&
        !log.kodeBarang.toLowerCase().includes(q) &&
        !log.namaBarang.toLowerCase().includes(q) &&
        !log.pic.toLowerCase().includes(q) &&
        !log.lokasi.toLowerCase().includes(q) &&
        !log.keterangan.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [scopedLogs, catFilter, search]);

  const openCreateItem = () => {
    setEditingItem(null);
    setErrorMsg('');
    const defaultCat: FacilityInventoryCategory = isP3kMode
      ? 'P3K'
      : catFilter !== 'ALL'
        ? catFilter
        : 'ALAT_KEBERSIHAN';
    setKategori(defaultCat);
    setKodeBarang('');
    setNamaBarang('');
    setSatuan(FACILITY_INVENTORY_META[defaultCat].defaultUnit);
    setStokSaatIni('0');
    setStokMinimum('2');
    setLokasi(defaultCat === 'P3K' ? 'Kotak P3K' : 'Ruang Kebersihan');
    setKondisi('Baik');
    setTanggalKadaluarsa('');
    setKeterangan('');
    setItemModalOpen(true);
  };

  const openEditItem = (item: FacilityInventoryItem) => {
    setEditingItem(item);
    setErrorMsg('');
    setKategori(item.kategori);
    setKodeBarang(item.kodeBarang);
    setNamaBarang(item.namaBarang);
    setSatuan(item.satuan);
    setStokSaatIni(String(item.stokSaatIni));
    setStokMinimum(String(item.stokMinimum));
    setLokasi(item.lokasi);
    setKondisi(item.kondisi);
    setTanggalKadaluarsa(item.tanggalKadaluarsa);
    setKeterangan(item.keterangan);
    setItemModalOpen(true);
  };

  const openMutateModal = (item: FacilityInventoryItem, tipe: 'Masuk' | 'Keluar' | 'Penyesuaian') => {
    setMutatingItem(item);
    setMutTipe(tipe);
    setMutTanggal(todayStr);
    setMutJumlah(tipe === 'Penyesuaian' ? String(item.stokSaatIni) : '1');
    setMutPic(defaultPicName);
    setMutLokasi(item.lokasi);
    setMutKondisi(item.kondisi);
    setMutExpiry(item.tanggalKadaluarsa);
    setMutKeterangan('');
    setMutError('');
  };

  const handleSeedTemplate = async () => {
    setSaving(true);
    setErrorMsg('');
    try {
      await seedFacilityInventoryTemplate(mode);
      await onReload(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat template inventory.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSaving(true);
    try {
      await saveFacilityInventoryItem({
        id: editingItem?.id,
        kodeBarang: kodeBarang.trim().toUpperCase(),
        namaBarang: namaBarang.trim(),
        kategori,
        satuan: satuan.trim(),
        stokSaatIni: editingItem ? undefined : Number(stokSaatIni) || 0,
        stokMinimum: Number(stokMinimum) || 0,
        lokasi: lokasi.trim(),
        kondisi,
        tanggalKadaluarsa: FACILITY_INVENTORY_META[kategori].hasExpiry ? tanggalKadaluarsa : '',
        keterangan: keterangan.trim(),
      });
      await onReload(true);
      setItemModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan item inventory.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveMutate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mutatingItem) return;
    setMutError('');
    const qty = Number(mutJumlah);
    if (Number.isNaN(qty) || (mutTipe !== 'Penyesuaian' ? qty <= 0 : qty < 0)) {
      setMutError(
        mutTipe === 'Penyesuaian'
          ? 'Jumlah stok penyesuaian tidak boleh negatif.'
          : 'Jumlah mutasi harus lebih dari 0.',
      );
      return;
    }
    setSaving(true);
    try {
      await mutateFacilityInventoryStock(mutatingItem.id, {
        tanggal: mutTanggal,
        tipe: mutTipe,
        jumlah: qty,
        pic: mutPic.trim(),
        lokasi: mutLokasi.trim(),
        kondisi: mutKondisi,
        tanggalKadaluarsa: FACILITY_INVENTORY_META[mutatingItem.kategori].hasExpiry
          ? mutExpiry
          : undefined,
        keterangan: mutKeterangan.trim(),
      });
      await onReload(true);
      setMutatingItem(null);
    } catch (err) {
      setMutError(err instanceof Error ? err.message : 'Gagal mencatat mutasi stok.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteItem = async (item: FacilityInventoryItem) => {
    setSaving(true);
    setErrorMsg('');
    try {
      await removeFacilityInventoryItem(item.id);
      await onReload(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus item inventory.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* KPI Ringkas */}
      {isP3kMode ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => setAlertOnly(false)}
            className={`text-left bg-white rounded-xl p-4 border transition-colors ${
              !alertOnly ? 'border-rose-400 ring-1 ring-rose-400' : 'border-slate-200 hover:border-rose-300'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span className="font-semibold text-slate-800">Total Item P3K</span>
              <span className="w-7 h-7 rounded-lg flex items-center justify-center bg-rose-100 text-rose-700">
                <BriefcaseMedical className="w-4 h-4" />
              </span>
            </div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {summary.total}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">Perlengkapan &amp; obat P3K</div>
          </button>

          <div className="bg-white rounded-xl p-4 border border-slate-200">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span className="font-semibold text-slate-800">Kondisi &amp; Stok Aman</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-700">
              {summary.totalSafe}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">Siap digunakan</div>
          </div>

          <button
            type="button"
            onClick={() => setAlertOnly(true)}
            className={`text-left bg-white rounded-xl p-4 border transition-colors ${
              alertOnly ? 'border-amber-400 ring-1 ring-amber-400' : 'border-slate-200 hover:border-amber-300'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span className="font-semibold text-slate-800">Stok Menipis</span>
              <AlertTriangle className="w-4 h-4 text-amber-600" />
            </div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-amber-700">
              {summary.totalLow}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">Perlu diisi ulang</div>
          </button>

          <button
            type="button"
            onClick={() => setAlertOnly(true)}
            className="text-left bg-white rounded-xl p-4 border border-slate-200 hover:border-rose-300 transition-colors"
          >
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span className="font-semibold text-slate-800">Kadaluarsa</span>
              <AlertTriangle className="w-4 h-4 text-rose-600" />
            </div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-rose-700">
              {summary.totalExpired}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">Segera ganti item ED</div>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => {
              setCatFilter('ALL');
              setAlertOnly(false);
            }}
            className={`text-left bg-white rounded-xl p-4 border transition-colors ${
              catFilter === 'ALL' && !alertOnly
                ? 'border-blue-500 ring-1 ring-blue-500'
                : 'border-slate-200 hover:border-blue-300'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span className="font-semibold text-slate-800">Total Alat &amp; Chemical</span>
              <Package className="w-4 h-4 text-blue-600" />
            </div>
            <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {summary.total}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              {summary.totalAlert > 0 ? (
                <span className="font-semibold text-amber-700">
                  {summary.totalAlert} item perlu perhatian
                </span>
              ) : (
                <span className="text-emerald-700 font-medium">Semua stok &amp; kondisi aman</span>
              )}
            </div>
          </button>

          {ALAT_CHEMICAL_CATEGORIES.map((cat) => {
            const Icon = CAT_ICON[cat];
            const meta = FACILITY_INVENTORY_META[cat];
            const stat = summary.byCat[cat];
            const style = CAT_STYLE[cat];
            const selected = catFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCatFilter((cur) => (cur === cat ? 'ALL' : cat));
                  setAlertOnly(false);
                }}
                className={`text-left bg-white rounded-xl p-4 border transition-colors ${
                  selected ? style.cardBorder : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900 truncate">{meta.label}</span>
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${style.iconBg}`}>
                    <Icon className="w-4 h-4" />
                  </span>
                </div>
                <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {stat.count}
                </div>
                <div className="mt-1 flex items-center gap-2 text-[11px]">
                  {stat.low > 0 ? (
                    <span className="font-semibold text-amber-700">{stat.low} menipis</span>
                  ) : (
                    <span className="text-emerald-700 font-medium">Stok aman</span>
                  )}
                  {stat.expired > 0 && (
                    <span className="font-semibold text-rose-700">· {stat.expired} kadaluarsa</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5">
          <div className="flex items-center p-1 bg-slate-100 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setTab('stok')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                tab === 'stok' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Daftar Inventory ({scopedItems.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('riwayat')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                tab === 'riwayat' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Riwayat Mutasi ({scopedLogs.length})
            </button>
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode, nama barang, lokasi..."
              className="pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 w-full"
            />
          </div>

          {tab === 'stok' && (
            <button
              type="button"
              onClick={() => setAlertOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap self-start sm:self-auto ${
                alertOnly
                  ? 'bg-amber-500 text-white border-amber-500'
                  : 'bg-white text-amber-800 border-amber-200 hover:bg-amber-50'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              Perlu Perhatian ({summary.totalAlert})
            </button>
          )}
        </div>

        {!readOnly && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canSeedTemplate && scopedItems.length === 0 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSeedTemplate()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 disabled:opacity-60 whitespace-nowrap"
              >
                <Package className="w-3.5 h-3.5" />
                Isi Template Standar
              </button>
            )}
            <button
              type="button"
              onClick={openCreateItem}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Tambah Item
            </button>
          </div>
        )}
      </div>

      {!readOnly && (
        <div className="px-3.5 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
          Unduhan Excel laporan {modeLabel} tersedia terpusat di menu{' '}
          <span className="font-semibold text-blue-700">Laporan &amp; Rekap</span>.
        </div>
      )}

      {errorMsg && !itemModalOpen && (
        <div className="px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
          {errorMsg}
        </div>
      )}

      {/* TAB: DAFTAR INVENTORY */}
      {tab === 'stok' ? (
        <>
          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {filteredItems.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
                {scopedItems.length === 0
                  ? readOnly
                    ? `Belum ada data ${modeLabel}.`
                    : `Belum ada data ${modeLabel}. Klik "Tambah Item" atau "Isi Template Standar".`
                  : 'Tidak ada item sesuai filter saat ini.'}
              </div>
            ) : (
              filteredItems.map((item) => {
                const meta = FACILITY_INVENTORY_META[item.kategori];
                const style = CAT_STYLE[item.kategori];
                const isLow = item.stokSaatIni <= item.stokMinimum;
                const expStatus = meta.hasExpiry
                  ? getExpiryStatus(item.tanggalKadaluarsa, todayStr)
                  : 'none';
                return (
                  <div key={item.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-xs font-bold text-slate-800">
                            {item.kodeBarang}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${style.badge}`}>
                            {meta.shortLabel}
                          </span>
                        </div>
                        <div className="text-sm font-semibold text-slate-900 mt-1">{item.namaBarang}</div>
                        <div className="text-[11px] text-slate-500">{item.lokasi}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`text-lg font-bold font-mono tabular-nums ${
                            isLow ? 'text-rose-700' : 'text-emerald-800'
                          }`}
                        >
                          {item.stokSaatIni} <span className="text-[11px] font-sans font-medium">{item.satuan}</span>
                        </div>
                        <div className="text-[10px] text-slate-500">Min: {item.stokMinimum}</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] bg-slate-50 rounded-lg px-3 py-2">
                      <span
                        className={`font-semibold ${
                          item.kondisi === 'Baik'
                            ? 'text-emerald-700'
                            : item.kondisi === 'Perlu Penggantian'
                              ? 'text-amber-700'
                              : 'text-rose-700'
                        }`}
                      >
                        Kondisi: {item.kondisi}
                      </span>
                      {meta.hasExpiry && (
                        <span
                          className={`font-mono ${
                            expStatus === 'expired'
                              ? 'text-rose-700 font-bold'
                              : expStatus === 'soon'
                                ? 'text-amber-700 font-semibold'
                                : 'text-slate-600'
                          }`}
                        >
                          · ED: {item.tanggalKadaluarsa ? formatDateShort(item.tanggalKadaluarsa) : '-'}
                        </span>
                      )}
                    </div>

                    {!readOnly && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => openMutateModal(item, 'Masuk')}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          <ArrowDownCircle className="w-3.5 h-3.5" />
                          Masuk
                        </button>
                        <button
                          type="button"
                          onClick={() => openMutateModal(item, 'Keluar')}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white"
                        >
                          <ArrowUpCircle className="w-3.5 h-3.5" />
                          Keluar
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditItem(item)}
                          className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-amber-50 hover:text-amber-700"
                          title="Edit Item"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleDeleteItem(item)}
                            className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-red-50 hover:text-red-700"
                            title="Hapus Item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-sky-50/80 text-[#0E1B36] border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Kode</th>
                    <th className="py-3 px-4 font-semibold">Kategori</th>
                    <th className="py-3 px-4 font-semibold">Nama Barang</th>
                    <th className="py-3 px-4 font-semibold">Lokasi</th>
                    <th className="py-3 px-4 font-semibold text-right">Stok</th>
                    <th className="py-3 px-4 font-semibold text-right">Min.</th>
                    <th className="py-3 px-4 font-semibold">Kondisi</th>
                    <th className="py-3 px-4 font-semibold">Kadaluarsa</th>
                    {!readOnly && <th className="py-3 px-4 font-semibold text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredItems.length === 0 ? (
                    <tr>
                      <td colSpan={readOnly ? 8 : 9} className="py-10 text-center text-slate-500">
                        {scopedItems.length === 0
                          ? readOnly
                            ? `Belum ada data ${modeLabel}.`
                            : `Belum ada data ${modeLabel}. Klik "Tambah Item" atau "Isi Template Standar".`
                          : 'Tidak ada item sesuai filter saat ini.'}
                      </td>
                    </tr>
                  ) : (
                    filteredItems.map((item) => {
                      const meta = FACILITY_INVENTORY_META[item.kategori];
                      const style = CAT_STYLE[item.kategori];
                      const isLow = item.stokSaatIni <= item.stokMinimum;
                      const expStatus = meta.hasExpiry
                        ? getExpiryStatus(item.tanggalKadaluarsa, todayStr)
                        : 'none';
                      return (
                        <tr key={item.id} className="hover:bg-sky-50/30">
                          <td className="py-2.5 px-4 font-mono font-bold text-slate-800 whitespace-nowrap">
                            {item.kodeBarang}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${style.badge}`}>
                              {meta.shortLabel}
                            </span>
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-semibold text-slate-900">{item.namaBarang}</div>
                            {item.keterangan && (
                              <div className="text-[11px] text-slate-500">{item.keterangan}</div>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-slate-700 whitespace-nowrap">{item.lokasi}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                            <span className={`font-bold ${isLow ? 'text-rose-700' : 'text-emerald-800'}`}>
                              {item.stokSaatIni}
                            </span>{' '}
                            <span className="text-slate-500 font-sans text-[11px]">{item.satuan}</span>
                            {isLow && (
                              <div className="text-[10px] font-sans font-semibold text-rose-600">
                                Menipis
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                            {item.stokMinimum}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <span
                              className={`font-semibold ${
                                item.kondisi === 'Baik'
                                  ? 'text-emerald-700'
                                  : item.kondisi === 'Perlu Penggantian'
                                    ? 'text-amber-700'
                                    : 'text-rose-700'
                              }`}
                            >
                              {item.kondisi}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">
                            {!meta.hasExpiry || !item.tanggalKadaluarsa ? (
                              <span className="text-slate-400">-</span>
                            ) : (
                              <span
                                className={
                                  expStatus === 'expired'
                                    ? 'text-rose-700 font-bold'
                                    : expStatus === 'soon'
                                      ? 'text-amber-700 font-semibold'
                                      : 'text-slate-700'
                                }
                              >
                                {formatDateShort(item.tanggalKadaluarsa)}
                                {expStatus === 'expired' && ' (ED)'}
                                {expStatus === 'soon' && ' (<30hr)'}
                              </span>
                            )}
                          </td>
                          {!readOnly && (
                            <td className="py-2.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openMutateModal(item, 'Masuk')}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
                                  title="Catat barang masuk"
                                >
                                  <ArrowDownCircle className="w-3.5 h-3.5" />
                                  Masuk
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openMutateModal(item, 'Keluar')}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100"
                                  title="Catat pemakaian / keluar"
                                >
                                  <ArrowUpCircle className="w-3.5 h-3.5" />
                                  Keluar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openMutateModal(item, 'Penyesuaian')}
                                  className="px-2 py-1 rounded-md text-[11px] font-medium border border-slate-200 text-slate-600 hover:bg-slate-50"
                                  title="Sesuaikan stok fisik"
                                >
                                  Opname
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditItem(item)}
                                  className="p-1.5 rounded-md text-slate-600 hover:bg-amber-50 hover:text-amber-700"
                                  title="Edit Item"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                {canDelete && (
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => void handleDeleteItem(item)}
                                    className="p-1.5 rounded-md text-slate-600 hover:bg-red-50 hover:text-red-700"
                                    title="Hapus Item"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        /* TAB: RIWAYAT MUTASI */
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-sky-50/80 text-[#0E1B36] border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-semibold">Tanggal</th>
                  <th className="py-3 px-4 font-semibold">Barang</th>
                  <th className="py-3 px-4 font-semibold">Tipe</th>
                  <th className="py-3 px-4 font-semibold text-right">Perubahan</th>
                  <th className="py-3 px-4 font-semibold text-right">Saldo Akhir</th>
                  <th className="py-3 px-4 font-semibold">PIC &amp; Lokasi</th>
                  <th className="py-3 px-4 font-semibold">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      Belum ada riwayat mutasi {modeLabel}.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-sky-50/30">
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatDateShort(log.tanggal)}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-mono text-[11px] font-bold text-slate-700">
                          {log.kodeBarang} · {FACILITY_INVENTORY_META[log.kategori].shortLabel}
                        </div>
                        <div className="font-semibold text-slate-900">{log.namaBarang}</div>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            log.tipe === 'Masuk'
                              ? 'text-emerald-700'
                              : log.tipe === 'Keluar'
                                ? 'text-amber-700'
                                : 'text-blue-700'
                          }`}
                        >
                          {log.tipe}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold whitespace-nowrap">
                        <span
                          className={
                            log.tipe === 'Masuk' || (log.tipe === 'Penyesuaian' && log.jumlah >= 0)
                              ? 'text-emerald-700'
                              : 'text-rose-700'
                          }
                        >
                          {log.tipe === 'Keluar'
                            ? `-${Math.abs(log.jumlah)}`
                            : log.jumlah >= 0
                              ? `+${log.jumlah}`
                              : log.jumlah}{' '}
                          {log.satuan}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                        {log.stokSesudah} {log.satuan}
                        <div className="text-[10px] text-slate-400">dari {log.stokSebelum}</div>
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-800">{log.pic}</div>
                        <div className="text-[11px] text-slate-500">{log.lokasi}</div>
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">{log.keterangan || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Tambah / Edit Item */}
      {itemModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden shadow-xl max-h-[90vh] flex flex-col">
            <div className="px-5 py-3.5 bg-gradient-to-r from-[#0E1B36] to-[#1D3B72] text-white flex items-center justify-between shrink-0">
              <h3 className="text-sm font-semibold">
                {editingItem ? `Edit Item: ${editingItem.kodeBarang}` : 'Tambah Item Inventory Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="p-1 rounded text-sky-200 hover:bg-white/15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveItem(e)} className="p-5 space-y-3.5 overflow-y-auto">
              {errorMsg && (
                <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {errorMsg}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kategori</label>
                  <select
                    value={kategori}
                    onChange={(e) => {
                      const nextCat = e.target.value as FacilityInventoryCategory;
                      setKategori(nextCat);
                      if (!editingItem) {
                        setSatuan(FACILITY_INVENTORY_META[nextCat].defaultUnit);
                      }
                    }}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    disabled={isP3kMode}
                  >
                    {allowedCategories.map((c) => (
                      <option key={c} value={c}>
                        {FACILITY_INVENTORY_META[c].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kode Barang</label>
                  <input
                    type="text"
                    value={kodeBarang}
                    onChange={(e) => setKodeBarang(e.target.value)}
                    maxLength={30}
                    placeholder="Contoh: P3K-01 / ALT-01 / CHM-01"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono uppercase"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Barang</label>
                <input
                  type="text"
                  value={namaBarang}
                  onChange={(e) => setNamaBarang(e.target.value)}
                  maxLength={120}
                  placeholder="Contoh: Kasa Steril / Sapu Lantai / Floor Cleaner"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {!editingItem && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Stok Awal</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={stokSaatIni}
                      onChange={(e) => setStokSaatIni(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Stok Minimum</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={stokMinimum}
                    onChange={(e) => setStokMinimum(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div className={editingItem ? 'col-span-2' : ''}>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Satuan</label>
                  <input
                    type="text"
                    value={satuan}
                    onChange={(e) => setSatuan(e.target.value)}
                    maxLength={30}
                    placeholder="pcs / box / liter / unit"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Lokasi Penyimpanan</label>
                  <input
                    type="text"
                    value={lokasi}
                    onChange={(e) => setLokasi(e.target.value)}
                    maxLength={80}
                    placeholder="Contoh: Pos Security / Ruang Kebersihan"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kondisi</label>
                  <select
                    value={kondisi}
                    onChange={(e) => setKondisi(e.target.value as FacilityItemCondition)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {FACILITY_INVENTORY_CONDITION_LIST.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {FACILITY_INVENTORY_META[kategori].hasExpiry && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tanggal Kadaluarsa (Opsional)
                  </label>
                  <input
                    type="date"
                    value={tanggalKadaluarsa}
                    onChange={(e) => setTanggalKadaluarsa(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Keterangan</label>
                <textarea
                  value={keterangan}
                  onChange={(e) => setKeterangan(e.target.value)}
                  maxLength={300}
                  rows={2}
                  placeholder="Catatan merk, ukuran, atau keterangan lainnya..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setItemModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Mutasi Stok Masuk / Keluar / Opname */}
      {mutatingItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 bg-gradient-to-r from-[#0E1B36] to-[#1D3B72] text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold">
                  {mutTipe === 'Masuk'
                    ? 'Barang Masuk'
                    : mutTipe === 'Keluar'
                      ? 'Pemakaian / Barang Keluar'
                      : 'Penyesuaian Stok (Opname)'}
                </h3>
                <p className="text-[11px] text-sky-200">
                  {mutatingItem.kodeBarang} · {mutatingItem.namaBarang} (Stok: {mutatingItem.stokSaatIni}{' '}
                  {mutatingItem.satuan})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMutatingItem(null)}
                className="p-1 rounded text-sky-200 hover:bg-white/15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveMutate(e)} className="p-5 space-y-3.5">
              {mutError && (
                <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {mutError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal</label>
                  <input
                    type="date"
                    value={mutTanggal}
                    onChange={(e) => setMutTanggal(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {mutTipe === 'Penyesuaian'
                      ? `Stok Fisik Baru (${mutatingItem.satuan})`
                      : `Jumlah (${mutatingItem.satuan})`}
                  </label>
                  <input
                    type="number"
                    min={mutTipe === 'Penyesuaian' ? '0' : '0.01'}
                    step="0.01"
                    value={mutJumlah}
                    onChange={(e) => setMutJumlah(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama PIC</label>
                  <input
                    type="text"
                    value={mutPic}
                    onChange={(e) => setMutPic(e.target.value)}
                    maxLength={80}
                    placeholder="Nama petugas"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Lokasi</label>
                  <input
                    type="text"
                    value={mutLokasi}
                    onChange={(e) => setMutLokasi(e.target.value)}
                    maxLength={80}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kondisi Terkini</label>
                  <select
                    value={mutKondisi}
                    onChange={(e) => setMutKondisi(e.target.value as FacilityItemCondition)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {FACILITY_INVENTORY_CONDITION_LIST.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
                {FACILITY_INVENTORY_META[mutatingItem.kategori].hasExpiry && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Kadaluarsa (Opsional)
                    </label>
                    <input
                      type="date"
                      value={mutExpiry}
                      onChange={(e) => setMutExpiry(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Keterangan</label>
                <textarea
                  value={mutKeterangan}
                  onChange={(e) => setMutKeterangan(e.target.value)}
                  maxLength={300}
                  rows={2}
                  placeholder="Contoh: Isi ulang kotak P3K / pemakaian area Gudang B..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMutatingItem(null)}
                  className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold text-white disabled:opacity-60 ${
                    mutTipe === 'Masuk'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : mutTipe === 'Keluar'
                        ? 'bg-amber-500 hover:bg-amber-600'
                        : 'bg-blue-600 hover:bg-blue-700'
                  }`}
                >
                  {saving ? 'Menyimpan...' : 'Simpan Mutasi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
