import ExcelJS from 'exceljs';

export interface ExcelColumnSpec {
  header: string;
  width?: number;
  numFmt?: string;
  align?: 'left' | 'center' | 'right';
}

export interface ExcelTableSheetSpec {
  sheetName: string;
  title: string;
  subtitle: string;
  tableName: string;
  columns: ExcelColumnSpec[];
  rows: Array<Array<string | number>>;
  totalsRow?: Array<string | number>;
}

function sanitizeSheetName(name: string): string {
  const cleaned = name.replace(/[\\/*?:[\]]/g, '').trim();
  return (cleaned || 'Data').slice(0, 31);
}

function sanitizeTableName(name: string, index: number): string {
  const cleaned = name.replace(/[^a-zA-Z0-9_]/g, '_');
  const safe = /^[a-zA-Z_]/.test(cleaned) ? cleaned : `Tbl_${cleaned}`;
  return `${safe.slice(0, 28)}_${index + 1}`;
}

function colLetter(colIdx1Based: number): string {
  let n = colIdx1Based;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function deduplicateHeaders(headers: string[]): string[] {
  const seen = new Map<string, number>();
  return headers.map((raw) => {
    const clean = (raw || 'Kolom').trim();
    const count = seen.get(clean) ?? 0;
    seen.set(clean, count + 1);
    return count === 0 ? clean : `${clean} (${count + 1})`;
  });
}

function estimateRowHeight(
  rowValues: Array<string | number | undefined>,
  colWidths: number[],
  minHeight = 20,
): number {
  let maxLines = 1;
  rowValues.forEach((raw, idx) => {
    const text = String(raw ?? '');
    if (!text) return;
    const width = Math.max(10, colWidths[idx] ?? 16);
    const charsPerLine = Math.max(8, Math.floor(width * 1.05));
    const lines = text.split(/\r?\n/).reduce((sum, part) => {
      return sum + Math.max(1, Math.ceil(part.length / charsPerLine));
    }, 0);
    if (lines > maxLines) maxLines = lines;
  });
  return Math.min(120, Math.max(minHeight, maxLines * 14 + 6));
}

function applyPrintLandscape(sheet: ExcelJS.Worksheet, titleRows = '1:4'): void {
  sheet.pageSetup = {
    paperSize: 9, // A4
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalCentered: true,
    margins: {
      left: 0.35,
      right: 0.35,
      top: 0.45,
      bottom: 0.45,
      header: 0.2,
      footer: 0.2,
    },
    ...(titleRows ? { printTitlesRow: titleRows } : {}),
  };
}

export async function exportExcelWorkbook(
  filename: string,
  sheets: ExcelTableSheetSpec[],
): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'BMA Semarang — Sistem WMS & Operasional';
  workbook.created = new Date();

  const usedTableNames = new Set<string>();
  const usedSheetNames = new Set<string>();

  sheets.forEach((spec, sheetIdx) => {
    let sheetName = sanitizeSheetName(spec.sheetName);
    if (usedSheetNames.has(sheetName)) {
      sheetName = `${sheetName.slice(0, 27)}_${sheetIdx + 1}`;
    }
    usedSheetNames.add(sheetName);

    const sheet = workbook.addWorksheet(sheetName, {
      views: [{ state: 'frozen', ySplit: 4, showGridLines: true }],
      properties: { tabColor: { argb: sheetIdx % 2 === 0 ? 'FF0E1B36' : 'FF1D4ED8' } },
    });

    const colCount = Math.max(1, spec.columns.length);
    const lastCol = colLetter(colCount);
    const uniqueHeaders = deduplicateHeaders(spec.columns.map((c) => c.header));

    // Baris 1: Judul Laporan (Navy BMA Semarang)
    sheet.mergeCells(`A1:${lastCol}1`);
    const titleCell = sheet.getCell('A1');
    titleCell.value = spec.title.toUpperCase();
    titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0E1B36' } };
    titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    sheet.getRow(1).height = 29;

    // Baris 2: Subjudul / Periode & Tanggal Cetak
    sheet.mergeCells(`A2:${lastCol}2`);
    const subCell = sheet.getCell('A2');
    subCell.value = `${spec.subtitle}  ·  BMA Semarang WMS`;
    subCell.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF1E3A5F' } };
    subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0F2FE' } };
    subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    subCell.border = {
      bottom: { style: 'thin', color: { argb: 'FF93C5FD' } },
    };
    sheet.getRow(2).height = 20;

    // Baris 3: Spasi
    sheet.getRow(3).height = 8;

    // Pastikan tabel minimal punya 1 baris agar struktur Excel Table valid
    const hasData = spec.rows.length > 0;
    const tableRows = hasData
      ? spec.rows
      : [spec.columns.map((_, idx) => (idx === 0 ? 'Tidak ada data pada periode/filter ini' : '-'))];

    // Hitung lebar kolom optimal terlebih dahulu agar estimasi tinggi baris akurat
    const computedWidths = spec.columns.map((col, cIdx) => {
      let maxLen = uniqueHeaders[cIdx].length;
      for (const r of tableRows) {
        const text = String(r[cIdx] ?? '');
        const longestLine = text
          .split(/\r?\n/)
          .reduce((m, line) => Math.max(m, line.length), 0);
        if (longestLine > maxLen) maxLen = longestLine;
      }
      if (spec.totalsRow) {
        const tText = String(spec.totalsRow[cIdx] ?? '');
        if (tText.length > maxLen) maxLen = tText.length;
      }
      const autoWidth = Math.min(46, Math.max(11, maxLen + 4));
      const finalWidth = col.width ? Math.max(col.width, Math.min(48, Math.max(10, autoWidth - 1))) : autoWidth;
      sheet.getColumn(cIdx + 1).width = finalWidth;
      return finalWidth;
    });

    // Pastikan nama Excel Table unik
    let tblName = sanitizeTableName(spec.tableName, sheetIdx);
    let suffix = 1;
    while (usedTableNames.has(tblName)) {
      tblName = `${sanitizeTableName(spec.tableName, sheetIdx).slice(0, 24)}_${suffix}`;
      suffix += 1;
    }
    usedTableNames.add(tblName);

    // Tambahkan Native Excel Table mulai baris 4
    sheet.addTable({
      name: tblName,
      ref: 'A4',
      headerRow: true,
      totalsRow: false,
      style: {
        theme: 'TableStyleMedium2',
        showRowStripes: true,
      },
      columns: uniqueHeaders.map((header) => ({
        name: header,
        filterButton: true,
      })),
      rows: tableRows,
    });

    // Styling Header Tabel (Baris 4) - Biru Navy + Aksen Kuning Amber
    const headerRow = sheet.getRow(4);
    headerRow.height = 28;
    spec.columns.forEach((col, cIdx) => {
      const cell = headerRow.getCell(cIdx + 1);
      cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D3B72' } };
      cell.alignment = {
        vertical: 'middle',
        horizontal: col.align ?? 'left',
        wrapText: true,
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF0E1B36' } },
        bottom: { style: 'medium', color: { argb: 'FFF59E0B' } },
        left: { style: 'thin', color: { argb: 'FF2E5499' } },
        right: { style: 'thin', color: { argb: 'FF2E5499' } },
      };
    });

    // Styling Baris Data dengan tinggi dinamis & zebra stripe halus
    const startDataRow = 5;
    tableRows.forEach((rowData, rIdx) => {
      const row = sheet.getRow(startDataRow + rIdx);
      row.height = hasData ? estimateRowHeight(rowData, computedWidths, 20) : 26;
      const isStripe = rIdx % 2 === 1;
      const isLastRow = rIdx === tableRows.length - 1 && !(spec.totalsRow && spec.totalsRow.length > 0);
      spec.columns.forEach((col, cIdx) => {
        const cell = row.getCell(cIdx + 1);
        const rawVal = rowData[cIdx];
        cell.font = {
          name: 'Calibri',
          size: 10,
          italic: !hasData,
          color: { argb: hasData ? 'FF0F172A' : 'FF64748B' },
        };
        if (isStripe) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
        }
        cell.alignment = {
          vertical: 'middle',
          horizontal: col.align ?? (typeof rawVal === 'number' ? 'right' : 'left'),
          wrapText: true,
        };
        if (typeof rawVal === 'number') {
          cell.numFmt = col.numFmt ?? '#,##0';
        }
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          bottom: {
            style: isLastRow ? 'medium' : 'thin',
            color: { argb: isLastRow ? 'FF0E1B36' : 'FFCBD5E1' },
          },
          left: {
            style: cIdx === 0 ? 'thin' : 'thin',
            color: { argb: cIdx === 0 ? 'FF94A3B8' : 'FFE2E8F0' },
          },
          right: {
            style: cIdx === colCount - 1 ? 'thin' : 'thin',
            color: { argb: cIdx === colCount - 1 ? 'FF94A3B8' : 'FFE2E8F0' },
          },
        };
      });
    });

    // Baris Total Opsional (Highlight Amber Lembut)
    if (spec.totalsRow && spec.totalsRow.length > 0) {
      const totalRowNum = startDataRow + tableRows.length;
      const totalRow = sheet.getRow(totalRowNum);
      totalRow.height = 24;
      spec.columns.forEach((col, cIdx) => {
        const cell = totalRow.getCell(cIdx + 1);
        const val = spec.totalsRow![cIdx] ?? '';
        cell.value = val;
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0E1B36' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
        cell.alignment = {
          vertical: 'middle',
          horizontal: col.align ?? (typeof val === 'number' ? 'right' : 'left'),
          wrapText: true,
        };
        if (typeof val === 'number') {
          cell.numFmt = col.numFmt ?? '#,##0';
        }
        cell.border = {
          top: { style: 'medium', color: { argb: 'FF0E1B36' } },
          bottom: { style: 'double', color: { argb: 'FF0E1B36' } },
          left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        };
      });
    }

    applyPrintLandscape(sheet, '1:4');
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  link.click();
  URL.revokeObjectURL(url);
}

export interface SingleSheetTableBlock {
  sectionTitle: string;
  sectionColorHex?: string;
  sectionTextHex?: string;
  tableName: string;
  columns: ExcelColumnSpec[];
  rows: Array<Array<string | number>>;
  totalsRow?: Array<string | number>;
}

export async function exportSingleSheetMultiTableExcel(
  filename: string,
  config: {
    sheetName: string;
    title: string;
    subtitle: string;
    tables: SingleSheetTableBlock[];
  },
): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'BMA Semarang — Sistem WMS & Operasional';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(sanitizeSheetName(config.sheetName), {
    views: [{ showGridLines: true }],
    properties: { tabColor: { argb: 'FF0E1B36' } },
  });
  const maxCols = Math.max(
    1,
    ...config.tables.map((t) => t.columns.length),
  );
  const lastSheetCol = colLetter(maxCols);

  // Baris 1: Judul Utama (Navy BMA Semarang)
  sheet.mergeCells(`A1:${lastSheetCol}1`);
  const titleCell = sheet.getCell('A1');
  titleCell.value = config.title.toUpperCase();
  titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0E1B36' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(1).height = 29;

  // Baris 2: Subjudul
  sheet.mergeCells(`A2:${lastSheetCol}2`);
  const subCell = sheet.getCell('A2');
  subCell.value = `${config.subtitle}  ·  BMA Semarang WMS`;
  subCell.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF1E3A5F' } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0F2FE' } };
  subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  subCell.border = { bottom: { style: 'thin', color: { argb: 'FF93C5FD' } } };
  sheet.getRow(2).height = 20;

  let currentRow = 4;
  const colMaxWidth = new Array<number>(maxCols).fill(12);

  config.tables.forEach((tbl, tblIdx) => {
    const colCount = Math.max(1, tbl.columns.length);
    const tblLastCol = colLetter(colCount);

    // Judul Seksi Tabel
    sheet.mergeCells(`A${currentRow}:${tblLastCol}${currentRow}`);
    const secCell = sheet.getCell(`A${currentRow}`);
    secCell.value = tbl.sectionTitle;
    secCell.font = {
      name: 'Calibri',
      size: 11,
      bold: true,
      color: { argb: tbl.sectionTextHex ?? 'FFFFFFFF' },
    };
    secCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: tbl.sectionColorHex ?? 'FF0F3D24' },
    };
    secCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    sheet.getRow(currentRow).height = 24;
    currentRow += 1;

    const uniqueHeaders = deduplicateHeaders(tbl.columns.map((c) => c.header));
    const hasData = tbl.rows.length > 0;
    const tableRows = hasData
      ? tbl.rows
      : [tbl.columns.map((_, idx) => (idx === 0 ? 'Tidak ada data pada periode/filter ini' : '-'))];

    // Native Excel Table untuk masing-masing bagian
    const headerRowNum = currentRow;
    sheet.addTable({
      name: sanitizeTableName(tbl.tableName, tblIdx),
      ref: `A${headerRowNum}`,
      headerRow: true,
      totalsRow: false,
      style: {
        theme: 'TableStyleMedium2',
        showRowStripes: true,
      },
      columns: uniqueHeaders.map((header) => ({
        name: header,
        filterButton: true,
      })),
      rows: tableRows,
    });

    // Styling Header Tabel
    const headerRow = sheet.getRow(headerRowNum);
    headerRow.height = 25;
    tbl.columns.forEach((col, cIdx) => {
      const cell = headerRow.getCell(cIdx + 1);
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0E1B36' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };
      cell.alignment = {
        vertical: 'middle',
        horizontal: col.align ?? 'left',
        wrapText: true,
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF0E1B36' } },
        bottom: { style: 'medium', color: { argb: 'FF1D3B72' } },
        left: { style: 'thin', color: { argb: 'FF93C5FD' } },
        right: { style: 'thin', color: { argb: 'FF93C5FD' } },
      };
      colMaxWidth[cIdx] = Math.max(colMaxWidth[cIdx], uniqueHeaders[cIdx].length + 4, col.width ?? 0);
    });

    // Styling Baris Data
    const startDataRow = headerRowNum + 1;
    tableRows.forEach((rowData, rIdx) => {
      const row = sheet.getRow(startDataRow + rIdx);
      row.height = hasData
        ? estimateRowHeight(
            rowData,
            tbl.columns.map((c, idx) => c.width ?? colMaxWidth[idx] ?? 16),
            20,
          )
        : 24;
      const isStripe = rIdx % 2 === 1;
      tbl.columns.forEach((col, cIdx) => {
        const cell = row.getCell(cIdx + 1);
        const rawVal = rowData[cIdx];
        cell.font = {
          name: 'Calibri',
          size: 10,
          italic: !hasData,
          color: { argb: hasData ? 'FF0F172A' : 'FF64748B' },
        };
        if (isStripe) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
        }
        cell.alignment = {
          vertical: 'middle',
          horizontal: col.align ?? (typeof rawVal === 'number' ? 'right' : 'left'),
          wrapText: true,
        };
        if (typeof rawVal === 'number') {
          cell.numFmt = col.numFmt ?? '#,##0';
        }
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        };
        const len = String(rawVal ?? '').length + 4;
        colMaxWidth[cIdx] = Math.max(colMaxWidth[cIdx], len);
      });
    });

    currentRow = startDataRow + tableRows.length;

    // Baris Total per Tabel
    if (tbl.totalsRow && tbl.totalsRow.length > 0) {
      const totalRow = sheet.getRow(currentRow);
      totalRow.height = 24;
      tbl.columns.forEach((col, cIdx) => {
        const cell = totalRow.getCell(cIdx + 1);
        const val = tbl.totalsRow![cIdx] ?? '';
        cell.value = val;
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0E1B36' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
        cell.alignment = {
          vertical: 'middle',
          horizontal: col.align ?? (typeof val === 'number' ? 'right' : 'left'),
          wrapText: true,
        };
        if (typeof val === 'number') {
          cell.numFmt = col.numFmt ?? '#,##0';
        }
        cell.border = {
          top: { style: 'medium', color: { argb: 'FF0E1B36' } },
          bottom: { style: 'double', color: { argb: 'FF0E1B36' } },
          left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        };
        colMaxWidth[cIdx] = Math.max(colMaxWidth[cIdx], String(val ?? '').length + 5);
      });
      currentRow += 1;
    }

    // Spasi antar tabel
    currentRow += 2;
  });

  colMaxWidth.forEach((w, idx) => {
    sheet.getColumn(idx + 1).width = Math.min(44, Math.max(12, w));
  });
  applyPrintLandscape(sheet, '1:2');

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  link.click();
  URL.revokeObjectURL(url);
}

export interface BillingReportItem {
  transaksiSage: string;
  noDo: string;
  namaBarang: string;
  bongkar: number;
  muat: number;
  total: number;
  mulai: string;
  selesai: string;
  lamaWaktu: string;
  kerani: string;
}

export interface BillingReportSection {
  prefixLetter: string;
  jenisLabel: string;
  items: BillingReportItem[];
  totalBongkar: number;
  totalMuat: number;
  totalZak: number;
  totalBiaya: number;
}

export interface BillingReportConfig {
  companyName: string;
  reportTitle: string;
  branchLabel: string;
  dateLabel: string;
  totalZakHeaderLabel: string;
  tarifPerZak: number;
  grandBongkar: number;
  grandMuat: number;
  grandTotalZak: number;
  grandTotalBiaya: number;
  sections: BillingReportSection[];
  signatories: {
    adminGudang: string;
    kepalaGudang: string;
    tkbm: string;
  };
}

export async function exportBillingReportExcel(
  filename: string,
  config: BillingReportConfig,
): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = config.companyName || 'PT. BUKIT MEGA MASABADI';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Rincian Biaya Tagihan', {
    views: [{ showGridLines: true }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  const colWidths = [6, 19, 19, 34, 12, 12, 12, 10, 10, 13, 16];
  colWidths.forEach((w, idx) => {
    sheet.getColumn(idx + 1).width = w;
  });

  const lightBorder: Partial<ExcelJS.Border> = { style: 'thin', color: { argb: 'FFCBD5E1' } };
  const darkThin: Partial<ExcelJS.Border> = { style: 'thin', color: { argb: 'FF0F172A' } };
  const darkMedium: Partial<ExcelJS.Border> = { style: 'medium', color: { argb: 'FF0F172A' } };

  // Row 1: Nama Perusahaan
  sheet.mergeCells('A1:K1');
  const r1 = sheet.getCell('A1');
  r1.value = config.companyName;
  r1.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF0F172A' } };
  r1.alignment = { vertical: 'middle', horizontal: 'left' };
  sheet.getRow(1).height = 24;

  // Row 2: Judul Laporan
  sheet.mergeCells('A2:K2');
  const r2 = sheet.getCell('A2');
  r2.value = config.reportTitle;
  r2.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF0F172A' } };
  r2.alignment = { vertical: 'middle', horizontal: 'center' };
  sheet.getRow(2).height = 22;

  // Row 3: Cabang
  sheet.mergeCells('A3:K3');
  const r3 = sheet.getCell('A3');
  r3.value = `CABANG : ${config.branchLabel}`;
  r3.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF0F172A' } };
  r3.alignment = { vertical: 'middle', horizontal: 'left' };
  sheet.getRow(3).height = 18;

  // Row 4 & 5: Ringkasan Atas (Tanggal, Tarif, Total Zak, Grand Total Tagihan)
  const summaryBlocks: Array<{ range: string; label: string; value: string | number; numFmt?: string }> = [
    { range: 'A4:C4', label: 'TANGGAL', value: config.dateLabel },
    { range: 'D4:E4', label: 'TARIF BONGKAR MUAT (RP/ZAK)', value: config.tarifPerZak, numFmt: '"Rp"#,##0' },
    { range: 'F4:H4', label: config.totalZakHeaderLabel, value: config.grandTotalZak, numFmt: '#,##0.##' },
    { range: 'I4:K4', label: 'GRAND TOTAL TAGIHAN (RP)', value: config.grandTotalBiaya, numFmt: '"Rp "#,##0' },
  ];

  sheet.getRow(4).height = 20;
  sheet.getRow(5).height = 22;

  for (const blk of summaryBlocks) {
    const [startCol, endCol] = blk.range.replace(/4/g, '').split(':');
    sheet.mergeCells(`${startCol}4:${endCol}4`);
    sheet.mergeCells(`${startCol}5:${endCol}5`);

    const hCell = sheet.getCell(`${startCol}4`);
    hCell.value = blk.label;
    hCell.font = { name: 'Calibri', size: 10, color: { argb: 'FF334155' } };
    hCell.alignment = { vertical: 'middle', horizontal: 'center' };

    const vCell = sheet.getCell(`${startCol}5`);
    vCell.value = blk.value;
    vCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    vCell.alignment = { vertical: 'middle', horizontal: 'center' };
    if (blk.numFmt) {
      vCell.numFmt = blk.numFmt;
    }
  }

  for (let c = 1; c <= 11; c++) {
    sheet.getRow(4).getCell(c).border = {
      top: lightBorder,
      bottom: lightBorder,
      left: lightBorder,
      right: lightBorder,
    };
    sheet.getRow(5).getCell(c).border = {
      top: lightBorder,
      bottom: lightBorder,
      left: lightBorder,
      right: lightBorder,
    };
  }

  // Row 6: Spasi
  sheet.getRow(6).height = 12;

  let currentRow = 7;
  const tableHeaders = [
    'No',
    'Transaksi Sage',
    'No DO',
    'Nama Barang',
    'Bongkar',
    'Muat',
    'Total',
    'Mulai',
    'Selesai',
    'Lama Waktu',
    'Kerani',
  ];

  config.sections.forEach((sec, secIdx) => {
    // Judul Seksi Bagian
    sheet.mergeCells(currentRow, 1, currentRow, 11);
    const secRow = sheet.getRow(currentRow);
    secRow.height = 20;
    const secCell = secRow.getCell(1);
    secCell.value = `${sec.prefixLetter}. RINCIAN PENAGIHAN BAGIAN: ${sec.jenisLabel}`;
    secCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    secCell.alignment = { vertical: 'middle', horizontal: 'left' };
    for (let c = 1; c <= 11; c++) {
      secRow.getCell(c).border = { bottom: darkMedium };
    }
    currentRow += 1;

    // Header Tabel
    const hdrRow = sheet.getRow(currentRow);
    hdrRow.height = 24;
    tableHeaders.forEach((h, cIdx) => {
      const cell = hdrRow.getCell(cIdx + 1);
      cell.value = h;
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D3B72' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cell.border = {
        top: darkMedium,
        bottom: { style: 'medium', color: { argb: 'FFF59E0B' } },
        left: { style: 'thin', color: { argb: 'FF2E5499' } },
        right: { style: 'thin', color: { argb: 'FF2E5499' } },
      };
    });
    currentRow += 1;

    // Baris Data (jika kosong tampilkan 2 baris kosong ber-grid seperti template)
    if (sec.items.length === 0) {
      for (let emptyIdx = 0; emptyIdx < 2; emptyIdx++) {
        const emptyRow = sheet.getRow(currentRow);
        emptyRow.height = 19;
        for (let c = 1; c <= 11; c++) {
          emptyRow.getCell(c).value = '';
          emptyRow.getCell(c).border = {
            top: lightBorder,
            bottom: lightBorder,
            left: lightBorder,
            right: lightBorder,
          };
        }
        currentRow += 1;
      }
    } else {
      sec.items.forEach((item, idx) => {
        const row = sheet.getRow(currentRow);
        const vals: Array<string | number> = [
          idx + 1,
          item.transaksiSage,
          item.noDo,
          item.namaBarang,
          item.bongkar,
          item.muat,
          item.total,
          item.mulai,
          item.selesai,
          item.lamaWaktu,
          item.kerani,
        ];
        row.height = estimateRowHeight(vals, colWidths, 20);
        const isStripe = idx % 2 === 1;
        vals.forEach((v, cIdx) => {
          const cell = row.getCell(cIdx + 1);
          cell.value = v;
          const isBold = cIdx === 0 || cIdx === 6;
          cell.font = { name: 'Calibri', size: 10, bold: isBold, color: { argb: 'FF0F172A' } };
          if (isStripe) {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
          }
          cell.alignment = {
            vertical: 'middle',
            horizontal: cIdx === 3 ? 'left' : cIdx >= 4 && cIdx <= 6 ? 'right' : 'center',
            wrapText: true,
          };
          if (cIdx === 4 || cIdx === 5 || cIdx === 6) {
            cell.numFmt = '#,##0.##';
          }
          cell.border = {
            top: lightBorder,
            bottom: lightBorder,
            left: lightBorder,
            right: lightBorder,
          };
        });
        currentRow += 1;
      });
    }

    // Baris Subtotal Bagian
    const subRow = sheet.getRow(currentRow);
    subRow.height = 23;
    sheet.mergeCells(currentRow, 1, currentRow, 4);
    subRow.getCell(1).value = `SUBTOTAL ${sec.jenisLabel.toUpperCase()}`;
    subRow.getCell(5).value = sec.totalBongkar;
    subRow.getCell(6).value = sec.totalMuat;
    subRow.getCell(7).value = sec.totalZak;
    subRow.getCell(8).value = '';
    subRow.getCell(9).value = '';
    subRow.getCell(10).value = 'BIAYA (RP):';
    subRow.getCell(11).value = sec.totalBiaya;

    for (let c = 1; c <= 11; c++) {
      const cell = subRow.getCell(c);
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0E1B36' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0F2FE' } };
      cell.alignment = {
        vertical: 'middle',
        horizontal: c === 1 ? 'left' : c === 5 || c === 6 || c === 7 || c === 11 ? 'right' : 'center',
        indent: c === 1 ? 1 : 0,
      };
      if (c === 5 || c === 6 || c === 7) {
        cell.numFmt = '#,##0.##';
      } else if (c === 11) {
        cell.numFmt = '"Rp "#,##0';
      }
      cell.border = {
        top: darkThin,
        bottom: darkMedium,
        left: lightBorder,
        right: lightBorder,
      };
    }
    currentRow += 1;

    // Spasi antar seksi
    const spacerCount = secIdx < config.sections.length - 1 ? 2 : 1;
    for (let s = 0; s < spacerCount; s++) {
      sheet.getRow(currentRow).height = 12;
      currentRow += 1;
    }
  });

  // GRAND TOTAL Row
  const grandRow = sheet.getRow(currentRow);
  grandRow.height = 25;
  sheet.mergeCells(currentRow, 1, currentRow, 4);
  grandRow.getCell(1).value = 'GRAND TOTAL KESELURUHAN';
  grandRow.getCell(5).value = config.grandBongkar;
  grandRow.getCell(6).value = config.grandMuat;
  grandRow.getCell(7).value = config.grandTotalZak;
  grandRow.getCell(8).value = '';
  grandRow.getCell(9).value = '';
  grandRow.getCell(10).value = 'TOTAL TAGIHAN:';
  grandRow.getCell(11).value = config.grandTotalBiaya;
  for (let c = 1; c <= 11; c++) {
    const cell = grandRow.getCell(c);
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FF0E1B36' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: c === 1 ? 'left' : c === 5 || c === 6 || c === 7 || c === 11 ? 'right' : 'center',
      indent: c === 1 ? 1 : 0,
    };
    if (c === 5 || c === 6 || c === 7) {
      cell.numFmt = '#,##0.##';
    } else if (c === 11) {
      cell.numFmt = '"Rp "#,##0';
    }
    cell.border = {
      top: darkMedium,
      bottom: { style: 'double', color: { argb: 'FF0E1B36' } },
      left: lightBorder,
      right: lightBorder,
    };
  }
  currentRow += 1;

  // Spasi sebelum tanda tangan
  sheet.getRow(currentRow).height = 14;
  currentRow += 1;

  // Blok Tanda Tangan (Dibuat Oleh / Menyetujui / Penerima)
  const sigTopRow = sheet.getRow(currentRow);
  sigTopRow.height = 18;
  sheet.mergeCells(currentRow, 1, currentRow, 4);
  sheet.mergeCells(currentRow, 5, currentRow, 9);
  sheet.mergeCells(currentRow, 10, currentRow, 11);
  sigTopRow.getCell(1).value = 'Dibuat Oleh,';
  sigTopRow.getCell(5).value = 'Menyetujui,';
  sigTopRow.getCell(10).value = 'Penerima,';
  [1, 5, 10].forEach((c) => {
    const cell = sigTopRow.getCell(c);
    cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });
  currentRow += 1;

  const sigRoleRow = sheet.getRow(currentRow);
  sigRoleRow.height = 18;
  sheet.mergeCells(currentRow, 1, currentRow, 4);
  sheet.mergeCells(currentRow, 5, currentRow, 9);
  sheet.mergeCells(currentRow, 10, currentRow, 11);
  sigRoleRow.getCell(1).value = 'Admin Gudang';
  sigRoleRow.getCell(5).value = 'Kepala Gudang';
  sigRoleRow.getCell(10).value = 'TKBM';
  [1, 5, 10].forEach((c) => {
    const cell = sigRoleRow.getCell(c);
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });
  currentRow += 1;

  // Ruang kosong tanda tangan (4 baris)
  for (let b = 0; b < 4; b++) {
    sheet.getRow(currentRow).height = 18;
    currentRow += 1;
  }

  const sigNameRow = sheet.getRow(currentRow);
  sigNameRow.height = 20;
  sheet.mergeCells(currentRow, 1, currentRow, 4);
  sheet.mergeCells(currentRow, 5, currentRow, 9);
  sheet.mergeCells(currentRow, 10, currentRow, 11);
  sigNameRow.getCell(1).value = `(${config.signatories.adminGudang.trim() || 'ADMIN GUDANG'})`;
  sigNameRow.getCell(5).value = `( ${config.signatories.kepalaGudang.trim() || 'KEPALA GUDANG'} )`;
  sigNameRow.getCell(10).value = `(${config.signatories.tkbm.trim() || 'TKBM'} )`;
  [1, 5, 10].forEach((c) => {
    const cell = sigNameRow.getCell(c);
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  link.click();
  URL.revokeObjectURL(url);
}
