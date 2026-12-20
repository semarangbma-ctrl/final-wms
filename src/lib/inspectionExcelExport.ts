import ExcelJS from 'exceljs';
import { formatDateShort } from './dateUtils';
import { fetchInspectionPhotoBase64 } from '../services/wmsService';
import { InspectionAsset, InspectionLog, InspectionPhotoItem } from '../types/wms';

export function getLogFindingPhotos(log: InspectionLog): InspectionPhotoItem[] {
  if (Array.isArray(log.fotoTemuanList) && log.fotoTemuanList.length > 0) {
    return log.fotoTemuanList;
  }
  if (log.fotoTemuanFile) {
    return [
      {
        fileName: log.fotoTemuanFile,
        waktu: log.fotoTemuanWaktu || '',
        petugas: log.fotoTemuanPetugas || log.petugas,
      },
    ];
  }
  return [];
}

export function getLogResolutionPhotos(log: InspectionLog): InspectionPhotoItem[] {
  if (Array.isArray(log.fotoPenyelesaianList) && log.fotoPenyelesaianList.length > 0) {
    return log.fotoPenyelesaianList;
  }
  if (log.fotoPenyelesaianFile) {
    return [
      {
        fileName: log.fotoPenyelesaianFile,
        waktu: log.fotoPenyelesaianWaktu || '',
        petugas: log.petugasPenyelesaian || '',
      },
    ];
  }
  return [];
}

function fitWithin(srcW: number, srcH: number, maxW: number, maxH: number) {
  const ratio = Math.min(maxW / Math.max(1, srcW), maxH / Math.max(1, srcH));
  return {
    width: Math.max(24, Math.round(srcW * ratio)),
    height: Math.max(24, Math.round(srcH * ratio)),
  };
}

/**
 * Download Excel laporan inspeksi yang menyertakan:
 * - Lokasi / Area & Unit
 * - Foto Temuan (gambar JPEG asli tersemat di sel Excel)
 * - Keterangan Temuan
 * - Foto Penyelesaian (gambar JPEG asli tersemat di sel Excel)
 * - Hasil Penyelesaian
 */
