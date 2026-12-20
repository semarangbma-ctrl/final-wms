export type WatermarkPhotoKind = 'TEMUAN' | 'PENYELESAIAN' | 'BUKTI_CEK';

export interface WatermarkedPhotoResult {
  dataUrl: string;
  capturedAtIso: string;
  capturedAtDisplay: string;
  sizeKb: number;
  width: number;
  height: number;
}

const MAX_DIMENSION = 1280;
const MAX_TARGET_BYTES = 450 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

export function formatIndonesianTimestamp(date: Date): string {
  const days = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];
  const pad = (n: number) => String(n).padStart(2, '0');
  const dayName = days[date.getDay()];
  const day = pad(date.getDate());
  const month = months[date.getMonth()];
  const year = date.getFullYear();
  const hh = pad(date.getHours());
  const mm = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  return `${dayName}, ${day} ${month} ${year} · ${hh}:${mm}:${ss}`;
}

function estimateBase64Bytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  if (comma === -1) return 0;
  const b64 = dataUrl.slice(comma + 1);
  return Math.floor((b64.length * 3) / 4);
}

async function loadImageSource(file: File): Promise<{
  source: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('File gambar tidak dapat dibaca. Gunakan foto JPG, PNG, atau WebP.'));
    };
    img.src = objectUrl;
  });
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  const clean = text.trim();
  if (!clean) return '-';
  if (ctx.measureText(clean).width <= maxWidth) return clean;
  let truncated = clean;
  while (truncated.length > 1 && ctx.measureText(`${truncated}…`).width > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return `${truncated}…`;
}

