import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Fuel,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Search,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { createAssetLabel, PrintableLabel } from '../lib/barcodeUtils';
import { formatDateShort } from '../lib/dateUtils';
import {
  getLogFindingPhotos,
  getLogResolutionPhotos,
} from '../lib/inspectionExcelExport';
import {
  computeFuelMetrics,
  DEFAULT_FUEL_STD_FORKLIFT,
  DEFAULT_FUEL_STD_GENSET,
  getInspectionDueStatus,
} from '../lib/operationalUtils';
import { createWatermarkedInspectionPhoto } from '../lib/photoWatermark';
import {
  recordInspectionCheck,
  removeInspectionAsset,
  resolveInspectionFinding,
  saveFuelUsageLog,
  saveInspectionAsset,
} from '../services/wmsService';
import {
  FuelUsageLog,
  INSPECTION_SCHEDULE_META,
  InspectionAsset,
  InspectionCategory,
  InspectionLog,
  InspectionResultStatus,
} from '../types/wms';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import {
  InspectionPhotoImg,
  InspectionPhotoLightbox,
  InspectionPhotoPicker,
  SelectedPhotoState,
} from './InspectionPhotoWidgets';
import { LabelPrintModal } from './LabelPrintModal';

interface InspectionModuleViewProps {
  uid: string;
  kategori: InspectionCategory;
  assets: InspectionAsset[];
  logs: InspectionLog[];
  fuelLogs?: FuelUsageLog[];
  autoOpenAssetId?: string;
  onAutoOpenHandled?: () => void;
  readOnly?: boolean;
  defaultOfficerName?: string;
  onReload: () => Promise<void>;
}

const CATEGORY_META: Record<
  InspectionCategory,
  {
    title: string;
    unitLabel: string;
    checklistItems: string[];
    hasExpiry: boolean;
  }
> = {
  APAR: {
    title: 'Inspeksi Unit APAR',
    unitLabel: 'Unit APAR',
    checklistItems: [
      'Tekanan jarum di zona hijau',
      'Pin pengaman & segel utuh',
      'Selang & nozzle tidak retak/tersumbat',
      'Tabung bersih & bebas karat',
      'Akses penempatan tidak terhalang',
    ],
    hasExpiry: true,
  },
  FORKLIFT: {
    title: 'Inspeksi Unit Forklift',
    unitLabel: 'Unit Forklift',
    checklistItems: [
      'Rem kaki & rem parkir berfungsi baik',
      'Kondisi ban & baut roda aman',
      'Garpu (fork), tiang mast & rantai normal',
      'Selang & silinder hidrolik tidak bocor',
      'Oli mesin, air radiator / baterai & klakson normal',
    ],
    hasExpiry: false,
  },
  GENSET: {
    title: 'Inspeksi Unit Genset',
    unitLabel: 'Unit Genset',
    checklistItems: [
      'Level BBM (solar) mencukupi',
      'Level oli mesin & air radiator normal',
      'Tegangan baterai / aki starter normal',
      'Tidak ada kebocoran bahan bakar / oli',
      'Uji nyala (running test) & panel stabil',
    ],
    hasExpiry: false,
  },
  MESIN_WRAPP: {
    title: 'Inspeksi Unit Mesin Wrapp',
    unitLabel: 'Unit Mesin Wrapp',
    checklistItems: [
      'Motor pemutar (turntable) & kecepatan putaran normal',
      'Tiang carriage & sistem penarik stretch film lancar',
      'Panel kontrol, sensor & tombol emergency stop berfungsi',
      'Kabel daya, steker & grounding aman tidak terkelupas',
      'Roller bersih bebas sisa lilitan plastik',
    ],
    hasExpiry: false,
  },
  BANGUNAN: {
    title: 'Cek Kelayakan Bangunan (Gudang A–H & Kantor)',
    unitLabel: 'Area Bangunan',
    checklistItems: [
      'Atap & talang air bebas bocor',
      'Lantai rata, tidak retak & bebas genangan',
      'Dinding, kolom struktur & pintu rolling door aman',
      'Pencahayaan & ventilasi udara memadai',
      'Saluran drainase lancar',
    ],
    hasExpiry: false,
  },
  KEBERSIHAN: {
    title: 'Cek Kebersihan Semua Area',
    unitLabel: 'Area Kebersihan',
    checklistItems: [
      'Lantai bersih bebas debu & tumpahan material',
      'Area bebas hama, sarang laba-laba & bau',
      'Pallet dan barang tersusun rapi sesuai garis batas',
      'Tempat sampah kosong & area sekitar bersih',
    ],
    hasExpiry: false,
  },
};

