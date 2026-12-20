export const KG_PER_ZAK = 25;
export const TARIF_PEMBAYARAN_PER_ZAK = 130;

export type StockJenis = 'Bukit' | 'Alokasi' | 'Tokoplas';
export type ScheduleStatus = 'Terjadwal' | 'Dalam Antrian' | 'Selesai';
export type QueueStatus = 'Menunggu' | 'Proses' | 'Selesai';
export type QueueType = 'Bongkar' | 'Muat';
export type InspectionCategory =
  | 'APAR'
  | 'FORKLIFT'
  | 'GENSET'
  | 'MESIN_WRAPP'
  | 'BANGUNAN'
  | 'KEBERSIHAN';
export type InspectionStatus = 'Layak' | 'Perlu Perbaikan' | 'Tidak Layak' | 'Belum Dicek';
export type InspectionResultStatus = 'Layak' | 'Perlu Perbaikan' | 'Tidak Layak';

export type InspectionFrequency = 'Harian' | 'Mingguan' | 'Bulanan';

export type ConsumableCategory =
  | 'SOLAR'
  | 'PLASTIK_WRAPP'
  | 'PALLET_BIL'
  | 'PALLET_EX_IMPORT';

export type FuelEfficiencyStatus = 'Irit' | 'Normal' | 'Boros';

export type UserRole =
  | 'KEPALA_GUDANG'
  | 'WAKIL_KEPALA'
  | 'ADMIN'
  | 'FORKLIFT'
  | 'KERANI'
  | 'OB'
  | 'SATPAM'
  | 'VENDOR_KEBERSIHAN'
  | 'VENDOR_SECURITY';

export type MenuId =
  | 'dashboard'
  | 'stok-fifo'
  | 'kartu-stok-barang'
  | 'stok-opname'
  | 'barcode-center'
  | 'laporan-bulanan'
  | 'pemakaian-solar'
  | 'kartu-stok-operasional'
  | 'antrian-bongkar-muat'
  | 'jadwal-bongkar'
  | 'barang-masuk'
  | 'jadwal-muatan'
  | 'barang-keluar'
  | 'retur-barang'
  | 'rincian-transaksi'
  | 'over-stapel'
  | 'pembayaran'
  | 'master-sku'
  | 'master-lokasi'
  | 'master-lot'
  | 'master-customer'
  | 'cek-apar'
  | 'cek-forklift'
  | 'cek-genset'
  | 'cek-mesin-wrapp'
  | 'cek-bangunan'
  | 'cek-kebersihan'
  | 'kpi-karyawan'
  | 'cuti-ijin'
  | 'perawatan-unit'
  | 'inventory-p3k'
  | 'inventory-alat-chemical'
  | 'vendor-kebersihan'
  | 'vendor-security'
  | 'audit-trail'
  | 'ganti-password';

export interface WorkspaceDoc {
  id: string;
  ownerId: string;
  name: string;
  seeded: boolean;
  mesinWrappSeeded?: boolean;
  consumableSeeded?: boolean;
  customersSeeded?: boolean;
}

export interface MasterCustomer {
  id: string;
  ownerId: string;
  namaCustomer: string;
  catatan?: string;
  sumber?: 'Barang Keluar' | 'Manual';
}

export interface MasterSku {
  id: string;
  ownerId: string;
  kodeSku: string;
  namaBarang: string;
  grade: string;
  asalPemasok: string;
}

export interface MasterLocation {
  id: string;
  ownerId: string;
  kodeArea: string;
  area: string;
  kapasitasMaksimalZak: number;
}

export interface LotBreakdownItem {
  lot: string;
  jumlahZak: number;
  lokasiKode: string;
  lokasiArea?: string;
  isMixedLot?: boolean;
  lotList?: string[];
}

export interface StockBatch {
  id: string;
  ownerId: string;
  tanggalMasuk: string;
  urutanMasuk: number;
  kodeSku: string;
  namaBarang: string;
  grade: string;
  jumlahZakAwal: number;
  sisaZak: number;
  sisaKg: number;
  lot: string;
  lotDetails?: LotBreakdownItem[];
  asalPemasok: string;
  noPoSuratJalan: string;
  lokasiKode: string;
  lokasiArea: string;
  checker: string;
  timbanganKg: number;
  jenis: StockJenis;
  catatan: string;
  noTransaksiSage?: string;
  status: 'Tersedia' | 'Habis';
}

