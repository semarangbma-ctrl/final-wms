import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  getLogFindingPhotos,
  getLogResolutionPhotos,
} from '../lib/inspectionExcelExport';
import {
  createWatermarkedInspectionPhoto,
  WatermarkedPhotoResult,
  WatermarkPhotoKind,
} from '../lib/photoWatermark';
import { fetchInspectionPhotoBlobUrl } from '../services/wmsService';
import { InspectionLog } from '../types/wms';

export const MAX_INSPECTION_PHOTOS = 5;

interface InspectionPhotoImgProps {
  fileName: string;
  alt: string;
  className?: string;
  onClick?: () => void;
}

export const InspectionPhotoImg: React.FC<InspectionPhotoImgProps> = ({
  fileName,
  alt,
  className = '',
  onClick,
}) => {
  const [src, setSrc] = useState<string>('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);
    fetchInspectionPhotoBlobUrl(fileName)
      .then((url) => {
        if (active) setSrc(url);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [fileName]);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-slate-100 text-slate-400 text-[10px] border border-slate-200 ${className}`}
      >
        Foto gagal dimuat
      </div>
    );
  }

  if (!src) {
    return (
      <div
        className={`flex items-center justify-center bg-slate-100 text-slate-400 border border-slate-200 animate-pulse ${className}`}
      >
        <Loader2 className="w-4 h-4 animate-spin" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      onClick={onClick}
      className={`${className} ${onClick ? 'cursor-zoom-in' : ''}`}
      loading="lazy"
    />
  );
};

export interface SelectedPhotoState {
  id: string;
  originalFile: File;
  capturedAt: Date;
  preview: WatermarkedPhotoResult;
}

interface InspectionPhotoPickerProps {
  kind: WatermarkPhotoKind;
  kodeUnit: string;
  namaUnit: string;
  lokasi: string;
  petugas: string;
  label: string;
  hint?: string;
  accent?: 'amber' | 'emerald' | 'blue';
  maxPhotos?: number;
  values: SelectedPhotoState[];
  onChange: (next: SelectedPhotoState[]) => void;
}

export const InspectionPhotoPicker: React.FC<InspectionPhotoPickerProps> = ({
  kind,
  kodeUnit,
  namaUnit,
  lokasi,
  petugas,
  label,
  hint,
  accent = 'blue',
  maxPhotos = MAX_INSPECTION_PHOTOS,
  values,
  onChange,
}) => {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  const remaining = Math.max(0, maxPhotos - values.length);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError('');

    const incoming = Array.from(fileList);
    if (remaining <= 0) {
      setError(`Maksimal ${maxPhotos} foto per laporan.`);
      return;
    }

    const toProcess = incoming.slice(0, remaining);
    if (incoming.length > remaining) {
      setError(`Hanya ${remaining} foto pertama yang ditambahkan (batas maksimal ${maxPhotos} foto).`);
    }

    setProcessing(true);
    try {
      const added: SelectedPhotoState[] = [];
      for (const file of toProcess) {
        const capturedAt = new Date();
        const result = await createWatermarkedInspectionPhoto({
          file,
          kind,
          kodeUnit,
          namaUnit,
          lokasi,
          petugas,
          capturedAt,
        });
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          originalFile: file,
          capturedAt,
          preview: result,
        });
      }
      onChange([...values, ...added]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses foto.');
    } finally {
      setProcessing(false);
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (galleryInputRef.current) galleryInputRef.current.value = '';
    }
  };

  const handleRefreshAllWatermarks = async () => {
    if (values.length === 0) return;
    setError('');
    setProcessing(true);
    try {
      const refreshed: SelectedPhotoState[] = [];
      for (const item of values) {
        const result = await createWatermarkedInspectionPhoto({
          file: item.originalFile,
          kind,
          kodeUnit,
          namaUnit,
          lokasi,
          petugas,
          capturedAt: item.capturedAt,
        });
        refreshed.push({
          ...item,
          preview: result,
        });
      }
      onChange(refreshed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui cap foto.');
    } finally {
      setProcessing(false);
    }
  };

  const handleRemoveOne = (id: string) => {
    onChange(values.filter((v) => v.id !== id));
  };

  const boxStyle =
    accent === 'amber'
      ? 'border-amber-300 bg-amber-50/40'
      : accent === 'emerald'
        ? 'border-emerald-300 bg-emerald-50/40'
        : 'border-slate-200 bg-slate-50/70';

  const primaryBtnStyle =
    accent === 'amber'
      ? 'bg-amber-500 hover:bg-amber-600 text-white'
      : accent === 'emerald'
        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
        : 'bg-blue-600 hover:bg-blue-700 text-white';

  const totalKb = values.reduce((sum, v) => sum + v.preview.sizeKb, 0);

  return (
    <div className={`border rounded-xl p-3 space-y-2.5 ${boxStyle}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-slate-800">{label}</div>
          <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
            {hint ||
              `Bisa tambah hingga ${maxPhotos} foto. Otomatis tercantum nama unit/lokasi, petugas, tanggal, dan jam.`}
          </p>
        </div>
        <span className="text-[10px] font-mono font-semibold text-slate-600 bg-white border border-slate-200 rounded px-1.5 py-0.5 whitespace-nowrap">
          {values.length}/{maxPhotos}
          {totalKb > 0 ? ` · ${totalKb} KB` : ''}
        </span>
      </div>

      {/* Hidden inputs for direct mobile camera & multi-file gallery */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => void handleFiles(e.target.files)}
        className="hidden"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => void handleFiles(e.target.files)}
        className="hidden"
      />

      {error && (
        <div className="px-2.5 py-1.5 rounded-lg bg-red-50 border border-red-200 text-[11px] text-red-700">
          {error}
        </div>
      )}

      {processing && (
        <div className="h-24 rounded-lg bg-white border border-slate-200 flex flex-col items-center justify-center gap-1.5 text-xs text-slate-600">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          <span>Memproses watermark &amp; kompresi foto...</span>
        </div>
      )}

      {values.length > 0 && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {values.map((item, idx) => (
              <div
                key={item.id}
                className="relative group rounded-lg overflow-hidden border border-slate-200 bg-slate-900"
              >
                <img
                  src={item.preview.dataUrl}
                  alt={`${label} #${idx + 1}`}
                  className="w-full h-28 object-cover"
                />
                <div className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-slate-950/75 text-white text-[10px] font-mono font-bold">
                  #{idx + 1}
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveOne(item.id)}
                  className="absolute top-1 right-1 p-1 rounded-md bg-red-600/90 hover:bg-red-700 text-white shadow-xs"
                  title="Hapus foto ini"
                  aria-label="Hapus foto ini"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
                <div className="absolute bottom-0 inset-x-0 bg-slate-950/75 text-[9px] text-amber-200 font-mono px-1.5 py-0.5 truncate">
                  {item.preview.sizeKb} KB · {item.preview.capturedAtDisplay}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="inline-flex items-center gap-1 text-emerald-700 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{values.length} foto siap disimpan</span>
            </div>
            <button
              type="button"
              onClick={() => void handleRefreshAllWatermarks()}
              disabled={processing}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              title="Perbarui nama petugas / label pada semua cap foto"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Update Semua Cap</span>
            </button>
          </div>
        </div>
      )}

      {remaining > 0 && !processing && (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors ${primaryBtnStyle}`}
          >
            {values.length > 0 ? <Plus className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
            <span>{values.length > 0 ? 'Tambah Kamera' : 'Ambil Kamera'}</span>
          </button>
          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <ImageIcon className="w-4 h-4" />
            <span>{values.length > 0 ? 'Tambah Galeri' : 'Pilih Galeri'}</span>
          </button>
        </div>
      )}
    </div>
  );
};

interface InspectionPhotoLightboxProps {
  log: InspectionLog | null;
  onClose: () => void;
}

export const InspectionPhotoLightbox: React.FC<InspectionPhotoLightboxProps> = ({
  log,
  onClose,
}) => {
  useEffect(() => {
    if (!log) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [log, onClose]);

  if (!log) return null;
  const findingPhotos = getLogFindingPhotos(log);
  const resolutionPhotos = getLogResolutionPhotos(log);
  if (findingPhotos.length === 0 && resolutionPhotos.length === 0) return null;

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl w-full max-w-5xl max-h-[92vh] overflow-hidden shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 bg-gradient-to-r from-[#0E1B36] to-[#1D3B72] text-white flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-sm font-semibold">
              Dokumentasi Foto: {log.kodeUnit} · {log.namaUnit}
            </h3>
            <p className="text-[11px] text-sky-200">
              {findingPhotos.length} foto temuan/cek
              {resolutionPhotos.length > 0 ? ` · ${resolutionPhotos.length} foto penyelesaian` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-sky-200 hover:bg-white/15"
            aria-label="Tutup preview foto"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-5">
          {findingPhotos.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 pb-1.5">
                <span className="text-xs font-bold text-amber-800">
                  {log.statusKondisi === 'Layak'
                    ? `Foto Bukti Cek (${findingPhotos.length})`
                    : `Sebelum — Foto Temuan (${findingPhotos.length})`}
                </span>
                <span className="text-[11px] text-slate-600">
                  Petugas: <strong>{log.fotoTemuanPetugas || log.petugas}</strong>
                </span>
              </div>
              {log.catatan && (
                <div className="text-xs text-slate-700 bg-amber-50/70 rounded-lg px-3 py-2 border border-amber-200">
                  <span className="font-semibold">Keterangan Temuan:</span> {log.catatan}
                </div>
              )}
              <div
                className={`grid gap-3 ${
                  findingPhotos.length === 1 ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'
                }`}
              >
                {findingPhotos.map((p, idx) => (
                  <div key={p.fileName} className="space-y-1">
                    <div className="rounded-xl overflow-hidden border border-amber-200 bg-slate-900">
                      <InspectionPhotoImg
                        fileName={p.fileName}
                        alt={`Foto temuan ${log.kodeUnit} #${idx + 1}`}
                        className="w-full max-h-[55vh] object-contain mx-auto"
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 px-1">
                      <span>Foto #{idx + 1}</span>
                      <span>{p.waktu}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {resolutionPhotos.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200 pb-1.5">
                <span className="text-xs font-bold text-emerald-800">
                  Sesudah — Foto Penyelesaian ({resolutionPhotos.length})
                </span>
                <span className="text-[11px] text-slate-600">
                  Diselesaikan oleh: <strong>{log.petugasPenyelesaian || '-'}</strong>
                </span>
              </div>
              {log.catatanPenyelesaian && (
                <div className="text-xs text-emerald-900 bg-emerald-50/70 rounded-lg px-3 py-2 border border-emerald-200">
                  <span className="font-semibold">Hasil Penyelesaian:</span>{' '}
                  {log.catatanPenyelesaian}
                </div>
              )}
              <div
                className={`grid gap-3 ${
                  resolutionPhotos.length === 1 ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'
                }`}
              >
                {resolutionPhotos.map((p, idx) => (
                  <div key={p.fileName} className="space-y-1">
                    <div className="rounded-xl overflow-hidden border border-emerald-200 bg-slate-900">
                      <InspectionPhotoImg
                        fileName={p.fileName}
                        alt={`Foto penyelesaian ${log.kodeUnit} #${idx + 1}`}
                        className="w-full max-h-[55vh] object-contain mx-auto"
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 px-1">
                      <span>Foto #{idx + 1}</span>
                      <span>{p.waktu}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
