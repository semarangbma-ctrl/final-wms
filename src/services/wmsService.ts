import { allocateFifoStock, FifoAllocationItem, FifoRecommendResult } from '../lib/fifoEngine';
import {
  AuditLogEntry,
  ConsumableCategory,
  ConsumableStockLog,
  CustomerReturnLog,
  DockQueue,
  FacilityInventoryCategory,
  FacilityInventoryItem,
  FacilityInventoryLog,
  FacilityItemCondition,
  FuelUsageLog,
  InboundLog,
  InspectionAsset,
  InspectionCategory,
  InspectionLog,
  InspectionResultStatus,
  KpiEmployee,
  KpiEvaluation,
  KpiMetricScore,
  KpiPosition,
  LeaveRecord,
  LeaveStatus,
  LeaveType,
  LoadSchedule,
  MaintenanceLog,
  MaintenanceSchedule,
  MaintenanceType,
  MasterCustomer,
  MasterLocation,
  MasterSku,
  MenuId,
  OutboundLog,
  OverStapelLog,
  StockBatch,
  StockJenis,
  StockOpnameLog,
  TransactionDetail,
  UnloadSchedule,
  UserRole,
  WorkspaceDoc,
} from '../types/wms';

declare global {
  interface GoogleScriptRunBuilder {
    withSuccessHandler: (cb: (result: unknown) => void) => GoogleScriptRunBuilder;
    withFailureHandler: (cb: (err: Error) => void) => GoogleScriptRunBuilder;
    wmsDispatch?: (requestJson: string) => void;
  }

  interface Window {
    google?: {
      script?: {
        run?: GoogleScriptRunBuilder;
      };
    };
  }
}

export interface WmsDataset {
  workspace: WorkspaceDoc | null;
  skus: MasterSku[];
  locations: MasterLocation[];
  customers?: MasterCustomer[];
  stockBatches: StockBatch[];
  unloadSchedules: UnloadSchedule[];
  loadSchedules: LoadSchedule[];
  dockQueues: DockQueue[];
  inboundLogs: InboundLog[];
  outboundLogs: OutboundLog[];
  transactionDetails: TransactionDetail[];
  inspectionAssets: InspectionAsset[];
  inspectionLogs: InspectionLog[];
  fuelUsageLogs: FuelUsageLog[];
  consumableStockLogs: ConsumableStockLog[];
  stockOpnameLogs: StockOpnameLog[];
  overStapelLogs: OverStapelLog[];
  customerReturns?: CustomerReturnLog[];
  kpiEmployees?: KpiEmployee[];
  kpiEvaluations?: KpiEvaluation[];
  leaveRecords?: LeaveRecord[];
  auditLogs?: AuditLogEntry[];
  maintenanceSchedules?: MaintenanceSchedule[];
  maintenanceLogs?: MaintenanceLog[];
  facilityInventoryItems?: FacilityInventoryItem[];
  facilityInventoryLogs?: FacilityInventoryLog[];
}

export interface AuthSession {
  token: string;
  role: UserRole;
  label: string;
  userName: string;
  allowedMenus: MenuId[];
  canChangePassword: boolean;
  recoveryCode?: string;
}

export interface ProtectedRoleStatus {
  configured: boolean;
  viaEnv: boolean;
  needsSetup: boolean;
  hasRecoveryCode?: boolean;
}

export type ProtectedRole = 'KEPALA_GUDANG' | 'WAKIL_KEPALA' | 'ADMIN';

export interface AuthStatusResponse {
  protectedRoles: {
    KEPALA_GUDANG: ProtectedRoleStatus;
    WAKIL_KEPALA: ProtectedRoleStatus;
    ADMIN: ProtectedRoleStatus;
  };
}

const SESSION_STORAGE_KEY = 'bma_wms_session_v1';
const DATASET_CACHE_PREFIX = 'bma_wms_dataset_v1_';
const CREDENTIAL_VERIFY_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/setup',
  '/api/auth/change-password',
  '/api/auth/recovery-code',
  '/api/auth/forgot-password',
]);

function readStoredSession(): AuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed || typeof parsed.token !== 'string' || !parsed.token || !parsed.role) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredSession(session: AuthSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
      return;
    }
    // Never persist one-time recoveryCode in browser storage
    const safeSession: AuthSession = {
      token: session.token,
      role: session.role,
      label: session.label,
      userName: session.userName || '',
      allowedMenus: session.allowedMenus,
      canChangePassword: session.canChangePassword,
    };
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(safeSession));
  } catch {
    // ignore quota / privacy mode errors
  }
}

export function getSavedAuthSession(): AuthSession | null {
  const saved = readStoredSession();
  if (saved) {
    activeAuthToken = saved.token;
  }
  return saved;
}