export interface UnloadSchedule {
  id: string;
  ownerId: string;
  tanggal: string;
  noTransaksiSage?: string;
  kodeSku: string;
  namaBarang: string;
  grade: string;
  asalPemasok: string;
  jumlahZak: number;
  jumlahKg: number;
  noPoSuratJalan: string;
  jenis: StockJenis;
  transporter: string;
  noMobil: string;
  namaSopir: string;
  catatan: string;
  status: ScheduleStatus;
  queueId: string;
  diisiOlehJabatan?: string;
}

export interface LoadSchedule {
  id: string;
  ownerId: string;
  tanggal: string;
  noDo: string;
  kodeSku: string;
  namaBarang: string;
  namaCustomer: string;
  jumlahZak: number;
  jumlahKg: number;
  jenis: StockJenis;
  transporter: string;
  noMobil: string;
  namaSopir: string;
  catatan: string;
  status: ScheduleStatus;
  queueId: string;
  diisiOlehJabatan?: string;
}

export interface DockQueue {
  id: string;
  ownerId: string;
  tipe: QueueType;
  referensiId: string;
  noDokumen: string;
  tanggal: string;
  kodeSku: string;
  namaBarang: string;
  pihakTerkait: string;
  jumlahZak: number;
  jumlahKg: number;
  jenis: StockJenis;
  transporter: string;
  noMobil: string;
  namaSopir: string;
  jamMasuk: string;
  jamKeluar: string;
  petugasSatpam: string;
  status: QueueStatus;
  diisiOlehJabatan?: string;
}

export interface InboundLog {
  id: string;
  ownerId: string;
  tanggalMasuk: string;
  noTransaksiSage: string;
  kodeSku: string;
  namaBarang: string;
  grade: string;
  jumlahZak: number;
  jumlahKg: number;
  lot: string;
  lotDetails?: LotBreakdownItem[];
  asalPemasok: string;
  noPoSuratJalan: string;
  lokasi: string;
  checker: string;
  timbangan: number;
  jenis: StockJenis;
  catatan: string;
  unloadScheduleId: string;
  batchId: string;
  batchIds?: string[];
  diisiOlehJabatan?: string;
}

export interface OutboundLog {
  id: string;
  ownerId: string;
  tanggalKeluar: string;
  noDo: string;
  kodeSku: string;
  namaBarang: string;
  jumlahZak: number;
  jumlahKg: number;
  namaCustomer: string;
  lokasi: string;
  lot: string;
  lotDetails?: LotBreakdownItem[];
  checker: string;
  jenis: StockJenis;
  metodePengambilan: 'FIFO Otomatis' | 'Request Lokasi';
  loadScheduleId: string;
  batchId: string;
  jamMulai?: string;
  jamSelesai?: string;
  transporter?: string;
  noMobil?: string;
  namaSopir?: string;
  diisiOlehJabatan?: string;
}

export type StockOpnameStatus = 'Sesuai' | 'Kurang' | 'Lebih';

export interface StockOpnameLog {
  id: string;
  ownerId: string;
  tanggalOpname: string;
  batchId: string;
  kodeSku: string;
  namaBarang: string;
  lot: string;
  lokasiKode: string;
  jenis: StockJenis;
  stokSistemZak: number;
  stokFisikZak: number;
  selisihZak: number;
  selisihKg: number;
  status: StockOpnameStatus;
  petugas: string;
  sesuaikanStok: boolean;
  catatan: string;
  diisiOlehJabatan?: string;
}

export interface TransactionDetail {
  id: string;
  ownerId: string;
  tanggal: string;
  noTransaksiSage: string;
  noDo: string;
  kodeSku: string;
  namaBarang: string;
  jumlahZak: number;
  jamMulai: string;
  jamSelesai: string;
  lamaWaktu: string;
  durasiMenit: number;
  kerani: string;
  jenis: StockJenis;
  sumber?: 'Barang Masuk' | 'Barang Keluar' | 'Bongkar' | 'Muat' | 'Manual';
  referensiId?: string;
  diisiOlehJabatan?: string;
  manualOverride?: boolean;
}

export interface OverStapelLog {
  id: string;
  ownerId: string;
  tanggal: string;
  namaBarang: string;
  jumlahZak: number;
  catatan?: string;
  diisiOlehJabatan?: string;
}

export type ReturnReplacementStatus = 'Belum Diganti' | 'Sudah Diganti';

export interface CustomerReturnLog {
  id: string;
  ownerId: string;
  tanggalRetur: string;
  namaCustomer: string;
  noDo: string;
  kodeSku: string;
  namaBarang: string;
  jumlahZak: number;
  jumlahKg: number;
  alasanRetur: string;
  statusPenggantian: ReturnReplacementStatus;
  tanggalDiganti: string;
  catatan: string;
  diisiOlehJabatan?: string;
}

