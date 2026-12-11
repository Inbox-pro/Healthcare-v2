import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { tStatus } from '../../i18n';
import { RadiologyOrder } from '../../types/hms';
import { radiologyApi } from '../../services/radiologyApi';
import { EmptyState } from '../common/EmptyState';
import {
  ScanLine,
  Search,
  Printer,
  Maximize2,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Sun,
  Contrast,
  CheckCircle2,
  User,
  Stethoscope,
  X,
  RefreshCw,
} from 'lucide-react';

interface RadiologyModuleProps {
  onPrintDocument: (type: any, data: any, title: string) => void;
}

export const RadiologyModule: React.FC<RadiologyModuleProps> = ({ onPrintDocument }) => {
  const { t } = useTranslation();
  const { currentUser } = useAuth();
  const isPatient = currentUser?.role === 'patient';
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<RadiologyOrder | null>(null);
  const [liveOrders, setLiveOrders] = useState<RadiologyOrder[] | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  // Read by loadData (a stable callback) to keep the current selection across reloads.
  const selectedOrderIdRef = useRef<string | null>(null);
  selectedOrderIdRef.current = selectedOrder?.id ?? null;

  // PACS Viewer Controls State
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [rotation, setRotation] = useState<number>(0);
  const [isInverted, setIsInverted] = useState<boolean>(false);
  const [brightness, setBrightness] = useState<number>(100);

  // Edit findings
  const [findingsText, setFindingsText] = useState(selectedOrder?.findings || '');
  const [impressionText, setImpressionText] = useState(selectedOrder?.impression || '');

  const mapApiImagingOrderToRadiologyOrder = (o: any): RadiologyOrder => ({
    id: o.customId || o.id,
    patientId: o.patientId || o.patient?.id || '',
    patientName: o.patient ? `${o.patient.firstName || ''} ${o.patient.lastName || ''}`.trim() : (o.patientName || 'Patient'),
    doctorId: o.doctorId || o.doctor?.id || '',
    doctorName: o.doctor ? (o.doctor.name || `${o.doctor.firstName || ''} ${o.doctor.lastName || ''}`.trim()) : (o.doctorName || 'Radiologist'),
    modality: o.modality || 'X-Ray',
    imagingType: o.modality || 'X-Ray',
    bodyPart: o.bodyPart || 'Chest',
    orderDate: o.orderDate || o.scheduledDate || new Date().toISOString().slice(0, 10),
    status: o.status || 'Ordered',
    findings: o.reports?.[0]?.findings || o.findings || '',
    impression: o.reports?.[0]?.impression || o.impression || '',
    urgency: o.priority || 'Routine',
    technicianName: o.technicianName || 'Rad Tech',
  });

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await radiologyApi.listOrders({ limit: 100 });
      if (res && Array.isArray(res.data)) {
        const mapped = res.data.map(mapApiImagingOrderToRadiologyOrder);
        setLiveOrders(mapped);
        if (mapped.length > 0) {
          // Keep the order being reported on (refreshed from the server); only when it is gone
          // move to the first one. The editor shows the findings of the order that ends up
          // selected; it used to show mapped[0]'s, so a save could write another study's report.
          const currentId = selectedOrderIdRef.current;
          const next = (currentId && mapped.find((m) => m.id === currentId)) || mapped[0];
          setSelectedOrder(next);
          setFindingsText(next.findings || '');
          setImpressionText(next.impression || '');
        } else {
          setSelectedOrder(null);
        }
      }
    } catch (err) {
      console.warn('[RadiologyModule] API list orders status:', err);
      setLiveOrders([]);
      setSelectedOrder(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const ordersToFilter = liveOrders !== null ? liveOrders : [];

  const filteredOrders = ordersToFilter.filter((order) => {
    const matchesSearch =
      search === '' ||
      [order.patientName, order.bodyPart, order.imagingType || order.modality, order.id].some((field) =>
        String(field ?? '').toLowerCase().includes(search.toLowerCase())
      );

    return matchesSearch;
  });

  const handleSelectOrder = (order: RadiologyOrder) => {
    setSelectedOrder(order);
    setFindingsText(order.findings || '');
    setImpressionText(order.impression || '');
    setZoomLevel(100);
    setRotation(0);
    setIsInverted(false);
  };

  const handleSaveReport = async () => {
    if (!selectedOrder) return;
    setIsSaving(true);
    try {
      await radiologyApi.createReport({
        imagingOrderId: selectedOrder.id,
        findings: findingsText,
        impression: impressionText,
        status: 'Reported',
      });

      showToast({
        type: 'success',
        title: 'PACS Diagnostic Report Verified',
        message: `Radiologist impression signed off for ${selectedOrder.patientName} (${selectedOrder.imagingType || selectedOrder.modality}).`,
      });

      await loadData();
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Report Verification Failed',
        message: err?.message || 'Failed to save diagnostic report to server.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ScanLine className="w-6 h-6 text-sky-600" />
            <span>{isPatient ? t('My Medical Imaging & Radiology Scans') : t('Radiology & Digital PACS Imaging Workstation')}</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {isPatient
              ? t('Diagnostic DICOM imaging review, X-Ray, CT, and MRI views, radiologist findings, and printable scan reports.')
              : t('Diagnostic imaging matrix, DICOM viewer console, contrast modulation, and radiologist impressions.')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400 font-mono">DICOM 3.0 / HL7 Compliant</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Side: Order Roster List (4 cols) */}
        <div className="lg:col-span-4 space-y-3">
          <div className="bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-2 text-xs">
            <Search className="w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder={t('Search scan, patient, body part...')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-transparent border-none outline-hidden text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
          </div>

          <div className="space-y-2.5 max-h-[700px] overflow-y-auto pr-1">
            {isLoading && (
              <div className="flex items-center justify-center p-6 text-xs text-slate-500 gap-2">
                <RefreshCw className="w-4 h-4 animate-spin text-sky-600" />
                <span>{t('Loading imaging orders...')}</span>
              </div>
            )}
            {!isLoading && filteredOrders.length === 0 && (
              <EmptyState
                icon={ScanLine}
                title={search ? t('No matching imaging orders') : t('No imaging orders')}
                description={
                  search
                    ? t('Try adjusting your search query.')
                    : t('No radiology orders in this hospital database. New requisitions from consultations will appear here.')
                }
                actionLabel={search ? t('Clear Search') : undefined}
                onAction={search ? () => setSearch('') : undefined}
                compact
              />
            )}
            {!isLoading && filteredOrders.map((ord) => {
              const isSelected = ord.id === selectedOrder?.id;

              return (
                <div
                  key={ord.id}
                  onClick={() => handleSelectOrder(ord)}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-all text-xs ${
                    isSelected
                      ? 'bg-sky-50/70 dark:bg-sky-950/40 border-sky-400 dark:border-sky-700 shadow-xs'
                      : 'bg-white dark:bg-slate-850 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="font-mono font-bold text-sky-600 dark:text-sky-400 text-xs">
                        {ord.id}
                      </span>
                      <h4 className="font-bold text-slate-900 dark:text-slate-100 text-sm mt-0.5">
                        {ord.patientName}
                      </h4>
                    </div>
                    <span className="px-2 py-0.5 rounded font-mono font-bold text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {ord.imagingType || ord.modality}
                    </span>
                  </div>

                  <div className="mt-2 text-slate-600 dark:text-slate-400">
                    <p className="font-semibold text-slate-800 dark:text-slate-200">
                      {ord.bodyPart} &bull; {t('Urgency:')} {t(ord.urgency || 'Routine')}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {t('Ordered by:')} {ord.doctorName} ({ord.orderDate})
                    </p>
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[10px]">
                    <span
                      className={`font-semibold uppercase tracking-wider ${
                        ord.status === 'Reported' ? 'text-emerald-600' : 'text-amber-600'
                      }`}
                    >
                      &bull; {tStatus(ord.status)}
                    </span>
                    <span className="text-sky-600 font-medium">{t('Load in PACS')} &rarr;</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Side: PACS Interactive DICOM Canvas & Diagnostic Reporting (8 cols) */}
        {selectedOrder && (
          <div className="lg:col-span-8 space-y-4">
            {/* PACS DICOM Viewer Window */}
            <div className="bg-black rounded-2xl border border-slate-800 overflow-hidden shadow-2xl flex flex-col">
              {/* Viewer Control Bar */}
              <div className="bg-slate-900 border-b border-slate-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-white">
                <div className="flex items-center gap-3">
                  <span className="font-mono font-bold text-sky-400">
                    {selectedOrder.imagingType || selectedOrder.modality} &mdash; {selectedOrder.bodyPart}
                  </span>
                  <span className="text-slate-400 text-[11px] font-mono">
                    FOV: 350mm &bull; Matrix: 512x512
                  </span>
                </div>

                {/* DICOM Manipulation Toolbar */}
                <div className="flex items-center gap-1.5 bg-slate-800 p-1 rounded-lg">
                  <button
                    onClick={() => setZoomLevel((z) => Math.min(200, z + 20))}
                    className="p-1.5 rounded hover:bg-slate-700 text-slate-300 hover:text-white"
                    title={t('Zoom In')}
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setZoomLevel((z) => Math.max(60, z - 20))}
                    className="p-1.5 rounded hover:bg-slate-700 text-slate-300 hover:text-white"
                    title={t('Zoom Out')}
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setRotation((r) => (r + 90) % 360)}
                    className="p-1.5 rounded hover:bg-slate-700 text-slate-300 hover:text-white"
                    title={t('Rotate 90')}
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setIsInverted((inv) => !inv)}
                    className={`p-1.5 rounded hover:bg-slate-700 ${
                      isInverted ? 'bg-sky-600 text-white' : 'text-slate-300 hover:text-white'
                    }`}
                    title={t('Invert Grayscale LUT')}
                  >
                    <Contrast className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => {
                      setZoomLevel(100);
                      setRotation(0);
                      setIsInverted(false);
                      setBrightness(100);
                    }}
                    className="px-2 py-1 text-[10px] font-mono text-slate-400 hover:text-white"
                    title={t('Reset viewport')}
                  >
                    {t('Reset')}
                  </button>
                </div>
              </div>

              {/* PACS Screen Canvas */}
              <div className="relative min-h-[380px] sm:min-h-[440px] flex items-center justify-center p-4 bg-slate-950 overflow-hidden select-none">
                {/* On-screen Patient Telemetry Overlay */}
                <div className="absolute top-4 left-4 z-10 font-mono text-[11px] text-emerald-400/90 space-y-0.5 pointer-events-none">
                  <p className="font-bold">{selectedOrder.patientName.toUpperCase()}</p>
                  <p className="text-[10px] text-slate-400">ID: {selectedOrder.patientId}</p>
                  <p className="text-[10px] text-slate-400">{t('STUDY:')} {selectedOrder.id}</p>
                  <p className="text-[10px] text-slate-400">ACQ: {selectedOrder.orderDate}</p>
                </div>

                <div className="absolute top-4 right-4 z-10 font-mono text-[10px] text-slate-400 text-right pointer-events-none">
                  <p className="text-sky-400 font-bold">{selectedOrder.imagingType || selectedOrder.modality} {t('SCAN')}</p>
                  <p>{t('ZOOM:')} {zoomLevel}%</p>
                  <p>{t('ROT:')} {rotation}&deg;</p>
                  <p>{t('LUT:')} {isInverted ? t('INVERTED') : t('STANDARD')}</p>
                </div>

                {/* DICOM Scan Graphic Simulator */}
                <div
                  className="transition-transform duration-200 flex items-center justify-center"
                  style={{
                    transform: `scale(${zoomLevel / 100}) rotate(${rotation}deg)`,
                    filter: `${isInverted ? 'invert(1)' : ''} brightness(${brightness}%)`,
                  }}
                >
                  <div className="relative w-80 h-80 rounded-xl bg-gradient-to-b from-slate-900 via-slate-800 to-black border border-slate-700/60 shadow-2xl flex flex-col items-center justify-center p-6 text-slate-300">
                    {/* Simulated Anatomical X-Ray Silhouette */}
                    <div className="relative w-64 h-64 border border-slate-700/50 rounded-lg flex flex-col items-center justify-center bg-black/60">
                      {/* Spine / Ribcage Art */}
                      <div className="w-3 h-48 bg-slate-400/80 rounded-full blur-[0.5px]" />
                      <div className="absolute top-12 w-44 h-8 border-t-2 border-slate-300/60 rounded-full" />
                      <div className="absolute top-20 w-48 h-8 border-t-2 border-slate-300/70 rounded-full" />
                      <div className="absolute top-28 w-52 h-8 border-t-2 border-slate-300/80 rounded-full" />
                      <div className="absolute top-36 w-50 h-8 border-t-2 border-slate-300/70 rounded-full" />
                      <div className="absolute top-44 w-44 h-8 border-t-2 border-slate-300/60 rounded-full" />

                      {/* Bilateral Lungs Shade */}
                      <div className="absolute top-10 left-6 w-20 h-32 bg-slate-600/30 rounded-full blur-md" />
                      <div className="absolute top-10 right-6 w-20 h-32 bg-slate-600/30 rounded-full blur-md" />

                      {/* Cardiac Silhouette */}
                      <div className="absolute top-24 left-24 w-16 h-20 bg-slate-300/40 rounded-full blur-xs" />

                      <span className="absolute bottom-2 font-mono text-[9px] text-slate-500 uppercase tracking-widest">
                        ANTERIOR - POSTERIOR
                      </span>
                    </div>
                  </div>
                </div>

                <div className="absolute bottom-4 left-4 z-10 font-mono text-[10px] text-slate-500 pointer-events-none">
                  INBOX INFOTECH PACS ENTERPRISE &bull; CLINICAL GRADE
                </div>
              </div>
            </div>

            {/* Diagnostic Findings & Radiologist Impression Form */}
            <div className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-2">
                  <Stethoscope className="w-4 h-4 text-sky-600" />
                  <span>{t('Radiological Report & Impression Chart')}</span>
                </h3>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      onPrintDocument('radiology', selectedOrder, `${t('Radiology Report')} #${selectedOrder.id}`)
                    }
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{t('Print Scan Report')}</span>
                  </button>

                  {!isPatient && (
                    <button
                      onClick={handleSaveReport}
                      disabled={isSaving}
                      className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold shadow-xs transition-opacity"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{isSaving ? t('Signing Off...') : t('Verify & Sign Off')}</span>
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Radiological Findings:')}
                </label>
                <textarea
                  rows={3}
                  value={findingsText}
                  readOnly={isPatient}
                  onChange={(e) => setFindingsText(e.target.value)}
                  className={`w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 ${
                    isPatient ? 'bg-slate-50 dark:bg-slate-900 cursor-not-allowed' : 'bg-white dark:bg-slate-850'
                  }`}
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Impression & Clinical Recommendation:')}
                </label>
                <input
                  type="text"
                  value={impressionText}
                  readOnly={isPatient}
                  onChange={(e) => setImpressionText(e.target.value)}
                  className={`w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold text-sky-700 dark:text-sky-300 ${
                    isPatient ? 'bg-slate-50 dark:bg-slate-900 cursor-not-allowed' : 'bg-white dark:bg-slate-850'
                  }`}
                />
              </div>
            </div>
          </div>
        )}
        {!selectedOrder && (
          <div className="lg:col-span-8 flex items-center justify-center min-h-[440px] bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 shadow-xs">
            <EmptyState
              icon={ScanLine}
              title={t('No Imaging Order Selected')}
              description={t('Select an imaging order from the left roster to view the PACS DICOM console, contrast controls, and diagnostic impressions.')}
            />
          </div>
        )}
      </div>
    </div>
  );
};