export function getCachedDataset(role: UserRole): WmsDataset | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${DATASET_CACHE_PREFIX}${role}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WmsDataset;
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.stockBatches)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveCachedDataset(role: UserRole, ds: WmsDataset): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${DATASET_CACHE_PREFIX}${role}`, JSON.stringify(ds));
  } catch {
    // ignore storage quota errors
  }
}

export function clearCachedDataset(): void {
  if (typeof window === 'undefined') return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(DATASET_CACHE_PREFIX)) keys.push(k);
    }
    keys.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // ignore
  }
}

// Inisialisasi token dari sesi tersimpan agar refresh halaman tidak logout otomatis
let activeAuthToken: string | null = readStoredSession()?.token ?? null;
let unauthorizedHandler: (() => void) | null = null;
let freshDatasetCache: { data: WmsDataset; expiresAt: number } | null = null;
let inFlightStateRequest: Promise<WmsDataset> | null = null;
const datasetListeners = new Set<(ds: WmsDataset) => void>();

export function subscribeDatasetUpdates(listener: (ds: WmsDataset) => void): () => void {
  datasetListeners.add(listener);
  return () => {
    datasetListeners.delete(listener);
  };
}

function captureDatasetFromResponse(body: unknown): void {
  if (body && typeof body === 'object' && 'dataset' in body) {
    const ds = (body as { dataset?: WmsDataset }).dataset;
    if (ds && typeof ds === 'object' && Array.isArray(ds.stockBatches)) {
      freshDatasetCache = { data: ds, expiresAt: Date.now() + 15000 };
      const saved = readStoredSession();
      if (saved) saveCachedDataset(saved.role, ds);
      datasetListeners.forEach((listener) => listener(ds));
    }
  }
}

export function setAuthToken(token: string | null): void {
  activeAuthToken = token;
}

export function getAuthToken(): string | null {
  return activeAuthToken;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

function shouldLogoutOn401(url: string, body: { code?: string; error?: string }): boolean {
  const pathOnly = url.split('?')[0];
  if (CREDENTIAL_VERIFY_PATHS.has(pathOnly)) {
    // Jangan logout jika user hanya salah ketik password lama / kode pemulihan
    return false;
  }
  if (body.code === 'SESSION_INVALID') return true;
  if (!pathOnly.startsWith('/api/auth/')) return true;
  return false;
}

const inspectionPhotoBlobCache = new Map<string, string>();
const inspectionPhotoInFlight = new Map<string, Promise<string>>();

export function clearInspectionPhotoCache(): void {
  inspectionPhotoBlobCache.forEach((url) => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  });
  inspectionPhotoBlobCache.clear();
  inspectionPhotoInFlight.clear();
}

export async function fetchInspectionPhotoBlobUrl(fileName: string): Promise<string> {
  if (!/^insp-photo-[a-f0-9]{24}\.jpg$/.test(fileName)) {
    throw new Error('Nama file foto tidak valid.');
  }
  const cached = inspectionPhotoBlobCache.get(fileName);
  if (cached) return cached;

  const existing = inspectionPhotoInFlight.get(fileName);
  if (existing) return existing;

  const promise = (async () => {
    const headers: Record<string, string> = {};
    if (activeAuthToken) {
      headers.Authorization = `Bearer ${activeAuthToken}`;
    }
    const res = await fetch(`/api/wms/inspection-photos/${encodeURIComponent(fileName)}`, {
      headers,
    });
    if (res.status === 401) {
      clearLocalSessionAndNotify();
      throw new Error('Sesi berakhir. Silakan login kembali.');
    }
    if (!res.ok) {
      throw new Error('Foto tidak dapat dimuat.');
    }
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.startsWith('image/jpeg')) {
      throw new Error('Format respons foto tidak valid.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    inspectionPhotoBlobCache.set(fileName, url);
    return url;
  })();

  inspectionPhotoInFlight.set(fileName, promise);
  try {
    return await promise;
  } finally {
    inspectionPhotoInFlight.delete(fileName);
  }
}

export async function fetchInspectionPhotoBase64(fileName: string): Promise<{
  base64: string;
  width: number;
  height: number;
}> {
  const blobUrl = await fetchInspectionPhotoBlobUrl(fileName);
  const res = await fetch(blobUrl);
  const blob = await res.blob();
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Gagal membaca data foto.'));
    reader.readAsDataURL(blob);
  });
  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : '';
  const dims = await new Promise<{ width: number; height: number }>((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 400, height: img.naturalHeight || 300 });
    img.onerror = () => resolve({ width: 400, height: 300 });
    img.src = blobUrl;
  });
  return { base64, width: dims.width, height: dims.height };
}

function clearLocalSessionAndNotify(): void {
  activeAuthToken = null;
  freshDatasetCache = null;
  inFlightStateRequest = null;
  clearInspectionPhotoCache();
  writeStoredSession(null);
  unauthorizedHandler?.();
}

export function isGoogleAppsScriptEnv(): boolean {
  return typeof window !== 'undefined' && typeof window.google?.script?.run?.wmsDispatch === 'function';
}

function invokeGas<T>(action: string, payload?: unknown): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const runner = window.google?.script?.run;
    if (!runner || typeof runner.wmsDispatch !== 'function') {
      reject(new Error('Lingkungan Google Apps Script tidak terdeteksi.'));
      return;
    }

    const requestJson = JSON.stringify({
      action,
      token: activeAuthToken || '',
      payload: payload ?? {},
    });

    runner
      .withSuccessHandler((raw) => {
        try {
          const parsed = (typeof raw === 'string' ? JSON.parse(raw) : raw) as T & {
            __error?: boolean;
            status?: number;
            error?: string;
            code?: string;
          };
          if (parsed && parsed.__error) {
            const isCredAction =
              action === 'auth:login' ||
              action === 'auth:setup' ||
              action === 'auth:changePassword' ||
              action === 'auth:generateRecoveryCode' ||
              action === 'auth:forgotPassword';
            if (parsed.status === 401 && activeAuthToken && !isCredAction) {
              clearLocalSessionAndNotify();
            }
            reject(new Error(parsed.error || 'Terjadi kesalahan pada Google Apps Script.'));
            return;
          }
          captureDatasetFromResponse(parsed);
          resolve(parsed);
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Gagal membaca respons Google Apps Script.'));
        }
      })
      .withFailureHandler((err) => {
        reject(new Error(err?.message || 'Koneksi ke Google Apps Script gagal.'));
      })
      .wmsDispatch?.(requestJson);
  });
}

async function apiRequest<T>(
  url: string,
  options?: RequestInit,
  gasRoute?: { action: string; payload?: unknown },
): Promise<T> {
  if (isGoogleAppsScriptEnv() && gasRoute) {
    return invokeGas<T>(gasRoute.action, gasRoute.payload);
  }

  const headers = new Headers(options?.headers);
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (activeAuthToken) {
    headers.set('Authorization', `Bearer ${activeAuthToken}`);
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });
  const rawText = await res.text();
  let body = {} as T & { error?: string; code?: string };
  if (rawText.trim()) {
    try {
      body = JSON.parse(rawText) as T & { error?: string; code?: string };
    } catch {
      body = { error: rawText.trim() } as T & { error?: string; code?: string };
    }
  }
  if (res.status === 401 && activeAuthToken && shouldLogoutOn401(url, body)) {
    clearLocalSessionAndNotify();
  }
  if (!res.ok) {
    throw new Error(body.error || `Terjadi kesalahan pada server WMS (HTTP ${res.status}).`);
  }
  captureDatasetFromResponse(body);
  return body;
}

export async function fetchAuthStatus(): Promise<AuthStatusResponse> {
  return apiRequest<AuthStatusResponse>('/api/auth/status', undefined, {
    action: 'auth:status',
  });
}

export async function verifyAndRefreshSession(): Promise<AuthSession | null> {
  const saved = readStoredSession();
  if (!saved) return null;
  if (isGoogleAppsScriptEnv()) {
    activeAuthToken = saved.token;
    return saved;
  }
  try {
    const res = await apiRequest<{
      role: UserRole;
      label: string;
      userName?: string;
      allowedMenus: MenuId[];
      canChangePassword: boolean;
      token?: string;
    }>('/api/auth/me');
    const refreshed: AuthSession = {
      token: res.token || saved.token,
      role: res.role,
      label: res.label,
      userName: res.userName || saved.userName || '',
      allowedMenus: res.allowedMenus,
      canChangePassword: res.canChangePassword,
    };
    activeAuthToken = refreshed.token;
    writeStoredSession(refreshed);
    return refreshed;
  } catch {
    // Jika gagal karena jaringan/timeout/server restart sementara, jangan logout user
    if (!activeAuthToken) return null;
    return saved;
  }
}

export async function loginWithRole(
  role: UserRole,
  userName: string,
  password?: string,
): Promise<AuthSession> {
  const payload = { role, userName: userName.trim(), password };
  const res = await apiRequest<AuthSession>(
    '/api/auth/login',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    {
      action: 'auth:login',
      payload,
    },
  );
  activeAuthToken = res.token;
  writeStoredSession(res);
  return res;
}

export async function setupRolePassword(
  role: ProtectedRole,
  userName: string,
  password: string,
): Promise<AuthSession> {
  const payload = { role, userName: userName.trim(), password };
  const res = await apiRequest<AuthSession>(
    '/api/auth/setup',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    {
      action: 'auth:setup',
      payload,
    },
  );
  activeAuthToken = res.token;
  writeStoredSession(res);
  return res;
}

export async function changeRolePassword(payload: {
  currentPassword?: string;
  newPassword: string;
  targetRole?: ProtectedRole;
}): Promise<void> {
  await apiRequest(
    '/api/auth/change-password',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    {
      action: 'auth:changePassword',
      payload,
    },
  );
}

export async function generateRecoveryCode(payload: {
  currentPassword?: string;
  targetRole?: ProtectedRole;
}): Promise<{ recoveryCode: string }> {
  return apiRequest<{ recoveryCode: string }>(
    '/api/auth/recovery-code',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    {
      action: 'auth:generateRecoveryCode',
      payload,
    },
  );
}

export async function forgotResetPassword(payload: {
  role: ProtectedRole;
  method: 'recovery_code' | 'kepala_gudang_auth';
  verificationCode: string;
  newPassword: string;
}): Promise<{ ok: boolean; newRecoveryCode?: string }> {
  return apiRequest<{ ok: boolean; newRecoveryCode?: string }>(
    '/api/auth/forgot-password',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    {
      action: 'auth:forgotPassword',
      payload,
    },
  );
}

export async function logoutAuth(): Promise<void> {
  try {
    if (activeAuthToken) {
      await apiRequest(
        '/api/auth/logout',
        { method: 'POST' },
        { action: 'auth:logout' },
      );
    }
  } catch {
    // tetap bersihkan sesi lokal walau server sedang offline
  } finally {
    activeAuthToken = null;
    freshDatasetCache = null;
    inFlightStateRequest = null;
    clearInspectionPhotoCache();
    writeStoredSession(null);
    clearCachedDataset();
  }
}

export async function loadAllWmsData(_uid = 'default', forceRefresh = false): Promise<WmsDataset> {
  if (!forceRefresh && freshDatasetCache && Date.now() < freshDatasetCache.expiresAt) {
    return freshDatasetCache.data;
  }
  if (!forceRefresh && inFlightStateRequest) {
    return inFlightStateRequest;
  }
  const req = apiRequest<WmsDataset>('/api/wms/state', undefined, {
    action: 'wms:state',
  })
    .then((ds) => {
      freshDatasetCache = { data: ds, expiresAt: Date.now() + 15000 };
      const saved = readStoredSession();
      if (saved) saveCachedDataset(saved.role, ds);
      return ds;
    })
    .finally(() => {
      if (inFlightStateRequest === req) {
        inFlightStateRequest = null;
      }
    });
  inFlightStateRequest = req;
  return req;
}

export async function seedStandardWmsData(_uid = 'default'): Promise<void> {
  await loadAllWmsData();
}

// --- Master SKU CRUD ---
export async function saveSku(
  _uid: string,
  payload: Omit<MasterSku, 'id' | 'ownerId'>,
  existingId?: string,
): Promise<void> {
  const body = { ...payload, id: existingId };
  await apiRequest(
    '/api/wms/skus',
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    {
      action: 'sku:save',
      payload: body,
    },
  );
}

export async function removeSku(skuId: string): Promise<void> {
  await apiRequest(
    `/api/wms/skus/${encodeURIComponent(skuId)}`,
    {
      method: 'DELETE',
    },
    {
      action: 'sku:delete',
      payload: { id: skuId },
    },
  );
}

// --- Master Lokasi CRUD ---
export async function saveLocation(
  _uid: string,
  payload: Omit<MasterLocation, 'id' | 'ownerId'>,
  existingId?: string,
): Promise<void> {
  const body = { ...payload, id: existingId };
  await apiRequest(
    '/api/wms/locations',
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    {
      action: 'location:save',
      payload: body,
    },
  );
}

export async function removeLocation(locationId: string): Promise<void> {
  await apiRequest(
    `/api/wms/locations/${encodeURIComponent(locationId)}`,
    {
      method: 'DELETE',
    },
    {
      action: 'location:delete',
      payload: { id: locationId },
    },
  );
}

// --- Master Customer CRUD ---
export async function saveCustomer(
  _uid: string,
  payload: { namaCustomer: string; catatan?: string },
  existingId?: string,
): Promise<void> {
  const body = { ...payload, id: existingId };
  await apiRequest(
    '/api/wms/customers',
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    {
      action: 'customer:save',
      payload: body,
    },
  );
}

export async function removeCustomer(customerId: string): Promise<void> {
  await apiRequest(
    `/api/wms/customers/${encodeURIComponent(customerId)}`,
    {
      method: 'DELETE',
    },
    {
      action: 'customer:delete',
      payload: { id: customerId },
    },
  );
}

export async function syncCustomersFromOutbound(): Promise<void> {
  await apiRequest(
    '/api/wms/customers/sync',
    {
      method: 'POST',
    },
    {
      action: 'customer:sync',
    },
  );
}

// --- Jadwal Bongkar + Otomatis Masuk Antrian Bongkar Muat ---
export async function createUnloadScheduleWithQueue(
  _uid: string,
  payload: {
    tanggal: string;
    noTransaksiSage?: string;
    kodeSku: string;
    namaBarang: string;
    grade: string;
    asalPemasok: string;
    jumlahZak: number;
    jumlahKg?: number;
    noPoSuratJalan: string;
    jenis: StockJenis;
    transporter: string;
    noMobil: string;
    namaSopir: string;
    catatan: string;
  },
): Promise<void> {
  await apiRequest(
    '/api/wms/unload-schedules',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    {
      action: 'unload:create',
      payload,
    },
  );
}

export async function deleteUnloadScheduleWithQueue(schedule: UnloadSchedule): Promise<void> {
  await apiRequest(
    `/api/wms/unload-schedules/${encodeURIComponent(schedule.id)}`,
    {
      method: 'DELETE',
    },
    {
      action: 'unload:delete',
      payload: { id: schedule.id },
    },
  );
}

export async function processUnloadToInbound(
  _uid: string,
  schedule: UnloadSchedule,
  form: {
    tanggalMasuk: string;
    noTransaksiSage?: string;
    kodeSku?: string;
    namaBarang?: string;
    grade?: string;
    asalPemasok?: string;
    jumlahZak: number;
    lot: string;
    lokasiKode: string;
    lokasiArea: string;
    lotItems?: Array<{
      lot: string;
      jumlahZak: number;
      lokasiKode: string;
      lokasiArea?: string;
      isMixedLot?: boolean;
      lotList?: string[];
    }>;
    checker: string;
    timbangan: number;
    jenis: StockJenis;
    catatan: string;
    jamMulai?: string;
    jamSelesai?: string;
    kerani?: string;
  },
): Promise<void> {
  await apiRequest(
    `/api/wms/unload-schedules/${encodeURIComponent(schedule.id)}/process`,
    {
      method: 'POST',
      body: JSON.stringify(form),
    },
    {
      action: 'unload:process',
      payload: { id: schedule.id, ...form },
    },
  );
}

export async function createDirectInboundEntry(payload: {
  tanggalMasuk: string;
  noTransaksiSage: string;
  kodeSku: string;
  namaBarang?: string;
  grade?: string;
  asalPemasok?: string;
  noPoSuratJalan: string;
  lotItems: Array<{
    lot: string;
    jumlahZak: number;
    lokasiKode: string;
    lokasiArea?: string;
    isMixedLot?: boolean;
    lotList?: string[];
  }>;
  checker: string;
  timbangan: number;
  jenis: StockJenis;
  catatan: string;
  jamMulai?: string;
  jamSelesai?: string;
  kerani?: string;
}): Promise<void> {
  await apiRequest(
    '/api/wms/inbound-logs',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    {
      action: 'inbound:create',
      payload,
    },
  );
}

export async function updateInboundLog(
  logId: string,
  payload: {
    tanggalMasuk?: string;
    noTransaksiSage?: string;
    kodeSku?: string;
    namaBarang?: string;
    grade?: string;
    asalPemasok?: string;
    noPoSuratJalan?: string;
    checker?: string;
    timbangan?: number;
    jenis?: StockJenis;
    catatan?: string;
    lotItems?: Array<{
      lot: string;
      jumlahZak: number;
      lokasiKode: string;
      lokasiArea?: string;
      isMixedLot?: boolean;
      lotList?: string[];
    }>;
  },
): Promise<void> {
  await apiRequest(
    `/api/wms/inbound-logs/${encodeURIComponent(logId)}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    {
      action: 'inbound:update',
      payload: { id: logId, ...payload },
    },
  );
}