export interface InspectionAsset {
  id: string;
  ownerId: string;
  kategori: InspectionCategory;
  kodeUnit: string;
  namaUnit: string;
  lokasi: string;
  spesifikasi: string;
  tanggalKadaluarsa: string;
  statusKondisi: InspectionStatus;
  tanggalCekTerakhir: string;
  petugasTerakhir: string;
  catatanTerakhir: string;
}

export type InspectionResolutionStatus = 'Terbuka' | 'Selesai';

export interface InspectionPhotoItem {
  fileName: string;
  waktu: string;
  petugas: string;
}

export interface InspectionLog {
  id: string;
  ownerId: string;
  assetId: string;
  kategori: InspectionCategory;
  kodeUnit: string;
  namaUnit: string;
  tanggalCek: string;
  petugas: string;
  hasilChecklist: string;
  statusKondisi: InspectionResultStatus;
  catatan: string;
  diisiOlehJabatan?: string;
  // Bukti foto temuan / dokumentasi cek (ber-watermark otomatis, multi-foto)
  fotoTemuanFile?: string;
  fotoTemuanWaktu?: string;
  fotoTemuanPetugas?: string;
  fotoTemuanList?: InspectionPhotoItem[];
  // Tindak lanjut & foto penyelesaian (ber-watermark otomatis, multi-foto)
  statusPenyelesaian?: InspectionResolutionStatus;
  tanggalPenyelesaian?: string;
  petugasPenyelesaian?: string;
  catatanPenyelesaian?: string;
  fotoPenyelesaianFile?: string;
  fotoPenyelesaianWaktu?: string;
  fotoPenyelesaianList?: InspectionPhotoItem[];
  diisiOlehJabatanPenyelesaian?: string;
}

export interface FuelUsageLog {
  id: string;
  ownerId: string;
  unitType: 'FORKLIFT' | 'GENSET';
  assetId: string;
  kodeUnit: string;
  namaUnit: string;
  tanggal: string;
  hmAwal: number;
  hmAkhir: number;
  jamJalan: number;
  solarLiter: number;
  konsumsiPerJam: number;
  standarMaxLiterPerJam: number;
  statusEfisiensi: FuelEfficiencyStatus;
  operator: string;
  keterangan: string;
  consumableLogId?: string;
  diisiOlehJabatan?: string;
}

export interface ConsumableStockLog {
  id: string;
  ownerId: string;
  kategori: ConsumableCategory;
  tanggal: string;
  tipe: 'Masuk' | 'Keluar';
  jumlah: number;
  satuan: string;
  saldoSetelah: number;
  referensiUnit: string;
  pic: string;
  keterangan: string;
  fuelLogId?: string;
  diisiOlehJabatan?: string;
}

export const CONSUMABLE_META: Record<
  ConsumableCategory,
  { label: string; satuan: string; minAlert: number }
> = {
  SOLAR: { label: 'Solar (BBM)', satuan: 'Liter', minAlert: 200 },
  PLASTIK_WRAPP: { label: 'Plastik Wrapp', satuan: 'Roll', minAlert: 10 },
  PALLET_BIL: { label: 'Pallet Bil', satuan: 'Pcs', minAlert: 30 },
  PALLET_EX_IMPORT: { label: 'Pallet Ex Import', satuan: 'Pcs', minAlert: 30 },
};

export const INSPECTION_SCHEDULE_META: Record<
  InspectionCategory,
  { frequency: InspectionFrequency; label: string; description: string }
> = {
  FORKLIFT: {
    frequency: 'Harian',
    label: 'Pengecekan Harian',
    description: 'Wajib dicek setiap hari sebelum operasional forklift',
  },
  KEBERSIHAN: {
    frequency: 'Harian',
    label: 'Pengecekan Harian',
    description: 'Wajib dicek setiap hari oleh tim kebersihan',
  },
  MESIN_WRAPP: {
    frequency: 'Mingguan',
    label: 'Pengecekan Mingguan',
    description: 'Wajib dicek minimal 1x setiap minggu oleh Kerani',
  },
  BANGUNAN: {
    frequency: 'Mingguan',
    label: 'Pengecekan Mingguan',
    description: 'Wajib dicek minimal 1x setiap minggu oleh Kerani',
  },
  GENSET: {
    frequency: 'Mingguan',
    label: 'Pengecekan Mingguan',
    description: 'Wajib dicek rutin setiap minggu oleh Operator Forklift',
  },
  APAR: {
    frequency: 'Bulanan',
    label: 'Pengecekan Bulanan',
    description: 'Wajib dicek minimal 1x setiap bulan oleh Security',
  },
};

