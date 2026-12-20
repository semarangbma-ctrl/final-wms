import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  buildSystemStockPerSku,
  ColumnMapping,
  CompareMatchMode,
  CompareStatus,
  compareStockWithExcel,
  detectColumnMapping,
  ParsedWorkbookData,
  parseStockExcelFile,
} from '../lib/stockCompareUtils';
import { MasterLocation, MasterSku, StockBatch, StockJenis } from '../types/wms';

interface ExcelStockCompareViewProps {
  batches: StockBatch[];
  skus: MasterSku[];
  locations: MasterLocation[];
}

type StatusFilter = 'Semua' | 'Selisih' | CompareStatus;

function getColumnLabel(idx: number, headers: string[]): string {
  const letter = String.fromCharCode(65 + (idx % 26));
  const prefix = idx >= 26 ? String.fromCharCode(64 + Math.floor(idx / 26)) : '';
  const name = (headers[idx] || '').trim();
  return name ? `${prefix}${letter} — ${name}` : `${prefix}${letter} (Kosong)`;
}

function fmt(val: number): string {
  return (Math.round(val * 100) / 100).toLocaleString('id-ID', {
    maximumFractionDigits: 2,
  });
}

function fmtSigned(val: number): string {
  const rounded = Math.round(val * 100) / 100;
  if (rounded > 0) return `+${fmt(rounded)}`;
  return fmt(rounded);
}