export async function updateInboundLogSage(
  logId: string,
  payload: { noTransaksiSage: string; catatan?: string },
): Promise<void> {
  await updateInboundLog(logId, payload);
}

export async function removeInboundLog(logId: string): Promise<void> {
  await apiRequest(
    `/api/wms/inbound-logs/${encodeURIComponent(logId)}`,
    {
      method: 'DELETE',
    },
    {
      action: 'inbound:delete',
      payload: { id: logId },
    },
  );
}

export async function createDirectOutboundEntry(payload: {
  tanggalKeluar: string;
  noDo: string;
  kodeSku: string;
  namaBarang: string;
  namaCustomer: string;
  jenis: StockJenis;
  metodePengambilan: 'FIFO Otomatis' | 'Request Lokasi';
  allocations: FifoAllocationItem[];
  checker?: string;
  jamMulai?: string;
  jamSelesai?: string;
  transporter?: string;
  noMobil?: string;
  namaSopir?: string;
}): Promise<void> {
  await apiRequest(
    '/api/wms/outbound-logs',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    {
      action: 'outbound:create',
      payload,
    },
  );
}

export async function updateOutboundLog(
  logId: string,
  payload: {
    tanggalKeluar?: string;
    noDo?: string;
    kodeSku?: string;
    namaBarang?: string;
    namaCustomer?: string;
    jumlahZak?: number;
    jumlahKg?: number;
    lokasi?: string;
    lot?: string;
    checker?: string;
    jenis?: StockJenis;
    metodePengambilan?: 'FIFO Otomatis' | 'Request Lokasi';
    jamMulai?: string;
    jamSelesai?: string;
    transporter?: string;
    noMobil?: string;
    namaSopir?: string;
  },
): Promise<void> {
  await apiRequest(
    `/api/wms/outbound-logs/${encodeURIComponent(logId)}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    {
      action: 'outbound:update',
      payload: { id: logId, ...payload },
    },
  );
}

export async function removeOutboundLog(logId: string): Promise<void> {
  await apiRequest(
    `/api/wms/outbound-logs/${encodeURIComponent(logId)}`,
    {
      method: 'DELETE',
    },
    {
      action: 'outbound:delete',
      payload: { id: logId },
    },
  );
}

// --- Jadwal Muatan + FIFO ---
export async function createLoadScheduleWithQueue(
  _uid: string,
  payload: {
    tanggal: string;
    noDo: string;
    kodeSku: string;
    namaBarang: string;
    namaCustomer: string;
    jumlahZak: number;
    jumlahKg?: number;
    jenis: StockJenis;
    transporter: string;
    noMobil: string;
    namaSopir: string;
    catatan: string;
  },
): Promise<void> {
  await apiRequest(
    '/api/wms/load-schedules',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    {
      action: 'load:create',
      payload,
    },
  );
}

export async function deleteLoadScheduleWithQueue(schedule: LoadSchedule): Promise<void> {
  await apiRequest(
    `/api/wms/load-schedules/${encodeURIComponent(schedule.id)}`,
    {
      method: 'DELETE',
    },
    {
      action: 'load:delete',
      payload: { id: schedule.id },
    },
  );
}

export async function fetchFifoRecommendation(params: {
  batches: StockBatch[];
  kodeSku: string;
  requestedZak: number;
  mode: 'fifo' | 'manual';
  preferJenis?: StockJenis | 'Semua';
  includeRestrictedAreas?: boolean;
  manualOverrides?: Record<string, number>;
}): Promise<FifoRecommendResult> {
  try {
    return await apiRequest<FifoRecommendResult>(
      '/api/fifo/recommend',
      {
        method: 'POST',
        body: JSON.stringify(params),
      },
      {
        action: 'fifo:recommend',
        payload: params,
      },
    );
  } catch {
    return allocateFifoStock(params);
  }
}

export async function processLoadWithFifo(
  _uid: string,
  schedule: LoadSchedule,
  allocations: FifoAllocationItem[],
  details: {
    tanggalKeluar: string;
    checker?: string;
    metodePengambilan: 'FIFO Otomatis' | 'Request Lokasi';
    noTransaksiSage?: string;
    jamMulai?: string;
    jamSelesai?: string;
    kerani?: string;
  },
): Promise<void> {
  const body = { allocations, ...details };
  await apiRequest(
    `/api/wms/load-schedules/${encodeURIComponent(schedule.id)}/process`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    {
      action: 'load:process',
      payload: { id: schedule.id, ...body },
    },
  );
}

// --- Rincian Transaksi (Bukit / Alokasi / Tokoplas) ---
export async function saveTransactionDetail(
  payload: {
    tanggal: string;
    noTransaksiSage: string;
    noDo: string;
    kodeSku: string;
    namaBarang: string;
    jumlahZak: number;
    jamMulai: string;
    jamSelesai: string;
    kerani: string;
    jenis: StockJenis;
  },
  existingId?: string,
): Promise<void> {
  const body = { ...payload, id: existingId };
  await apiRequest(
    '/api/wms/transaction-details',
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    {
      action: 'trx:save',
      payload: body,
    },
  );
}

export async function removeTransactionDetail(id: string): Promise<void> {
  await apiRequest(
    `/api/wms/transaction-details/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
    {
      action: 'trx:delete',
      payload: { id },
    },
  );
}