export interface LocationSeedSpec {
  kodeArea: string;
  area: string;
  kapasitasMaksimalZak: number;
}

export interface AssetSeedSpec {
  kategori: InspectionCategory;
  kodeUnit: string;
  namaUnit: string;
  lokasi: string;
  spesifikasi: string;
  tanggalKadaluarsa: string;
}

export const WAREHOUSE_AREAS = [
  'Gudang A',
  'Gudang B',
  'Gudang C',
  'Gudang D',
  'Gudang E',
  'Gudang F',
  'Gudang G',
  'Gudang H',
  'Perbaikan',
  'Karantina',
] as const;

function buildRange(prefix: string, area: string, count: number, cap: number): LocationSeedSpec[] {
  return Array.from({ length: count }, (_, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    return {
      kodeArea: `${prefix}${num}`,
      area,
      kapasitasMaksimalZak: cap,
    };
  });
}

// Total 125 lokasi sesuai spesifikasi: A01-A16, B01-B20, C01-C19, D01-D16, E01-E16, F01-F11, G01-G05, H01-H12, PB01-PB05, KR01-KR05
export const DEFAULT_LOCATIONS_TEMPLATE: LocationSeedSpec[] = [
  ...buildRange('A', 'Gudang A', 16, 400),
  ...buildRange('B', 'Gudang B', 20, 400),
  ...buildRange('C', 'Gudang C', 19, 400),
  ...buildRange('D', 'Gudang D', 16, 400),
  ...buildRange('E', 'Gudang E', 16, 400),
  ...buildRange('F', 'Gudang F', 11, 350),
  ...buildRange('G', 'Gudang G', 5, 300),
  ...buildRange('H', 'Gudang H', 12, 350),
  ...buildRange('PB', 'Perbaikan', 5, 200),
  ...buildRange('KR', 'Karantina', 5, 200),
];

export const DEFAULT_SKUS_TEMPLATE: Array<Omit<MasterSku, 'id' | 'ownerId'>> = [
  { kodeSku: 'SKU-PP-HI10', namaBarang: 'Polipropilena Homopolimer HI10', grade: 'Prime A', asalPemasok: 'PT Chandra Asri' },
  { kodeSku: 'SKU-PE-HD52', namaBarang: 'HDPE Injection Molding HD52', grade: 'Prime A', asalPemasok: 'PT Lotte Chemical' },
  { kodeSku: 'SKU-LLDPE-18', namaBarang: 'LLDPE Film Grade 18', grade: 'Standard', asalPemasok: 'PT Bukit Makmur' },
  { kodeSku: 'SKU-PP-COPO', namaBarang: 'Polipropilena Copolymer B01', grade: 'Grade B', asalPemasok: 'Tokoplas Sentral' },
];

const APAR_AREA_ASSIGNMENTS = [
  { area: 'Gudang A', count: 6 },
  { area: 'Gudang B', count: 6 },
  { area: 'Gudang C', count: 6 },
  { area: 'Gudang D', count: 5 },
  { area: 'Gudang E', count: 5 },
  { area: 'Gudang F', count: 4 },
  { area: 'Gudang G', count: 3 },
  { area: 'Gudang H', count: 5 },
  { area: 'Kantor & Pos Security', count: 4 },
  { area: 'Ruang Genset & Bengkel', count: 2 },
];

function buildDefaultAparAssets(): AssetSeedSpec[] {
  const list: AssetSeedSpec[] = [];
  let index = 1;
  for (const grp of APAR_AREA_ASSIGNMENTS) {
    for (let i = 1; i <= grp.count; i++) {
      const code = `APAR-${String(index).padStart(2, '0')}`;
      const isCo2 = index % 7 === 0;
      list.push({
        kategori: 'APAR',
        kodeUnit: code,
        namaUnit: `APAR ${code} (${grp.area})`,
        lokasi: `${grp.area} - Titik ${i}`,
        spesifikasi: isCo2 ? 'CO2 5 Kg' : 'Dry Chemical Powder 6 Kg',
        tanggalKadaluarsa: '2027-08-31',
      });
      index++;
    }
  }
  return list;
}

