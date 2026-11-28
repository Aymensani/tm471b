import {
  AlertTriangle,
  CheckCircle2,
  Plus,
  Radio,
  RotateCcw,
  Router,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ClassifiedDevice } from '../types/adds';
import { formatShortTime } from '../utils/ouiLookup';

interface LanTopologyMapProps {
  devices: ClassifiedDevice[];
  subnetCidr: string;
  isScanning: boolean;
  passiveArpMode: boolean;
  onAuthorizeClick: (device: ClassifiedDevice) => void;
  onRemoveWhitelistClick: (device: ClassifiedDevice) => void;
  onRestoreSpoofed: (deviceId: string) => void;
}

export function LanTopologyMap({
  devices,
  subnetCidr,
  isScanning,
  passiveArpMode,
  onAuthorizeClick,
  onRemoveWhitelistClick,
  onRestoreSpoofed,
}: LanTopologyMapProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const gateway = useMemo(
    () =>
      devices.find((d) => d.deviceType === 'Router' || d.ip.endsWith('.1')) ??
      devices[0] ??
      null,
    [devices]
  );

  const peripheralDevices = useMemo(
    () => devices.filter((d) => !gateway || d.id !== gateway.id),
    [devices, gateway]
  );

  const selectedDevice = useMemo(() => {
    if (selectedId) {
      const found = devices.find((d) => d.id === selectedId);
      if (found) return found;
    }
    return (
      devices.find((d) => d.isSpoofed) ??
      devices.find((d) => d.status === 'UNAUTHORIZED') ??
      gateway
    );
  }, [devices, selectedId, gateway]);

  const width = 680;
  const height = 400;
  const cx = width / 2;
  const cy = height / 2;

  const positionedNodes = useMemo(() => {
    const count = peripheralDevices.length;
    if (count === 0) return [];
    const rx = count > 12 ? 255 : 235;
    const ry = count > 12 ? 155 : 145;
    return peripheralDevices.map((dev, index) => {
      const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
      return {
        device: dev,
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry,
      };
    });
  }, [peripheralDevices, cx, cy]);

  const getNodePalette = (device: ClassifiedDevice) => {
    if (device.isSpoofed) {
      return {
        fill: '#fffbeb',
        stroke: '#d97706',
        line: '#f59e0b',
        text: '#92400e',
        label: 'SPOOFING ANOMALY',
      };
    }
    if (device.missedBySleep) {
      return {
        fill: '#f1f5f9',
        stroke: '#64748b',
        line: '#cbd5e1',
        text: '#475569',
        label: 'DEEP SLEEP (MISSED)',
      };
    }
    if (device.status === 'AUTHORIZED') {
      return {
        fill: '#ecfdf5',
        stroke: '#16a34a',
        line: '#bbf7d0',
        text: '#155724',
        label: 'AUTHORIZED',
      };
    }
    return {
      fill: '#fef2f2',
      stroke: '#dc2626',
      line: '#fca5a5',
      text: '#721c24',
      label: 'UNAUTHORIZED',
    };
  };

  return (
    <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Live LAN Device Map
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Subnet <span className="font-mono text-slate-700">{subnetCidr}</span>{' '}
            · Click any host node to inspect Layer-2 bindings and whitelist
            status
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
            Authorized
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
            Unauthorized
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            MAC Spoofed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-dashed border-slate-500 bg-slate-200" />
            Deep-Sleep Drop
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {/* Interactive SVG Hub-and-Spoke Map */}
        <div className="lg:col-span-8 bg-[#f8fafc] p-3 flex items-center justify-center">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto max-h-[380px] select-none"
            role="img"
            aria-label={`Interactive LAN topology map for ${subnetCidr}`}
          >
            {/* Subtle concentric range rings */}
            <ellipse
              cx={cx}
              cy={cy}
              rx={135}
              ry={84}
              fill="none"
              stroke="#e2e8f0"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
            <ellipse
              cx={cx}
              cy={cy}
              rx={235}
              ry={145}
              fill="none"
              stroke="#e2e8f0"
              strokeWidth="1"
            />

            {/* Active or passive ARP sweep pulse ring */}
            {(isScanning || passiveArpMode) && (
              <circle
                cx={cx}
                cy={cy}
                r={165}
                fill="none"
                stroke={isScanning ? '#4f46e5' : '#0ea5e9'}
                strokeWidth={isScanning ? 2 : 1.5}
                className="animate-arp-sweep"
              />
            )}

            {/* Spokes connecting gateway to each LAN host */}
            {positionedNodes.map(({ device, x, y }) => {
              const palette = getNodePalette(device);
              const isSelected = selectedDevice?.id === device.id;
              return (
                <line
                  key={`link-${device.id}`}
                  x1={cx}
                  y1={cy}
                  x2={x}
                  y2={y}
                  stroke={isSelected ? '#4f46e5' : palette.line}
                  strokeWidth={isSelected ? 2.25 : 1.5}
                  strokeDasharray={
                    device.missedBySleep
                      ? '5 4'
                      : device.isSpoofed
                      ? '6 3'
                      : undefined
                  }
                />
              );
            })}

            {/* Peripheral Host Nodes */}
            {positionedNodes.map(({ device, x, y }) => {
              const palette = getNodePalette(device);
              const isSelected = selectedDevice?.id === device.id;
              const shortLabel =
                device.whitelistName ||
                device.hostname.replace(/\.lan$|\.local$/i, '');

              return (
                <g
                  key={device.id}
                  transform={`translate(${x}, ${y})`}
                  onClick={() => setSelectedId(device.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedId(device.id);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  aria-label={`${device.ip} ${shortLabel} ${palette.label}`}
                  className="cursor-pointer focus:outline-none"
                >
                  {isSelected && (
                    <circle
                      r={24}
                      fill="none"
                      stroke="#4f46e5"
                      strokeWidth={2}
                      strokeDasharray="3 2"
                    />
                  )}
                  <circle
                    r={18}
                    fill={palette.fill}
                    stroke={palette.stroke}
                    strokeWidth={device.isSpoofed ? 2.5 : 1.75}
                    strokeDasharray={device.missedBySleep ? '3 2' : undefined}
                  />
                  <text
                    y={3.5}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                    fill={palette.text}
                  >
                    .{device.ip.split('.')[3]}
                  </text>
                  <text
                    y={31}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight={isSelected ? '700' : '500'}
                    fill="#334155"
                  >
                    {shortLabel.length > 15
                      ? `${shortLabel.slice(0, 14)}…`
                      : shortLabel}
                  </text>
                </g>
              );
            })}

            {/* Central Gateway Node */}
            {gateway && (() => {
              const gwPalette = getNodePalette(gateway);
              const isSelected = selectedDevice?.id === gateway.id;
              return (
                <g
                  transform={`translate(${cx}, ${cy})`}
                  onClick={() => setSelectedId(gateway.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedId(gateway.id);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  aria-label={`Gateway ${gateway.ip} ${gwPalette.label}`}
                  className="cursor-pointer focus:outline-none"
                >
                  {isSelected && (
                    <circle
                      r={34}
                      fill="none"
                      stroke="#4f46e5"
                      strokeWidth={2}
                    />
                  )}
                  <circle
                    r={28}
                    fill={gateway.isSpoofed ? '#fffbeb' : '#0f172a'}
                    stroke={gateway.isSpoofed ? '#d97706' : '#4f46e5'}
                    strokeWidth={2.5}
                  />
                  <text
                    y={-2}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="700"
                    fill={gateway.isSpoofed ? '#92400e' : '#ffffff'}
                  >
                    GW
                  </text>
                  <text
                    y={11}
                    textAnchor="middle"
                    fontSize="9"
                    fontFamily="JetBrains Mono, monospace"
                    fill={gateway.isSpoofed ? '#b45309' : '#c7d2fe'}
                  >
                    .{gateway.ip.split('.')[3]}
                  </text>
                </g>
              );
            })()}
          </svg>
        </div>

        {/* Selected Node Inspector Panel */}
        <div className="lg:col-span-4 p-5 flex flex-col justify-between gap-4 bg-white">
          {selectedDevice ? (
            <>
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs text-slate-500">
                      Selected Host Inspector
                    </div>
                    <h4 className="text-sm font-semibold text-slate-900 mt-0.5">
                      {selectedDevice.whitelistName || selectedDevice.hostname}
                    </h4>
                  </div>
                  <Router
                    className="w-4 h-4 text-slate-400 shrink-0 mt-1"
                    aria-hidden="true"
                  />
                </div>

                {/* Status line (explicit text + icon, never color-only) */}
                <div
                  className={`rounded-lg px-3 py-2 text-xs font-semibold flex items-center gap-2 ${
                    selectedDevice.isSpoofed
                      ? 'bg-[#fffbeb] text-[#92400e] border border-amber-200'
                      : selectedDevice.status === 'AUTHORIZED'
                      ? 'bg-[#ecfdf5] text-[#155724] border border-emerald-200'
                      : 'bg-[#fef2f2] text-[#721c24] border border-red-200'
                  }`}
                >
                  {selectedDevice.isSpoofed ? (
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                  ) : selectedDevice.status === 'AUTHORIZED' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {selectedDevice.isSpoofed
                      ? 'ARP/IP Binding Anomaly (Spoofed)'
                      : selectedDevice.status === 'AUTHORIZED'
                      ? 'AUTHORIZED'
                      : 'UNAUTHORIZED'}
                  </span>
                </div>

                <dl className="divide-y divide-slate-100 text-xs">
                  <div className="py-2 flex items-center justify-between gap-2">
                    <dt className="text-slate-500">IPv4 Address</dt>
                    <dd className="font-mono tabular-nums font-medium text-slate-900">
                      {selectedDevice.ip}
                    </dd>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <dt className="text-slate-500">MAC Address</dt>
                    <dd className="font-mono font-medium text-slate-900">
                      {selectedDevice.mac}
                    </dd>
                  </div>
                  {selectedDevice.isSpoofed && selectedDevice.spoofedFromMac && (
                    <div className="py-2 flex items-center justify-between gap-2">
                      <dt className="text-amber-700 font-medium">
                        Baseline MAC
                      </dt>
                      <dd className="font-mono text-amber-900">
                        {selectedDevice.spoofedFromMac}
                      </dd>
                    </div>
                  )}
                  <div className="py-2 flex items-center justify-between gap-2">
                    <dt className="text-slate-500">OUI Vendor</dt>
                    <dd className="text-slate-800 text-right truncate max-w-[175px]">
                      {selectedDevice.vendor}
                    </dd>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <dt className="text-slate-500">Device Type</dt>
                    <dd className="text-slate-800">
                      {selectedDevice.deviceType}
                    </dd>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <dt className="text-slate-500">Discovery Source</dt>
                    <dd className="text-slate-800 inline-flex items-center gap-1">
                      {selectedDevice.discoveredVia === 'PASSIVE_ARP' && (
                        <Radio className="w-3 h-3 text-sky-600" />
                      )}
                      {selectedDevice.discoveredVia === 'ACTIVE_ARP'
                        ? 'Active ARP'
                        : selectedDevice.discoveredVia === 'PASSIVE_ARP'
                        ? 'Passive Listener'
                        : 'CSV Import'}
                    </dd>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <dt className="text-slate-500">Last Seen</dt>
                    <dd className="font-mono tabular-nums text-slate-800">
                      {selectedDevice.missedBySleep
                        ? `Missed (sleep) · ${formatShortTime(
                            selectedDevice.lastSeen
                          )}`
                        : formatShortTime(selectedDevice.lastSeen)}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
                {selectedDevice.isSpoofed && (
                  <button
                    type="button"
                    onClick={() => onRestoreSpoofed(selectedDevice.id)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-amber-600 text-white hover:bg-amber-700 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    Restore Baseline MAC Binding
                  </button>
                )}
                {selectedDevice.status === 'UNAUTHORIZED' ? (
                  <button
                    type="button"
                    onClick={() => onAuthorizeClick(selectedDevice)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#4f46e5] text-white hover:bg-[#4338ca] transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    Authorize Device
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onRemoveWhitelistClick(selectedDevice)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-300 text-slate-700 hover:bg-red-50 hover:text-red-700 hover:border-red-200 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Remove from Whitelist
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-500 py-8 text-center">
              Run an ARP scan to discover hosts on the subnet.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