// --- Edit Jumlah Stok Sesuai Lokasi ---
export async function updateStockBatch(
  batchId: string,
  payload: {
    sisaZak: number;
    sisaKg?: number;
    lokasiKode: string;
    lokasiArea?: string;
    catatan?: string;
  },
): Promise<void> {
  await apiRequest(
    `/api/wms/stock-batches/${encodeURIComponent(batchId)}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    {
      action: 'batch:update',
      payload: { id: batchId, ...payload },
    },
  );
}

// --- Over Stapel (Masuk Penagihan Bagian Bukit) ---
export async function saveOverStapelLog(
  payload: {
    tanggal: string;
    namaBarang: string;
    jumlahZak: number;
    catatan?: string;
  },
  existingId?: string,
): Promise<void> {
  const body = { ...payload, id: existingId };
  await apiRequest(
    '/api/wms/over-stapel',
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    {
      action: 'overStapel:save',
      payload: body,
    },
  );
}

export async function removeOverStapelLog(id: string): Promise<void> {
  await apiRequest(
    `/api/wms/over-stapel/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
    {
      action: 'overStapel:delete',
      payload: { id },
    },
  );
}

// --- Retur Barang Customer ---
export async function saveCustomerReturn(
  payload: {
    tanggalRetur: string;
    namaCustomer: string;
    noDo?: string;
    kodeSku?: string;
    namaBarang: string;
    jumlahZak: number;
    jumlahKg?: number;
    alasanRetur?: string;
    statusPenggantian: 'Belum Diganti' | 'Sudah Diganti';
    tanggalDiganti?: string;
    catatan?: string;
  },
  existingId?: string,
): Promise<void> {
  const body = { ...payload, id: existingId };
  await apiRequest(
    '/api/wms/returns',
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    {
      action: 'return:save',
      payload: body,
    },
  );
}

