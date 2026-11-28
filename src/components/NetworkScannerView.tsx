import {
  AlertTriangle,
  CheckCircle2,
  Play,
  Plus,
  Radio,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';
import { ClassifiedDevice, ScanConfig } from '../types/adds';
import {
  compareIpAddresses,
  formatShortTime,
  isValidCidr,
} from '../utils/ouiLookup';
import { LanTopologyMap } from './LanTopologyMap';
import { MacHeaderTooltip } from './MacHeaderTooltip';

interface NetworkScannerViewProps {
  devices: ClassifiedDevice[];
  config: ScanConfig;
  isScanning: boolean;
  scanProgress: number;
  onUpdateConfig: (patch: Partial<ScanConfig>) => void;
  onStartScan: () => void;
  onImportCsvFile: (file: File) => void;
  onTriggerPassiveFrame: () => void;
  onAuthorizeClick: (device: ClassifiedDevice) => void;
  onRemoveWhitelistClick: (device: ClassifiedDevice) => void;
  onRestoreSpoofed: (deviceId: string) => void;
}

export function NetworkScannerView({
  devices,
  config,
  isScanning,
  scanProgress,
  onUpdateConfig,
  onStartScan,
  onImportCsvFile,
  onTriggerPassiveFrame,
  onAuthorizeClick,
  onRemoveWhitelistClick,
  onRestoreSpoofed,
}: NetworkScannerViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [cidrDraft, setCidrDraft] = useState(config.subnetCidr);
  const [cidrError, setCidrError] = useState('');

  const sortedDevices = useMemo(
    () => [...devices].sort((a, b) => compareIpAddresses(a.ip, b.ip)),
    [devices]
  );

  const handleCidrChange = (value: string) => {
    setCidrDraft(value);
    if (isValidCidr(value)) {
      setCidrError('');
      onUpdateConfig({ subnetCidr: value.trim() });
    } else {
      setCidrError('Enter a valid IPv4 CIDR block (e.g., 192.168.1.0/24).');
    }
  };

  const handleIntervalChange = (raw: string) => {
    const parsed = parseInt(raw, 10);
    if (!Number.isNaN(parsed)) {
      const clamped = Math.min(3600, Math.max(10, parsed));
      onUpdateConfig({ autoScanIntervalSec: clamped });
    }
  };

  const handleTimeoutChange = (raw: string) => {
    const parsed = parseFloat(raw);
    if (!Number.isNaN(parsed)) {
      const clamped = Math.min(10, Math.max(0.5, parsed));
      onUpdateConfig({ arpTimeoutSec: clamped });
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportCsvFile(file);
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Configuration & Passive Monitor Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Active ARP Scan Configuration Panel */}
        <div className="lg:col-span-7 rounded-xl bg-white border border-slate-200 p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Active ARP Scan Configuration
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Mirrors Scapy{' '}
                  <span className="font-mono text-slate-700">
                    srp(Ether/ARP, timeout={config.arpTimeoutSec})
                  </span>{' '}
                  engine parameters
                </p>
              </div>
              <button
                type="button"
                onClick={onStartScan}
                disabled={isScanning}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#4f46e5] text-white hover:bg-[#4338ca] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                {isScanning ? `Scanning ${scanProgress}%` : 'Run Active Sweep'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="scanner-cidr"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Target Subnet CIDR
                </label>
                <input
                  id="scanner-cidr"
                  type="text"
                  value={cidrDraft}
                  onChange={(e) => handleCidrChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#4f46e5] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                {cidrError && (
                  <p className="mt-1 text-[11px] text-red-600">{cidrError}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="scanner-interval"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Auto-Scan Interval (10–3600s)
                </label>
                <input
                  id="scanner-interval"
                  type="number"
                  min={10}
                  max={3600}
                  value={config.autoScanIntervalSec}
                  onChange={(e) => handleIntervalChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono tabular-nums text-xs text-slate-900 focus:border-[#4f46e5] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label
                  htmlFor="scanner-timeout"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  ARP Timeout (seconds)
                </label>
                <input
                  id="scanner-timeout"
                  type="number"
                  step={0.5}
                  min={0.5}
                  max={10}
                  value={config.arpTimeoutSec}
                  onChange={(e) => handleTimeoutChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono tabular-nums text-xs text-slate-900 focus:border-[#4f46e5] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            <label className="flex items-start gap-3 rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-3 cursor-pointer">
              <input
                type="checkbox"
                checked={config.simulateDeepSleepDrop}
                onChange={(e) =>
                  onUpdateConfig({ simulateDeepSleepDrop: e.target.checked })
                }
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#4f46e5] focus:ring-[#4f46e5]"
              />
              <span className="text-xs text-slate-700 leading-relaxed">
                <span className="font-semibold text-slate-900 block">
                  Simulate deep-sleep smartphone drop (20% / 2-of-10 scan miss
                  rate)
                </span>
                Models mobile Wi-Fi power-saving intervals where sleeping
                smartphones do not reply to Layer-2 ARP Who-Has probes within
                the <span className="font-mono">{config.arpTimeoutSec}s</span>{' '}
                window.
              </span>
            </label>
          </div>
        </div>

        {/* Passive ARP Monitor & Python CSV Import Card */}
        <div className="lg:col-span-5 rounded-xl bg-white border border-slate-200 p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Passive ARP Monitor Mode
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Simulates{' '}
                  <span className="font-mono text-slate-700">
                    scapy.sniff(filter=&quot;arp&quot;)
                  </span>{' '}
                  to catch waking or newly joining hosts immediately
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={config.passiveArpMode}
                aria-label="Toggle Passive ARP Monitor Mode"
                onClick={() =>
                  onUpdateConfig({ passiveArpMode: !config.passiveArpMode })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4f46e5] ${
                  config.passiveArpMode ? 'bg-[#4f46e5]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                    config.passiveArpMode ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-3 flex items-center justify-between gap-3">
              <div className="text-xs text-slate-600">
                <span className="font-semibold text-slate-900 block">
                  {config.passiveArpMode
                    ? 'Listener Active — Watching gratuitous ARP frames'
                    : 'Listener Standby — Scheduled active sweeps only'}
                </span>
                {config.passiveArpMode
                  ? 'Wakes deep-sleep devices or catches new hosts without waiting for the timer.'
                  : 'Enable to detect transient joins and waking phones asynchronously.'}
              </div>
              {config.passiveArpMode && (
                <button
                  type="button"
                  onClick={onTriggerPassiveFrame}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-300 text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                >
                  <Radio
                    className="w-3.5 h-3.5 text-sky-600"
                    aria-hidden="true"
                  />
                  Capture Frame
                </button>
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              <span className="font-semibold text-slate-900 block">
                Python / Scapy Companion Import
              </span>
              Load real CSV output from{' '}
              <span className="font-mono text-slate-800">
                adds_scapy_engine.py
              </span>{' '}
              or{' '}
              <span className="font-mono text-slate-800">
                adds_lan_detector.py
              </span>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Import Python CSV Log
            </button>
          </div>
        </div>
      </section>

      {/* Live Interactive LAN Device Map */}
      <LanTopologyMap
        devices={sortedDevices}
        subnetCidr={config.subnetCidr}
        isScanning={isScanning}
        passiveArpMode={config.passiveArpMode}
        onAuthorizeClick={onAuthorizeClick}
        onRemoveWhitelistClick={onRemoveWhitelistClick}
        onRestoreSpoofed={onRestoreSpoofed}
      />

      {/* Full Scan Results Table */}
      <section className="rounded-xl bg-white border border-slate-200 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Full ARP Scan Results
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Complete Layer-2 discovery table including device classification,
              OUI vendor, discovery source, and deep-sleep state
            </p>
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-600">
            {sortedDevices.filter((d) => d.isOnline).length} online ·{' '}
            {sortedDevices.filter((d) => d.missedBySleep).length} sleeping
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 whitespace-nowrap">IP Address</th>
                <th className="py-3 px-4 whitespace-nowrap">
                  <MacHeaderTooltip />
                </th>
                <th className="py-3 px-4 whitespace-nowrap">Device Type</th>
                <th className="py-3 px-4 whitespace-nowrap">Hostname</th>
                <th className="py-3 px-4 whitespace-nowrap">MAC OUI Vendor</th>
                <th className="py-3 px-4 whitespace-nowrap">Last Seen</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">
                  Whitelist Control
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 text-xs">
              {sortedDevices.map((device) => {
                const isAuth = device.status === 'AUTHORIZED';
                const rowClass = device.missedBySleep
                  ? 'bg-slate-100/80 text-slate-600'
                  : isAuth
                  ? 'bg-[#ecfdf5] text-[#155724]'
                  : 'bg-[#fef2f2] text-[#721c24]';

                return (
                  <tr key={device.id} className={rowClass}>
                    <td className="py-3 px-4 font-mono font-semibold tabular-nums whitespace-nowrap">
                      {device.ip}
                    </td>
                    <td className="py-3 px-4 font-mono whitespace-nowrap">
                      <div>{device.mac}</div>
                      {device.isSpoofed && (
                        <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-sans font-semibold text-amber-800">
                          <AlertTriangle className="w-3 h-3" />
                          Spoofed (was {device.spoofedFromMac})
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap font-medium">
                      {device.deviceType}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div>{device.hostname}</div>
                      {device.whitelistName && (
                        <div className="text-[11px] opacity-80">
                          {device.whitelistName}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {device.vendor}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">
                      {device.missedBySleep ? (
                        <span className="font-sans text-slate-500">
                          Deep sleep (missed) · {formatShortTime(device.lastSeen)}
                        </span>
                      ) : (
                        <span>
                          {formatShortTime(device.lastSeen)} ·{' '}
                          <span className="font-sans text-[11px] opacity-80">
                            {device.discoveredVia === 'PASSIVE_ARP'
                              ? 'Passive'
                              : device.discoveredVia === 'CSV_IMPORT'
                              ? 'CSV'
                              : 'Active'}
                          </span>
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap font-semibold">
                      <span className="inline-flex items-center gap-1.5">
                        {isAuth ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                        )}
                        {device.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {device.isSpoofed && (
                          <button
                            type="button"
                            onClick={() => onRestoreSpoofed(device.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-amber-600 text-white hover:bg-amber-700 transition-colors whitespace-nowrap"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Restore
                          </button>
                        )}
                        {isAuth ? (
                          <button
                            type="button"
                            onClick={() => onRemoveWhitelistClick(device)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/90 border border-emerald-300 text-[#155724] hover:bg-red-50 hover:border-red-300 hover:text-red-700 transition-colors whitespace-nowrap"
                          >
                            <Trash2 className="w-3 h-3" />
                            Remove
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onAuthorizeClick(device)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#4f46e5] text-white hover:bg-[#4338ca] transition-colors whitespace-nowrap"
                          >
                            <Plus className="w-3 h-3" />
                            Authorize
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
