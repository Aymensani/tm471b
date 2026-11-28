import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { ClassifiedDevice, ToastItem } from '../types/adds';
import {
  formatDateOnly,
  isValidMac,
  normalizeMac,
  resolveOuiVendor,
} from '../utils/ouiLookup';

interface UnauthorizedAlertModalProps {
  isOpen: boolean;
  onClose: () => void;
  unauthorizedDevices: ClassifiedDevice[];
  spoofedDevices: ClassifiedDevice[];
  isTestAlert?: boolean;
  onQuickAuthorize: (device: ClassifiedDevice) => void;
  onRestoreSpoofed: (deviceId: string) => void;
}

export function UnauthorizedAlertModal({
  isOpen,
  onClose,
  unauthorizedDevices,
  spoofedDevices,
  isTestAlert = false,
  onQuickAuthorize,
  onRestoreSpoofed,
}: UnauthorizedAlertModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const hasSpoofing = spoofedDevices.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fr4-alert-title"
    >
      <div className="w-full max-w-2xl rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-6 py-4 bg-[#fef2f2] border-b border-red-200">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-100 text-[#721c24]">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="fr4-alert-title"
                className="text-base font-semibold text-[#721c24]"
              >
                {isTestAlert
                  ? 'Dual-Channel Security Alert Test'
                  : hasSpoofing
                  ? 'ARP Spoofing & Unauthorized Device Alert'
                  : 'Unauthorized Network Devices Detected'}
              </h2>
              <p className="text-xs text-red-900/80 mt-0.5">
                {isTestAlert
                  ? 'Verification of visual modal (FR4) and Web Audio dual-tone alert (FR5).'
                  : `${unauthorizedDevices.length} unrecognized MAC address${
                      unauthorizedDevices.length === 1 ? '' : 'es'
                    } detected on the local subnet.${
                      hasSpoofing
                        ? ` ${spoofedDevices.length} active ARP/IP binding anomaly flagged.`
                        : ''
                    }`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close alert dialog"
            className="rounded-lg p-1.5 text-red-900/70 hover:bg-red-100 hover:text-red-900 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto px-6 py-5 space-y-5">
          {hasSpoofing && (
            <div className="rounded-lg bg-[#fffbeb] border border-amber-200 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#92400e]">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>ARP / IP Binding Anomaly (Potential MAC Spoofing)</span>
              </div>
              <div className="divide-y divide-amber-200/70">
                {spoofedDevices.map((dev) => (
                  <div
                    key={dev.id}
                    className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div className="text-xs text-amber-950 space-y-0.5">
                      <div className="font-medium">
                        IP{' '}
                        <span className="font-mono tabular-nums font-semibold">
                          {dev.ip}
                        </span>{' '}
                        ({dev.hostname}) changed hardware address
                      </div>
                      <div className="font-mono text-[11px] text-amber-900">
                        Previous: {dev.spoofedFromMac ?? dev.originalMac} → New:{' '}
                        <span className="font-semibold text-red-700">
                          {dev.mac}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRestoreSpoofed(dev.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      Restore Baseline MAC
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {unauthorizedDevices.length === 0 ? (
            <div className="rounded-lg bg-[#ecfdf5] border border-emerald-200 p-4 flex items-center gap-3 text-sm text-[#155724]">
              <ShieldCheck className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>
                All active hosts on the subnet are currently authorized in{' '}
                <span className="font-mono">whitelist.json</span>.
              </span>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="text-xs font-medium text-slate-500">
                Unrecognized Devices ({unauthorizedDevices.length}) — Authorize
                trusted hardware immediately or investigate unknown endpoints
              </div>
              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 overflow-hidden">
                {unauthorizedDevices.map((device) => (
                  <div
                    key={device.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-[#fef2f2]/65"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                        <span className="font-mono font-semibold tabular-nums text-slate-900">
                          {device.ip}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-xs text-[#721c24] font-medium">
                          {device.mac}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                        <span className="font-medium text-slate-800">
                          {device.hostname}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span>{device.vendor}</span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span>{device.deviceType}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onQuickAuthorize(device)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#4f46e5] text-white hover:bg-[#4338ca] transition-colors whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      Add to Whitelist
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-4 px-6 py-3.5 bg-slate-50 border-t border-slate-200">
          <span className="text-xs text-slate-500">
            Alert delivery conforms to dual-channel visual + audible notification
            controls (FR4 & FR5).
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            Acknowledge & Close
          </button>
        </div>
      </div>
    </div>
  );
}

interface DeviceNameModalProps {
  isOpen: boolean;
  mode: 'authorize' | 'edit';
  mac: string;
  initialName: string;
  ip?: string;
  vendor?: string;
  onCancel: () => void;
  onSubmit: (friendlyName: string) => void;
}

export function DeviceNameModal({
  isOpen,
  mode,
  mac,
  initialName,
  ip,
  vendor,
  onCancel,
  onSubmit,
}: DeviceNameModalProps) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState('');

  useEffect(() => {
    setName(initialName);
    setError('');
  }, [initialName, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError('Enter a descriptive friendly name (at least 2 characters).');
      return;
    }
    onSubmit(trimmed);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="device-name-modal-title"
    >
      <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2
            id="device-name-modal-title"
            className="text-base font-semibold text-slate-900"
          >
            {mode === 'authorize'
              ? 'Authorize Device to Whitelist'
              : 'Edit Friendly Name'}
          </h2>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-600 space-y-1">
            <div className="flex items-center justify-between">
              <span>MAC Address</span>
              <span className="font-mono font-semibold text-slate-900">
                {normalizeMac(mac)}
              </span>
            </div>
            {ip && (
              <div className="flex items-center justify-between">
                <span>IP Address</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {ip}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span>OUI Vendor</span>
              <span className="text-slate-800">
                {vendor || resolveOuiVendor(mac)}
              </span>
            </div>
          </div>

          <div>
            <label
              htmlFor="friendly-device-name"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Friendly Name (saved in whitelist.json)
            </label>
            <input
              id="friendly-device-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder="e.g., Office Laptop or Guest Smartphone"
              autoFocus
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#4f46e5] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            {error && <p className="mt-1.5 text-xs text-red-600">{error}</p>}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-xs font-medium bg-[#4f46e5] text-white hover:bg-[#4338ca] transition-colors"
            >
              {mode === 'authorize' ? 'Add to Whitelist' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ManualWhitelistModalProps {
  isOpen: boolean;
  existingMacs: Set<string>;
  onCancel: () => void;
  onAdd: (entry: { mac: string; name: string; date_added: string }) => void;
}

export function ManualWhitelistModal({
  isOpen,
  existingMacs,
  onCancel,
  onAdd,
}: ManualWhitelistModalProps) {
  const [macInput, setMacInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [dateInput, setDateInput] = useState(formatDateOnly());
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setMacInput('');
      setNameInput('');
      setDateInput(formatDateOnly());
      setError('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const trimmedMac = macInput.trim();
  const validFormat = isValidMac(trimmedMac);
  const detectedVendor = validFormat ? resolveOuiVendor(trimmedMac) : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validFormat) {
      setError(
        'Enter a valid 48-bit MAC address using colon or hyphen separators (e.g., aa:bb:cc:11:22:33).'
      );
      return;
    }
    const normalized = normalizeMac(trimmedMac);
    if (existingMacs.has(normalized)) {
      setError('This MAC address is already present in the whitelist.');
      return;
    }
    if (nameInput.trim().length < 2) {
      setError('Enter a friendly device name (at least 2 characters).');
      return;
    }
    onAdd({
      mac: normalized,
      name: nameInput.trim(),
      date_added: dateInput || formatDateOnly(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manual-whitelist-title"
    >
      <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2
            id="manual-whitelist-title"
            className="text-base font-semibold text-slate-900"
          >
            Add Device Manually
          </h2>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label
              htmlFor="manual-mac-input"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Hardware MAC Address
            </label>
            <input
              id="manual-mac-input"
              type="text"
              value={macInput}
              onChange={(e) => {
                setMacInput(e.target.value);
                if (error) setError('');
              }}
              placeholder="aa:bb:cc:11:22:33"
              autoFocus
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#4f46e5] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            <div className="mt-1.5 flex items-center justify-between text-xs">
              <span className="text-slate-500">
                Format: 6 hex octets separated by <span className="font-mono">:</span> or{' '}
                <span className="font-mono">-</span>
              </span>
              {detectedVendor && (
                <span className="font-medium text-emerald-700">
                  OUI: {detectedVendor}
                </span>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="manual-name-input"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Friendly Name
            </label>
            <input
              id="manual-name-input"
              type="text"
              value={nameInput}
              onChange={(e) => {
                setNameInput(e.target.value);
                if (error) setError('');
              }}
              placeholder="e.g., Main Wi-Fi Router"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#4f46e5] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label
              htmlFor="manual-date-input"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Date Added
            </label>
            <input
              id="manual-date-input"
              type="date"
              value={dateInput}
              onChange={(e) => setDateInput(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 font-mono text-sm text-slate-900 focus:border-[#4f46e5] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          {error && (
            <div className="rounded-lg bg-[#fef2f2] border border-red-200 px-3 py-2 text-xs text-[#721c24]">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-xs font-medium bg-[#4f46e5] text-white hover:bg-[#4338ca] transition-colors"
            >
              Add to Whitelist
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmModal({
  isOpen,
  title,
  description,
  confirmLabel,
  destructive = true,
  onCancel,
  onConfirm,
}: ConfirmModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
        <div className="p-6 space-y-3">
          <h2
            id="confirm-modal-title"
            className="text-base font-semibold text-slate-900"
          >
            {title}
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">{description}</p>
        </div>
        <div className="flex items-center justify-end gap-2.5 px-6 py-3.5 bg-slate-50 border-t border-slate-200">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 rounded-lg text-xs font-medium text-white transition-colors ${
              destructive
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-[#4f46e5] hover:bg-[#4338ca]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-full max-w-sm pointer-events-none"
    >
      {toasts.map((toast) => {
        const styles =
          toast.variant === 'success'
            ? 'bg-white border-emerald-200 text-slate-900'
            : toast.variant === 'danger'
            ? 'bg-white border-red-200 text-slate-900'
            : toast.variant === 'warning'
            ? 'bg-white border-amber-200 text-slate-900'
            : 'bg-white border-slate-200 text-slate-900';

        const icon =
          toast.variant === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : toast.variant === 'danger' ? (
            <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          ) : toast.variant === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          ) : (
            <Info className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
          );

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 shadow-lg ${styles}`}
          >
            {icon}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-slate-900">
                {toast.title}
              </div>
              {toast.description && (
                <div className="text-xs text-slate-600 mt-0.5 leading-snug">
                  {toast.description}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-slate-400 hover:text-slate-700 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