export const DEFAULT_INSPECTION_ASSETS_TEMPLATE: AssetSeedSpec[] = [
  // 46 Unit APAR
  ...buildDefaultAparAssets(),
  // 3 Unit Forklift
  {
    kategori: 'FORKLIFT',
    kodeUnit: 'FL-01',
    namaUnit: 'Forklift Toyota 3 Ton #1',
    lokasi: 'Gudang A - D',
    spesifikasi: 'Diesel 3.0 Ton Counterbalance',
    tanggalKadaluarsa: '',
  },
  {
    kategori: 'FORKLIFT',
    kodeUnit: 'FL-02',
    namaUnit: 'Forklift Mitsubishi 3 Ton #2',
    lokasi: 'Gudang E - H',
    spesifikasi: 'Diesel 3.0 Ton Counterbalance',
    tanggalKadaluarsa: '',
  },
  {
    kategori: 'FORKLIFT',
    kodeUnit: 'FL-03',
    namaUnit: 'Forklift Electric Reach #3',
    lokasi: 'Loading Dock Utama',
    spesifikasi: 'Electric 2.5 Ton Battery',
    tanggalKadaluarsa: '',
  },
  // 1 Unit Genset
  {
    kategori: 'GENSET',
    kodeUnit: 'GS-01',
    namaUnit: 'Genset Utama Perkins 500 kVA',
    lokasi: 'Rumah Genset Utama',
    spesifikasi: '500 kVA / 3 Phase / Solar',
    tanggalKadaluarsa: '',
  },
  // 2 Unit Mesin Wrapp
  {
    kategori: 'MESIN_WRAPP',
    kodeUnit: 'WRP-01',
    namaUnit: 'Mesin Wrapping Pallet #1',
    lokasi: 'Area Loading Dock 1',
    spesifikasi: 'Semi-Auto Turntable Stretch Wrapper',
    tanggalKadaluarsa: '',
  },
  {
    kategori: 'MESIN_WRAPP',
    kodeUnit: 'WRP-02',
    namaUnit: 'Mesin Wrapping Pallet #2',
    lokasi: 'Area Loading Dock 2',
    spesifikasi: 'Semi-Auto Turntable Stretch Wrapper',
    tanggalKadaluarsa: '',
  },
  // Kelayakan Bangunan: Gudang A - H + Kantor (9 Area)
  ...(['Gudang A', 'Gudang B', 'Gudang C', 'Gudang D', 'Gudang E', 'Gudang F', 'Gudang G', 'Gudang H', 'Kantor Utama'].map(
    (nama, idx) => ({
      kategori: 'BANGUNAN' as const,
      kodeUnit: idx < 8 ? `BGN-${String.fromCharCode(65 + idx)}` : 'BGN-KTR',
      namaUnit: `Struktur & Bangunan ${nama}`,
      lokasi: nama,
      spesifikasi: idx < 8 ? 'Bangunan Gudang Penyimpanan Pallet & Zak' : 'Gedung Administrasi & Operasional',
      tanggalKadaluarsa: '',
    }),
  )),
  // Kebersihan Semua Area
  ...([
    'Gudang A',
    'Gudang B',
    'Gudang C',
    'Gudang D',
    'Gudang E',
    'Gudang F',
    'Gudang G',
    'Gudang H',
    'Area Perbaikan & Karantina',
    'Area Bongkar Muat (Loading Dock)',
    'Kantor, Toilet & Pantry',
    'Pos Security & Halaman Parkir',
  ].map((areaName, idx) => ({
    kategori: 'KEBERSIHAN' as const,
    kodeUnit: `KBR-${String(idx + 1).padStart(2, '0')}`,
    namaUnit: `Kebersihan ${areaName}`,
    lokasi: areaName,
    spesifikasi: 'Lantai, Pallet, Drainase & Bebas Hama',
    tanggalKadaluarsa: '',
  }))),
];

export type KpiPosition =
  | 'WAKIL_KEPALA'
  | 'ADMIN_GUDANG'
  | 'ADMIN_TIMBANGAN'
  | 'CHECKER'
  | 'FORKLIFT'
  | 'SATPAM'
  | 'OB';

export type KpiPredicate = 'Sangat Baik' | 'Baik' | 'Cukup' | 'Perlu Pembinaan';

export interface KpiEmployee {
  id: string;
  ownerId: string;
  nama: string;
  posisi: KpiPosition;
  aliasPencocokan?: string;
  aktif: boolean;
  urutan: number;
  kuotaCutiTahunan?: number;
}

export interface KpiMetricScore {
  id: string;
  label: string;
  bobot: number;
  skor: number;
  catatan?: string;
  otomatis?: boolean;
  infoAktual?: string;
}