export async function createWatermarkedInspectionPhoto(params: {
  file: File;
  kind: WatermarkPhotoKind;
  kodeUnit: string;
  namaUnit: string;
  lokasi: string;
  petugas: string;
  capturedAt?: Date;
}): Promise<WatermarkedPhotoResult> {
  const { file, kind, kodeUnit, namaUnit, lokasi, petugas } = params;
  const mime = (file.type || '').toLowerCase();
  if (mime && !mime.startsWith('image/') && !ALLOWED_IMAGE_TYPES.has(mime)) {
    throw new Error('Format file harus berupa gambar (JPG, PNG, atau WebP).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Ukuran foto terlalu besar (maksimal 15 MB sebelum kompresi).');
  }

  const now = params.capturedAt ? new Date(params.capturedAt.getTime()) : new Date();
  const capturedAtIso = now.toISOString();
  const capturedAtDisplay = formatIndonesianTimestamp(now);

  const loaded = await loadImageSource(file);
  try {
    let targetW = loaded.width;
    let targetH = loaded.height;
    if (targetW <= 0 || targetH <= 0) {
      throw new Error('Dimensi foto tidak valid.');
    }

    const longest = Math.max(targetW, targetH);
    if (longest > MAX_DIMENSION) {
      const ratio = MAX_DIMENSION / longest;
      targetW = Math.round(targetW * ratio);
      targetH = Math.round(targetH * ratio);
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser tidak mendukung pemrosesan gambar (canvas).');
    }

    // Draw photo
    ctx.drawImage(loaded.source, 0, 0, targetW, targetH);

    // Scale typography relative to photo size so watermark always stays readable
    const scale = Math.max(0.75, Math.min(1.4, Math.min(targetW, targetH) / 720));
    const padX = Math.round(20 * scale);
    const padY = Math.round(14 * scale);

    // Top-right subtle brand stamp
    const brandFontSize = Math.round(13 * scale);
    ctx.font = `700 ${brandFontSize}px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
    const brandText = 'BMA Semarang · WMS';
    const brandW = ctx.measureText(brandText).width;
    const brandPadX = Math.round(10 * scale);
    const brandH = Math.round(brandFontSize * 1.9);
    const brandX = targetW - brandW - brandPadX * 2 - padX;
    const brandY = padY;

    ctx.fillStyle = 'rgba(14, 27, 54, 0.72)';
    ctx.beginPath();
    ctx.roundRect(brandX, brandY, brandW + brandPadX * 2, brandH, Math.round(6 * scale));
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.fillText(brandText, brandX + brandPadX, brandY + brandH / 2);

    // Bottom info banner styling per photo kind
    const badgeLabel =
      kind === 'TEMUAN'
        ? 'TEMUAN INSPEKSI'
        : kind === 'PENYELESAIAN'
          ? 'PENYELESAIAN'
          : 'BUKTI CEK';
    const accentColor =
      kind === 'TEMUAN'
        ? '#F59E0B' // amber-500
        : kind === 'PENYELESAIAN'
          ? '#10B981' // emerald-500
          : '#38BDF8'; // sky-400

    const titleSize = Math.round(18 * scale);
    const bodySize = Math.round(14 * scale);
    const badgeSize = Math.round(11 * scale);
    const barW = Math.max(5, Math.round(6 * scale));
    const lineGap = Math.round(6 * scale);
    const innerH =
      badgeSize + Math.round(8 * scale) + titleSize + lineGap + bodySize + lineGap + bodySize;
    const bannerH = innerH + padY * 2;
    const bannerTop = targetH - bannerH;

    // Smooth dark gradient scrim so text has strong contrast on bright/dark photos
    const grad = ctx.createLinearGradient(0, bannerTop - Math.round(36 * scale), 0, targetH);
    grad.addColorStop(0, 'rgba(14, 27, 54, 0)');
    grad.addColorStop(0.28, 'rgba(14, 27, 54, 0.78)');
    grad.addColorStop(1, 'rgba(10, 20, 42, 0.92)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, bannerTop - Math.round(36 * scale), targetW, bannerH + Math.round(36 * scale));

    // Left accent bar
    ctx.fillStyle = accentColor;
    ctx.fillRect(padX, bannerTop + padY, barW, innerH);

    const textX = padX + barW + Math.round(12 * scale);
    const maxTextW = Math.max(120, targetW - textX - padX);
    let cursorY = bannerTop + padY;

    // Kind badge pill
    ctx.font = `800 ${badgeSize}px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
    const badgeTextW = ctx.measureText(badgeLabel).width;
    const badgePadX = Math.round(8 * scale);
    const badgeH = badgeSize + Math.round(7 * scale);
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.roundRect(textX, cursorY, badgeTextW + badgePadX * 2, badgeH, Math.round(4 * scale));
    ctx.fill();
    ctx.fillStyle = '#0B1730';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeLabel, textX + badgePadX, cursorY + badgeH / 2);

    cursorY += badgeH + Math.round(8 * scale);
    ctx.textBaseline = 'top';

    // Line 1: Kode + Nama Unit/Area + Lokasi
    ctx.font = `700 ${titleSize}px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = '#FFFFFF';
    const unitTitle = [
      kodeUnit.trim(),
      namaUnit.trim(),
      lokasi.trim() ? `(${lokasi.trim()})` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    ctx.fillText(fitText(ctx, unitTitle, maxTextW), textX, cursorY);
    cursorY += titleSize + lineGap;

    // Line 2: Officer Name
    ctx.font = `600 ${bodySize}px "DM Sans", system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = '#E0F2FE';
    const petugasDisplay = petugas.trim() || 'Petugas Belum Diisi';
    ctx.fillText(fitText(ctx, `Petugas: ${petugasDisplay}`, maxTextW), textX, cursorY);
    cursorY += bodySize + lineGap;

    // Line 3: Automatic Date & Time
    ctx.font = `600 ${bodySize}px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace`;
    ctx.fillStyle = '#FDE68A';
    ctx.fillText(fitText(ctx, capturedAtDisplay, maxTextW), textX, cursorY);

    // Export JPEG with adaptive quality to stay fast and lightweight
    let quality = 0.78;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    let bytes = estimateBase64Bytes(dataUrl);

    if (bytes > MAX_TARGET_BYTES) {
      quality = 0.65;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
      bytes = estimateBase64Bytes(dataUrl);
    }
    if (bytes > MAX_TARGET_BYTES) {
      quality = 0.52;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
      bytes = estimateBase64Bytes(dataUrl);
    }

    return {
      dataUrl,
      capturedAtIso,
      capturedAtDisplay,
      sizeKb: Math.max(1, Math.round(bytes / 1024)),
      width: targetW,
      height: targetH,
    };
  } finally {
    loaded.cleanup();
  }
}