export async function exportInspectionReportExcelWithPhotos(params: {
  fileName: string;
  reportTitle: string;
  assets: InspectionAsset[];
  logs: InspectionLog[];
  onProgress?: (text: string) => void;
}): Promise<void> {
  const { fileName, reportTitle, assets, logs, onProgress } = params;
  const assetById = new Map<string, InspectionAsset>();
  for (const a of assets) {
    assetById.set(a.id, a);
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'BMA Semarang WMS';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Laporan Inspeksi', {
    views: [{ state: 'frozen', ySplit: 4, showGridLines: true }],
    properties: { tabColor: { argb: 'FF0E1B36' } },
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      printTitlesRow: '1:4',
      margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
    },
  });

  // Determine how many stacked images might appear per row
  const headers = [
    'No',
    'Tanggal Cek',
    'Lokasi / Area',
    'Status Kondisi',
    'Foto Temuan',
    'Keterangan Temuan',
    'Status Penyelesaian',
    'Foto Penyelesaian',
    'Hasil Penyelesaian',
  ];

  // Column widths tuned so embedded photos look crisp and readable
  sheet.columns = [
    { key: 'no', width: 6 },
    { key: 'tgl', width: 15 },
    { key: 'lokasi', width: 28 },
    { key: 'status', width: 16 },
    { key: 'fotoTemuan', width: 32 },
    { key: 'ketTemuan', width: 34 },
    { key: 'statusSelesai', width: 18 },
    { key: 'fotoSelesai', width: 32 },
    { key: 'hasilSelesai', width: 34 },
  ];

  // Title Row
  sheet.mergeCells('A1:I1');
  const titleCell = sheet.getCell('A1');
  titleCell.value = `${reportTitle.toUpperCase()} — LAPORAN TEMUAN & PENYELESAIAN`;
  titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0E1B36' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(1).height = 30;

  // Subtitle Row
  const today = new Date().toISOString().slice(0, 10);
  sheet.mergeCells('A2:I2');
  const subCell = sheet.getCell('A2');
  subCell.value = `Total Catatan: ${logs.length}  |  Tanggal Cetak: ${formatDateShort(today)}  |  BMA Semarang WMS`;
  subCell.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF1E3A5F' } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0F2FE' } };
  subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  subCell.border = { bottom: { style: 'thin', color: { argb: 'FF93C5FD' } } };
  sheet.getRow(2).height = 20;

  sheet.getRow(3).height = 8;

  // Header Row (row 4)
  const headerRow = sheet.getRow(4);
  headerRow.height = 28;
  headers.forEach((h, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D3B72' } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: idx === 0 || idx === 1 || idx === 3 || idx === 6 ? 'center' : 'left',
      wrapText: true,
    };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF0E1B36' } },
      bottom: { style: 'medium', color: { argb: 'FFF59E0B' } },
      left: { style: 'thin', color: { argb: 'FF2E5499' } },
      right: { style: 'thin', color: { argb: 'FF2E5499' } },
    };
  });
  sheet.autoFilter = `A4:I${Math.max(4, 4 + logs.length)}`;

  if (logs.length === 0) {
    const emptyRow = sheet.getRow(5);
    sheet.mergeCells('A5:I5');
    emptyRow.getCell(1).value = 'Belum ada data laporan pemeriksaan.';
    emptyRow.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
    emptyRow.height = 30;
  }

  const PHOTO_COL_PX = 212; // ~32 Excel char width
  const PHOTO_BOX_H_PX = 148;
  const PHOTO_GAP_PX = 8;

  // Track base64 cache per export so duplicate refs don't re-fetch
  const photoCache = new Map<string, { base64: string; width: number; height: number } | null>();
  const loadPhoto = async (fName: string) => {
    if (photoCache.has(fName)) return photoCache.get(fName) || null;
    try {
      const result = await fetchInspectionPhotoBase64(fName);
      if (!result.base64) {
        photoCache.set(fName, null);
        return null;
      }
      photoCache.set(fName, result);
      return result;
    } catch {
      photoCache.set(fName, null);
      return null;
    }
  };

  for (let i = 0; i < logs.length; i += 1) {
    const log = logs[i];
    const rowIdx = 5 + i;
    const row = sheet.getRow(rowIdx);
    const parentAsset = assetById.get(log.assetId);

    const findingPhotos = getLogFindingPhotos(log);
    const resolutionPhotos = getLogResolutionPhotos(log);

    onProgress?.(`Menyiapkan baris ${i + 1}/${logs.length}...`);

    const lokasiLines = [
      parentAsset?.lokasi ? `Lokasi: ${parentAsset.lokasi}` : '',
      `Unit: ${log.kodeUnit} — ${log.namaUnit}`,
      `Petugas: ${log.petugas}`,
    ]
      .filter(Boolean)
      .join('\n');

    const ketLines = [
      log.catatan ? log.catatan : '(Tidak ada catatan tambahan)',
      `Checklist: ${log.hasilChecklist}`,
      findingPhotos.length > 0
        ? `Foto Temuan: ${findingPhotos.length} foto (${findingPhotos
            .map((p) => p.waktu)
            .filter(Boolean)
            .join('; ')})`
        : 'Foto Temuan: Tidak ada',
    ].join('\n');

    const hasilLines =
      log.statusPenyelesaian === 'Selesai'
        ? [
            log.catatanPenyelesaian || 'Sudah ditindaklanjuti',
            `Petugas: ${log.petugasPenyelesaian || '-'}`,
            log.tanggalPenyelesaian ? `Tgl Selesai: ${formatDateShort(log.tanggalPenyelesaian)}` : '',
            resolutionPhotos.length > 0
              ? `Foto Selesai: ${resolutionPhotos.length} foto (${resolutionPhotos
                  .map((p) => p.waktu)
                  .filter(Boolean)
                  .join('; ')})`
              : 'Foto Selesai: Tidak ada',
          ]
            .filter(Boolean)
            .join('\n')
        : log.statusPenyelesaian === 'Terbuka'
          ? 'Belum ada penyelesaian.'
          : '-';

    const maxPhotosInRow = Math.max(findingPhotos.length, resolutionPhotos.length);
    const estimateLines = (txt: string, charsPerLine: number) =>
      txt
        .split(/\r?\n/)
        .reduce((sum, part) => sum + Math.max(1, Math.ceil(part.length / charsPerLine)), 0);
    const maxTextLines = Math.max(
      estimateLines(lokasiLines, 26),
      estimateLines(ketLines, 32),
      estimateLines(hasilLines, 32),
    );
    const minTextHeightPt = Math.max(58, maxTextLines * 14 + 14);
    const photoStackHeightPx =
      maxPhotosInRow > 0
        ? maxPhotosInRow * PHOTO_BOX_H_PX + (maxPhotosInRow - 1) * PHOTO_GAP_PX + 16
        : 0;
    row.height = Math.max(minTextHeightPt, Math.ceil(photoStackHeightPx * 0.75));

    const values: Array<string | number> = [
      i + 1,
      formatDateShort(log.tanggalCek),
      lokasiLines,
      log.statusKondisi,
      findingPhotos.length > 0 ? '' : 'Tidak ada foto',
      ketLines,
      log.statusPenyelesaian === 'Selesai'
        ? 'Selesai'
        : log.statusPenyelesaian === 'Terbuka'
          ? 'Belum Selesai'
          : '-',
      resolutionPhotos.length > 0 ? '' : 'Tidak ada foto',
      hasilLines,
    ];

    values.forEach((val, colIdx) => {
      const cell = row.getCell(colIdx + 1);
      cell.value = val;
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF1E293B' } };
      cell.alignment = {
        vertical: colIdx === 4 || colIdx === 7 ? 'middle' : 'top',
        horizontal:
          colIdx === 0 || colIdx === 1 || colIdx === 3 || colIdx === 4 || colIdx === 6 || colIdx === 7
            ? 'center'
            : 'left',
        wrapText: true,
      };
      if (i % 2 === 1) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      }
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };

      // Semantic color highlights on status cells
      if (colIdx === 3) {
        if (log.statusKondisi === 'Layak') {
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF047857' } };
        } else if (log.statusKondisi === 'Perlu Perbaikan') {
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFB45309' } };
        } else {
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFB91C1C' } };
        }
      }
      if (colIdx === 6) {
        if (log.statusPenyelesaian === 'Selesai') {
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF047857' } };
        } else if (log.statusPenyelesaian === 'Terbuka') {
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFB45309' } };
        }
      }
      if ((colIdx === 4 && findingPhotos.length === 0) || (colIdx === 7 && resolutionPhotos.length === 0)) {
        cell.font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF94A3B8' } };
      }
    });

    // Embed finding photos inside column E (0-based col 4)
    for (let pIdx = 0; pIdx < findingPhotos.length; pIdx += 1) {
      const photo = await loadPhoto(findingPhotos[pIdx].fileName);
      if (!photo) continue;
      const imgId = workbook.addImage({
        base64: photo.base64,
        extension: 'jpeg',
      });
      const size = fitWithin(photo.width, photo.height, PHOTO_COL_PX, PHOTO_BOX_H_PX);
      const yOffsetPx = 8 + pIdx * (PHOTO_BOX_H_PX + PHOTO_GAP_PX);
      const rowFraction = yOffsetPx / Math.max(1, photoStackHeightPx || PHOTO_BOX_H_PX + 16);
      sheet.addImage(imgId, {
        tl: { col: 4 + 0.04, row: rowIdx - 1 + rowFraction },
        ext: { width: size.width, height: size.height },
      });
    }

    // Embed resolution photos inside column H (0-based col 7)
    for (let pIdx = 0; pIdx < resolutionPhotos.length; pIdx += 1) {
      const photo = await loadPhoto(resolutionPhotos[pIdx].fileName);
      if (!photo) continue;
      const imgId = workbook.addImage({
        base64: photo.base64,
        extension: 'jpeg',
      });
      const size = fitWithin(photo.width, photo.height, PHOTO_COL_PX, PHOTO_BOX_H_PX);
      const yOffsetPx = 8 + pIdx * (PHOTO_BOX_H_PX + PHOTO_GAP_PX);
      const rowFraction = yOffsetPx / Math.max(1, photoStackHeightPx || PHOTO_BOX_H_PX + 16);
      sheet.addImage(imgId, {
        tl: { col: 7 + 0.04, row: rowIdx - 1 + rowFraction },
        ext: { width: size.width, height: size.height },
      });
    }
  }

  if (logs.length > 0) {
    const layakCount = logs.filter((l) => l.statusKondisi === 'Layak').length;
    const bermasalahCount = logs.length - layakCount;
    const selesaiCount = logs.filter((l) => l.statusPenyelesaian === 'Selesai').length;
    const terbukaCount = logs.filter((l) => l.statusPenyelesaian === 'Terbuka').length;
    const sumRowIdx = 5 + logs.length;
    sheet.mergeCells(`A${sumRowIdx}:I${sumRowIdx}`);
    const sumRow = sheet.getRow(sumRowIdx);
    sumRow.height = 24;
    const sumCell = sumRow.getCell(1);
    sumCell.value = `RINGKASAN:  ${logs.length} Pemeriksaan   |   Layak: ${layakCount}   |   Perlu Tindakan: ${bermasalahCount}   |   Sudah Selesai: ${selesaiCount}   |   Belum Selesai: ${terbukaCount}`;
    sumCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0E1B36' } };
    sumCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
    sumCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    for (let c = 1; c <= 9; c++) {
      sumRow.getCell(c).border = {
        top: { style: 'medium', color: { argb: 'FF0E1B36' } },
        bottom: { style: 'double', color: { argb: 'FF0E1B36' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    }
  }

  onProgress?.('Membuat file Excel...');
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
