import React, { useRef, useState } from 'react';
import {
  Download,
  Upload,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  FileJson,
  RefreshCw,
  HardDriveDownload,
  Lock
} from 'lucide-react';
import { useInventory } from '../context/InventoryContext';
import { BackupValidationResult } from '../types/inventory';

export function buildBackupFilename(shopName: string): string {
  const cleanShop = (shopName || 'Apex_Cellular_Hub')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const datePart = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const timePart = `${pad(now.getHours())}-${pad(now.getMinutes())}`;
  return `${cleanShop || 'CellularPOS'}_Backup_${datePart}_${timePart}.json`;
}

interface BackupRestorePanelProps {
  onRestoreComplete?: () => void;
}

export const BackupRestorePanel: React.FC<BackupRestorePanelProps> = ({
  onRestoreComplete
}) => {
  const {
    shopSettings,
    buildBackupPayload,
    exportDatabaseJson,
    validateBackupJson,
    restoreDatabaseBackup,
    hasPermission
  } = useInventory();

  const canBackup = hasPermission('exportBackup');
  const currentPayload = React.useMemo(() => buildBackupPayload(), [buildBackupPayload]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [downloadSummary, setDownloadSummary] = useState<{
    filename: string;
    counts: typeof currentPayload.counts;
    at: string;
  } | null>(null);

  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [validation, setValidation] = useState<BackupValidationResult | null>(null);
  const [autoDownloadFirst, setAutoDownloadFirst] = useState<boolean>(true);
  const [confirmCode] = useState<string>(() =>
    String(Math.floor(1000 + Math.random() * 9000))
  );
  const [activeCode, setActiveCode] = useState<string>(confirmCode);
  const [enteredCode, setEnteredCode] = useState<string>('');
  const [restoreFeedback, setRestoreFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const triggerDownload = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadBackup = () => {
    if (!canBackup) return;
    const filename = buildBackupFilename(shopSettings.shopName);
    const json = exportDatabaseJson();
    triggerDownload(filename, json);
    setDownloadSummary({
      filename,
      counts: currentPayload.counts,
      at: new Date().toLocaleTimeString()
    });
  };

  const processJsonText = (rawText: string, sourceName: string) => {
    setRestoreFeedback(null);
    setSelectedFileName(sourceName);
    const result = validateBackupJson(rawText);
    setValidation(result);
    setActiveCode(String(Math.floor(1000 + Math.random() * 9000)));
    setEnteredCode('');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.json') && file.type !== 'application/json') {
      setSelectedFileName(file.name);
      setValidation({
        valid: false,
        error: 'Please select a valid .json backup file.'
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = typeof ev.target?.result === 'string' ? ev.target.result : '';
      processJsonText(text, file.name);
    };
    reader.onerror = () => {
      setValidation({
        valid: false,
        error: 'Unable to read the selected file. Please check file permissions.'
      });
    };
    reader.readAsText(file);
  };

  const handleConfirmRestore = () => {
    if (!canBackup || !validation?.valid || !validation.payload) return;
    if (enteredCode.trim() !== activeCode) return;

    if (autoDownloadFirst) {
      const safetyFilename = buildBackupFilename(`${shopSettings.shopName}_PreRestore`);
      const safetyJson = exportDatabaseJson();
      triggerDownload(safetyFilename, safetyJson);
    }

    const res = restoreDatabaseBackup(validation.payload);
    if (res.ok) {
      const counts = validation.payload.counts;
      setRestoreFeedback({
        type: 'success',
        message: `Backup restored cleanly (${counts.devices} phones, ${counts.invoices} sales, ${counts.purchaseBills} purchases, ${counts.customers + counts.suppliers} parties).`
      });
      setValidation(null);
      setSelectedFileName('');
      setEnteredCode('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      if (onRestoreComplete) {
        onRestoreComplete();
      }
    } else {
      setRestoreFeedback({
        type: 'error',
        message: res.error || 'Failed to restore backup.'
      });
    }
  };

  if (!canBackup) {
    return (
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 flex items-center gap-3 text-xs text-amber-800">
        <Lock className="w-5 h-5 text-amber-600 shrink-0" />
        <div>
          <div className="font-bold">Backup & Restore Restricted</div>
          <p className="mt-0.5 text-amber-700">
            Your active staff role does not include Backup Export/Restore permission. Ask an Admin or Accountant to perform database backups.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Live Snapshot Overview & Download Card */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 shrink-0">
              <HardDriveDownload className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">
                1. Download Full JSON Backup (.json)
              </h3>
              <p className="text-xs text-[#475569] mt-0.5">
                Packages all phones, IMEIs, accessories, bills, returns, customer & supplier ledgers, cash/bank accounts, repairs, and staff audit logs.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownloadBackup}
            className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-lg shadow-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Download JSON Backup</span>
          </button>
        </div>

        {/* Current Database Counts Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 text-xs">
          <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
            <div className="text-[11px] text-[#475569]">Phones / IMEIs</div>
            <div className="text-base font-bold font-mono text-[#0F172A] tabular-nums mt-0.5">
              {currentPayload.counts.devices}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
            <div className="text-[11px] text-[#475569]">Accessories</div>
            <div className="text-base font-bold font-mono text-[#0F172A] tabular-nums mt-0.5">
              {currentPayload.counts.accessories}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
            <div className="text-[11px] text-[#475569]">Sale Invoices</div>
            <div className="text-base font-bold font-mono text-[#0F172A] tabular-nums mt-0.5">
              {currentPayload.counts.invoices}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
            <div className="text-[11px] text-[#475569]">Purchase Bills</div>
            <div className="text-base font-bold font-mono text-[#0F172A] tabular-nums mt-0.5">
              {currentPayload.counts.purchaseBills}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
            <div className="text-[11px] text-[#475569]">Parties (C+S)</div>
            <div className="text-base font-bold font-mono text-[#0F172A] tabular-nums mt-0.5">
              {currentPayload.counts.customers + currentPayload.counts.suppliers}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
            <div className="text-[11px] text-[#475569]">Ledger & Cash</div>
            <div className="text-base font-bold font-mono text-[#0F172A] tabular-nums mt-0.5">
              {currentPayload.counts.customerLedgers +
                currentPayload.counts.supplierLedgers +
                currentPayload.counts.cashBankTransactions}
            </div>
          </div>
        </div>

        {downloadSummary && (
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold">
                Backup downloaded at {downloadSummary.at}:{' '}
                <span className="font-mono text-emerald-800">{downloadSummary.filename}</span>
              </div>
              <div className="text-[11px] text-emerald-700">
                Included {downloadSummary.counts.productModels} models ·{' '}
                {downloadSummary.counts.devices} phones/IMEIs ·{' '}
                {downloadSummary.counts.purchaseBills} purchase bills ·{' '}
                {downloadSummary.counts.purchaseOrders ?? 0} purchase orders ·{' '}
                {downloadSummary.counts.invoices} invoices ·{' '}
                {downloadSummary.counts.saleReturns + downloadSummary.counts.purchaseReturns} returns ·{' '}
                {downloadSummary.counts.customers} customers ·{' '}
                {downloadSummary.counts.suppliers} suppliers ·{' '}
                {downloadSummary.counts.repairs} repairs ·{' '}
                {downloadSummary.counts.monthlyBackupClaims ?? 0} backup claims ·{' '}
                {downloadSummary.counts.dailyCashClosings ?? 0} Z-reports ·{' '}
                {downloadSummary.counts.stockAudits ?? 0} stock audits ·{' '}
                {downloadSummary.counts.warrantyClaims ?? 0} warranty claims ·{' '}
                {downloadSummary.counts.comboBundles ?? 0} combo bundles ·{' '}
                {downloadSummary.counts.lockedPeriods ?? 0} locked periods ·{' '}
                {downloadSummary.counts.demandEntries ?? 0} demand requests ·{' '}
                {downloadSummary.counts.customerCareFollowUps ?? 0} care follow-ups ·{' '}
                {downloadSummary.counts.cashBankTransactions} cash/bank entries.
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Upload / Restore Card */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">
                2. Upload & Restore from JSON Backup (.json)
              </h3>
              <p className="text-xs text-[#475569] mt-0.5">
                Validates backup structure, previews record counts, and requires a 4-digit verification code before overwriting live store data.
              </p>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2.5 bg-white hover:bg-slate-50 text-[#0F172A] font-semibold text-xs rounded-lg border border-[#E2E8F0] shadow-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <FileJson className="w-4 h-4 text-indigo-600" />
            <span>{selectedFileName ? 'Choose Different .json' : 'Select .json Backup File'}</span>
          </button>
        </div>

        {restoreFeedback && (
          <div
            className={`p-3.5 rounded-lg border text-xs flex items-start gap-2.5 ${
              restoreFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {restoreFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            )}
            <div className="font-semibold">{restoreFeedback.message}</div>
          </div>
        )}

        {validation && !validation.valid && (
          <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">Backup File Validation Failed ({selectedFileName})</div>
              <p className="mt-0.5 text-rose-700">{validation.error}</p>
            </div>
          </div>
        )}

        {validation?.valid && validation.summary && (
          <div className="p-4 bg-[#F8FAFC] border border-amber-300 rounded-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-[#0F172A] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Validated Backup Ready: {selectedFileName}</span>
                </div>
                <div className="text-[11px] text-[#475569] mt-0.5">
                  Store: <strong>{validation.summary.appName}</strong> · Version{' '}
                  <span className="font-mono">{validation.summary.version}</span> · Exported{' '}
                  <span className="font-mono">
                    {new Date(validation.summary.exportedAt).toLocaleString()}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setValidation(null);
                  setSelectedFileName('');
                  setEnteredCode('');
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                className="text-xs font-semibold text-[#475569] hover:text-[#0F172A] underline self-start sm:self-auto"
              >
                Cancel
              </button>
            </div>

            {/* Backup Preview Counts */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="bg-white border border-[#E2E8F0] rounded-lg p-2.5">
                <span className="text-[11px] text-[#475569]">Phones / Models</span>
                <div className="font-mono font-bold text-[#0F172A] tabular-nums">
                  {validation.summary.counts.devices} / {validation.summary.counts.productModels}
                </div>
              </div>
              <div className="bg-white border border-[#E2E8F0] rounded-lg p-2.5">
                <span className="text-[11px] text-[#475569]">Sales, Bills &amp; POs</span>
                <div className="font-mono font-bold text-[#0F172A] tabular-nums">
                  {validation.summary.counts.invoices} / {validation.summary.counts.purchaseBills} /{' '}
                  {validation.summary.counts.purchaseOrders ?? 0}
                </div>
              </div>
              <div className="bg-white border border-[#E2E8F0] rounded-lg p-2.5">
                <span className="text-[11px] text-[#475569]">Customers & Suppliers</span>
                <div className="font-mono font-bold text-[#0F172A] tabular-nums">
                  {validation.summary.counts.customers} / {validation.summary.counts.suppliers}
                </div>
              </div>
              <div className="bg-white border border-[#E2E8F0] rounded-lg p-2.5">
                <span className="text-[11px] text-[#475569]">Ledgers, Z-Reports &amp; Audits</span>
                <div className="font-mono font-bold text-[#0F172A] tabular-nums">
                  {validation.summary.counts.customerLedgers +
                    validation.summary.counts.supplierLedgers +
                    validation.summary.counts.cashBankTransactions}{' '}
                  / {validation.summary.counts.dailyCashClosings ?? 0} /{' '}
                  {validation.summary.counts.stockAudits ?? 0}
                </div>
              </div>
            </div>

            {/* Pre-Restore Safeguard */}
            <label className="flex items-center gap-2.5 text-xs text-[#0F172A] bg-white border border-[#E2E8F0] rounded-lg p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={autoDownloadFirst}
                onChange={(e) => setAutoDownloadFirst(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>
                <strong>Auto-download a safety backup of current live data first</strong> before overwriting (recommended)
              </span>
            </label>

            {/* 4-Digit Verification Code */}
            <div className="bg-white border border-rose-200 rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-bold text-rose-800">
                  Overwrite Confirmation Required
                </div>
                <div className="text-[11px] text-[#475569]">
                  Enter verification code{' '}
                  <span className="font-mono font-extrabold text-sm text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200 tracking-widest">
                    {activeCode}
                  </span>{' '}
                  to restore this backup:
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={enteredCode}
                  onChange={(e) => setEnteredCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="4-digit code"
                  className="w-28 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-center font-mono font-bold text-sm tracking-widest text-[#0F172A] focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  disabled={enteredCode.trim() !== activeCode}
                  onClick={handleConfirmRestore}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-semibold text-xs rounded-lg shadow-sm flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Confirm Restore Backup</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