export const InspectionModuleView: React.FC<InspectionModuleViewProps> = ({
  uid,
  kategori,
  assets,
  logs,
  fuelLogs = [],
  autoOpenAssetId,
  onAutoOpenHandled,
  readOnly = false,
  defaultOfficerName = '',
  onReload,
}) => {
  const meta = CATEGORY_META[kategori];
  const scheduleMeta = INSPECTION_SCHEDULE_META[kategori];
  const supportsFuel = !readOnly && (kategori === 'FORKLIFT' || kategori === 'GENSET');
  const [tab, setTab] = useState<'unit' | 'riwayat'>(readOnly ? 'riwayat' : 'unit');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('Semua');

  const [saving, setSaving] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [scanNotice, setScanNotice] = useState('');
  const [printLabels, setPrintLabels] = useState<PrintableLabel[]>([]);
  const [printTitle, setPrintTitle] = useState('Cetak Label Aset');
  const [printOpen, setPrintOpen] = useState(false);

  // Modal Tambah/Edit Unit
  const [unitModalOpen, setUnitModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<InspectionAsset | null>(null);
  const [kodeUnit, setKodeUnit] = useState('');
  const [namaUnit, setNamaUnit] = useState('');
  const [lokasi, setLokasi] = useState('');
  const [spesifikasi, setSpesifikasi] = useState('');
  const [tanggalKadaluarsa, setTanggalKadaluarsa] = useState('');

  // Modal Input Hasil Cek
  const [checkingAsset, setCheckingAsset] = useState<InspectionAsset | null>(null);
  const [tanggalCek, setTanggalCek] = useState(new Date().toISOString().slice(0, 10));
  const [petugas, setPetugas] = useState('');
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [statusKondisi, setStatusKondisi] = useState<InspectionResultStatus>('Layak');
  const [catatan, setCatatan] = useState('');
  const [findingPhotos, setFindingPhotos] = useState<SelectedPhotoState[]>([]);
  const [checkError, setCheckError] = useState('');

  // Modal Penyelesaian Temuan
  const [resolvingLog, setResolvingLog] = useState<InspectionLog | null>(null);
  const [resolveTanggal, setResolveTanggal] = useState(new Date().toISOString().slice(0, 10));
  const [resolvePetugas, setResolvePetugas] = useState('');
  const [resolveCatatan, setResolveCatatan] = useState('');
  const [resolvePhotos, setResolvePhotos] = useState<SelectedPhotoState[]>([]);
  const [resolveMarkLayak, setResolveMarkLayak] = useState(true);
  const [resolveError, setResolveError] = useState('');

  // Filter & Lightbox Riwayat Foto
  const [logFilter, setLogFilter] = useState<'Semua' | 'Terbuka' | 'Selesai' | 'Foto'>('Semua');
  const [lightboxLog, setLightboxLog] = useState<InspectionLog | null>(null);

  // Modal Input Solar & HM (khusus Forklift & Genset)
  const [fuelAsset, setFuelAsset] = useState<InspectionAsset | null>(null);
  const [fuelTanggal, setFuelTanggal] = useState(new Date().toISOString().slice(0, 10));
  const [fuelHmAwal, setFuelHmAwal] = useState('0');
  const [fuelHmAkhir, setFuelHmAkhir] = useState('0');
  const [fuelSolarLiter, setFuelSolarLiter] = useState('');
  const [fuelOperator, setFuelOperator] = useState('');
  const [fuelKeterangan, setFuelKeterangan] = useState('');
  const [fuelError, setFuelError] = useState('');

  const categoryAssets = useMemo(
    () => assets.filter((a) => a.kategori === kategori),
    [assets, kategori],
  );

  const categoryLogs = useMemo(
    () => logs.filter((l) => l.kategori === kategori),
    [logs, kategori],
  );

  const openFindingByAssetId = useMemo(() => {
    const map = new Map<string, InspectionLog>();
    for (const log of categoryLogs) {
      if (log.statusPenyelesaian === 'Terbuka' && !map.has(log.assetId)) {
        map.set(log.assetId, log);
      }
    }
    return map;
  }, [categoryLogs]);

  const openFindingCount = useMemo(
    () => categoryLogs.filter((l) => l.statusPenyelesaian === 'Terbuka').length,
    [categoryLogs],
  );

  const filteredLogs = useMemo(() => {
    return categoryLogs.filter((l) => {
      if (logFilter === 'Terbuka') return l.statusPenyelesaian === 'Terbuka';
      if (logFilter === 'Selesai') return l.statusPenyelesaian === 'Selesai';
      if (logFilter === 'Foto') {
        return getLogFindingPhotos(l).length > 0 || getLogResolutionPhotos(l).length > 0;
      }
      return true;
    });
  }, [categoryLogs, logFilter]);

  const filteredAssets = useMemo(() => {
    const q = search.toLowerCase().trim();
    return categoryAssets.filter((a) => {
      if (statusFilter !== 'Semua' && a.statusKondisi !== statusFilter) return false;
      if (
        q &&
        !a.kodeUnit.toLowerCase().includes(q) &&
        !a.namaUnit.toLowerCase().includes(q) &&
        !a.lokasi.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [categoryAssets, statusFilter, search]);

  const stats = useMemo(() => {
    return {
      total: categoryAssets.length,
      layak: categoryAssets.filter((a) => a.statusKondisi === 'Layak').length,
      perluPerbaikan: categoryAssets.filter((a) => a.statusKondisi === 'Perlu Perbaikan').length,
      tidakLayak: categoryAssets.filter((a) => a.statusKondisi === 'Tidak Layak').length,
      belumDicek: categoryAssets.filter((a) => a.statusKondisi === 'Belum Dicek').length,
    };
  }, [categoryAssets]);

  const openCreateUnit = () => {
    setEditingAsset(null);
    setKodeUnit('');
    setNamaUnit('');
    setLokasi('');
    setSpesifikasi('');
    setTanggalKadaluarsa(meta.hasExpiry ? '2027-12-31' : '');
    setUnitModalOpen(true);
  };

  const openEditUnit = (asset: InspectionAsset) => {
    setEditingAsset(asset);
    setKodeUnit(asset.kodeUnit);
    setNamaUnit(asset.namaUnit);
    setLokasi(asset.lokasi);
    setSpesifikasi(asset.spesifikasi);
    setTanggalKadaluarsa(asset.tanggalKadaluarsa);
    setUnitModalOpen(true);
  };

  const handleSaveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kodeUnit.trim() || !namaUnit.trim() || !lokasi.trim()) return;
    setSaving(true);
    try {
      await saveInspectionAsset(
        uid,
        {
          kategori,
          kodeUnit: kodeUnit.trim(),
          namaUnit: namaUnit.trim(),
          lokasi: lokasi.trim(),
          spesifikasi: spesifikasi.trim(),
          tanggalKadaluarsa: meta.hasExpiry ? tanggalKadaluarsa : '',
        },
        editingAsset?.id,
      );
      await onReload();
      setUnitModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUnit = async (asset: InspectionAsset) => {
    setSaving(true);
    try {
      await removeInspectionAsset(asset.id);
      await onReload();
    } finally {
      setSaving(false);
    }
  };

  const openCheckModal = (asset: InspectionAsset) => {
    if (readOnly) return;
    setCheckingAsset(asset);
    setTanggalCek(new Date().toISOString().slice(0, 10));
    setPetugas(defaultOfficerName.trim() || asset.petugasTerakhir || '');
    const initMap: Record<string, boolean> = {};
    meta.checklistItems.forEach((item) => {
      initMap[item] = true;
    });
    setCheckedItems(initMap);
    setStatusKondisi('Layak');
    setCatatan('');
    setFindingPhotos([]);
    setCheckError('');
  };

  const openResolveModal = (log: InspectionLog) => {
    if (readOnly) return;
    setResolvingLog(log);
    setResolveTanggal(new Date().toISOString().slice(0, 10));
    setResolvePetugas(defaultOfficerName.trim() || log.petugasPenyelesaian || log.petugas || '');
    setResolveCatatan(log.catatanPenyelesaian || '');
    setResolvePhotos([]);
    setResolveMarkLayak(true);
    setResolveError('');
  };

  useEffect(() => {
    if (!autoOpenAssetId || readOnly) return;
    const target = categoryAssets.find((a) => a.id === autoOpenAssetId);
    if (target) {
      setTab('unit');
      setSearch(target.kodeUnit);
      openCheckModal(target);
      onAutoOpenHandled?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenAssetId, categoryAssets, readOnly]);

  const handleSaveCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkingAsset || !petugas.trim() || readOnly) return;
    setCheckError('');
    const passed = meta.checklistItems.filter((i) => checkedItems[i]);
    const summary = `${passed.length}/${meta.checklistItems.length} item OK (${passed.join('; ')})`.slice(0, 500);
    setSaving(true);
    try {
      const fotoTemuanList: Array<{ base64: string; waktu: string }> = [];
      const kind = statusKondisi === 'Layak' ? 'BUKTI_CEK' : 'TEMUAN';

      for (const item of findingPhotos) {
        const finalPhoto = await createWatermarkedInspectionPhoto({
          file: item.originalFile,
          kind,
          kodeUnit: checkingAsset.kodeUnit,
          namaUnit: checkingAsset.namaUnit,
          lokasi: checkingAsset.lokasi,
          petugas: petugas.trim(),
          capturedAt: item.capturedAt,
        });
        fotoTemuanList.push({
          base64: finalPhoto.dataUrl,
          waktu: finalPhoto.capturedAtDisplay,
        });
      }

      await recordInspectionCheck(uid, checkingAsset, {
        tanggalCek,
        petugas: petugas.trim(),
        hasilChecklist: summary,
        statusKondisi,
        catatan: catatan.trim(),
        fotoTemuanList: fotoTemuanList.length > 0 ? fotoTemuanList : undefined,
      });
      await onReload();
      setCheckingAsset(null);
      setFindingPhotos([]);
    } catch (err) {
      setCheckError(err instanceof Error ? err.message : 'Gagal menyimpan hasil pemeriksaan.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingLog || !resolvePetugas.trim() || readOnly) return;
    setResolveError('');
    setSaving(true);
    try {
      const fotoPenyelesaianList: Array<{ base64: string; waktu: string }> = [];
      const parentAsset = categoryAssets.find((a) => a.id === resolvingLog.assetId);

      for (const item of resolvePhotos) {
        const finalPhoto = await createWatermarkedInspectionPhoto({
          file: item.originalFile,
          kind: 'PENYELESAIAN',
          kodeUnit: resolvingLog.kodeUnit,
          namaUnit: resolvingLog.namaUnit,
          lokasi: parentAsset?.lokasi || '',
          petugas: resolvePetugas.trim(),
          capturedAt: item.capturedAt,
        });
        fotoPenyelesaianList.push({
          base64: finalPhoto.dataUrl,
          waktu: finalPhoto.capturedAtDisplay,
        });
      }

      await resolveInspectionFinding(resolvingLog.id, {
        petugasPenyelesaian: resolvePetugas.trim(),
        catatanPenyelesaian: resolveCatatan.trim(),
        tanggalPenyelesaian: resolveTanggal,
        fotoPenyelesaianList: fotoPenyelesaianList.length > 0 ? fotoPenyelesaianList : undefined,
        markAssetLayak: resolveMarkLayak,
      });
      await onReload();
      setResolvingLog(null);
      setResolvePhotos([]);
    } catch (err) {
      setResolveError(err instanceof Error ? err.message : 'Gagal menyimpan penyelesaian temuan.');
    } finally {
      setSaving(false);
    }
  };

  const todayStr = new Date().toISOString().slice(0, 10);
  const dueUnitCount = useMemo(
    () =>
      categoryAssets.filter((a) => getInspectionDueStatus(kategori, a.tanggalCekTerakhir, todayStr).isDue)
        .length,
    [categoryAssets, kategori, todayStr],
  );

  const openFuelModal = (asset: InspectionAsset) => {
    const unitFuelLogs = fuelLogs
      .filter((f) => f.assetId === asset.id || f.kodeUnit === asset.kodeUnit)
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.hmAkhir - a.hmAkhir);
    const lastHm = unitFuelLogs.length > 0 ? unitFuelLogs[0].hmAkhir : 0;
    setFuelAsset(asset);
    setFuelTanggal(new Date().toISOString().slice(0, 10));
    setFuelHmAwal(String(lastHm));
    setFuelHmAkhir(String(lastHm));
    setFuelSolarLiter('');
    setFuelOperator(asset.petugasTerakhir || '');
    setFuelKeterangan('');
    setFuelError('');
  };

  const liveFuelPreview = useMemo(() => {
    return computeFuelMetrics({
      unitType: kategori === 'GENSET' ? 'GENSET' : 'FORKLIFT',
      hmAwal: Number(fuelHmAwal) || 0,
      hmAkhir: Number(fuelHmAkhir) || 0,
      solarLiter: Number(fuelSolarLiter) || 0,
      standarMaxLiterPerJam:
        kategori === 'GENSET' ? DEFAULT_FUEL_STD_GENSET : DEFAULT_FUEL_STD_FORKLIFT,
    });
  }, [kategori, fuelHmAwal, fuelHmAkhir, fuelSolarLiter]);

  const handleSaveFuel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fuelAsset) return;
    setFuelError('');
    const aNum = Number(fuelHmAwal);
    const bNum = Number(fuelHmAkhir);
    const sNum = Number(fuelSolarLiter);
    if (Number.isNaN(aNum) || Number.isNaN(bNum) || bNum < aNum) {
      setFuelError('HM Akhir tidak boleh lebih kecil daripada HM Awal.');
      return;
    }
    if (Number.isNaN(sNum) || sNum < 0) {
      setFuelError('Pemakaian solar (liter) tidak valid.');
      return;
    }
    setSaving(true);
    try {
      await saveFuelUsageLog({
        unitType: kategori === 'GENSET' ? 'GENSET' : 'FORKLIFT',
        assetId: fuelAsset.id,
        kodeUnit: fuelAsset.kodeUnit,
        namaUnit: fuelAsset.namaUnit,
        tanggal: fuelTanggal,
        hmAwal: aNum,
        hmAkhir: bNum,
        solarLiter: sNum,
        operator: fuelOperator.trim(),
        keterangan: fuelKeterangan.trim(),
      });
      await onReload();
      setFuelAsset(null);
    } catch (err) {
      setFuelError(err instanceof Error ? err.message : 'Gagal menyimpan pemakaian solar.');
    } finally {
      setSaving(false);
    }
  };



  return (
    <div className="space-y-4">
      {/* Banner Jadwal Pengecekan Rutin */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-start sm:items-center gap-2.5">
          <CalendarClock className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5 sm:mt-0" />
          <div className="text-xs">
            <span className="font-bold text-emerald-950">{scheduleMeta.label}</span>
            <span className="text-slate-600"> · {scheduleMeta.description}</span>
          </div>
        </div>
        <div className="text-xs font-mono tabular-nums whitespace-nowrap">
          {dueUnitCount > 0 ? (
            <span className="font-semibold text-amber-700">
              {dueUnitCount} dari {stats.total} unit perlu dicek ({scheduleMeta.frequency})
            </span>
          ) : (
            <span className="font-semibold text-emerald-700">
              Semua unit sudah dicek sesuai jadwal {scheduleMeta.frequency.toLowerCase()}
            </span>
          )}
        </div>
      </div>

      {/* KPI Ringkas Kategori */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">Total {meta.unitLabel}</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">{stats.total}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-emerald-700 font-medium">Layak / Bersih</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-800 mt-1">{stats.layak}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-amber-700 font-medium">Perlu Perbaikan</div>
          <div className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-1">{stats.perluPerbaikan}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-red-700 font-medium">Tidak Layak</div>
          <div className="text-xl font-bold font-mono tabular-nums text-red-700 mt-1">{stats.tidakLayak}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">Belum Dicek</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-700 mt-1">{stats.belumDicek}</div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 w-full">
          <div className="flex items-center p-1 bg-slate-100 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setTab('unit')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === 'unit' ? 'bg-white text-emerald-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Daftar Unit ({categoryAssets.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('riwayat')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                tab === 'riwayat' ? 'bg-white text-[#15284D] shadow-sm' : 'text-slate-600'
              }`}
            >
              <span>Riwayat Cek ({categoryLogs.length})</span>
              {openFindingCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                  {openFindingCount} belum selesai
                </span>
              )}
            </button>
          </div>

          {tab === 'unit' ? (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
              <div className="relative w-full sm:w-56">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari kode, nama unit, lokasi..."
                  className="pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 w-full"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white w-full sm:w-auto"
              >
                <option value="Semua">Semua Status</option>
                <option value="Layak">Layak</option>
                <option value="Perlu Perbaikan">Perlu Perbaikan</option>
                <option value="Tidak Layak">Tidak Layak</option>
                <option value="Belum Dicek">Belum Dicek</option>
              </select>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'Semua', label: `Semua (${categoryLogs.length})` },
                  { id: 'Terbuka', label: `Belum Selesai (${openFindingCount})` },
                  {
                    id: 'Selesai',
                    label: `Selesai (${categoryLogs.filter((l) => l.statusPenyelesaian === 'Selesai').length})`,
                  },
                  {
                    id: 'Foto',
                    label: `Ada Foto (${
                      categoryLogs.filter(
                        (l) => getLogFindingPhotos(l).length > 0 || getLogResolutionPhotos(l).length > 0,
                      ).length
                    })`,
                  },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setLogFilter(f.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                    logFilter === f.id
                      ? f.id === 'Terbuka'
                        ? 'bg-amber-500 text-white border-amber-500'
                        : 'bg-[#15284D] text-white border-[#15284D]'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!readOnly && tab === 'unit' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setScanNotice('');
                  setScanOpen(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-blue-700 bg-blue-600 text-white hover:bg-blue-700 whitespace-nowrap"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>Scan Unit</span>
              </button>
              <button
                type="button"
                disabled={filteredAssets.length === 0}
                onClick={() => {
                  setPrintLabels(filteredAssets.map((a) => createAssetLabel(a)));
                  setPrintTitle(`Cetak Label ${meta.unitLabel} (${filteredAssets.length})`);
                  setPrintOpen(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 text-slate-700 hover:bg-sky-50 disabled:opacity-45 whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Label</span>
              </button>
            </>
          )}
          {!readOnly && (
            <button
              type="button"
              onClick={openCreateUnit}
              className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span className="truncate">Tambah {meta.unitLabel}</span>
            </button>
          )}
        </div>
      </div>

      {scanNotice && (
        <div className="px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-2">
          <span>{scanNotice}</span>
          <button type="button" onClick={() => setScanNotice('')} className="p-0.5 text-amber-700 hover:text-amber-950">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Table & Mobile Cards */}
      {tab === 'unit' ? (
        <>
          <div className="md:hidden space-y-3">
            {filteredAssets.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
                Tidak ada {meta.unitLabel.toLowerCase()} pada filter saat ini.
              </div>
            ) : (
              filteredAssets.map((asset) => {
                const due = getInspectionDueStatus(kategori, asset.tanggalCekTerakhir, todayStr);
                const latestFuel = supportsFuel
                  ? fuelLogs
                      .filter((f) => f.assetId === asset.id || f.kodeUnit === asset.kodeUnit)
                      .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.hmAkhir - a.hmAkhir)[0]
                  : undefined;

                return (
                  <div key={asset.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono text-xs font-bold text-emerald-900">{asset.kodeUnit}</div>
                        <div className="text-sm font-semibold text-slate-900">{asset.namaUnit}</div>
                        <div className="text-[11px] text-slate-600">{asset.lokasi}</div>
                      </div>
                      <span
                        className={`text-[11px] font-semibold shrink-0 ${
                          asset.statusKondisi === 'Layak'
                            ? 'text-emerald-700'
                            : asset.statusKondisi === 'Perlu Perbaikan'
                              ? 'text-amber-800'
                              : asset.statusKondisi === 'Tidak Layak'
                                ? 'text-red-700'
                                : 'text-slate-600'
                        }`}
                      >
                        {asset.statusKondisi}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-600 bg-slate-50 rounded-lg px-3 py-2 space-y-0.5">
                      {asset.spesifikasi && <div>Spek: {asset.spesifikasi}</div>}
                      {meta.hasExpiry && (
                        <div>Kadaluarsa: {asset.tanggalKadaluarsa ? formatDateShort(asset.tanggalKadaluarsa) : '-'}</div>
                      )}
                      <div>
                        Cek Terakhir:{' '}
                        {asset.tanggalCekTerakhir
                          ? `${formatDateShort(asset.tanggalCekTerakhir)} (${asset.petugasTerakhir})`
                          : 'Belum pernah dicek'}
                      </div>
                      <div className={due.isDue ? 'text-amber-700 font-semibold' : 'text-emerald-700 font-medium'}>
                        Jadwal ({due.frequency}): {due.statusText}
                      </div>
                      {latestFuel && (
                        <div className="font-mono text-slate-700">
                          HM Terakhir: {latestFuel.hmAkhir} · {latestFuel.konsumsiPerJam} L/jam ({latestFuel.statusEfisiensi})
                        </div>
                      )}
                    </div>

                    {!readOnly && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => openCheckModal(asset)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-[#0F1E3D] whitespace-nowrap"
                        >
                          <ClipboardCheck className="w-4 h-4" />
                          Isi Cek Kondisi
                        </button>
                        {openFindingByAssetId.has(asset.id) && (
                          <button
                            type="button"
                            onClick={() => openResolveModal(openFindingByAssetId.get(asset.id)!)}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white whitespace-nowrap"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            Selesaikan
                          </button>
                        )}
                        {supportsFuel && (
                          <button
                            type="button"
                            onClick={() => openFuelModal(asset)}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap"
                          >
                            <Fuel className="w-3.5 h-3.5" />
                            Solar &amp; HM
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setPrintLabels([createAssetLabel(asset)]);
                            setPrintTitle(`Label ${asset.kodeUnit}`);
                            setPrintOpen(true);
                          }}
                          className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-emerald-50 hover:text-emerald-800"
                          title="Cetak Label Barcode/QR Unit"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditUnit(asset)}
                          className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-amber-50 hover:text-amber-700"
                          title="Edit Unit"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteUnit(asset)}
                          disabled={saving}
                          className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-red-50 hover:text-red-700"
                          title="Hapus Unit"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-emerald-50/70 text-emerald-950 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Kode Unit</th>
                    <th className="py-3 px-4 font-semibold">Nama Unit / Area</th>
                    <th className="py-3 px-4 font-semibold">Lokasi</th>
                    <th className="py-3 px-4 font-semibold">Spesifikasi</th>
                    {meta.hasExpiry && <th className="py-3 px-4 font-semibold">Kadaluarsa</th>}
                    <th className="py-3 px-4 font-semibold">Status Kondisi</th>
                    <th className="py-3 px-4 font-semibold">Cek Terakhir &amp; Petugas</th>
                    {!readOnly && <th className="py-3 px-4 font-semibold text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAssets.length === 0 ? (
                    <tr>
                      <td colSpan={(meta.hasExpiry ? 7 : 6) + (readOnly ? 0 : 1)} className="py-10 text-center text-slate-500">
                        Tidak ada {meta.unitLabel.toLowerCase()} pada filter saat ini.
                      </td>
                    </tr>
                  ) : (
                    filteredAssets.map((asset) => {
                      const due = getInspectionDueStatus(kategori, asset.tanggalCekTerakhir, todayStr);
                      const latestFuel = supportsFuel
                        ? fuelLogs
                            .filter((f) => f.assetId === asset.id || f.kodeUnit === asset.kodeUnit)
                            .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.hmAkhir - a.hmAkhir)[0]
                        : undefined;

                      return (
                        <tr key={asset.id} className="hover:bg-emerald-50/30">
                          <td className="py-2.5 px-4 font-mono font-bold text-emerald-900">{asset.kodeUnit}</td>
                          <td className="py-2.5 px-4 font-medium text-slate-900">
                            <div>{asset.namaUnit}</div>
                            {latestFuel && (
                              <div className="text-[11px] font-mono text-slate-500">
                                HM {latestFuel.hmAkhir} · {latestFuel.konsumsiPerJam} L/jam ({latestFuel.statusEfisiensi})
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-slate-700">{asset.lokasi}</td>
                          <td className="py-2.5 px-4 text-slate-600">{asset.spesifikasi || '-'}</td>
                          {meta.hasExpiry && (
                            <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">
                              {asset.tanggalKadaluarsa ? formatDateShort(asset.tanggalKadaluarsa) : '-'}
                            </td>
                          )}
                          <td className="py-2.5 px-4 font-semibold">
                            <div
                              className={
                                asset.statusKondisi === 'Layak'
                                  ? 'text-emerald-700'
                                  : asset.statusKondisi === 'Perlu Perbaikan'
                                    ? 'text-amber-700'
                                    : asset.statusKondisi === 'Tidak Layak'
                                      ? 'text-red-700'
                                      : 'text-slate-500'
                              }
                            >
                              {asset.statusKondisi}
                            </div>
                            <div
                              className={`text-[11px] font-normal ${
                                due.isDue ? 'text-amber-700 font-medium' : 'text-emerald-700'
                              }`}
                            >
                              {due.statusText}
                            </div>
                          </td>
                          <td className="py-2.5 px-4">
                            {asset.tanggalCekTerakhir ? (
                              <div>
                                <div className="font-mono tabular-nums text-slate-800">
                                  {formatDateShort(asset.tanggalCekTerakhir)}
                                </div>
                                <div className="text-[11px] text-slate-500">{asset.petugasTerakhir}</div>
                              </div>
                            ) : (
                              <span className="text-slate-400">Belum pernah dicek</span>
                            )}
                          </td>
                          {!readOnly && (
                            <td className="py-2.5 px-4 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                {openFindingByAssetId.has(asset.id) && (
                                  <button
                                    type="button"
                                    onClick={() => openResolveModal(openFindingByAssetId.get(asset.id)!)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white whitespace-nowrap"
                                    title="Selesaikan temuan terbuka dengan foto bukti penyelesaian"
                                  >
                                    <Wrench className="w-3.5 h-3.5" />
                                    Selesaikan
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openCheckModal(asset)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-[#0F1E3D] whitespace-nowrap"
                                >
                                  <ClipboardCheck className="w-3.5 h-3.5" />
                                  Cek
                                </button>
                                {supportsFuel && (
                                  <button
                                    type="button"
                                    onClick={() => openFuelModal(asset)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap"
                                    title="Catat Pemakaian Solar & HM"
                                  >
                                    <Fuel className="w-3.5 h-3.5" />
                                    Solar &amp; HM
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPrintLabels([createAssetLabel(asset)]);
                                    setPrintTitle(`Label ${asset.kodeUnit}`);
                                    setPrintOpen(true);
                                  }}
                                  className="p-1.5 rounded-md text-slate-600 hover:bg-emerald-50 hover:text-emerald-800"
                                  title="Cetak Label Barcode/QR Unit"
                                >
                                  <Printer className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditUnit(asset)}
                                  className="p-1.5 rounded-md text-slate-600 hover:bg-amber-50 hover:text-amber-700"
                                  title="Edit Unit"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteUnit(asset)}
                                  disabled={saving}
                                  className="p-1.5 rounded-md text-slate-600 hover:bg-red-50 hover:text-red-700"
                                  title="Hapus Unit"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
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
        <>
          <div className="md:hidden space-y-3">
            {filteredLogs.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
                Belum ada riwayat pemeriksaan pada filter saat ini.
              </div>
            ) : (
              filteredLogs.map((log) => (
                <div key={log.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-[11px] text-slate-500">{formatDateShort(log.tanggalCek)}</div>
                      <div className="text-xs font-bold text-[#15284D]">
                        {log.kodeUnit} · <span className="text-slate-900">{log.namaUnit}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`text-[11px] font-semibold block ${
                          log.statusKondisi === 'Layak'
                            ? 'text-emerald-700'
                            : log.statusKondisi === 'Perlu Perbaikan'
                              ? 'text-amber-700'
                              : 'text-red-700'
                        }`}
                      >
                        {log.statusKondisi}
                      </span>
                      {log.statusPenyelesaian && (
                        <span
                          className={`text-[10px] font-bold ${
                            log.statusPenyelesaian === 'Selesai'
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {log.statusPenyelesaian === 'Selesai' ? 'Selesai' : 'Belum Selesai'}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-600">Petugas: {log.petugas}</div>
                  <div className="text-[11px] text-slate-700 bg-slate-50 rounded-lg px-3 py-2">
                    {log.hasilChecklist}
                  </div>
                  {log.catatan && <div className="text-[11px] text-slate-500">Catatan: {log.catatan}</div>}

                  {(() => {
                    const fPhotos = getLogFindingPhotos(log);
                    const rPhotos = getLogResolutionPhotos(log);
                    if (fPhotos.length === 0 && rPhotos.length === 0) return null;
                    return (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        {fPhotos.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setLightboxLog(log)}
                            className="text-left space-y-1 relative"
                          >
                            <div className="text-[10px] font-semibold text-amber-800">
                              {log.statusKondisi === 'Layak' ? 'Foto Cek' : 'Foto Temuan'} ({fPhotos.length})
                            </div>
                            <div className="relative">
                              <InspectionPhotoImg
                                fileName={fPhotos[0].fileName}
                                alt={`Foto temuan ${log.kodeUnit}`}
                                className="w-full h-24 object-cover rounded-lg border border-amber-200"
                              />
                              {fPhotos.length > 1 && (
                                <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[10px] font-bold">
                                  +{fPhotos.length - 1}
                                </span>
                              )}
                            </div>
                          </button>
                        )}
                        {rPhotos.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setLightboxLog(log)}
                            className="text-left space-y-1 relative"
                          >
                            <div className="text-[10px] font-semibold text-emerald-800">
                              Foto Penyelesaian ({rPhotos.length})
                            </div>
                            <div className="relative">
                              <InspectionPhotoImg
                                fileName={rPhotos[0].fileName}
                                alt={`Foto penyelesaian ${log.kodeUnit}`}
                                className="w-full h-24 object-cover rounded-lg border border-emerald-200"
                              />
                              {rPhotos.length > 1 && (
                                <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[10px] font-bold">
                                  +{rPhotos.length - 1}
                                </span>
                              )}
                            </div>
                          </button>
                        )}
                      </div>
                    );
                  })()}

                  {log.statusPenyelesaian === 'Selesai' && (
                    <div className="text-[11px] bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 text-emerald-900">
                      <div className="font-semibold">
                        Selesai {log.tanggalPenyelesaian ? formatDateShort(log.tanggalPenyelesaian) : ''} ·{' '}
                        {log.petugasPenyelesaian || '-'}
                      </div>
                      {log.catatanPenyelesaian && (
                        <div className="text-emerald-800 mt-0.5">{log.catatanPenyelesaian}</div>
                      )}
                    </div>
                  )}

                  {!readOnly && log.statusPenyelesaian === 'Terbuka' && (
                    <button
                      type="button"
                      onClick={() => openResolveModal(log)}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Upload Foto Penyelesaian</span>
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-sky-50/80 text-[#0E1B36] border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Tanggal Cek</th>
                    <th className="py-3 px-4 font-semibold">Unit / Area</th>
                    <th className="py-3 px-4 font-semibold">Petugas</th>
                    <th className="py-3 px-4 font-semibold">Status &amp; Tindak Lanjut</th>
                    <th className="py-3 px-4 font-semibold">Foto Temuan &amp; Penyelesaian</th>
                    <th className="py-3 px-4 font-semibold">Ringkasan &amp; Catatan</th>
                    <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-500">
                        Belum ada riwayat pemeriksaan pada filter saat ini.
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-sky-50/30 align-top">
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {formatDateShort(log.tanggalCek)}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="font-mono font-bold text-[#15284D]">{log.kodeUnit}</div>
                          <div className="text-slate-700">{log.namaUnit}</div>
                        </td>
                        <td className="py-2.5 px-4 text-slate-800 whitespace-nowrap">{log.petugas}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <div
                            className={`font-semibold ${
                              log.statusKondisi === 'Layak'
                                ? 'text-emerald-700'
                                : log.statusKondisi === 'Perlu Perbaikan'
                                  ? 'text-amber-700'
                                  : 'text-red-700'
                            }`}
                          >
                            {log.statusKondisi}
                          </div>
                          {log.statusPenyelesaian && (
                            <div
                              className={`text-[11px] font-semibold mt-0.5 ${
                                log.statusPenyelesaian === 'Selesai'
                                  ? 'text-emerald-700'
                                  : 'text-amber-700'
                              }`}
                            >
                              {log.statusPenyelesaian === 'Selesai'
                                ? `Selesai (${log.tanggalPenyelesaian ? formatDateShort(log.tanggalPenyelesaian) : '-'})`
                                : 'Belum Selesai'}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-4">
                          {(() => {
                            const fPhotos = getLogFindingPhotos(log);
                            const rPhotos = getLogResolutionPhotos(log);
                            if (fPhotos.length === 0 && rPhotos.length === 0) {
                              return <span className="text-[11px] text-slate-400">Tanpa foto</span>;
                            }
                            return (
                              <div className="flex items-center gap-2">
                                {fPhotos.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setLightboxLog(log)}
                                    className="group text-center shrink-0"
                                    title="Klik untuk melihat semua foto temuan"
                                  >
                                    <div className="relative">
                                      <InspectionPhotoImg
                                        fileName={fPhotos[0].fileName}
                                        alt={`Temuan ${log.kodeUnit}`}
                                        className="w-16 h-12 object-cover rounded-md border border-amber-300 group-hover:ring-2 group-hover:ring-amber-400"
                                      />
                                      {fPhotos.length > 1 && (
                                        <span className="absolute bottom-0.5 right-0.5 px-1 py-0 rounded bg-slate-900/75 text-white text-[9px] font-bold">
                                          +{fPhotos.length - 1}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10px] font-semibold text-amber-800 mt-0.5">
                                      {log.statusKondisi === 'Layak' ? 'Cek' : 'Temuan'} ({fPhotos.length})
                                    </div>
                                  </button>
                                )}
                                {rPhotos.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setLightboxLog(log)}
                                    className="group text-center shrink-0"
                                    title="Klik untuk melihat semua foto penyelesaian"
                                  >
                                    <div className="relative">
                                      <InspectionPhotoImg
                                        fileName={rPhotos[0].fileName}
                                        alt={`Penyelesaian ${log.kodeUnit}`}
                                        className="w-16 h-12 object-cover rounded-md border border-emerald-300 group-hover:ring-2 group-hover:ring-emerald-400"
                                      />
                                      {rPhotos.length > 1 && (
                                        <span className="absolute bottom-0.5 right-0.5 px-1 py-0 rounded bg-slate-900/75 text-white text-[9px] font-bold">
                                          +{rPhotos.length - 1}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10px] font-semibold text-emerald-800 mt-0.5">
                                      Selesai ({rPhotos.length})
                                    </div>
                                  </button>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-2.5 px-4 max-w-xs">
                          <div className="text-slate-700">{log.hasilChecklist}</div>
                          {log.catatan && (
                            <div className="text-[11px] text-slate-500 mt-0.5">Temuan: {log.catatan}</div>
                          )}
                          {log.statusPenyelesaian === 'Selesai' && (
                            <div className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-2 py-1 mt-1">
                              <span className="font-semibold">{log.petugasPenyelesaian || '-'}:</span>{' '}
                              {log.catatanPenyelesaian || 'Sudah ditindaklanjuti'}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          {!readOnly && log.statusPenyelesaian === 'Terbuka' ? (
                            <button
                              type="button"
                              onClick={() => openResolveModal(log)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
                            >
                              <Camera className="w-3.5 h-3.5" />
                              Selesaikan
                            </button>
                          ) : getLogFindingPhotos(log).length > 0 || getLogResolutionPhotos(log).length > 0 ? (
                            <button
                              type="button"
                              onClick={() => setLightboxLog(log)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 text-slate-700 hover:bg-sky-50"
                            >
                              Lihat Foto
                            </button>
                          ) : (
                            <span className="text-slate-300">-</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Modal Tambah / Edit Unit */}
      {unitModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 bg-gradient-to-r from-[#0E1B36] to-[#1D3B72] text-white flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                {editingAsset ? `Edit ${meta.unitLabel}` : `Tambah ${meta.unitLabel}`}
              </h3>
              <button
                type="button"
                onClick={() => setUnitModalOpen(false)}
                className="p-1 rounded text-sky-200 hover:bg-white/15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveUnit(e)} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kode Unit / Area</label>
                <input
                  type="text"
                  value={kodeUnit}
                  onChange={(e) => setKodeUnit(e.target.value)}
                  maxLength={30}
                  placeholder="Contoh: APAR-47 / FL-04 / BGN-I"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Unit / Area</label>
                <input
                  type="text"
                  value={namaUnit}
                  onChange={(e) => setNamaUnit(e.target.value)}
                  maxLength={100}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Lokasi Penempatan</label>
                <input
                  type="text"
                  value={lokasi}
                  onChange={(e) => setLokasi(e.target.value)}
                  maxLength={80}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Spesifikasi / Keterangan</label>
                <input
                  type="text"
                  value={spesifikasi}
                  onChange={(e) => setSpesifikasi(e.target.value)}
                  maxLength={120}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              {meta.hasExpiry && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Kadaluarsa</label>
                  <input
                    type="date"
                    value={tanggalKadaluarsa}
                    onChange={(e) => setTanggalKadaluarsa(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              )}
              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setUnitModalOpen(false)}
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

      {/* Modal Input Cek Inspeksi */}
      {checkingAsset && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden shadow-xl max-h-[90vh] flex flex-col">
            <div className="px-5 py-3.5 bg-gradient-to-r from-[#0E1B36] to-[#1D3B72] text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-semibold">Form Pemeriksaan: {checkingAsset.kodeUnit}</h3>
                <p className="text-[11px] text-sky-200">
                  {checkingAsset.namaUnit} · {checkingAsset.lokasi}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckingAsset(null)}
                className="p-1 rounded text-sky-200 hover:bg-white/15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveCheck(e)} className="p-5 space-y-4 overflow-y-auto">
              {checkError && (
                <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {checkError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Pemeriksaan</label>
                  <input
                    type="date"
                    value={tanggalCek}
                    onChange={(e) => setTanggalCek(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Petugas Pemeriksa</label>
                  <input
                    type="text"
                    value={petugas}
                    onChange={(e) => setPetugas(e.target.value)}
                    maxLength={80}
                    placeholder="Nama petugas HSE / GA"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    required
                  />
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-700 mb-2">Item Pemeriksaan</div>
                <div className="space-y-2 bg-slate-50 border border-slate-200 rounded-lg p-3">
                  {meta.checklistItems.map((item) => (
                    <label key={item} className="flex items-center gap-2.5 text-xs text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(checkedItems[item])}
                        onChange={(e) =>
                          setCheckedItems((prev) => ({
                            ...prev,
                            [item]: e.target.checked,
                          }))
                        }
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span>{item}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kesimpulan Status</label>
                <select
                  value={statusKondisi}
                  onChange={(e) => setStatusKondisi(e.target.value as InspectionResultStatus)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Layak">Layak / Normal / Bersih</option>
                  <option value="Perlu Perbaikan">Perlu Perbaikan / Pembersihan</option>
                  <option value="Tidak Layak">Tidak Layak / Rusak</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan Temuan</label>
                <textarea
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  maxLength={400}
                  rows={2}
                  placeholder="Tuliskan temuan atau tindak lanjut jika ada..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>

              <InspectionPhotoPicker
                kind={statusKondisi === 'Layak' ? 'BUKTI_CEK' : 'TEMUAN'}
                kodeUnit={checkingAsset.kodeUnit}
                namaUnit={checkingAsset.namaUnit}
                lokasi={checkingAsset.lokasi}
                petugas={petugas}
                label={
                  statusKondisi === 'Layak'
                    ? 'Foto Bukti Pemeriksaan (Maks. 5, Opsional)'
                    : 'Foto Temuan (Maks. 5, Disarankan)'
                }
                hint="Bisa upload/ambil beberapa foto sekaligus. Otomatis dibubuhi lokasi, nama petugas, tanggal, dan jam."
                accent={statusKondisi === 'Layak' ? 'blue' : 'amber'}
                values={findingPhotos}
                onChange={setFindingPhotos}
              />

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCheckingAsset(null)}
                  className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {saving ? 'Menyimpan...' : 'Simpan Hasil Cek'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Penyelesaian Temuan dengan Foto Ber-Watermark */}
      {resolvingLog && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden shadow-xl max-h-[90vh] flex flex-col">
            <div className="px-5 py-3.5 bg-gradient-to-r from-[#0E1B36] to-[#1D3B72] text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-semibold">
                  Penyelesaian Temuan: {resolvingLog.kodeUnit}
                </h3>
                <p className="text-[11px] text-sky-200">
                  {resolvingLog.namaUnit} · Dicek {formatDateShort(resolvingLog.tanggalCek)} ({resolvingLog.petugas})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResolvingLog(null)}
                className="p-1 rounded text-sky-200 hover:bg-white/15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveResolve(e)} className="p-5 space-y-4 overflow-y-auto">
              {resolveError && (
                <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {resolveError}
                </div>
              )}

              {/* Ringkasan Temuan Awal */}
              <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3 flex items-start gap-3">
                {resolvingLog.fotoTemuanFile && (
                  <button
                    type="button"
                    onClick={() => setLightboxLog(resolvingLog)}
                    className="shrink-0"
                    title="Lihat foto temuan"
                  >
                    <InspectionPhotoImg
                      fileName={resolvingLog.fotoTemuanFile}
                      alt={`Foto temuan ${resolvingLog.kodeUnit}`}
                      className="w-20 h-16 object-cover rounded-lg border border-amber-300"
                    />
                  </button>
                )}
                <div className="text-xs space-y-0.5 min-w-0">
                  <div className="font-bold text-amber-900">Status Awal: {resolvingLog.statusKondisi}</div>
                  <div className="text-slate-700 break-words">
                    {resolvingLog.catatan || resolvingLog.hasilChecklist}
                  </div>
                  {resolvingLog.fotoTemuanWaktu && (
                    <div className="text-[10px] font-mono text-amber-800">
                      Cap foto: {resolvingLog.fotoTemuanWaktu}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Penyelesaian</label>
                  <input
                    type="date"
                    value={resolveTanggal}
                    onChange={(e) => setResolveTanggal(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Petugas Penyelesaian</label>
                  <input
                    type="text"
                    value={resolvePetugas}
                    onChange={(e) => setResolvePetugas(e.target.value)}
                    maxLength={80}
                    placeholder="Nama petugas yang menyelesaikan"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan Penyelesaian</label>
                <textarea
                  value={resolveCatatan}
                  onChange={(e) => setResolveCatatan(e.target.value)}
                  maxLength={400}
                  rows={2}
                  placeholder="Jelaskan tindakan perbaikan / pembersihan yang telah dilakukan..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>

              <InspectionPhotoPicker
                kind="PENYELESAIAN"
                kodeUnit={resolvingLog.kodeUnit}
                namaUnit={resolvingLog.namaUnit}
                lokasi={categoryAssets.find((a) => a.id === resolvingLog.assetId)?.lokasi || ''}
                petugas={resolvePetugas}
                label="Foto Penyelesaian (Maks. 5, Otomatis Watermark)"
                hint="Bisa upload/ambil beberapa foto sekaligus. Otomatis dibubuhi lokasi, nama petugas penyelesaian, tanggal, dan jam."
                accent="emerald"
                values={resolvePhotos}
                onChange={setResolvePhotos}
              />

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={resolveMarkLayak}
                  onChange={(e) => setResolveMarkLayak(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>Perbarui status {meta.unitLabel.toLowerCase()} menjadi <strong>Layak / Bersih</strong></span>
              </label>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResolvingLog(null)}
                  className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {saving ? 'Menyimpan...' : 'Simpan Penyelesaian'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal Catat Pemakaian Solar & HM (Forklift & Genset) */}
      {fuelAsset && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 bg-gradient-to-r from-[#0E1B36] to-[#1D3B72] text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold">
                  Catat Solar &amp; HM: {fuelAsset.kodeUnit}
                </h3>
                <p className="text-[11px] text-sky-200">{fuelAsset.namaUnit}</p>
              </div>
              <button
                type="button"
                onClick={() => setFuelAsset(null)}
                className="p-1 rounded text-sky-200 hover:bg-white/15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveFuel(e)} className="p-5 space-y-3.5">
              {fuelError && (
                <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {fuelError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal</label>
                  <input
                    type="date"
                    value={fuelTanggal}
                    onChange={(e) => setFuelTanggal(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Operator</label>
                  <input
                    type="text"
                    value={fuelOperator}
                    onChange={(e) => setFuelOperator(e.target.value)}
                    placeholder="Nama operator"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">HM Awal</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={fuelHmAwal}
                    onChange={(e) => setFuelHmAwal(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">HM Akhir</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={fuelHmAkhir}
                    onChange={(e) => setFuelHmAkhir(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Solar (Liter)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={fuelSolarLiter}
                    onChange={(e) => setFuelSolarLiter(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                    required
                  />
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                <div>
                  <div className="text-[11px] font-sans text-slate-500">Jam Jalan</div>
                  <div className="font-bold text-slate-900">{liveFuelPreview.jamJalan} jam</div>
                </div>
                <div>
                  <div className="text-[11px] font-sans text-slate-500">L / Jam</div>
                  <div className="font-bold text-slate-900">{liveFuelPreview.konsumsiPerJam} L/jam</div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] font-sans text-slate-500">Status</div>
                  <div
                    className={
                      liveFuelPreview.statusEfisiensi === 'Boros'
                        ? 'font-bold text-red-700'
                        : liveFuelPreview.statusEfisiensi === 'Irit'
                          ? 'font-bold text-emerald-700'
                          : 'font-semibold text-slate-800'
                    }
                  >
                    {liveFuelPreview.statusEfisiensi}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Keterangan</label>
                <input
                  type="text"
                  value={fuelKeterangan}
                  onChange={(e) => setFuelKeterangan(e.target.value)}
                  placeholder="Catatan operasional..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFuelAsset(null)}
                  className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Solar & HM'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <BarcodeScannerModal
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        dataset={{
          locations: [],
          stockBatches: [],
          skus: [],
          inspectionAssets: categoryAssets,
        }}
        mode="pick"
        title={`Scan ${meta.unitLabel}`}
        hint={`Arahkan ke QR/Barcode unit ${meta.unitLabel.toLowerCase()} untuk langsung membuka form cek.`}
        onDetected={(raw, res) => {
          if (res.kind === 'asset') {
            setScanNotice('');
            setSearch(res.asset.kodeUnit);
            openCheckModal(res.asset);
          } else {
            setScanNotice(`Kode "${raw}" tidak cocok dengan daftar ${meta.unitLabel.toLowerCase()} di menu ini.`);
          }
        }}
      />

      <LabelPrintModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        labels={printLabels}
        title={printTitle}
      />

      <InspectionPhotoLightbox
        log={lightboxLog}
        onClose={() => setLightboxLog(null)}
      />
    </div>
  );
};
