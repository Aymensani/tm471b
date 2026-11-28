import {
  Code2,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';
import { ClassifiedDevice, WhitelistEntry } from '../types/adds';
import { resolveOuiVendor } from '../utils/ouiLookup';
import { MacHeaderTooltip } from './MacHeaderTooltip';

interface WhitelistManagerViewProps {
  whitelist: WhitelistEntry[];
  activeDevices: ClassifiedDevice[];
  onOpenManualAdd: () => void;
  onEditEntry: (entry: WhitelistEntry) => void;
  onRequestRemoveEntry: (entry: WhitelistEntry) => void;
  onImportJsonFile: (file: File) => void;
  onExportJson: () => void;
}

export function WhitelistManagerView({
  whitelist,
  activeDevices,
  onOpenManualAdd,
  onEditEntry,
  onRequestRemoveEntry,
  onImportJsonFile,
  onExportJson,
}: WhitelistManagerViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [showJsonPreview, setShowJsonPreview] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeMacToIp = useMemo(() => {
    const map = new Map<string, string>();
    for (const dev of activeDevices) {
      if (dev.isOnline) {
        map.set(dev.mac, dev.ip);
      }
    }
    return map;
  }, [activeDevices]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return whitelist.filter((entry) => {
      if (!q) return true;
      const vendor = resolveOuiVendor(entry.mac).toLowerCase();
      return (
        entry.mac.toLowerCase().includes(q) ||
        entry.name.toLowerCase().includes(q) ||
        entry.date_added.toLowerCase().includes(q) ||
        vendor.includes(q)
      );
    });
  }, [whitelist, searchQuery]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportJsonFile(file);
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls Bar */}
      <section className="rounded-xl bg-white border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Authorized MAC Whitelist (whitelist.json)
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            <span className="font-mono font-semibold tabular-nums text-slate-800">
              {whitelist.length}
            </span>{' '}
            trusted hardware address{whitelist.length === 1 ? '' : 'es'} indexed
            in an <span className="font-mono text-slate-700">O(1) Map</span> and
            persisted locally. Every change immediately reclassifies active LAN
            hosts, KPIs, and charts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => setShowJsonPreview((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
            {showJsonPreview ? 'Hide JSON' : 'Inspect JSON'}
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            Import JSON
          </button>
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export whitelist.json
          </button>
          <button
            type="button"
            onClick={onOpenManualAdd}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#4f46e5] text-white hover:bg-[#4338ca] transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Add Device Manually
          </button>
        </div>
      </section>

      {showJsonPreview && (
        <section className="rounded-xl bg-slate-900 border border-slate-800 p-4 overflow-x-auto">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span className="font-mono text-slate-200">whitelist.json</span>
            <span>Exact schema compatible with adds_lan_detector.py</span>
          </div>
          <pre className="font-mono text-xs text-emerald-300 leading-relaxed max-h-64 overflow-y-auto">
            {JSON.stringify(whitelist, null, 2)}
          </pre>
        </section>
      )}

      {/* Whitelist Table */}
      <section className="rounded-xl bg-white border border-slate-200 overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-slate-200">
          <div className="text-xs text-slate-500">
            Showing{' '}
            <span className="font-mono tabular-nums text-slate-800 font-medium">
              {filteredEntries.length}
            </span>{' '}
            of{' '}
            <span className="font-mono tabular-nums text-slate-800 font-medium">
              {whitelist.length}
            </span>{' '}
            authorized entries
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
              placeholder="Filter by MAC, friendly name, vendor..."
              aria-label="Filter whitelist entries"
              className="w-full sm:w-72 rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#4f46e5] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 whitespace-nowrap">
                  <MacHeaderTooltip />
                </th>
                <th className="py-3 px-4 whitespace-nowrap">Friendly Name</th>
                <th className="py-3 px-4 whitespace-nowrap">OUI Vendor</th>
                <th className="py-3 px-4 whitespace-nowrap">LAN Presence</th>
                <th className="py-3 px-4 whitespace-nowrap">Date Added</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {filteredEntries.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 px-4 text-center text-slate-500"
                  >
                    {whitelist.length === 0
                      ? 'Your whitelist is empty. Add trusted MAC addresses manually or import whitelist.json.'
                      : 'No whitelist entries match your search filter.'}
                  </td>
                </tr>
              ) : (
                filteredEntries.map((entry) => {
                  const activeIp = activeMacToIp.get(entry.mac);
                  return (
                    <tr
                      key={entry.mac}
                      className="bg-white hover:bg-slate-50 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {entry.mac}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                        {entry.name}
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {resolveOuiVendor(entry.mac)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {activeIp ? (
                          <span className="font-mono tabular-nums text-[#155724] font-medium">
                            Online · {activeIp}
                          </span>
                        ) : (
                          <span className="text-slate-400">Not currently seen</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {entry.date_added}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onEditEntry(entry)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
                          >
                            <Pencil className="w-3 h-3" aria-hidden="true" />
                            Edit Name
                          </button>
                          <button
                            type="button"
                            onClick={() => onRequestRemoveEntry(entry)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-red-200 bg-white text-red-700 hover:bg-[#fef2f2] transition-colors"
                          >
                            <Trash2 className="w-3 h-3" aria-hidden="true" />
                            Remove
                          </button>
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
