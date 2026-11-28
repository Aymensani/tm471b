import {
  CheckCircle2,
  Download,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';
import { ActivityLogEntry, AuthStatus } from '../types/adds';
import { formatDateOnly } from '../utils/ouiLookup';
import { MacHeaderTooltip } from './MacHeaderTooltip';

interface ActivityLogsViewProps {
  logs: ActivityLogEntry[];
  onExportCsv: () => void;
  onImportCsvFile: (file: File) => void;
  onRequestClearLogs: () => void;
}

export function ActivityLogsView({
  logs,
  onExportCsv,
  onImportCsvFile,
  onRequestClearLogs,
}: ActivityLogsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | AuthStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const authorizedCount = useMemo(
    () => logs.filter((l) => l.status === 'AUTHORIZED').length,
    [logs]
  );
  const unauthorizedCount = logs.length - authorizedCount;

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((row) => {
      if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
      if (!q) return true;
      return (
        row.timestamp.toLowerCase().includes(q) ||
        row.ip_address.toLowerCase().includes(q) ||
        row.mac_address.toLowerCase().includes(q) ||
        row.hostname.toLowerCase().includes(q)
      );
    });
  }, [logs, statusFilter, searchQuery]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportCsvFile(file);
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Summary & Export Controls */}
      <section className="rounded-xl bg-white border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Daily CSV Activity Logs (FR6)
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Schema:{' '}
            <span className="font-mono text-slate-700">
              timestamp,ip_address,mac_address,hostname,status
            </span>{' '}
            · File:{' '}
            <span className="font-mono text-slate-700">
              adds_log_{formatDateOnly()}.csv
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            Import CSV
          </button>
          <button
            type="button"
            onClick={onExportCsv}
            disabled={logs.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#4f46e5] text-white hover:bg-[#4338ca] disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={onRequestClearLogs}
            disabled={logs.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-red-200 bg-white text-red-700 hover:bg-[#fef2f2] disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            Clear Logs
          </button>
        </div>
      </section>

      {/* Filter & CSV Table */}
      <section className="rounded-xl bg-white border border-slate-200 overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 self-start">
            {(
              [
                { key: 'ALL', label: `ALL (${logs.length})` },
                { key: 'AUTHORIZED', label: `AUTHORIZED (${authorizedCount})` },
                {
                  key: 'UNAUTHORIZED',
                  label: `UNAUTHORIZED (${unauthorizedCount})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === tab.key
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search timestamp, IP, MAC, hostname..."
              aria-label="Search activity logs"
              className="w-full md:w-72 rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#4f46e5] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 whitespace-nowrap font-mono">
                  timestamp
                </th>
                <th className="py-3 px-4 whitespace-nowrap font-mono">
                  ip_address
                </th>
                <th className="py-3 px-4 whitespace-nowrap">
                  <MacHeaderTooltip />
                </th>
                <th className="py-3 px-4 whitespace-nowrap font-mono">
                  hostname
                </th>
                <th className="py-3 px-4 whitespace-nowrap font-mono">
                  status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 text-xs">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-10 px-4 text-center text-slate-500"
                  >
                    {logs.length === 0
                      ? 'No scan log records yet. Run a scan or import a Python CSV file to populate daily logs.'
                      : 'No log rows match the selected filter.'}
                  </td>
                </tr>
              ) : (
                filteredLogs.map((row) => {
                  const isAuth = row.status === 'AUTHORIZED';
                  return (
                    <tr
                      key={row.id}
                      className={
                        isAuth
                          ? 'bg-[#ecfdf5]/75 text-[#155724]'
                          : 'bg-[#fef2f2]/85 text-[#721c24]'
                      }
                    >
                      <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">
                        {row.timestamp}
                      </td>
                      <td className="py-2.5 px-4 font-mono font-semibold tabular-nums whitespace-nowrap">
                        {row.ip_address}
                      </td>
                      <td className="py-2.5 px-4 font-mono whitespace-nowrap">
                        {row.mac_address}
                      </td>
                      <td className="py-2.5 px-4 font-mono whitespace-nowrap">
                        {row.hostname}
                      </td>
                      <td className="py-2.5 px-4 font-semibold whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          {isAuth ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                          )}
                          {row.status}
                        </span>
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
