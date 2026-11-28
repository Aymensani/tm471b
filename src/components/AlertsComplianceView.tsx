import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  Lock,
  Plus,
  RotateCcw,
  Scale,
  ShieldAlert,
  Terminal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  AlertEvent,
  AlertPreferences,
  ClassifiedDevice,
} from '../types/adds';

interface AlertsComplianceViewProps {
  alertPreferences: AlertPreferences;
  alerts: AlertEvent[];
  devices: ClassifiedDevice[];
  onUpdatePreferences: (patch: Partial<AlertPreferences>) => void;
  onTestDualChannelAlert: () => void;
  onResolveAlert: (alertId: string) => void;
  onClearResolvedAlerts: () => void;
  onAuthorizeByMac: (mac: string, ip: string, hostname: string) => void;
  onRestoreSpoofedByIp: (ip: string) => void;
}

export function AlertsComplianceView({
  alertPreferences,
  alerts,
  devices,
  onUpdatePreferences,
  onTestDualChannelAlert,
  onResolveAlert,
  onClearResolvedAlerts,
  onAuthorizeByMac,
  onRestoreSpoofedByIp,
}: AlertsComplianceViewProps) {
  const [filterType, setFilterType] = useState<'ALL' | 'SPOOFING' | 'OPEN'>(
    'ALL'
  );

  const deviceByMac = useMemo(() => {
    const map = new Map<string, ClassifiedDevice>();
    for (const d of devices) {
      map.set(d.mac, d);
    }
    return map;
  }, [devices]);

  const spoofedIps = useMemo(
    () => new Set(devices.filter((d) => d.isSpoofed).map((d) => d.ip)),
    [devices]
  );

  const filteredAlerts = useMemo(() => {
    return alerts.filter((item) => {
      if (filterType === 'SPOOFING') return item.type === 'MAC_SPOOFING';
      if (filterType === 'OPEN') return !item.resolved;
      return true;
    });
  }, [alerts, filterType]);

  const resolvedCount = alerts.filter((a) => a.resolved).length;

  return (
    <div className="space-y-6">
      {/* Dual-Channel Alert Preferences (FR4 & FR5) */}
      <section className="rounded-xl bg-white border border-slate-200 p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Dual-Channel Alert Preferences (FR4 & FR5)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Combines visual pop-up confirmation and synthesized acoustic
              alerting (Moskal et al., 2020) so intrusions are not missed during
              unattended monitoring.
            </p>
          </div>
          <button
            type="button"
            onClick={onTestDualChannelAlert}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[#4f46e5] text-white hover:bg-[#4338ca] transition-colors whitespace-nowrap shrink-0"
          >
            <Bell className="w-3.5 h-3.5" aria-hidden="true" />
            Test Dual-Channel Alert
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* FR4 Visual Modal Toggle */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-slate-900 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-red-600" />
                Visual Pop-up Alert Modal (FR4)
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Displays an interactive in-app security modal listing every
                detected unauthorized host and ARP spoofing anomaly with
                one-click <span className="font-medium">Add to Whitelist</span>{' '}
                controls.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={alertPreferences.visualModalEnabled}
              aria-label="Toggle Visual Pop-up Alert Modal"
              onClick={() =>
                onUpdatePreferences({
                  visualModalEnabled: !alertPreferences.visualModalEnabled,
                })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                alertPreferences.visualModalEnabled
                  ? 'bg-[#4f46e5]'
                  : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                  alertPreferences.visualModalEnabled
                    ? 'translate-x-6'
                    : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* FR5 Web Audio Toggle */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-slate-900 flex items-center gap-2">
                {alertPreferences.audioMuted ? (
                  <VolumeX className="w-4 h-4 text-slate-500" />
                ) : (
                  <Volume2 className="w-4 h-4 text-indigo-600" />
                )}
                Audible Dual-Tone Alert (FR5)
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Synthesizes a dual-tone{' '}
                <span className="font-mono text-slate-800">
                  1000 Hz → 1200 Hz
                </span>{' '}
                beep via Web Audio API mirroring Windows{' '}
                <span className="font-mono text-slate-800">winsound.Beep()</span>
                .
                {alertPreferences.audioMuted && (
                  <span className="block mt-1 font-medium text-amber-700">
                    Global audio is currently muted in the top bar.
                  </span>
                )}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={alertPreferences.audioAlertEnabled}
              aria-label="Toggle Audible Dual-Tone Alert"
              onClick={() =>
                onUpdatePreferences({
                  audioAlertEnabled: !alertPreferences.audioAlertEnabled,
                })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                alertPreferences.audioAlertEnabled
                  ? 'bg-[#4f46e5]'
                  : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                  alertPreferences.audioAlertEnabled
                    ? 'translate-x-6'
                    : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>
      </section>

      {/* Triggered Alert & Spoofing Anomaly History */}
      <section className="rounded-xl bg-white border border-slate-200 overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Triggered Alert &amp; Spoofing Anomaly History
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Chronological audit trail of unauthorized MAC detections and
              ARP/IP binding change warnings
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100">
              {(
                [
                  { key: 'ALL', label: `All (${alerts.length})` },
                  {
                    key: 'OPEN',
                    label: `Open (${alerts.filter((a) => !a.resolved).length})`,
                  },
                  {
                    key: 'SPOOFING',
                    label: `MAC Spoofing (${
                      alerts.filter((a) => a.type === 'MAC_SPOOFING').length
                    })`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilterType(tab.key)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    filterType === tab.key
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {resolvedCount > 0 && (
              <button
                type="button"
                onClick={onClearResolvedAlerts}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                Clear Resolved ({resolvedCount})
              </button>
            )}
          </div>
        </div>

        <div className="divide-y divide-slate-200">
          {filteredAlerts.length === 0 ? (
            <div className="py-10 px-5 text-center text-xs text-slate-500">
              No alert events match this filter.
            </div>
          ) : (
            filteredAlerts.map((alert) => {
              const liveDevice = deviceByMac.get(alert.mac);
              const stillUnauthorized =
                liveDevice && liveDevice.status === 'UNAUTHORIZED';
              const isActiveSpoof =
                alert.type === 'MAC_SPOOFING' && spoofedIps.has(alert.ip);

              return (
                <div
                  key={alert.id}
                  className={`px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                    alert.resolved
                      ? 'bg-white opacity-70'
                      : alert.type === 'MAC_SPOOFING'
                      ? 'bg-[#fffbeb]/70'
                      : alert.type === 'UNAUTHORIZED_DEVICE'
                      ? 'bg-[#fef2f2]/55'
                      : 'bg-white'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      {alert.type === 'MAC_SPOOFING' ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#92400e]">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          ARP/IP SPOOFING ANOMALY
                        </span>
                      ) : alert.type === 'UNAUTHORIZED_DEVICE' ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#721c24]">
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                          UNAUTHORIZED MAC
                        </span>
                      ) : alert.type === 'PASSIVE_DETECTION' ? (
                        <span className="font-semibold text-sky-800">
                          PASSIVE ARP DISCOVERY
                        </span>
                      ) : (
                        <span className="font-semibold text-indigo-700">
                          TEST ALERT
                        </span>
                      )}
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {alert.timestamp}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono tabular-nums font-medium text-slate-800">
                        {alert.ip}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono text-slate-700">
                        {alert.mac}
                      </span>
                      {alert.resolved && (
                        <>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Resolved
                          </span>
                        </>
                      )}
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      {alert.message}
                    </p>
                    {alert.previousMac && (
                      <p className="text-xs font-mono text-amber-900">
                        Binding transition: {alert.previousMac} → {alert.mac}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isActiveSpoof && (
                      <button
                        type="button"
                        onClick={() => onRestoreSpoofedByIp(alert.ip)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-amber-600 text-white hover:bg-amber-700 transition-colors whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restore Baseline MAC
                      </button>
                    )}
                    {stillUnauthorized && (
                      <button
                        type="button"
                        onClick={() =>
                          onAuthorizeByMac(
                            alert.mac,
                            alert.ip,
                            alert.hostname
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#4f46e5] text-white hover:bg-[#4338ca] transition-colors whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add to Whitelist
                      </button>
                    )}
                    {!alert.resolved && (
                      <button
                        type="button"
                        onClick={() => onResolveAlert(alert.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Mark Resolved
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Ethical, Legal & Technical Notice Card */}
      <section className="rounded-xl bg-white border border-slate-200 p-6 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Ethical, Legal &amp; Technical Compliance Notice
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Operational boundaries, legal governance, and host requirements for
            Layer-2 ARP network scanning
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-1">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <Scale className="w-4 h-4 text-indigo-600 shrink-0" />
              Authorized Networks Only
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Active ARP scanning must strictly be executed only on local area
              networks that you own or have explicit written authorization to
              administer. Unauthorized network reconnaissance or probing violates
              applicable cybercrime statutes, including{' '}
              <span className="font-medium text-slate-800">
                Saudi Arabia&apos;s Anti-Cyber Crime Law (Royal Decree No. M/17,
                2007)
              </span>
              .
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <Terminal className="w-4 h-4 text-indigo-600 shrink-0" />
              Windows Desktop Engine Prerequisites
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Browsers cannot transmit raw Layer-2 Ethernet/ARP frames directly.
              Running the companion Python 3 / Scapy desktop engine (
              <span className="font-mono text-slate-800">
                adds_lan_detector.py
              </span>{' '}
              and{' '}
              <span className="font-mono text-slate-800">
                adds_scapy_engine.py
              </span>
              ) on Windows requires{' '}
              <span className="font-medium text-slate-800">Npcap</span>{' '}
              installed (in WinPcap API-compatible mode) and execution with{' '}
              <span className="font-medium text-slate-800">
                Administrator privileges
              </span>
              .
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <Lock className="w-4 h-4 text-indigo-600 shrink-0" />
              Privacy &amp; Local-Only Metadata
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              ADDS inspects exclusively Layer-2/Layer-3 discovery metadata (IP
              address, MAC address, hostname, and timestamp) with{' '}
              <span className="font-medium text-slate-800">
                zero packet payload inspection
              </span>
              . All whitelists (
              <span className="font-mono text-slate-800">whitelist.json</span>)
              and daily audit logs (
              <span className="font-mono text-slate-800">
                adds_log_YYYY-MM-DD.csv
              </span>
              ) remain strictly local on the operator&apos;s machine.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
