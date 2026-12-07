import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  Network,
  Plus,
  Radio,
  RotateCcw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  ACCESS_POLICY,
  DATA_DOMAINS,
  formatZoneRange,
  getAccessibleDomains,
  getAccessLevel,
  getZoneById,
  isSensitiveZone,
  SECURITY_ZONES,
  SENSITIVITY_STYLES,
} from '../data/securityZones';
import { AccessLevel, ClassifiedDevice, SecurityZone, ZoneId } from '../types/adds';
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

// SVG layout constants
const WIDTH = 780;
const MARGIN = 10;
const GAP = 20;
const COLS = 3;
const BOX_W = (WIDTH - MARGIN * 2 - GAP * (COLS - 1)) / COLS; // 240
const HOST_COLS = 3;
const CELL_W = BOX_W / HOST_COLS;
const CELL_H = 64;
const HEADER_H = 40;
const CORE_Y = 14;
const CORE_H = 96;
const ZONES_TOP = CORE_Y + CORE_H + 44;

type Selection = { kind: 'device'; id: string } | { kind: 'zone'; id: ZoneId } | null;

interface ZoneLayout {
  zone: SecurityZone;
  x: number;
  y: number;
  h: number;
  hosts: { device: ClassifiedDevice; x: number; y: number }[];
  breach: boolean;
}

function getNodePalette(device: ClassifiedDevice) {
  if (device.isSpoofed) {
    return { fill: '#fffbeb', stroke: '#d97706', text: '#92400e', label: 'SPOOFING ANOMALY' };
  }
  if (device.missedBySleep) {
    return { fill: '#f1f5f9', stroke: '#64748b', text: '#475569', label: 'DEEP SLEEP (MISSED)' };
  }
  if (device.status === 'AUTHORIZED') {
    return { fill: '#ecfdf5', stroke: '#16a34a', text: '#155724', label: 'AUTHORIZED' };
  }
  return { fill: '#fef2f2', stroke: '#dc2626', text: '#721c24', label: 'UNAUTHORIZED' };
}

function shortName(device: ClassifiedDevice) {
  return device.whitelistName || device.hostname.replace(/\.corp\.lan$|\.lan$|\.local$/i, '');
}

function truncate(text: string, max: number) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

const ACCESS_CHIP: Record<AccessLevel, string> = {
  FULL: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  READ: 'bg-sky-50 text-sky-800 border-sky-200',
  NONE: 'bg-white text-slate-400 border-slate-200',
};