export const ExcelStockCompareView: React.FC<ExcelStockCompareViewProps> = ({
  batches,
  skus,
  locations,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [workbook, setWorkbook] = useState<ParsedWorkbookData | null>(null);
  const [sheetIdx, setSheetIdx] = useState(0);
  const [mapping, setMapping] = useState<ColumnMapping>({
    headerRowIndex: 0,
    kodeSkuCol: -1,
    namaBarangCol: -1,
    jumlahKgCol: -1,
    jumlahZakCol: -1,
  });
  const [matchMode, setMatchMode] = useState<CompareMatchMode>('sku');
  const [areaFilter, setAreaFilter] = useState('Semua');
  const [jenisFilter, setJenisFilter] = useState<'Semua' | StockJenis>('Semua');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('Semua');
  const [search, setSearch] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [loadingFile, setLoadingFile] = useState(false);
  const [fileError, setFileError] = useState('');

  const areaOptions = useMemo(() => {
    const set = new Set<string>();
    for (const l of locations) {
      if (l.area) set.add(l.area);
    }
    for (const b of batches) {
      if (b.lokasiArea) set.add(b.lokasiArea);
    }
    return ['Semua', ...Array.from(set).sort()];
  }, [locations, batches]);

  const activeSheet = workbook?.sheets[sheetIdx] ?? null;
  const headerOptions = useMemo(() => {
    if (!activeSheet) return [];
    return activeSheet.rows[mapping.headerRowIndex] || [];
  }, [activeSheet, mapping.headerRowIndex]);

  const hasQuantityCol = mapping.jumlahZakCol >= 0 || mapping.jumlahKgCol >= 0;
  const hasKeyCol = mapping.kodeSkuCol >= 0 || mapping.namaBarangCol >= 0;
  const mappingReady = Boolean(activeSheet) && hasKeyCol && hasQuantityCol;

  const systemStockPerSku = useMemo(
    () => buildSystemStockPerSku({ batches, skus, areaFilter, jenisFilter }),
    [batches, skus, areaFilter, jenisFilter],
  );
  const systemTotalZak = useMemo(
    () => Math.round(systemStockPerSku.reduce((s, r) => s + r.sistemZak, 0) * 100) / 100,
    [systemStockPerSku],
  );
  const systemTotalKg = useMemo(
    () => Math.round(systemStockPerSku.reduce((s, r) => s + r.sistemKg, 0) * 100) / 100,
    [systemStockPerSku],
  );

  const comparison = useMemo(() => {
    if (!activeSheet || !mappingReady) return null;
    return compareStockWithExcel({
      sheetRows: activeSheet.rows,
      mapping,
      matchMode,
      batches,
      skus,
      areaFilter,
      jenisFilter,
    });
  }, [activeSheet, mappingReady, mapping, matchMode, batches, skus, areaFilter, jenisFilter]);

  const filteredRows = useMemo(() => {
    if (!comparison) return [];
    const q = search.toLowerCase().trim();
    return comparison.rows.filter((r) => {
      if (statusFilter === 'Selisih' && r.status === 'Sesuai') return false;
      if (statusFilter !== 'Semua' && statusFilter !== 'Selisih' && r.status !== statusFilter) {
        return false;
      }
      if (
        q &&
        !r.kodeSku.toLowerCase().includes(q) &&
        !r.namaBarang.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [comparison, statusFilter, search]);

  const handleLoadFile = async (file: File) => {
    setLoadingFile(true);
    setFileError('');
    try {
      const parsed = await parseStockExcelFile(file);
      const first = parsed.sheets[0];
      setWorkbook(parsed);
      setSheetIdx(0);
      setMapping(detectColumnMapping(first.rows, first.suggestedHeaderRowIndex));
      setStatusFilter('Semua');
      setSearch('');
    } catch (err) {
      setFileError(
        err instanceof Error ? err.message : 'Gagal membaca file Excel. Pastikan format file valid.',
      );
    } finally {
      setLoadingFile(false);
    }
  };

  const handleSheetChange = (nextIdx: number) => {
    if (!workbook) return;
    const sheet = workbook.sheets[nextIdx];
    if (!sheet) return;
    setSheetIdx(nextIdx);
    setMapping(detectColumnMapping(sheet.rows, sheet.suggestedHeaderRowIndex));
  };

  const handleHeaderRowChange = (nextRowIdx: number) => {
    if (!activeSheet) return;
    setMapping(detectColumnMapping(activeSheet.rows, nextRowIdx));
  };

  const handleResetFile = () => {
    setWorkbook(null);
    setFileError('');
    setStatusFilter('Semua');
    setSearch('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };



  const statusColorClass = (status: CompareStatus) => {
    switch (status) {
      case 'Sesuai':
        return 'text-emerald-700';
      case 'Kurang':
        return 'text-red-700';
      case 'Lebih':
        return 'text-amber-700';
      case 'Hanya di Excel':
        return 'text-sky-700';
      default:
        return 'text-slate-600';
    }
  };

  return (
    <div className="space-y-4">
      {/* Upload Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Bandingkan Stok Gudang per SKU dengan File Excel
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Data acuan sistem adalah <span className="font-semibold text-slate-700">total jumlah stok aktif di gudang per Kode SKU</span>{' '}
              (seluruh batch tersedia dijumlahkan otomatis). Mendukung kolom{' '}
              <span className="font-semibold text-slate-700">Kode SKU</span>,{' '}
              <span className="font-semibold text-slate-700">Nama Barang</span>,{' '}
              <span className="font-semibold text-slate-700">Jumlah Kg</span>, dan{' '}
              <span className="font-semibold text-slate-700">Jumlah Zak</span>.
            </p>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 whitespace-nowrap shrink-0">
            Template Excel tersedia di <span className="font-semibold text-blue-700">Laporan &amp; Rekap</span>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.csv,.txt"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleLoadFile(file);
          }}
        />

        {!workbook ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void handleLoadFile(file);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`cursor-pointer rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
              dragActive
                ? 'border-blue-600 bg-blue-50'
                : 'border-slate-300 bg-slate-50/70 hover:border-blue-500 hover:bg-blue-50/40'
            }`}
          >
            <FileSpreadsheet className="w-8 h-8 text-blue-600 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-900">
              {loadingFile ? 'Membaca file Excel...' : 'Klik atau tarik file Excel (.xlsx / .csv) ke sini'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Otomatis mencocokkan total stok gudang per Kode SKU dengan baris data pada file Excel.
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-blue-200 bg-blue-50/60 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <FileSpreadsheet className="w-5 h-5 text-blue-600 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 truncate">{workbook.fileName}</p>
                <p className="text-[11px] text-slate-600 font-mono tabular-nums">
                  {activeSheet ? `${Math.max(0, activeSheet.rows.length - mapping.headerRowIndex - 1)} baris data` : '0 baris'}
                  {comparison?.skippedSummaryRows
                    ? ` · ${comparison.skippedSummaryRows} baris TOTAL dilewati`
                    : ''}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Ganti File
              </button>
              <button
                type="button"
                onClick={handleResetFile}
                className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-500 hover:text-red-700 hover:bg-red-50"
                title="Hapus file"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {fileError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 font-medium flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{fileError}</span>
          </div>
        )}

        {/* Mapping & Filter Controls */}
        {activeSheet && (
          <div className="border-t border-slate-200 pt-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              {workbook && workbook.sheets.length > 1 && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Sheet Excel</label>
                  <select
                    value={sheetIdx}
                    onChange={(e) => handleSheetChange(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {workbook.sheets.map((s, idx) => (
                      <option key={s.sheetName} value={idx}>
                        {s.sheetName}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Baris Judul Kolom</label>
                <select
                  value={mapping.headerRowIndex}
                  onChange={(e) => handleHeaderRowChange(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  {activeSheet.rows.slice(0, 15).map((r, idx) => (
                    <option key={idx} value={idx}>
                      Baris {idx + 1}: {(r.filter(Boolean).slice(0, 3).join(', ') || 'Kosong').slice(0, 28)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Kolom Kode SKU</label>
                <select
                  value={mapping.kodeSkuCol}
                  onChange={(e) => setMapping((prev) => ({ ...prev, kodeSkuCol: Number(e.target.value) }))}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value={-1}>— Tidak dipakai —</option>
                  {headerOptions.map((_, idx) => (
                    <option key={idx} value={idx}>
                      {getColumnLabel(idx, headerOptions)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Kolom Nama Barang</label>
                <select
                  value={mapping.namaBarangCol}
                  onChange={(e) => setMapping((prev) => ({ ...prev, namaBarangCol: Number(e.target.value) }))}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value={-1}>— Tidak dipakai —</option>
                  {headerOptions.map((_, idx) => (
                    <option key={idx} value={idx}>
                      {getColumnLabel(idx, headerOptions)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Kolom Jumlah Kg</label>
                <select
                  value={mapping.jumlahKgCol}
                  onChange={(e) => setMapping((prev) => ({ ...prev, jumlahKgCol: Number(e.target.value) }))}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value={-1}>— Tidak dipakai —</option>
                  {headerOptions.map((_, idx) => (
                    <option key={idx} value={idx}>
                      {getColumnLabel(idx, headerOptions)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Kolom Jumlah Zak</label>
                <select
                  value={mapping.jumlahZakCol}
                  onChange={(e) => setMapping((prev) => ({ ...prev, jumlahZakCol: Number(e.target.value) }))}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value={-1}>— Tidak dipakai —</option>
                  {headerOptions.map((_, idx) => (
                    <option key={idx} value={idx}>
                      {getColumnLabel(idx, headerOptions)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-600 font-medium">Cocokkan per:</span>
                <select
                  value={matchMode}
                  onChange={(e) => setMatchMode(e.target.value as CompareMatchMode)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="sku">Kode SKU (Stok per SKU)</option>
                  <option value="sku_or_nama">Kode SKU (fallback Nama)</option>
                  <option value="nama">Nama Barang saja</option>
                </select>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-600 font-medium">Pembanding Sistem:</span>
                <select
                  value={areaFilter}
                  onChange={(e) => setAreaFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  {areaOptions.map((a) => (
                    <option key={a} value={a}>
                      {a === 'Semua' ? 'Semua Area' : a}
                    </option>
                  ))}
                </select>
                <select
                  value={jenisFilter}
                  onChange={(e) => setJenisFilter(e.target.value as 'Semua' | StockJenis)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Semua">Semua Jenis</option>
                  <option value="Bukit">Bukit</option>
                  <option value="Alokasi">Alokasi</option>
                  <option value="Tokoplas">Tokoplas</option>
                </select>
              </div>
            </div>

            {!mappingReady && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                Pilih minimal satu kolom identitas (<strong>Kode SKU</strong> atau <strong>Nama Barang</strong>) dan minimal satu kolom jumlah (<strong>Jumlah Zak</strong> atau <strong>Jumlah Kg</strong>).
              </div>
            )}
          </div>
        )}
      </div>

      {/* Baseline Warehouse Stock Preview before Excel upload */}
      {!workbook && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 bg-gradient-to-r from-[#0E1B36] to-[#1D3B72] text-white flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs sm:text-sm font-bold">Acuan Stok Gudang Saat Ini (per SKU)</h3>
              <p className="text-[11px] text-sky-200 mt-0.5">
                Jumlah seluruh stok tersedia di gudang yang akan dibandingkan dengan file Excel Anda.
              </p>
            </div>
            <div className="text-right font-mono tabular-nums text-xs">
              <div className="font-bold text-white">{fmt(systemTotalZak)} zak</div>
              <div className="text-[11px] text-sky-200">
                {fmt(systemTotalKg)} kg · {systemStockPerSku.length} SKU
              </div>
            </div>
          </div>
          <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-700 border-b border-slate-200 sticky top-0">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Kode SKU</th>
                  <th className="py-2.5 px-4 font-semibold">Nama Barang</th>
                  <th className="py-2.5 px-4 font-semibold">Area Penyimpanan</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Stok (Zak)</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Stok (Kg)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {systemStockPerSku.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      Belum ada stok tersedia di gudang untuk filter ini.
                    </td>
                  </tr>
                ) : (
                  systemStockPerSku.map((item) => (
                    <tr key={item.key} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-4 font-mono font-semibold text-blue-800 whitespace-nowrap">
                        {item.kodeSku}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900">{item.namaBarang}</div>
                        <div className="text-[11px] text-slate-500">
                          {item.batchCount} batch aktif{item.grade ? ` · ${item.grade}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">
                        {item.areas.length > 0 ? item.areas.join(', ') : '-'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {fmt(item.sistemZak)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {fmt(item.sistemKg)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Results */}
      {comparison && (
        <>
          {/* KPI Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] font-semibold text-slate-500">Item Sesuai</div>
              <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                {comparison.summary.sesuaiCount} / {comparison.summary.totalItems}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {comparison.summary.selisihCount} item perlu dicek
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] font-semibold text-slate-500">Selisih Jumlah</div>
              <div className="text-xl font-bold font-mono tabular-nums text-red-700 mt-1">
                {comparison.summary.kurangCount + comparison.summary.lebihCount} SKU
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Kurang {comparison.summary.kurangCount} · Lebih {comparison.summary.lebihCount}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] font-semibold text-slate-500">Tidak Ada Pasangan</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-800 mt-1">
                {comparison.summary.hanyaExcelCount + comparison.summary.hanyaSistemCount} SKU
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Hanya Excel {comparison.summary.hanyaExcelCount} · Hanya Sistem {comparison.summary.hanyaSistemCount}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] font-semibold text-slate-500">Total Selisih (Excel − Sistem)</div>
              <div
                className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                  Math.abs(comparison.summary.netSelisihZak) < 0.01 &&
                  Math.abs(comparison.summary.netSelisihKg) < 0.01
                    ? 'text-emerald-700'
                    : comparison.summary.netSelisihZak < 0 || comparison.summary.netSelisihKg < 0
                      ? 'text-red-700'
                      : 'text-amber-700'
                }`}
              >
                {mapping.jumlahZakCol >= 0
                  ? `${fmtSigned(comparison.summary.netSelisihZak)} zak`
                  : `${fmtSigned(comparison.summary.netSelisihKg)} kg`}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                {mapping.jumlahKgCol >= 0
                  ? `${fmtSigned(comparison.summary.netSelisihKg)} kg`
                  : `Sistem ${fmt(comparison.summary.totalSistemZak)} zak`}
              </div>
            </div>
          </div>

          {/* Filter & Export Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-60">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari Kode SKU atau nama barang..."
                  className="pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg w-full"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg">
                {(
                  [
                    { id: 'Semua', label: `Semua (${comparison.summary.totalItems})` },
                    { id: 'Selisih', label: `Selisih (${comparison.summary.selisihCount})` },
                    { id: 'Sesuai', label: `Sesuai (${comparison.summary.sesuaiCount})` },
                    { id: 'Kurang', label: `Kurang (${comparison.summary.kurangCount})` },
                    { id: 'Lebih', label: `Lebih (${comparison.summary.lebihCount})` },
                    { id: 'Hanya di Excel', label: `Hanya Excel (${comparison.summary.hanyaExcelCount})` },
                    { id: 'Hanya di Sistem', label: `Hanya Sistem (${comparison.summary.hanyaSistemCount})` },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStatusFilter(opt.id)}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md whitespace-nowrap transition-colors ${
                      statusFilter === opt.id
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-2.5">
            {filteredRows.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-xs text-slate-500">
                Tidak ada data yang cocok dengan filter ini.
              </div>
            ) : (
              filteredRows.map((row) => (
                <div
                  key={row.key}
                  className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-xs font-bold text-blue-800">{row.kodeSku}</div>
                      <div className="text-xs font-medium text-slate-900">{row.namaBarang}</div>
                    </div>
                    <span className={`text-[11px] font-bold shrink-0 ${statusColorClass(row.status)}`}>
                      {row.status}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[11px] font-mono tabular-nums bg-slate-50 rounded-lg p-2">
                    <div>
                      <div className="text-slate-500 font-sans text-[10px]">Sistem</div>
                      <div className="font-semibold text-slate-900">{fmt(row.sistemZak)} zak</div>
                      <div className="text-slate-500">{fmt(row.sistemKg)} kg</div>
                    </div>
                    <div>
                      <div className="text-slate-500 font-sans text-[10px]">Excel</div>
                      <div className="font-semibold text-slate-900">{fmt(row.excelZak)} zak</div>
                      <div className="text-slate-500">{fmt(row.excelKg)} kg</div>
                    </div>
                    <div className="text-right">
                      <div className="text-slate-500 font-sans text-[10px]">Selisih</div>
                      <div className={`font-bold ${statusColorClass(row.status)}`}>
                        {fmtSigned(row.selisihZak)} zak
                      </div>
                      <div className="text-slate-500">{fmtSigned(row.selisihKg)} kg</div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#15284D] text-slate-100 border-b border-slate-200 sticky top-0 z-10">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Kode SKU</th>
                    <th className="py-3 px-4 font-semibold">Nama Barang</th>
                    <th className="py-3 px-3 font-semibold text-right">Sistem (Zak)</th>
                    <th className="py-3 px-3 font-semibold text-right">Excel (Zak)</th>
                    <th className="py-3 px-3 font-semibold text-right">Selisih Zak</th>
                    <th className="py-3 px-3 font-semibold text-right">Sistem (Kg)</th>
                    <th className="py-3 px-3 font-semibold text-right">Excel (Kg)</th>
                    <th className="py-3 px-3 font-semibold text-right">Selisih Kg</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-slate-500">
                        Tidak ada data yang cocok dengan filter ini.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => (
                      <tr key={row.key} className="hover:bg-slate-50/80">
                        <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {row.kodeSku}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-slate-900">{row.namaBarang}</div>
                          <div className="text-[11px] text-slate-500">
                            {row.sistemBatchCount} batch gudang
                            {row.sistemAreas.length > 0 ? ` (${row.sistemAreas.join(', ')})` : ''} · {row.excelRowCount} baris Excel
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-800 whitespace-nowrap">
                          {fmt(row.sistemZak)}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-right font-semibold text-slate-900 whitespace-nowrap">
                          {mapping.jumlahZakCol >= 0 ? fmt(row.excelZak) : '-'}
                        </td>
                        <td
                          className={`py-2.5 px-3 font-mono tabular-nums text-right font-bold whitespace-nowrap ${
                            mapping.jumlahZakCol >= 0 ? statusColorClass(row.status) : 'text-slate-400'
                          }`}
                        >
                          {mapping.jumlahZakCol >= 0 ? fmtSigned(row.selisihZak) : '-'}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-700 whitespace-nowrap">
                          {fmt(row.sistemKg)}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-right font-semibold text-slate-900 whitespace-nowrap">
                          {mapping.jumlahKgCol >= 0 ? fmt(row.excelKg) : '-'}
                        </td>
                        <td
                          className={`py-2.5 px-3 font-mono tabular-nums text-right font-bold whitespace-nowrap ${
                            mapping.jumlahKgCol >= 0 ? statusColorClass(row.status) : 'text-slate-400'
                          }`}
                        >
                          {mapping.jumlahKgCol >= 0 ? fmtSigned(row.selisihKg) : '-'}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1 font-semibold ${statusColorClass(row.status)}`}>
                            {row.status === 'Sesuai' && <CheckCircle2 className="w-3.5 h-3.5" />}
                            {row.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot className="bg-slate-50 border-t border-slate-200 font-mono tabular-nums font-bold text-slate-900">
                  <tr>
                    <td colSpan={2} className="py-2.5 px-4 font-sans">
                      Total ({filteredRows.length} SKU ditampilkan)
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {fmt(filteredRows.reduce((s, r) => s + r.sistemZak, 0))}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {mapping.jumlahZakCol >= 0 ? fmt(filteredRows.reduce((s, r) => s + r.excelZak, 0)) : '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {mapping.jumlahZakCol >= 0 ? fmtSigned(filteredRows.reduce((s, r) => s + r.selisihZak, 0)) : '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {fmt(filteredRows.reduce((s, r) => s + r.sistemKg, 0))}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {mapping.jumlahKgCol >= 0 ? fmt(filteredRows.reduce((s, r) => s + r.excelKg, 0)) : '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {mapping.jumlahKgCol >= 0 ? fmtSigned(filteredRows.reduce((s, r) => s + r.selisihKg, 0)) : '-'}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