export async function removeCustomerReturn(id: string): Promise<void> {
  await apiRequest(
    `/api/wms/returns/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
    {
      action: 'return:delete',
      payload: { id },
    },
  );
}

// --- Antrian Bongkar Muat ---
export async function updateDockQueueGate(
  queue: DockQueue,
  payload: {
    tanggal: string;
    noMobil: string;
    namaSopir: string;
    jamMasuk: string;
    jamKeluar: string;
    petugasSatpam: string;
    status: 'Menunggu' | 'Proses' | 'Selesai';
  },
): Promise<void> {
  await apiRequest(
    `/api/wms/dock-queues/${encodeURIComponent(queue.id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    {
      action: 'queue:update',
      payload: { id: queue.id, ...payload },
    },
  );
}

// --- Inspeksi Fasilitas & Kebersihan ---
export async function saveInspectionAsset(
  _uid: string,
  payload: {
    kategori: InspectionCategory;
    kodeUnit: string;
    namaUnit: string;
    lokasi: string;
    spesifikasi: string;
    tanggalKadaluarsa: string;
  },
  existingId?: string,
): Promise<void> {
  const body = { ...payload, id: existingId };
  await apiRequest(
    '/api/wms/inspection-assets',
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    {
      action: 'inspection:saveAsset',
      payload: body,
    },
  );
}

export async function removeInspectionAsset(assetId: string): Promise<void> {
  await apiRequest(
    `/api/wms/inspection-assets/${encodeURIComponent(assetId)}`,
    {
      method: 'DELETE',
    },
    {
      action: 'inspection:deleteAsset',
      payload: { id: assetId },
    },
  );
}

export async function recordInspectionCheck(
  _uid: string,
  asset: InspectionAsset,
  payload: {
    tanggalCek: string;
    petugas: string;
    hasilChecklist: string;
    statusKondisi: InspectionResultStatus;
    catatan: string;
    fotoTemuanBase64?: string;
    fotoTemuanWaktu?: string;
    fotoTemuanList?: Array<{ base64: string; waktu: string }>;
  },
): Promise<void> {
  await apiRequest(
    `/api/wms/inspection-assets/${encodeURIComponent(asset.id)}/check`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    {
      action: 'inspection:check',
      payload: { id: asset.id, ...payload },
    },
  );
}

export async function resolveInspectionFinding(
  logId: string,
  payload: {
    petugasPenyelesaian: string;
    catatanPenyelesaian: string;
    tanggalPenyelesaian: string;
    fotoPenyelesaianBase64?: string;
    fotoPenyelesaianWaktu?: string;
    fotoPenyelesaianList?: Array<{ base64: string; waktu: string }>;
    markAssetLayak?: boolean;
  },
): Promise<void> {
  await apiRequest(
    `/api/wms/inspection-logs/${encodeURIComponent(logId)}/resolve`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    {
      action: 'inspection:resolve',
      payload: { id: logId, ...payload },
    },
  );
}

// --- Pemakaian Solar & HM (Forklift & Genset) ---
export async function saveFuelUsageLog(
  payload: {
    unitType: 'FORKLIFT' | 'GENSET';
    assetId?: string;
    kodeUnit?: string;
    namaUnit?: string;
    tanggal: string;
    hmAwal: number;
    hmAkhir: number;
    solarLiter: number;
    standarMaxLiterPerJam?: number;
    operator: string;
    keterangan?: string;
  },
  existingId?: string,
): Promise<void> {
  const body = { ...payload, id: existingId };
  await apiRequest(
    '/api/wms/fuel-usage',
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    {
      action: 'fuel:save',
      payload: body,
    },
  );
}

export async function removeFuelUsageLog(id: string): Promise<void> {
  await apiRequest(
    `/api/wms/fuel-usage/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
    {
      action: 'fuel:delete',
      payload: { id },
    },
  );
}

// --- Kartu Stok Operasional (Solar, Plastik Wrapp, Pallet Bil, Pallet Ex Import) ---
export async function saveConsumableStockLog(
  payload: {
    kategori: ConsumableCategory;
    tanggal: string;
    tipe: 'Masuk' | 'Keluar';
    jumlah: number;
    referensiUnit?: string;
    pic: string;
    keterangan?: string;
  },
  existingId?: string,
): Promise<void> {
  const body = { ...payload, id: existingId };
  await apiRequest(
    '/api/wms/consumables',
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    {
      action: 'consumable:save',
      payload: body,
    },
  );
}

export async function removeConsumableStockLog(id: string): Promise<void> {
  await apiRequest(
    `/api/wms/consumables/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
    {
      action: 'consumable:delete',
      payload: { id },
    },
  );
}

// --- Stok Opname Barang ---
export async function saveStockOpnameBatch(payload: {
  tanggalOpname: string;
  petugas: string;
  sesuaikanStok: boolean;
  catatan?: string;
  items: Array<{
    batchId: string;
    stokFisikZak: number;
    catatan?: string;
  }>;
}): Promise<void> {
  await apiRequest(
    '/api/wms/stock-opname',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    {
      action: 'opname:save',
      payload,
    },
  );
}

export async function removeStockOpnameLog(id: string): Promise<void> {
  await apiRequest(
    `/api/wms/stock-opname/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
    {
      action: 'opname:delete',
      payload: { id },
    },
  );
}

// --- KPI Karyawan Gudang ---
export async function saveKpiEmployee(
  payload: {
    nama: string;
    posisi: KpiPosition;
    aliasPencocokan?: string;
    aktif?: boolean;
    urutan?: number;
  },
  existingId?: string,
): Promise<void> {
  const body = { ...payload, id: existingId };
  await apiRequest(
    '/api/wms/kpi-employees',
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
    {
      action: 'kpiEmployee:save',
      payload: body,
    },
  );
}

export async function removeKpiEmployee(id: string): Promise<void> {
  await apiRequest(
    `/api/wms/kpi-employees/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
    {
      action: 'kpiEmployee:delete',
      payload: { id },
    },
  );
}

export async function saveKpiEvaluation(payload: {
  id?: string;
  periode: string;
  employeeId: string;
  metrik: KpiMetricScore[];
  catatanUmum?: string;
}): Promise<void> {
  await apiRequest(
    '/api/wms/kpi-evaluations',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    {
      action: 'kpiEvaluation:save',
      payload,
    },
  );
}

export async function saveKpiEvaluationBatch(
  evaluations: Array<{
    id?: string;
    periode: string;
    employeeId: string;
    metrik: KpiMetricScore[];
    catatanUmum?: string;
  }>,
): Promise<void> {
  await apiRequest(
    '/api/wms/kpi-evaluations',
    {
      method: 'POST',
      body: JSON.stringify({ evaluations }),
    },
    {
      action: 'kpiEvaluation:saveBatch',
      payload: { evaluations },
    },
  );
}

export async function removeKpiEvaluation(id: string): Promise<void> {
  await apiRequest(
    `/api/wms/kpi-evaluations/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
    {
      action: 'kpiEvaluation:delete',
      payload: { id },
    },
  );
}

// --- Cuti, Sisa Cuti, Ijin Telat & Ijin Tidak Masuk ---
export async function saveLeaveRecord(payload: {
  id?: string;
  employeeId: string;
  tipe: LeaveType;
  tanggalMulai: string;
  tanggalSelesai?: string;
  setengahHari?: boolean;
  menitTelat?: number;
  alasan: string;
  status: LeaveStatus;
}): Promise<void> {
  await apiRequest(
    '/api/wms/leave-records',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    {
      action: 'leaveRecord:save',
      payload,
    },
  );
}

export async function removeLeaveRecord(id: string): Promise<void> {
  await apiRequest(
    `/api/wms/leave-records/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
    {
      action: 'leaveRecord:delete',
      payload: { id },
    },
  );
}

export async function updateEmployeeLeaveQuota(
  employeeId: string,
  kuotaCutiTahunan: number,
): Promise<void> {
  await apiRequest(
    '/api/wms/leave-quota',
    {
      method: 'POST',
      body: JSON.stringify({ employeeId, kuotaCutiTahunan }),
    },
    {
      action: 'leaveQuota:update',
      payload: { employeeId, kuotaCutiTahunan },
    },
  );
}

// --- Jadwal Servis Berkala & Riwayat Perawatan Unit ---
export async function saveMaintenanceSchedule(payload: {
  id?: string;
  assetId: string;
  intervalHm: number;
  intervalHari: number;
  hmServisTerakhir: number;
  tanggalServisTerakhir: string;
  catatan: string;
}): Promise<void> {
  await apiRequest(
    '/api/wms/maintenance-schedules',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    {
      action: 'maintenanceSchedule:save',
      payload,
    },
  );
}

export async function removeMaintenanceSchedule(id: string): Promise<void> {
  await apiRequest(
    `/api/wms/maintenance-schedules/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
    {
      action: 'maintenanceSchedule:delete',
      payload: { id },
    },
  );
}

export async function saveMaintenanceLog(payload: {
  id?: string;
  assetId: string;
  tanggal: string;
  jenis: MaintenanceType;
  hmSaatServis: number;
  biaya: number;
  vendorTeknisi: string;
  deskripsi: string;
  catatan: string;
  perbaruiJadwal?: boolean;
}): Promise<void> {
  await apiRequest(
    '/api/wms/maintenance-logs',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    {
      action: 'maintenanceLog:save',
      payload,
    },
  );
}

export async function removeMaintenanceLog(id: string): Promise<void> {
  await apiRequest(
    `/api/wms/maintenance-logs/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
    {
      action: 'maintenanceLog:delete',
      payload: { id },
    },
  );
}

// ============================================================================
// INVENTORY P3K, ALAT & CHEMICAL KEBERSIHAN
// ============================================================================
export async function seedFacilityInventoryTemplate(
  scope: 'p3k' | 'alat-chemical' | 'all' = 'all',
): Promise<void> {
  await apiRequest('/api/wms/facility-inventory/seed-template', {
    method: 'POST',
    body: JSON.stringify({ scope }),
  });
}

export async function saveFacilityInventoryItem(payload: {
  id?: string;
  kodeBarang: string;
  namaBarang: string;
  kategori: FacilityInventoryCategory;
  satuan: string;
  stokSaatIni?: number;
  stokMinimum: number;
  lokasi: string;
  kondisi: FacilityItemCondition;
  tanggalKadaluarsa: string;
  keterangan: string;
}): Promise<void> {
  await apiRequest('/api/wms/facility-inventory', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function mutateFacilityInventoryStock(
  itemId: string,
  payload: {
    tanggal: string;
    tipe: 'Masuk' | 'Keluar' | 'Penyesuaian';
    jumlah: number;
    pic: string;
    lokasi?: string;
    keterangan?: string;
    kondisi?: FacilityItemCondition;
    tanggalKadaluarsa?: string;
  },
): Promise<void> {
  await apiRequest(`/api/wms/facility-inventory/${encodeURIComponent(itemId)}/mutate`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function removeFacilityInventoryItem(id: string): Promise<void> {
  await apiRequest(`/api/wms/facility-inventory/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}