export interface KpiEvaluation {
  id: string;
  ownerId: string;
  periode: string; // YYYY-MM
  employeeId: string;
  employeeName: string;
  posisi: KpiPosition;
  metrik: KpiMetricScore[];
  skorAkhir: number;
  predikat: KpiPredicate;
  catatanUmum: string;
  dinilaiOleh: string;
  updatedAt: string;
}

export const KPI_POSITION_META: Record<
  KpiPosition,
  { label: string; headcountTarget: number; order: number }
> = {
  WAKIL_KEPALA: { label: 'Wakil Kepala', headcountTarget: 1, order: 1 },
  ADMIN_GUDANG: { label: 'Admin Gudang', headcountTarget: 1, order: 2 },
  ADMIN_TIMBANGAN: { label: 'Admin Timbangan & SJ', headcountTarget: 1, order: 3 },
  CHECKER: { label: 'Checker', headcountTarget: 2, order: 4 },
  FORKLIFT: { label: 'Operator Forklift', headcountTarget: 2, order: 5 },
  SATPAM: { label: 'Security', headcountTarget: 7, order: 6 },
  OB: { label: 'Kebersihan', headcountTarget: 3, order: 7 },
};

export const KPI_POSITION_LIST: KpiPosition[] = [
  'WAKIL_KEPALA',
  'ADMIN_GUDANG',
  'ADMIN_TIMBANGAN',
  'CHECKER',
  'FORKLIFT',
  'SATPAM',
  'OB',
];

export const DEFAULT_KPI_EMPLOYEES_TEMPLATE: Array<{
  nama: string;
  posisi: KpiPosition;
  urutan: number;
}> = [
  { nama: 'Wakil Kepala', posisi: 'WAKIL_KEPALA', urutan: 1 },
  { nama: 'Admin Gudang', posisi: 'ADMIN_GUDANG', urutan: 2 },
  { nama: 'Admin Timbangan & Surat Jalan', posisi: 'ADMIN_TIMBANGAN', urutan: 3 },
  { nama: 'Checker 1', posisi: 'CHECKER', urutan: 4 },
  { nama: 'Checker 2', posisi: 'CHECKER', urutan: 5 },
  { nama: 'Operator Forklift 1', posisi: 'FORKLIFT', urutan: 6 },
  { nama: 'Operator Forklift 2', posisi: 'FORKLIFT', urutan: 7 },
  { nama: 'Security 1', posisi: 'SATPAM', urutan: 8 },
  { nama: 'Security 2', posisi: 'SATPAM', urutan: 9 },
  { nama: 'Security 3', posisi: 'SATPAM', urutan: 10 },
  { nama: 'Security 4', posisi: 'SATPAM', urutan: 11 },
  { nama: 'Security 5', posisi: 'SATPAM', urutan: 12 },
  { nama: 'Security 6', posisi: 'SATPAM', urutan: 13 },
  { nama: 'Security 7', posisi: 'SATPAM', urutan: 14 },
  { nama: 'Kebersihan 1', posisi: 'OB', urutan: 15 },
  { nama: 'Kebersihan 2', posisi: 'OB', urutan: 16 },
  { nama: 'Kebersihan 3', posisi: 'OB', urutan: 17 },
];

export const DEFAULT_ANNUAL_LEAVE_QUOTA = 12;

export type LeaveType = 'CUTI' | 'IJIN_TELAT' | 'IJIN_TIDAK_MASUK';
export type LeaveStatus = 'Disetujui' | 'Menunggu' | 'Ditolak';

export interface LeaveRecord {
  id: string;
  ownerId: string;
  employeeId: string;
  employeeName: string;
  posisi: KpiPosition;
  tipe: LeaveType;
  tanggalMulai: string; // YYYY-MM-DD
  tanggalSelesai: string; // YYYY-MM-DD
  jumlahHari: number; // 0 untuk IJIN_TELAT, 0.5 untuk setengah hari, atau jumlah hari inklusif
  menitTelat: number; // khusus IJIN_TELAT
  alasan: string;
  status: LeaveStatus;
  dicatatOleh: string;
  updatedAt: string;
}

export const LEAVE_TYPE_META: Record<
  LeaveType,
  { label: string; shortLabel: string; unit: 'hari' | 'menit' }
> = {
  CUTI: { label: 'Cuti Tahunan', shortLabel: 'Cuti', unit: 'hari' },
  IJIN_TELAT: { label: 'Ijin Telat', shortLabel: 'Ijin Telat', unit: 'menit' },
  IJIN_TIDAK_MASUK: { label: 'Ijin Tidak Masuk', shortLabel: 'Tidak Masuk', unit: 'hari' },
};

