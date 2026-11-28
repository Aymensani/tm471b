import {
  AlertTriangle,
  CheckCircle2,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AuthStatus, ClassifiedDevice, ScanRunMetric } from '../types/adds';
import { compareIpAddresses, formatShortTime } from '../utils/ouiLookup';
import { MacHeaderTooltip } from './MacHeaderTooltip';

interface DashboardViewProps {
  devices: ClassifiedDevice[];
  scanHistory: ScanRunMetric[];
  onAuthorizeClick: (device: ClassifiedDevice) => void;
  onRemoveWhitelistClick: (device: ClassifiedDevice) => void;
  onRestoreSpoofed: (deviceId: string) => void;
}

export function DashboardView({
  devices,
  scanHistory,
  onAuthorizeClick,
  onRemoveWhitelistClick,
  onRestoreSpoofed,
}: DashboardViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AuthStatus>('ALL');

  const activeDevices = useMemo(
    () => devices.filter((d) => d.isOnline),
    [devices]
  );

  const authorizedCount = useMemo(
    () => activeDevices.filter((d) => d.status === 'AUTHORIZED').length,
    [activeDevices]
  );

  const unauthorizedCount = activeDevices.length - authorizedCount;
  const spoofedCount = useMemo(
    () => activeDevices.filter((d) => d.isSpoofed).length,
    [activeDevices]
  );

  const latestScan = scanHistory[scanHistory.length - 1];
  const avgDurationSec = useMemo(() => {
    if (scanHistory.length === 0) return 14.3;
    const sum = scanHistory.reduce((acc, s) => acc + s.durationSec, 0);
    return Number((sum / scanHistory.length).toFixed(1));
  }, [scanHistory]);

  const doughnutData = useMemo(
    () => [
      { name: 'Authorized', value: authorizedCount, color: '#16a34a' },
      { name: 'Unauthorized', value: unauthorizedCount, color: '#dc2626' },
    ],
    [authorizedCount, unauthorizedCount]
  );

  const recentBarData = useMemo(
    () =>
      scanHistory.slice(-8).map((scan) => ({
        label: scan.label,
        Authorized: scan.authorizedCount,
        Unauthorized: scan.unauthorizedCount,
        duration: scan.durationSec,
      })),
    [scanHistory]
  );

  const filteredDevices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...activeDevices]
      .sort((a, b) => compareIpAddresses(a.ip, b.ip))
      .filter((dev) => {
        if (statusFilter !== 'ALL' && dev.status !== statusFilter) {
          return false;
        }
        if (!q) return true;
        return (
          dev.ip.toLowerCase().includes(q) ||
          dev.mac.toLowerCase().includes(q) ||
          dev.hostname.toLowerCase().includes(q) ||
          dev.vendor.toLowerCase().includes(q) ||
          (dev.whitelistName ?? '').toLowerCase().includes(q)
        );
      });
  }, [activeDevices, searchQuery, statusFilter]);

  const authorizedPct =
    activeDevices.length > 0
      ? Math.round((authorizedCount / activeDevices.length) * 100)
      : 100;

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <section
        aria-label="Key Network Metrics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        <div className="rounded-xl bg-white border border-slate-200 p-5">
          <div className="text-xs font-medium text-slate-500">
            Active Devices
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight font-mono tabular-nums text-slate-900">
              {activeDevices.length}
            </span>
            <span className="text-xs text-slate-500">hosts discovered</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {devices.length - activeDevices.length > 0
              ? `${devices.length - activeDevices.length} in deep sleep`
              : '100% testbed reachable'}
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-5">
          <div className="text-xs font-medium text-slate-500">
            Authorized Count
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight font-mono tabular-nums text-[#155724]">
              {authorizedCount}
            </span>
            <span className="text-xs font-mono tabular-nums text-emerald-700">
              {authorizedPct}% trusted
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Matched via O(1) whitelist lookup
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-5">
          <div className="text-xs font-medium text-slate-500">
            Unauthorized Count
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`text-3xl font-bold tracking-tight font-mono tabular-nums ${
                unauthorizedCount > 0 ? 'text-[#721c24]' : 'text-slate-900'
              }`}
            >
              {unauthorizedCount}
            </span>
            <span
              className={`text-xs ${
                unauthorizedCount > 0
                  ? 'text-red-700 font-medium'
                  : 'text-emerald-700'
              }`}
            >
              {unauthorizedCount > 0 ? 'requires review' : 'all clear'}
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {spoofedCount > 0
              ? `${spoofedCount} ARP/IP spoofing anomaly active`
              : 'No ARP binding anomalies'}
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-5">
          <div className="text-xs font-medium text-slate-500">
            Last Scan Time
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight font-mono tabular-nums text-slate-900">
              {latestScan ? `${latestScan.durationSec.toFixed(1)}s` : '14.3s'}
            </span>
            <span className="text-xs font-mono tabular-nums text-emerald-700">
              &lt; 30s target
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500 font-mono tabular-nums">
            Avg {avgDurationSec.toFixed(1)}s ·{' '}
            {latestScan ? formatShortTime(latestScan.timestamp) : 'Baseline'}
          </div>
        </div>
      </section>

      {/* Live Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Doughnut Chart */}
        <div className="lg:col-span-5 rounded-xl bg-white border border-slate-200 p-5 flex flex-col">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Authorization Status
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Current subnet split between whitelisted and unrecognized MACs
              </p>
            </div>
          </div>

          <div className="relative flex-1 min-h-[220px] flex items-center justify-center">
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={doughnutData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={62}
                  outerRadius={88}
                  paddingAngle={2}
                  strokeWidth={0}
                  isAnimationActive={false}
                >
                  {doughnutData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value, name) => {
                    const count = Number(value ?? 0);
                    return [
                      `${count} device${count === 1 ? '' : 's'}`,
                      String(name ?? ''),
                    ];
                  }}
                  contentStyle={{
                    borderRadius: '8px',
                    borderColor: '#e2e8f0',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                {authorizedPct}%
              </span>
              <span className="text-xs text-slate-500">Authorized</span>
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-around text-xs">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#16a34a]" />
              <span className="text-slate-600">Authorized</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {authorizedCount}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#dc2626]" />
              <span className="text-slate-600">Unauthorized</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {unauthorizedCount}
              </span>
            </div>
          </div>
        </div>

        {/* Stacked Bar Chart */}
        <div className="lg:col-span-7 rounded-xl bg-white border border-slate-200 p-5 flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Recent Scan Activity
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Authorized vs. unauthorized host counts across the latest ARP
                sweeps
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#16a34a]" />
                Authorized
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#dc2626]" />
                Unauthorized
              </span>
            </div>
          </div>

          <div className="flex-1 min-h-[245px]">
            <ResponsiveContainer width="100%" height={245}>
              <BarChart
                data={recentBarData}
                margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#e2e8f0"
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    borderColor: '#e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="Authorized"
                  stackId="scan"
                  fill="#16a34a"
                  radius={[0, 0, 0, 0]}
                  maxBarSize={36}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="Unauthorized"
                  stackId="scan"
                  fill="#dc2626"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={36}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Connected LAN Devices Table */}
      <section className="rounded-xl bg-white border border-slate-200 overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 px-5 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Connected LAN Devices
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Showing{' '}
              <span className="font-mono tabular-nums text-slate-700">
                {filteredDevices.length}
              </span>{' '}
              of{' '}
              <span className="font-mono tabular-nums text-slate-700">
                {activeDevices.length}
              </span>{' '}
              active hosts · Rows color-coded by authorization status (FR7)
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search IP, MAC, hostname, vendor..."
                aria-label="Search connected LAN devices"
                className="w-full sm:w-64 rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#4f46e5] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <select
              aria-label="Filter devices by authorization status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | AuthStatus)
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#4f46e5] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="ALL">Status: ALL ({activeDevices.length})</option>
              <option value="AUTHORIZED">
                AUTHORIZED ({authorizedCount})
              </option>
              <option value="UNAUTHORIZED">
                UNAUTHORIZED ({unauthorizedCount})
              </option>
            </select>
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
                <th className="py-3 px-4 whitespace-nowrap">Hostname</th>
                <th className="py-3 px-4 whitespace-nowrap">OUI Vendor</th>
                <th className="py-3 px-4 whitespace-nowrap">Whitelist Name</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 text-xs">
              {filteredDevices.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 px-4 text-center text-slate-500"
                  >
                    No connected devices match your current search or filter.
                  </td>
                </tr>
              ) : (
                filteredDevices.map((device) => {
                  const isAuth = device.status === 'AUTHORIZED';
                  return (
                    <tr
                      key={device.id}
                      className={
                        isAuth
                          ? 'bg-[#ecfdf5] text-[#155724] hover:bg-emerald-100/70 transition-colors'
                          : 'bg-[#fef2f2] text-[#721c24] hover:bg-red-100/70 transition-colors'
                      }
                    >
                      <td className="py-3 px-4 font-mono font-semibold tabular-nums whitespace-nowrap">
                        {device.ip}
                      </td>
                      <td className="py-3 px-4 font-mono whitespace-nowrap">
                        <div>{device.mac}</div>
                        {device.isSpoofed && (
                          <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-sans font-semibold text-amber-800">
                            <AlertTriangle
                              className="w-3 h-3 shrink-0"
                              aria-hidden="true"
                            />
                            ARP binding changed from {device.spoofedFromMac}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-medium whitespace-nowrap">
                        {device.hostname}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {device.vendor}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {device.whitelistName ? (
                          <span className="font-medium">
                            {device.whitelistName}
                          </span>
                        ) : (
                          <span className="opacity-70 italic">
                            Not in whitelist
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-semibold">
                        <span className="inline-flex items-center gap-1.5">
                          {isAuth ? (
                            <CheckCircle2
                              className="w-3.5 h-3.5 shrink-0"
                              aria-hidden="true"
                            />
                          ) : (
                            <ShieldAlert
                              className="w-3.5 h-3.5 shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          <span>{device.status}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          {device.isSpoofed && (
                            <button
                              type="button"
                              onClick={() => onRestoreSpoofed(device.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-amber-600 text-white hover:bg-amber-700 transition-colors whitespace-nowrap"
                            >
                              <RotateCcw
                                className="w-3 h-3"
                                aria-hidden="true"
                              />
                              Restore
                            </button>
                          )}
                          {isAuth ? (
                            <button
                              type="button"
                              onClick={() => onRemoveWhitelistClick(device)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/90 border border-emerald-300 text-[#155724] hover:bg-red-50 hover:border-red-300 hover:text-red-700 transition-colors whitespace-nowrap"
                            >
                              <Trash2
                                className="w-3 h-3"
                                aria-hidden="true"
                              />
                              Remove
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onAuthorizeClick(device)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#4f46e5] text-white hover:bg-[#4338ca] transition-colors whitespace-nowrap"
                            >
                              <Plus className="w-3 h-3" aria-hidden="true" />
                              Authorize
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
      </section>
    </div>
  );
}