function SensitivityBadge({ zone }: { zone: SecurityZone }) {
  const style = SENSITIVITY_STYLES[zone.sensitivity];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${style.badge}`}
    >
      {isSensitiveZone(zone) && <Lock className="w-2.5 h-2.5" aria-hidden="true" />}
      {style.label}
    </span>
  );
}

function AccessList({ zone }: { zone: SecurityZone }) {
  const domains = getAccessibleDomains(zone.id);
  if (domains.length === 0) {
    return <p className="text-xs text-slate-500">Internet only. No internal data access.</p>;
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {domains.map((d) => (
        <span
          key={d.id}
          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${ACCESS_CHIP[d.level]}`}
        >
          {d.label} · {d.level === 'FULL' ? 'Full' : 'Read'}
        </span>
      ))}
    </div>
  );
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
  const [selection, setSelection] = useState<Selection>(null);
  const subnetPrefix = subnetCidr.split('/')[0].split('.').slice(0, 3).join('.') || '192.168.1';

  const gateway = useMemo(
    () =>
      devices.find((d) => d.deviceType === 'Router' || d.ip.endsWith('.1')) ??
      devices.find((d) => d.zoneId === 'core') ??
      null,
    [devices]
  );

  const coreHosts = useMemo(
    () => devices.filter((d) => d.zoneId === 'core' && d.id !== gateway?.id),
    [devices, gateway]
  );

  // Lay out the department zones as boxes in rows of three below the core.
  const { zoneLayouts, height } = useMemo(() => {
    const deptZones = SECURITY_ZONES.filter((z) => z.id !== 'core');
    const layouts: ZoneLayout[] = [];
    let rowTop = ZONES_TOP;
    for (let r = 0; r * COLS < deptZones.length; r += 1) {
      const rowZones = deptZones.slice(r * COLS, r * COLS + COLS);
      const rowItems = rowZones.map((zone) => ({
        zone,
        members: devices.filter((d) => d.zoneId === zone.id),
      }));
      const maxRows = Math.max(1, ...rowItems.map((i) => Math.ceil(i.members.length / HOST_COLS)));
      const boxH = HEADER_H + maxRows * CELL_H + 8;
      // Centre a partial last row.
      const rowWidth = rowZones.length * BOX_W + (rowZones.length - 1) * GAP;
      const startX = (WIDTH - rowWidth) / 2;
      rowItems.forEach(({ zone, members }, c) => {
        const x = startX + c * (BOX_W + GAP);
        layouts.push({
          zone,
          x,
          y: rowTop,
          h: boxH,
          hosts: members.map((device, i) => ({
            device,
            x: x + CELL_W * (i % HOST_COLS) + CELL_W / 2,
            y: rowTop + HEADER_H + CELL_H * Math.floor(i / HOST_COLS) + 24,
          })),
          breach:
            isSensitiveZone(zone) &&
            members.some((d) => d.isOnline && (d.status === 'UNAUTHORIZED' || d.isSpoofed)),
        });
      });
      rowTop += boxH + GAP;
    }
    return { zoneLayouts: layouts, height: rowTop - GAP + MARGIN };
  }, [devices]);

  const selectedDevice = useMemo(() => {
    if (selection?.kind === 'device') {
      const found = devices.find((d) => d.id === selection.id);
      if (found) return found;
    }
    if (selection?.kind === 'zone') return null;
    return (
      devices.find((d) => d.isSpoofed) ??
      devices.find((d) => d.status === 'UNAUTHORIZED' && isSensitiveZone(getZoneById(d.zoneId))) ??
      devices.find((d) => d.status === 'UNAUTHORIZED') ??
      gateway
    );
  }, [devices, selection, gateway]);

  const selectedZone: SecurityZone | null =
    selection?.kind === 'zone'
      ? getZoneById(selection.id)
      : selectedDevice
      ? getZoneById(selectedDevice.zoneId)
      : null;

  const selectDevice = (id: string) => setSelection({ kind: 'device', id });
  const selectZone = (id: ZoneId) => setSelection({ kind: 'zone', id });
  const keyActivate = (fn: () => void) => (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fn();
    }
  };

  const gwX = WIDTH / 2;
  const gwY = CORE_Y + CORE_H / 2 + 6;
  const coreZone = getZoneById('core');
  const coreStyle = SENSITIVITY_STYLES[coreZone.sensitivity];

  const renderHost = (device: ClassifiedDevice, x: number, y: number) => {
    const palette = getNodePalette(device);
    const isSelected = selectedDevice?.id === device.id;
    const label = shortName(device);
    return (
      <g
        key={device.id}
        transform={`translate(${x}, ${y})`}
        onClick={() => selectDevice(device.id)}
        onKeyDown={keyActivate(() => selectDevice(device.id))}
        role="button"
        tabIndex={0}
        aria-label={`${device.ip} ${label} ${palette.label}`}
        className="cursor-pointer focus:outline-none"
      >
        {isSelected && (
          <circle r={20} fill="none" stroke="#4f46e5" strokeWidth={2} strokeDasharray="3 2" />
        )}
        <circle
          r={15}
          fill={palette.fill}
          stroke={palette.stroke}
          strokeWidth={device.isSpoofed || device.status === 'UNAUTHORIZED' ? 2.5 : 1.75}
          strokeDasharray={device.missedBySleep ? '3 2' : undefined}
        />
        <text
          y={3.5}
          textAnchor="middle"
          fontSize="9.5"
          fontWeight="600"
          fontFamily="JetBrains Mono, monospace"
          fill={palette.text}
        >
          .{device.ip.split('.')[3]}
        </text>
        <text
          y={27}
          textAnchor="middle"
          fontSize="9"
          fontWeight={isSelected ? '700' : '500'}
          fill={device.status === 'UNAUTHORIZED' ? '#b91c1c' : '#334155'}
        >
          {truncate(label, 14)}
        </text>
      </g>
    );
  };

  return (
    <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Segmented LAN Topology · Sensitivity Zones
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Subnet <span className="font-mono text-slate-700">{subnetCidr}</span> split into
            department VLANs. Each department reaches only its own sensitive data. Click a zone
            or host to inspect it.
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
        {/* Segmented zone map */}
        <div className="lg:col-span-8 bg-[#f8fafc] p-3 flex items-center justify-center">
          <svg
            viewBox={`0 0 ${WIDTH} ${height}`}
            className="w-full h-auto select-none"
            role="img"
            aria-label={`Segmented LAN topology for ${subnetCidr}`}
          >
            {/* Trunk links: core gateway -> each zone's VLAN interface */}
            {zoneLayouts.map((zl) => {
              const isSel = selectedZone?.id === zl.zone.id;
              const tx = zl.x + BOX_W / 2;
              const ty = zl.y;
              const midY = CORE_Y + CORE_H + 22;
              return (
                <path
                  key={`trunk-${zl.zone.id}`}
                  d={`M ${gwX} ${CORE_Y + CORE_H} L ${gwX} ${midY} L ${tx} ${midY} L ${tx} ${ty}`}
                  fill="none"
                  stroke={zl.breach ? '#dc2626' : isSel ? '#4f46e5' : '#cbd5e1'}
                  strokeWidth={isSel || zl.breach ? 2 : 1.5}
                  strokeDasharray={zl.breach ? '6 3' : undefined}
                />
              );
            })}

            {/* Core network zone */}
            <g
              onClick={() => selectZone('core')}
              onKeyDown={keyActivate(() => selectZone('core'))}
              role="button"
              tabIndex={0}
              aria-label={`${coreZone.name} VLAN ${coreZone.vlanId}`}
              className="cursor-pointer focus:outline-none"
            >
              <rect
                x={WIDTH / 2 - 190}
                y={CORE_Y}
                width={380}
                height={CORE_H}
                rx={10}
                fill={coreStyle.fill}
                stroke={selectedZone?.id === 'core' ? '#4f46e5' : coreStyle.stroke}
                strokeWidth={selectedZone?.id === 'core' ? 2.25 : 1.25}
              />
              <text x={WIDTH / 2 - 178} y={CORE_Y + 17} fontSize="10.5" fontWeight="700" fill={coreStyle.text}>
                VLAN {coreZone.vlanId} · {coreZone.name}
              </text>
              <text x={WIDTH / 2 + 178} y={CORE_Y + 17} fontSize="9" fontWeight="600" textAnchor="end" fill={coreStyle.text}>
                {coreStyle.label.toUpperCase()} · inter-VLAN firewall
              </text>
            </g>

            {/* Active or passive ARP sweep pulse ring around the gateway */}
            {(isScanning || passiveArpMode) && (
              <circle
                cx={gwX}
                cy={gwY}
                r={40}
                fill="none"
                stroke={isScanning ? '#4f46e5' : '#0ea5e9'}
                strokeWidth={isScanning ? 2 : 1.5}
                className="animate-arp-sweep"
              />
            )}

            {/* Other core hosts (access points, switches) */}
            {coreHosts.map((device, i) =>
              renderHost(device, WIDTH / 2 + 95 + (i % 2) * 70, CORE_Y + 50 + Math.floor(i / 2) * 50)
            )}

            {/* Central gateway / firewall node */}
            {gateway && (() => {
              const isSelected = selectedDevice?.id === gateway.id;
              return (
                <g
                  transform={`translate(${gwX}, ${gwY})`}
                  onClick={() => selectDevice(gateway.id)}
                  onKeyDown={keyActivate(() => selectDevice(gateway.id))}
                  role="button"
                  tabIndex={0}
                  aria-label={`Gateway ${gateway.ip} ${getNodePalette(gateway).label}`}
                  className="cursor-pointer focus:outline-none"
                >
                  {isSelected && <circle r={30} fill="none" stroke="#4f46e5" strokeWidth={2} />}
                  <circle
                    r={25}
                    fill={gateway.isSpoofed ? '#fffbeb' : '#0f172a'}
                    stroke={gateway.isSpoofed ? '#d97706' : '#4f46e5'}
                    strokeWidth={2.5}
                  />
                  <text y={-2} textAnchor="middle" fontSize="9" fontWeight="700" fill={gateway.isSpoofed ? '#92400e' : '#ffffff'}>
                    GW/FW
                  </text>
                  <text
                    y={10}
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

            {/* Department zones */}
            {zoneLayouts.map((zl) => {
              const style = SENSITIVITY_STYLES[zl.zone.sensitivity];
              const isSel = selectedZone?.id === zl.zone.id;
              const owned = DATA_DOMAINS.find((d) => d.id === zl.zone.dataDomain);
              return (
                <g key={zl.zone.id}>
                  <rect
                    x={zl.x}
                    y={zl.y}
                    width={BOX_W}
                    height={zl.h}
                    rx={10}
                    fill="#ffffff"
                    stroke={zl.breach ? '#dc2626' : isSel ? '#4f46e5' : style.stroke}
                    strokeWidth={zl.breach || isSel ? 2.25 : 1.25}
                    strokeDasharray={zl.zone.sensitivity === 'PUBLIC' ? '5 3' : undefined}
                  />
                  {/* Zone header (click to inspect the zone and its access rights) */}
                  <g
                    onClick={() => selectZone(zl.zone.id)}
                    onKeyDown={keyActivate(() => selectZone(zl.zone.id))}
                    role="button"
                    tabIndex={0}
                    aria-label={`${zl.zone.name} VLAN ${zl.zone.vlanId} ${style.label}${zl.breach ? ' breach' : ''}`}
                    className="cursor-pointer focus:outline-none"
                  >
                    <path
                      d={`M ${zl.x} ${zl.y + HEADER_H} V ${zl.y + 10} a 10 10 0 0 1 10 -10 H ${zl.x + BOX_W - 10} a 10 10 0 0 1 10 10 V ${zl.y + HEADER_H} Z`}
                      fill={zl.breach ? '#fef2f2' : style.fill}
                    />
                    <text x={zl.x + 10} y={zl.y + 16} fontSize="10.5" fontWeight="700" fill={style.text}>
                      {isSensitiveZone(zl.zone) ? '🔒 ' : ''}
                      {zl.zone.name}
                    </text>
                    <text x={zl.x + BOX_W - 10} y={zl.y + 16} fontSize="8.5" fontWeight="700" textAnchor="end" fill={zl.breach ? '#b91c1c' : style.text}>
                      {zl.breach ? 'BREACH RISK' : style.label.toUpperCase()}
                    </text>
                    <text x={zl.x + 10} y={zl.y + 31} fontSize="8.5" fill="#64748b" fontFamily="JetBrains Mono, monospace">
                      VLAN {zl.zone.vlanId} · .{zl.zone.hostRange[0]}–.{zl.zone.hostRange[1]}
                    </text>
                    <text x={zl.x + BOX_W - 10} y={zl.y + 31} fontSize="8.5" textAnchor="end" fill="#64748b">
                      {owned ? owned.label : 'Internet only'}
                    </text>
                  </g>
                  {zl.hosts.length === 0 && (
                    <text x={zl.x + BOX_W / 2} y={zl.y + HEADER_H + 34} fontSize="9.5" textAnchor="middle" fill="#94a3b8">
                      No hosts detected
                    </text>
                  )}
                  {zl.hosts.map(({ device, x, y }) => renderHost(device, x, y))}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Inspector panel */}
        <div className="lg:col-span-4 p-5 flex flex-col justify-between gap-4 bg-white">
          {selection?.kind === 'zone' && selectedZone ? (
            <ZoneInspector zone={selectedZone} devices={devices} subnetPrefix={subnetPrefix} />
          ) : selectedDevice ? (
            <DeviceInspector
              device={selectedDevice}
              onAuthorizeClick={onAuthorizeClick}
              onRemoveWhitelistClick={onRemoveWhitelistClick}
              onRestoreSpoofed={onRestoreSpoofed}
              onSelectZone={selectZone}
            />
          ) : (
            <div className="text-xs text-slate-500 py-8 text-center">
              Run an ARP scan to discover hosts on the subnet.
            </div>
          )}
        </div>
      </div>

      <AccessMatrix selectedZoneId={selectedZone?.id ?? null} onSelectZone={selectZone} />
    </div>
  );
}

function ZoneInspector({
  zone,
  devices,
  subnetPrefix,
}: {
  zone: SecurityZone;
  devices: ClassifiedDevice[];
  subnetPrefix: string;
}) {
  const members = devices.filter((d) => d.zoneId === zone.id);
  const unauthorized = members.filter((d) => d.status === 'UNAUTHORIZED' || d.isSpoofed);
  const owned = DATA_DOMAINS.find((d) => d.id === zone.dataDomain);
  // Which other zones may reach the data this zone owns.
  const inbound = owned
    ? SECURITY_ZONES.filter((z) => z.id !== zone.id)
        .map((z) => ({ zone: z, level: getAccessLevel(z.id, owned.id) }))
        .filter((x) => x.level !== 'NONE')
    : [];

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-xs text-slate-500">Security Zone Inspector</div>
          <h4 className="text-sm font-semibold text-slate-900 mt-0.5">{zone.name}</h4>
        </div>
        <Network className="w-4 h-4 text-slate-400 shrink-0 mt-1" aria-hidden="true" />
      </div>

      <div className="flex items-center gap-2">
        <SensitivityBadge zone={zone} />
        <span className="text-xs font-mono text-slate-600">
          VLAN {zone.vlanId} · {formatZoneRange(zone, subnetPrefix)}
        </span>
      </div>

      <p className="text-xs text-slate-600">{zone.description}</p>

      {isSensitiveZone(zone) && unauthorized.length > 0 && (
        <div className="rounded-lg px-3 py-2 text-xs bg-[#fef2f2] text-[#721c24] border border-red-200 flex gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            {unauthorized.length} unauthorized host{unauthorized.length > 1 ? 's' : ''} inside a{' '}
            {SENSITIVITY_STYLES[zone.sensitivity].label.toLowerCase()} segment
            {owned ? ` with access to ${owned.label}` : ''}. Isolate or authorize immediately.
          </span>
        </div>
      )}

      <dl className="divide-y divide-slate-100 text-xs">
        <div className="py-2 flex items-center justify-between gap-2">
          <dt className="text-slate-500">Hosts</dt>
          <dd className="font-medium text-slate-900">
            {members.length} ({members.length - unauthorized.length} authorized)
          </dd>
        </div>
        <div className="py-2 flex items-center justify-between gap-2">
          <dt className="text-slate-500">Owns data</dt>
          <dd className="text-slate-900">{owned ? owned.label : 'None'}</dd>
        </div>
      </dl>

      <div>
        <div className="text-xs font-medium text-slate-700 mb-1.5">This zone can access</div>
        <AccessList zone={zone} />
      </div>

      {owned && (
        <div>
          <div className="text-xs font-medium text-slate-700 mb-1.5">
            Other zones allowed into {owned.label}
          </div>
          {inbound.length === 0 ? (
            <p className="text-xs text-slate-500">None. Only {zone.shortName} staff.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {inbound.map(({ zone: z, level }) => (
                <span
                  key={z.id}
                  className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${ACCESS_CHIP[level]}`}
                >
                  {z.shortName} · {level === 'FULL' ? 'Full' : 'Read'}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function DeviceInspector({
  device,
  onAuthorizeClick,
  onRemoveWhitelistClick,
  onRestoreSpoofed,
  onSelectZone,
}: {
  device: ClassifiedDevice;
  onAuthorizeClick: (device: ClassifiedDevice) => void;
  onRemoveWhitelistClick: (device: ClassifiedDevice) => void;
  onRestoreSpoofed: (deviceId: string) => void;
  onSelectZone: (id: ZoneId) => void;
}) {
  const zone = getZoneById(device.zoneId);
  const reachable = getAccessibleDomains(zone.id);
  const exposed =
    isSensitiveZone(zone) && (device.status === 'UNAUTHORIZED' || device.isSpoofed);

  return (
    <>
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-xs text-slate-500">Selected Host Inspector</div>
            <h4 className="text-sm font-semibold text-slate-900 mt-0.5">
              {device.whitelistName || device.hostname}
            </h4>
          </div>
          <button
            type="button"
            onClick={() => onSelectZone(zone.id)}
            className="shrink-0"
            title="Inspect this host's security zone"
          >
            <SensitivityBadge zone={zone} />
          </button>
        </div>

        {/* Status line (explicit text + icon, never color-only) */}
        <div
          className={`rounded-lg px-3 py-2 text-xs font-semibold flex items-center gap-2 ${
            device.isSpoofed
              ? 'bg-[#fffbeb] text-[#92400e] border border-amber-200'
              : device.status === 'AUTHORIZED'
              ? 'bg-[#ecfdf5] text-[#155724] border border-emerald-200'
              : 'bg-[#fef2f2] text-[#721c24] border border-red-200'
          }`}
        >
          {device.isSpoofed ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : device.status === 'AUTHORIZED' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <ShieldAlert className="w-4 h-4 shrink-0" />
          )}
          <span>
            {device.isSpoofed
              ? 'ARP/IP Binding Anomaly (Spoofed)'
              : device.status === 'AUTHORIZED'
              ? 'AUTHORIZED'
              : 'UNAUTHORIZED'}
          </span>
        </div>

        {exposed && reachable.length > 0 && (
          <p className="text-xs text-red-700">
            This untrusted host sits in the {zone.name} VLAN and can reach{' '}
            {reachable.map((d) => d.label).join(', ')}.
          </p>
        )}

        <dl className="divide-y divide-slate-100 text-xs">
          <div className="py-2 flex items-center justify-between gap-2">
            <dt className="text-slate-500">Security Zone</dt>
            <dd className="font-medium text-slate-900">
              {zone.name} (VLAN {zone.vlanId})
            </dd>
          </div>
          <div className="py-2 flex items-center justify-between gap-2">
            <dt className="text-slate-500">IPv4 Address</dt>
            <dd className="font-mono tabular-nums font-medium text-slate-900">{device.ip}</dd>
          </div>
          <div className="py-2 flex items-center justify-between gap-2">
            <dt className="text-slate-500">MAC Address</dt>
            <dd className="font-mono font-medium text-slate-900">{device.mac}</dd>
          </div>
          {device.isSpoofed && device.spoofedFromMac && (
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-amber-700 font-medium">Baseline MAC</dt>
              <dd className="font-mono text-amber-900">{device.spoofedFromMac}</dd>
            </div>
          )}
          <div className="py-2 flex items-center justify-between gap-2">
            <dt className="text-slate-500">OUI Vendor</dt>
            <dd className="text-slate-800 text-right truncate max-w-[175px]">{device.vendor}</dd>
          </div>
          <div className="py-2 flex items-center justify-between gap-2">
            <dt className="text-slate-500">Device Type</dt>
            <dd className="text-slate-800">{device.deviceType}</dd>
          </div>
          <div className="py-2 flex items-center justify-between gap-2">
            <dt className="text-slate-500">Discovery Source</dt>
            <dd className="text-slate-800 inline-flex items-center gap-1">
              {device.discoveredVia === 'PASSIVE_ARP' && <Radio className="w-3 h-3 text-sky-600" />}
              {device.discoveredVia === 'ACTIVE_ARP'
                ? 'Active ARP'
                : device.discoveredVia === 'PASSIVE_ARP'
                ? 'Passive Listener'
                : 'CSV Import'}
            </dd>
          </div>
          <div className="py-2 flex items-center justify-between gap-2">
            <dt className="text-slate-500">Last Seen</dt>
            <dd className="font-mono tabular-nums text-slate-800">
              {device.missedBySleep
                ? `Missed (sleep) · ${formatShortTime(device.lastSeen)}`
                : formatShortTime(device.lastSeen)}
            </dd>
          </div>
        </dl>

        <div>
          <div className="text-xs font-medium text-slate-700 mb-1.5">Data access via its zone</div>
          <AccessList zone={zone} />
        </div>
      </div>

      <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
        {device.isSpoofed && (
          <button
            type="button"
            onClick={() => onRestoreSpoofed(device.id)}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-amber-600 text-white hover:bg-amber-700 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Restore Baseline MAC Binding
          </button>
        )}
        {device.status === 'UNAUTHORIZED' ? (
          <button
            type="button"
            onClick={() => onAuthorizeClick(device)}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#4f46e5] text-white hover:bg-[#4338ca] transition-colors"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Authorize Device
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onRemoveWhitelistClick(device)}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-300 text-slate-700 hover:bg-red-50 hover:text-red-700 hover:border-red-200 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            Remove from Whitelist
          </button>
        )}
      </div>
    </>
  );
}

/** Zone × data-domain access control matrix (least privilege, default deny). */
function AccessMatrix({
  selectedZoneId,
  onSelectZone,
}: {
  selectedZoneId: ZoneId | null;
  onSelectZone: (id: ZoneId) => void;
}) {
  return (
    <div className="border-t border-slate-200">
      <div className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
        <h4 className="text-sm font-semibold text-slate-900">Access Control Matrix</h4>
        <p className="text-xs text-slate-500">
          Which department may reach which sensitive data. Anything not granted is denied.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-50 text-slate-600">
              <th scope="col" className="text-left font-medium px-5 py-2">Zone</th>
              <th scope="col" className="text-left font-medium px-3 py-2">Sensitivity</th>
              {DATA_DOMAINS.map((d) => (
                <th key={d.id} scope="col" className="text-center font-medium px-3 py-2 whitespace-nowrap">
                  {d.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {SECURITY_ZONES.map((zone) => (
              <tr
                key={zone.id}
                onClick={() => onSelectZone(zone.id)}
                className={`cursor-pointer ${
                  selectedZoneId === zone.id ? 'bg-indigo-50/60' : 'hover:bg-slate-50'
                }`}
              >
                <th scope="row" className="text-left font-medium text-slate-900 px-5 py-2 whitespace-nowrap">
                  {zone.name}{' '}
                  <span className="font-mono font-normal text-slate-500">VLAN {zone.vlanId}</span>
                </th>
                <td className="px-3 py-2">
                  <SensitivityBadge zone={zone} />
                </td>
                {DATA_DOMAINS.map((d) => {
                  const level = ACCESS_POLICY[zone.id][d.id] ?? 'NONE';
                  return (
                    <td key={d.id} className="px-3 py-2 text-center">
                      <span
                        className={`inline-block min-w-[44px] rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${ACCESS_CHIP[level]}`}
                      >
                        {level === 'FULL' ? 'Full' : level === 'READ' ? 'Read' : 'Deny'}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
