import React, { useMemo, useState } from 'react';
import { Award, ClipboardCheck, Eye, FlaskConical, ShieldCheck, Sparkles } from 'lucide-react';
import { WmsDataset } from '../services/wmsService';
import { ALAT_CHEMICAL_CATEGORIES } from '../types/wms';
import { FacilityInventoryView } from './FacilityInventoryView';
import { InspectionModuleView } from './InspectionModuleView';
import { KpiView } from './KpiView';

interface VendorPortalViewProps {
  vendorType: 'kebersihan' | 'security';
  uid: string;
  userName: string;
  data: WmsDataset;
  onReload: (forceRefresh?: boolean) => Promise<void>;
}

export const VendorPortalView: React.FC<VendorPortalViewProps> = ({
  vendorType,
  uid,
  userName,
  data,
  onReload,
}) => {
  const [kebersihanTab, setKebersihanTab] = useState<'kebersihan' | 'alat-chemical' | 'kpi-ob'>(
    'kebersihan',
  );

  // Filter strictly on client as well so Kepala/Wakil Kepala viewing Vendor menus
  // see the exact same scoped view that each vendor account receives from the server.
  const obOnlyData = useMemo<WmsDataset>(() => {
    const obEmployees = (data.kpiEmployees || []).filter((e) => e.posisi === 'OB');
    const obIds = new Set(obEmployees.map((e) => e.id));
    return {
      ...data,
      kpiEmployees: obEmployees,
      kpiEvaluations: (data.kpiEvaluations || []).filter((ev) => obIds.has(ev.employeeId)),
    };
  }, [data]);

  const securityOnlyData = useMemo<WmsDataset>(() => {
    const secEmployees = (data.kpiEmployees || []).filter((e) => e.posisi === 'SATPAM');
    const secIds = new Set(secEmployees.map((e) => e.id));
    return {
      ...data,
      kpiEmployees: secEmployees,
      kpiEvaluations: (data.kpiEvaluations || []).filter((ev) => secIds.has(ev.employeeId)),
    };
  }, [data]);

  const alatChemItems = useMemo(
    () =>
      (data.facilityInventoryItems || []).filter((i) =>
        ALAT_CHEMICAL_CATEGORIES.includes(i.kategori),
      ),
    [data.facilityInventoryItems],
  );

  const alatChemLogs = useMemo(
    () =>
      (data.facilityInventoryLogs || []).filter((l) =>
        ALAT_CHEMICAL_CATEGORIES.includes(l.kategori),
      ),
    [data.facilityInventoryLogs],
  );

  if (vendorType === 'security') {
    return (
      <div className="space-y-4">
        <div className="bg-sky-50 border border-sky-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start sm:items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#0E1B36] text-amber-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-[#0E1B36]">
                Portal Vendor Security — Laporan KPI Security
              </div>
              <div className="text-[11px] text-slate-600">
                Akses khusus lihat laporan KPI personel Security (hanya baca).
              </div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-sky-200 text-[11px] font-semibold text-sky-800 self-start sm:self-center whitespace-nowrap">
            <Eye className="w-3.5 h-3.5" />
            Mode Hanya Lihat
          </span>
        </div>

        <KpiView
          data={securityOnlyData}
          canManage={false}
          mode="rekap"
          hidePositionSummary
          evaluatorLabel={userName || 'Vendor Security'}
          onReload={() => onReload(true)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-emerald-950">Portal Vendor Kebersihan</div>
            <div className="text-[11px] text-emerald-900/80">
              Akses baca Laporan Cek Kebersihan (beserta foto), Stok Alat &amp; Chemical Kebersihan,
              serta Laporan KPI Kebersihan.
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 overflow-x-auto">
          <div className="inline-flex items-center p-1 bg-white border border-emerald-200 rounded-lg">
            <button
              type="button"
              onClick={() => setKebersihanTab('kebersihan')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                kebersihanTab === 'kebersihan'
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-emerald-50'
              }`}
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              Cek Kebersihan
            </button>
            <button
              type="button"
              onClick={() => setKebersihanTab('alat-chemical')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                kebersihanTab === 'alat-chemical'
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-emerald-50'
              }`}
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Alat &amp; Chemical
            </button>
            <button
              type="button"
              onClick={() => setKebersihanTab('kpi-ob')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                kebersihanTab === 'kpi-ob'
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-emerald-50'
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              KPI Kebersihan
            </button>
          </div>
        </div>
      </div>

      {kebersihanTab === 'kebersihan' ? (
        <InspectionModuleView
          uid={uid}
          kategori="KEBERSIHAN"
          assets={data.inspectionAssets}
          logs={data.inspectionLogs}
          readOnly
          defaultOfficerName={userName}
          onReload={() => onReload(true)}
        />
      ) : kebersihanTab === 'alat-chemical' ? (
        <FacilityInventoryView
          mode="alat-chemical"
          items={alatChemItems}
          logs={alatChemLogs}
          canDelete={false}
          canSeedTemplate={false}
          readOnly
          onReload={() => onReload(true)}
        />
      ) : (
        <KpiView
          data={obOnlyData}
          canManage={false}
          mode="rekap"
          hidePositionSummary
          evaluatorLabel={userName || 'Vendor Kebersihan'}
          onReload={() => onReload(true)}
        />
      )}
    </div>
  );
};
