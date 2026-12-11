import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useHMS } from '../../context/HMSContext';
import { useToast } from '../../context/ToastContext';
import { Medicine, MedicineItem } from '../../types/hms';
import { validateMedicine } from '../../utils/validation';
import { getCryptoRandomInt } from '../../utils/cryptoRandom';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { EmptyState } from '../common/EmptyState';
import { pharmacyApi, PharmacyDashboardMetrics } from '../../services/pharmacyApi';
import {
  Pill,
  Search,
  Plus,
  AlertTriangle,
  Package,
  Layers,
  Calendar,
  X,
  TrendingDown,
  DollarSign,
  Edit2,
  Trash2,
  Archive,
  RefreshCw,
  CheckCircle2
} from 'lucide-react';

export const PharmacyModule: React.FC = () => {
  const { t } = useTranslation();
  const { refreshMedicines } = useHMS();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [showLowStockOnly, setShowLowStockOnly] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  // Live PostgreSQL DB state
  const [liveMedicines, setLiveMedicines] = useState<Medicine[] | null>(null);
  const [metrics, setMetrics] = useState<PharmacyDashboardMetrics | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Restock modal state
  const [activeAdjustMed, setActiveAdjustMed] = useState<MedicineItem | null>(null);
  const [adjustAmount, setAdjustAmount] = useState<number>(50);

  // Create / Edit modal state
  const [isMedModalOpen, setIsMedModalOpen] = useState(false);
  const [editingMedId, setEditingMedId] = useState<string | null>(null);
  const [medFormData, setMedFormData] = useState({
    name: '',
    genericName: '',
    category: 'Antibiotics' as Medicine['category'],
    manufacturer: '',
    batchNumber: '',
    expiryDate: '',
    purchasePrice: 5.0,
    sellingPrice: 12.0,
    stockQuantity: 100,
    minStockLevel: 20,
    unit: 'Tablets',
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // Archive / Delete confirmation state
  const [confirmDeleteMed, setConfirmDeleteMed] = useState<Medicine | null>(null);

  const categories: string[] = [
    'Antibiotics',
    'Analgesics',
    'Antihypertensive',
    'Antihypertensives',
    'Antidiabetic',
    'Antidiabetics',
    'Lipid Lowering',
    'Antiviral',
    'Supplements',
    'Respiratory',
    'GI',
    'Emergency',
    'Cardiovascular',
  ];

  const units: string[] = [
    'Tablets',
    'Capsules',
    'Syrup',
    'Vial',
    'Ampoule',
    'Suspension',
    'Inhaler',
    'Ointment',
  ];

  // Search is sent 300 ms after typing stops, not on every keystroke.
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Each fetch gets a number; only the latest one may update the screen, so a slow earlier
  // response cannot overwrite the results of a newer query.
  const latestFetchRef = useRef(0);

  // Fetch live PostgreSQL Pharmacy data
  const fetchPharmacyData = async () => {
    const fetchId = ++latestFetchRef.current;
    try {
      setIsLoading(true);
      setFetchError(null);
      const [medsResp, dashMetrics] = await Promise.all([
        pharmacyApi.listMedicines({
          search: debouncedSearch.trim() || undefined,
          category: selectedCategory !== 'all' ? selectedCategory : undefined,
          lowStock: showLowStockOnly ? true : undefined,
          isArchived: showArchived ? undefined : false,
          limit: 100,
        }),
        pharmacyApi.getDashboard(),
      ]);
      if (fetchId !== latestFetchRef.current) return;

      if (medsResp && Array.isArray(medsResp.data)) {
        setLiveMedicines(medsResp.data);
      }
      if (dashMetrics) {
        setMetrics(dashMetrics);
      }
    } catch (err: any) {
      if (fetchId !== latestFetchRef.current) return;
      console.error('Real pharmacy API error:', err);
      setFetchError(err?.message || 'Failed to load medicines from pharmacy service.');
    } finally {
      if (fetchId === latestFetchRef.current) setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchPharmacyData();
  }, [debouncedSearch, selectedCategory, showLowStockOnly, showArchived]);

  // Handle Escape key for custom modals
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isMedModalOpen) setIsMedModalOpen(false);
        if (activeAdjustMed) setActiveAdjustMed(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMedModalOpen, activeAdjustMed]);

  const sourceMedicines = liveMedicines !== null ? liveMedicines : [];

  const filteredMedicines = sourceMedicines.filter((m) => {
    const matchesArchived = showArchived ? true : !m.isArchived;

    const q = search.toLowerCase();
    const matchesSearch =
      search === '' ||
      (m.name || '').toLowerCase().includes(q) ||
      (m.genericName || '').toLowerCase().includes(q) ||
      (m.manufacturer || '').toLowerCase().includes(q) ||
      (m.batchNumber || '').toLowerCase().includes(q) ||
      (m.id || '').toLowerCase().includes(q);

    const matchesCat = selectedCategory === 'all' || m.category === selectedCategory;
    const matchesLowStock = !showLowStockOnly || m.stockQuantity <= (m.minStockAlert || m.minStockLevel || 10);

    return matchesArchived && matchesSearch && matchesCat && matchesLowStock;
  });

  const lowStockCount = metrics?.lowStockCount ?? sourceMedicines.filter(
    (m) => !m.isArchived && m.stockQuantity <= (m.minStockAlert || m.minStockLevel || 10)
  ).length;

  const totalStockValue = metrics?.totalStockValue ?? sourceMedicines
    .filter((m) => !m.isArchived)
    .reduce((sum, m) => sum + m.stockQuantity * (m.unitPrice || m.sellingPrice || 0), 0);

  const activeFormularyCount = metrics?.totalMedicines ?? sourceMedicines.filter((m) => !m.isArchived).length;

  // Open Create Modal
  const handleOpenCreate = () => {
    setEditingMedId(null);
    setMedFormData({
      name: '',
      genericName: '',
      category: 'Antibiotics',
      manufacturer: 'Pfizer / Novartis',
      batchNumber: `BAT-${getCryptoRandomInt(1000, 10000)}`,
      expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      purchasePrice: 6.5,
      sellingPrice: 15.0,
      stockQuantity: 150,
      minStockLevel: 25,
      unit: 'Tablets',
    });
    setFormErrors({});
    setIsMedModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (med: Medicine) => {
    setEditingMedId(med.id);
    setMedFormData({
      name: med.name,
      genericName: med.genericName,
      category: med.category,
      manufacturer: med.manufacturer,
      batchNumber: med.batchNumber,
      expiryDate: med.expiryDate,
      purchasePrice: med.purchasePrice || 5.0,
      sellingPrice: med.unitPrice || med.sellingPrice,
      stockQuantity: med.stockQuantity,
      minStockLevel: med.minStockLevel || med.minStockAlert || 20,
      unit: med.unit || 'Tablets',
    });
    setFormErrors({});
    setIsMedModalOpen(true);
  };

  // Save Medicine (Create or Edit)
  const handleSaveMedicine = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validate using validateMedicine
    const validation = validateMedicine({
      name: medFormData.name,
      category: medFormData.category,
      batchNumber: medFormData.batchNumber,
      stockQuantity: Number(medFormData.stockQuantity),
      sellingPrice: Number(medFormData.sellingPrice),
      unitPrice: Number(medFormData.sellingPrice),
      expiryDate: medFormData.expiryDate,
    });

    if (!validation.isValid) {
      setFormErrors(validation.errors);
      showToast({
        type: 'error',
        title: t('Validation Error'),
        message: t('Please resolve form errors before saving medicine record.'),
      });
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingMedId) {
        // Update existing medicine
        await pharmacyApi.updateMedicine(editingMedId, {
          name: medFormData.name.trim(),
          genericName: medFormData.genericName.trim(),
          category: medFormData.category,
          manufacturer: medFormData.manufacturer.trim(),
          batchNumber: medFormData.batchNumber.trim(),
          expiryDate: medFormData.expiryDate,
          purchasePrice: Number(medFormData.purchasePrice),
          sellingPrice: Number(medFormData.sellingPrice),
          unitPrice: Number(medFormData.sellingPrice),
          stockQuantity: Number(medFormData.stockQuantity),
          minStockLevel: Number(medFormData.minStockLevel),
          unit: medFormData.unit,
        });

        await Promise.all([fetchPharmacyData(), refreshMedicines?.()]);

        showToast({
          type: 'success',
          title: t('Medicine Updated'),
          message: `${medFormData.name} ${t('has been successfully updated.')}`,
        });
      } else {
        // Create new medicine
        await pharmacyApi.createMedicine({
          name: medFormData.name.trim(),
          genericName: medFormData.genericName.trim(),
          category: medFormData.category,
          manufacturer: medFormData.manufacturer.trim(),
          batchNumber: medFormData.batchNumber.trim(),
          expiryDate: medFormData.expiryDate,
          purchasePrice: Number(medFormData.purchasePrice),
          sellingPrice: Number(medFormData.sellingPrice),
          unitPrice: Number(medFormData.sellingPrice),
          stockQuantity: Number(medFormData.stockQuantity),
          minStockLevel: Number(medFormData.minStockLevel),
          unit: medFormData.unit,
        });

        await Promise.all([fetchPharmacyData(), refreshMedicines?.()]);

        showToast({
          type: 'success',
          title: t('Medicine Added'),
          message: `${medFormData.name} ${t('added to pharmacy formulary catalog.')}`,
        });
      }

      setIsMedModalOpen(false);
    } catch (err: any) {
      showToast({
        type: 'error',
        title: editingMedId ? t('Update Failed') : t('Creation Failed'),
        message: err?.message || t('Failed to save medicine record on server.'),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Confirm delete / archive
  const handleConfirmDelete = async () => {
    if (!confirmDeleteMed) return;
    try {
      await pharmacyApi.deleteMedicine(confirmDeleteMed.id);
      await Promise.all([fetchPharmacyData(), refreshMedicines?.()]);
      showToast({
        type: 'warning',
        title: t('Medicine Archived'),
        message: `${confirmDeleteMed.name} ${t('was moved to archived records.')}`,
      });
      setConfirmDeleteMed(null);
    } catch (err: any) {
      showToast({
        type: 'error',
        title: t('Archive Failed'),
        message: err?.message || t('Failed to archive medicine on server.'),
      });
    }
  };

  // Adjust stock
  const handleStockAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAdjustMed) return;

    const delta = Number(adjustAmount);
    // A blank, zero, fractional or non-numeric amount would record an empty or invalid movement.
    if (!Number.isInteger(delta) || delta === 0) {
      showToast({
        type: 'error',
        title: t('Invalid Quantity'),
        message: t('Enter a whole number of units to add (e.g. 50) or remove (e.g. -10).'),
      });
      return;
    }
    if (delta < 0 && Math.abs(delta) > activeAdjustMed.stockQuantity) {
      showToast({
        type: 'error',
        title: t('Invalid Quantity'),
        message: `${t('Cannot remove more than the')} ${activeAdjustMed.stockQuantity} ${t('units in stock.')}`,
      });
      return;
    }
    try {
      await pharmacyApi.createStockMovement({
        medicineId: activeAdjustMed.id,
        movementType: delta >= 0 ? 'ADJUSTMENT_ADD' : 'ADJUSTMENT_SUB',
        quantity: Math.abs(delta),
        notes: `Manual adjustment from Pharmacy UI (${delta > 0 ? '+' : ''}${delta})`,
      });

      const newQty = Math.max(0, activeAdjustMed.stockQuantity + delta);
      await Promise.all([fetchPharmacyData(), refreshMedicines?.()]);

      showToast({
        type: 'success',
        title: t('Inventory Restocked'),
        message: `${activeAdjustMed.name} ${t('stock updated to')} ${newQty} ${t('units')}.`,
      });

      setActiveAdjustMed(null);
    } catch (err: any) {
      showToast({
        type: 'error',
        title: t('Stock Adjustment Failed'),
        message: err?.message || t('Failed to record stock movement on server.'),
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Pill className="w-6 h-6 text-sky-600" />
            <span>{t('Pharmacy & Formulary Inventory Management')}</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {t('Prescription dispensary, drug catalog CRUD, batch expiry tracking, and stock monitoring.')}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right hidden sm:block">
            <span className="text-xs text-slate-400">{t('Total Asset Valuation')}</span>
            <p className="text-base font-bold font-mono text-emerald-600">
              ${totalStockValue.toLocaleString()}
            </p>
          </div>
          <button
            onClick={() => fetchPharmacyData()}
            disabled={isLoading}
            title={t('Refresh from PostgreSQL Database')}
            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={handleOpenCreate}
            id="btn-new-medicine"
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>{t('+ New Medicine')}</span>
          </button>
        </div>
      </div>

      {/* KPI Badges */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
        <div className="bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-slate-500 dark:text-slate-400">{t('Active Formulary Items')}</p>
            <p className="text-2xl font-bold font-mono text-slate-900 dark:text-slate-100 mt-0.5">
              {activeFormularyCount}
            </p>
          </div>
          <Package className="w-8 h-8 text-sky-500 opacity-80" />
        </div>

        <div className="bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-slate-500 dark:text-slate-400">{t('Critical Low Stock Alerts')}</p>
            <p className="text-2xl font-bold font-mono text-rose-600 mt-0.5">
              {lowStockCount}
            </p>
          </div>
          <AlertTriangle className="w-8 h-8 text-rose-500 opacity-80" />
        </div>

        <div className="bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-slate-500 dark:text-slate-400">{t('Therapeutic Categories')}</p>
            <p className="text-2xl font-bold font-mono text-purple-600 mt-0.5">
              {categories.length}
            </p>
          </div>
          <Layers className="w-8 h-8 text-purple-500 opacity-80" />
        </div>
      </div>

      {/* Search and Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs text-xs">
        <div className="flex items-center gap-2 flex-1 min-w-[240px] max-w-md bg-slate-50 dark:bg-slate-800 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder={t('Search by brand name, generic name, batch, supplier...')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-transparent border-none outline-hidden text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 outline-hidden"
          >
            <option value="all">{t('All Categories')}</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {t(c)}
              </option>
            ))}
          </select>

          <button
            onClick={() => setShowLowStockOnly(!showLowStockOnly)}
            className={`px-3 py-2 rounded-lg font-medium transition-colors ${
              showLowStockOnly
                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-300 dark:border-rose-900'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
            }`}
          >
            {t('Low Stock Only')} ({lowStockCount})
          </button>

          <button
            onClick={() => setShowArchived(!showArchived)}
            className={`px-3 py-2 rounded-lg font-medium transition-colors ${
              showArchived
                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-900'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
            }`}
          >
            {showArchived ? t('Hide Archived') : t('Show Archived')}
          </button>
        </div>
      </div>

      {/* Error state banner */}
      {fetchError && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 flex items-center justify-between text-rose-800 dark:text-rose-300 text-xs">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{fetchError}</span>
          </div>
          <button
            onClick={fetchPharmacyData}
            className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold transition-colors flex items-center gap-1"
          >
            <RefreshCw className="w-3 h-3" />
            <span>{t('Retry')}</span>
          </button>
        </div>
      )}

      {/* Loading state indicator */}
      {isLoading && (
        <div className="flex items-center justify-center p-4 text-xs text-slate-500 dark:text-slate-400 gap-2 bg-slate-50 dark:bg-slate-900/40 rounded-xl border border-slate-200 dark:border-slate-800">
          <RefreshCw className="w-4 h-4 animate-spin text-sky-600" />
          <span>{t('Synchronizing live formulary from PostgreSQL...')}</span>
        </div>
      )}

      {/* Medicines Table */}
      <div className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900/50 text-slate-500 uppercase font-semibold border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4">{t('Medicine Brand & ID')}</th>
                <th className="py-3 px-4">{t('Generic Formulation')}</th>
                <th className="py-3 px-4">{t('Category')}</th>
                <th className="py-3 px-4">{t('Batch & Expiry')}</th>
                <th className="py-3 px-4 text-right">{t('Unit Price')}</th>
                <th className="py-3 px-4 text-center">{t('Stock Level')}</th>
                <th className="py-3 px-4 text-right">{t('Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {filteredMedicines.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8">
                    <EmptyState
                      icon={Pill}
                      title={
                        search || selectedCategory !== 'all' || showLowStockOnly
                          ? t('No matching medicines found')
                          : t('Pharmacy formulary is empty')
                      }
                      description={
                        search || selectedCategory !== 'all' || showLowStockOnly
                          ? t('No medicines match your current filters. Try resetting your search or category selection.')
                          : t('No pharmaceutical products are registered for this hospital. Add your first medicine to get started.')
                      }
                      actionLabel={
                        search || selectedCategory !== 'all' || showLowStockOnly
                          ? t('Reset Filters')
                          : t('Register Medicine')
                      }
                      onAction={
                        search || selectedCategory !== 'all' || showLowStockOnly
                          ? () => {
                              setSearch('');
                              setSelectedCategory('all');
                              setShowLowStockOnly(false);
                            }
                          : handleOpenCreate
                      }
                      actionIcon={
                        search || selectedCategory !== 'all' || showLowStockOnly
                          ? undefined
                          : Plus
                      }
                      compact
                    />
                  </td>
                </tr>
              ) : (
                filteredMedicines.map((med) => {
                  const isLow = med.stockQuantity <= (med.minStockAlert || med.minStockLevel || 10);

                  return (
                    <tr
                      key={med.id}
                      className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${
                        med.isArchived ? 'opacity-60 bg-slate-50/50 dark:bg-slate-900/30' : ''
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                          <span>{med.name}</span>
                          {med.isArchived && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300 font-semibold">
                              {t('Archived')}
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-[10px] text-slate-400">
                          {med.id} &bull; {med.manufacturer}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                        {med.genericName}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {t(med.category)}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px]">
                        <div>{med.batchNumber}</div>
                        <div className="text-[10px] text-slate-400">{t('Exp')}: {med.expiryDate}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-800 dark:text-slate-200">
                        ${(med.unitPrice || med.sellingPrice || 0).toFixed(2)}
                        <span className="text-[10px] font-normal text-slate-400 block">
                          /{med.unit ? t(med.unit) : t('Unit')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex flex-col items-center">
                          <span
                            className={`font-mono font-bold text-sm ${
                              isLow ? 'text-rose-600' : 'text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {med.stockQuantity}
                          </span>
                          {isLow && !med.isArchived && (
                            <span className="text-[9px] font-bold text-rose-600 uppercase flex items-center gap-0.5">
                              <AlertTriangle className="w-2.5 h-2.5" /> {t('Reorder')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setActiveAdjustMed(med)}
                            title={t('Restock / Adjust quantity')}
                            className="px-2 py-1 rounded bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 hover:bg-sky-100 font-semibold text-[11px]"
                          >
                            {t('Restock')}
                          </button>
                          <button
                            onClick={() => handleOpenEdit(med)}
                            title={t('Edit medicine details')}
                            className="p-1 rounded text-slate-500 hover:text-sky-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          {!med.isArchived && (
                            <button
                              onClick={() => setConfirmDeleteMed(med)}
                              title={t('Archive / Remove medicine')}
                              className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Archive className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Medicine Modal */}
      {isMedModalOpen && (
        <div
          id="medicine-modal-backdrop"
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in"
          onClick={() => setIsMedModalOpen(false)}
        >
          <div
            id="medicine-modal-container"
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden border border-slate-200 dark:border-slate-800 my-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/40">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Pill className="w-5 h-5 text-sky-600" />
                <span>{editingMedId ? t('Edit Medicine Details') : t('Register New Medicine to Formulary')}</span>
              </h2>
              <button
                onClick={() => setIsMedModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveMedicine} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Medicine Brand Name *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={medFormData.name}
                    onChange={(e) => setMedFormData({ ...medFormData, name: e.target.value })}
                    placeholder="e.g. Amoxicillin 500mg"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                  {formErrors.name && (
                    <p className="text-rose-600 text-[11px] mt-0.5">{formErrors.name}</p>
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Generic / Chemical Formulation *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={medFormData.genericName}
                    onChange={(e) => setMedFormData({ ...medFormData, genericName: e.target.value })}
                    placeholder="e.g. Amoxicillin Trihydrate"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Therapeutic Category *')}
                  </label>
                  <select
                    value={medFormData.category}
                    onChange={(e) =>
                      setMedFormData({ ...medFormData, category: e.target.value as Medicine['category'] })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {t(c)}
                      </option>
                    ))}
                  </select>
                  {formErrors.category && (
                    <p className="text-rose-600 text-[11px] mt-0.5">{formErrors.category}</p>
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Dosage Unit Form')}
                  </label>
                  <select
                    value={medFormData.unit}
                    onChange={(e) => setMedFormData({ ...medFormData, unit: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    {units.map((u) => (
                      <option key={u} value={u}>
                        {t(u)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Manufacturer / Supplier *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={medFormData.manufacturer}
                    onChange={(e) => setMedFormData({ ...medFormData, manufacturer: e.target.value })}
                    placeholder="e.g. Pfizer, GSK, Cipla"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Batch Lot Number *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={medFormData.batchNumber}
                    onChange={(e) => setMedFormData({ ...medFormData, batchNumber: e.target.value })}
                    placeholder="e.g. BAT-2026-X1"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                  {formErrors.batchNumber && (
                    <p className="text-rose-600 text-[11px] mt-0.5">{formErrors.batchNumber}</p>
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Expiration Date *')}
                  </label>
                  <input
                    type="date"
                    required
                    value={medFormData.expiryDate}
                    onChange={(e) => setMedFormData({ ...medFormData, expiryDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                  {formErrors.expiryDate && (
                    <p className="text-rose-600 text-[11px] mt-0.5">{formErrors.expiryDate}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Purchase Cost ($)')}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={medFormData.purchasePrice}
                    onChange={(e) =>
                      setMedFormData({ ...medFormData, purchasePrice: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Selling Price ($) *')}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={medFormData.sellingPrice}
                    onChange={(e) =>
                      setMedFormData({ ...medFormData, sellingPrice: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                  {formErrors.price && (
                    <p className="text-rose-600 text-[11px] mt-0.5">{formErrors.price}</p>
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Stock Quantity *')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={medFormData.stockQuantity}
                    onChange={(e) =>
                      setMedFormData({ ...medFormData, stockQuantity: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                  {formErrors.stockQuantity && (
                    <p className="text-rose-600 text-[11px] mt-0.5">{formErrors.stockQuantity}</p>
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Reorder Alert Level')}
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={medFormData.minStockLevel}
                    onChange={(e) =>
                      setMedFormData({ ...medFormData, minStockLevel: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsMedModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  id="btn-save-medicine"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-bold shadow-xs transition-colors"
                >
                  {isSubmitting ? t('Saving...') : (editingMedId ? t('Update Medicine') : t('Save New Medicine'))}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Adjust Stock Modal */}
      {activeAdjustMed && (
        <div
          id="adjust-stock-backdrop"
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
          onClick={() => setActiveAdjustMed(null)}
        >
          <div
            id="adjust-stock-container"
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden border border-slate-200 dark:border-slate-800 p-6 space-y-4 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <span className="text-[10px] text-slate-400 font-mono">{activeAdjustMed.id}</span>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {activeAdjustMed.name}
                </h3>
              </div>
              <button
                onClick={() => setActiveAdjustMed(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1 text-slate-600 dark:text-slate-400">
              <p>
                {t('Current Quantity in Dispensary:')}{' '}
                <span className="font-bold text-slate-900 dark:text-slate-100 font-mono">
                  {activeAdjustMed.stockQuantity} {activeAdjustMed.unit ? t(activeAdjustMed.unit) : t('units')}
                </span>
              </p>
              <p>
                {t('Batch')}: <span className="font-mono">{activeAdjustMed.batchNumber}</span>
              </p>
            </div>

            <form onSubmit={handleStockAdjust} className="space-y-4">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Quantity Adjustment (positive to add, negative to deduct)')}
                </label>
                <input
                  type="number"
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setActiveAdjustMed(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold"
                >
                  {t('Update Stock')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete / Archive ConfirmDialog */}
      <ConfirmDialog
        isOpen={!!confirmDeleteMed}
        title={t('Archive Medicine Record')}
        message={`${t('Are you sure you want to archive')} "${confirmDeleteMed?.name}" (${confirmDeleteMed?.id})? ${t('It will be deactivated from active formulary selection.')}`}
        confirmText={t('Archive Medicine')}
        cancelText={t('Cancel')}
        variant="warning"
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDeleteMed(null)}
      />
    </div>
  );
};