export const LEAVE_TYPE_LIST: LeaveType[] = ['CUTI', 'IJIN_TELAT', 'IJIN_TIDAK_MASUK'];
export const LEAVE_STATUS_LIST: LeaveStatus[] = ['Disetujui', 'Menunggu', 'Ditolak'];

export type AuditAction =
  | 'TAMBAH'
  | 'UBAH'
  | 'HAPUS'
  | 'PROSES'
  | 'PENYESUAIAN'
  | 'LOGIN'
  | 'LAINNYA';

export interface AuditLogEntry {
  id: string;
  ownerId: string;
  timestamp: string; // ISO
  role: UserRole;
  roleLabel: string;
  modul: string;
  aksi: AuditAction;
  ringkasan: string;
  detail?: string;
}

export type MaintenanceUnitType = 'FORKLIFT' | 'GENSET' | 'MESIN_WRAPP';
export type MaintenanceType =
  | 'Servis Berkala'
  | 'Perbaikan'
  | 'Ganti Sparepart'
  | 'Inspeksi Khusus';

export const MAINTENANCE_TYPE_LIST: MaintenanceType[] = [
  'Servis Berkala',
  'Perbaikan',
  'Ganti Sparepart',
  'Inspeksi Khusus',
];

export const MAINTENANCE_UNIT_TYPES: MaintenanceUnitType[] = [
  'FORKLIFT',
  'GENSET',
  'MESIN_WRAPP',
];

export interface MaintenanceSchedule {
  id: string;
  ownerId: string;
  assetId: string;
  unitType: MaintenanceUnitType;
  kodeUnit: string;
  namaUnit: string;
  intervalHm: number; // misal 250 jam untuk Forklift/Genset, 0 jika berbasis hari
  intervalHari: number; // misal 30 atau 90 hari
  hmServisTerakhir: number;
  tanggalServisTerakhir: string; // YYYY-MM-DD
  catatan: string;
  updatedAt: string;
}

export interface MaintenanceLog {
  id: string;
  ownerId: string;
  assetId: string;
  unitType: MaintenanceUnitType;
  kodeUnit: string;
  namaUnit: string;
  tanggal: string; // YYYY-MM-DD
  jenis: MaintenanceType;
  hmSaatServis: number;
  biaya: number;
  vendorTeknisi: string;
  deskripsi: string;
  catatan: string;
  diisiOlehJabatan: string;
  updatedAt: string;
}

// ============================================================================
// INVENTORY P3K, ALAT & CHEMICAL KEBERSIHAN
// ============================================================================
export type FacilityInventoryCategory =
  | 'P3K'
  | 'ALAT_KEBERSIHAN'
  | 'CHEMICAL_KEBERSIHAN';

export type FacilityItemCondition = 'Baik' | 'Perlu Penggantian' | 'Rusak' | 'Kadaluarsa';

export const FACILITY_INVENTORY_CATEGORIES: FacilityInventoryCategory[] = [
  'P3K',
  'ALAT_KEBERSIHAN',
  'CHEMICAL_KEBERSIHAN',
];

export const P3K_CATEGORIES: FacilityInventoryCategory[] = ['P3K'];

export const ALAT_CHEMICAL_CATEGORIES: FacilityInventoryCategory[] = [
  'ALAT_KEBERSIHAN',
  'CHEMICAL_KEBERSIHAN',
];

export const FACILITY_INVENTORY_CONDITION_LIST: FacilityItemCondition[] = [
  'Baik',
  'Perlu Penggantian',
  'Rusak',
  'Kadaluarsa',
];

export const FACILITY_INVENTORY_META: Record<
  FacilityInventoryCategory,
  { label: string; shortLabel: string; hasExpiry: boolean; defaultUnit: string }
> = {
  P3K: {
    label: 'P3K & Kesehatan',
    shortLabel: 'P3K',
    hasExpiry: true,
    defaultUnit: 'pcs',
  },
  ALAT_KEBERSIHAN: {
    label: 'Alat Kebersihan',
    shortLabel: 'Alat Kebersihan',
    hasExpiry: false,
    defaultUnit: 'unit',
  },
  CHEMICAL_KEBERSIHAN: {
    label: 'Chemical Kebersihan',
    shortLabel: 'Chemical',
    hasExpiry: true,
    defaultUnit: 'botol',
  },
};

export interface FacilityInventoryItem {
  id: string;
  ownerId: string;
  kodeBarang: string;
  namaBarang: string;
  kategori: FacilityInventoryCategory;
  satuan: string;
  stokSaatIni: number;
  stokMinimum: number;
  lokasi: string;
  kondisi: FacilityItemCondition;
  tanggalKadaluarsa: string; // YYYY-MM-DD atau ''
  keterangan: string;
  updatedAt: string;
}

export interface FacilityInventoryLog {
  id: string;
  ownerId: string;
  itemId: string;
  kodeBarang: string;
  namaBarang: string;
  kategori: FacilityInventoryCategory;
  satuan: string;
  tanggal: string; // YYYY-MM-DD
  tipe: 'Masuk' | 'Keluar' | 'Penyesuaian';
  jumlah: number;
  stokSebelum: number;
  stokSesudah: number;
  lokasi: string;
  pic: string;
  keterangan: string;
  diisiOlehJabatan: string;
  createdAt: string;
}

export const DEFAULT_FACILITY_INVENTORY_TEMPLATE: Array<{
  kodeBarang: string;
  namaBarang: string;
  kategori: FacilityInventoryCategory;
  satuan: string;
  stokMinimum: number;
  lokasi: string;
}> = [
  { kodeBarang: 'P3K-01', namaBarang: 'Kotak P3K Tipe A Lengkap', kategori: 'P3K', satuan: 'box', stokMinimum: 2, lokasi: 'Kantor & Pos Security' },
  { kodeBarang: 'P3K-02', namaBarang: 'Kasa Steril Terbungkus', kategori: 'P3K', satuan: 'box', stokMinimum: 5, lokasi: 'Kotak P3K' },
  { kodeBarang: 'P3K-03', namaBarang: 'Povidone Iodine (Betadine)', kategori: 'P3K', satuan: 'botol', stokMinimum: 3, lokasi: 'Kotak P3K' },
  { kodeBarang: 'P3K-04', namaBarang: 'Plester Luka & Perban Gulung', kategori: 'P3K', satuan: 'pack', stokMinimum: 4, lokasi: 'Kotak P3K' },
  { kodeBarang: 'P3K-05', namaBarang: 'Alkohol 70% Antiseptik', kategori: 'P3K', satuan: 'botol', stokMinimum: 2, lokasi: 'Kotak P3K' },
  { kodeBarang: 'ALT-01', namaBarang: 'Sapu Ijuk / Sapu Lantai', kategori: 'ALAT_KEBERSIHAN', satuan: 'unit', stokMinimum: 4, lokasi: 'Ruang Kebersihan' },
  { kodeBarang: 'ALT-02', namaBarang: 'Alat Pel Lantai (Mop Set)', kategori: 'ALAT_KEBERSIHAN', satuan: 'set', stokMinimum: 3, lokasi: 'Ruang Kebersihan' },
  { kodeBarang: 'ALT-03', namaBarang: 'Pengki / Serok Sampah', kategori: 'ALAT_KEBERSIHAN', satuan: 'unit', stokMinimum: 3, lokasi: 'Ruang Kebersihan' },
  { kodeBarang: 'ALT-04', namaBarang: 'Ember & Wiper Karet', kategori: 'ALAT_KEBERSIHAN', satuan: 'set', stokMinimum: 2, lokasi: 'Ruang Kebersihan' },
  { kodeBarang: 'ALT-05', namaBarang: 'Sarung Tangan Karet & Masker', kategori: 'ALAT_KEBERSIHAN', satuan: 'pack', stokMinimum: 3, lokasi: 'Ruang Kebersihan' },
  { kodeBarang: 'CHM-01', namaBarang: 'Cairan Pembersih Lantai (Floor Cleaner)', kategori: 'CHEMICAL_KEBERSIHAN', satuan: 'jerigen', stokMinimum: 2, lokasi: 'Gudang Kebersihan' },
  { kodeBarang: 'CHM-02', namaBarang: 'Sabun Cuci Tangan (Hand Soap)', kategori: 'CHEMICAL_KEBERSIHAN', satuan: 'liter', stokMinimum: 3, lokasi: 'Toilet & Wastafel' },
  { kodeBarang: 'CHM-03', namaBarang: 'Disinfektan Area & Toilet', kategori: 'CHEMICAL_KEBERSIHAN', satuan: 'liter', stokMinimum: 2, lokasi: 'Gudang Kebersihan' },
  { kodeBarang: 'CHM-04', namaBarang: 'Pembersih Kaca (Glass Cleaner)', kategori: 'CHEMICAL_KEBERSIHAN', satuan: 'botol', stokMinimum: 2, lokasi: 'Kantor & Pos Security' },
];



