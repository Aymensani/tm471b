import { ActivityLogEntry, AuthStatus, WhitelistEntry } from '../types/adds';
import { formatDateOnly, isValidMac, normalizeMac } from './ouiLookup';

export function triggerFileDownload(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportWhitelistJson(entries: WhitelistEntry[]): void {
  const payload = entries.map((entry) => ({
    mac: normalizeMac(entry.mac),
    name: entry.name.trim(),
    date_added: entry.date_added,
  }));
  triggerFileDownload(
    JSON.stringify(payload, null, 2),
    'whitelist.json',
    'application/json;charset=utf-8'
  );
}

export interface ParsedWhitelistResult {
  entries: WhitelistEntry[];
  skippedCount: number;
  error?: string;
}

export function parseWhitelistJson(rawText: string): ParsedWhitelistResult {
  try {
    const parsed: unknown = JSON.parse(rawText);
    let list: unknown[] = [];

    if (Array.isArray(parsed)) {
      list = parsed;
    } else if (
      parsed &&
      typeof parsed === 'object' &&
      Array.isArray((parsed as { devices?: unknown[] }).devices)
    ) {
      list = (parsed as { devices: unknown[] }).devices;
    } else if (
      parsed &&
      typeof parsed === 'object' &&
      Array.isArray((parsed as { whitelist?: unknown[] }).whitelist)
    ) {
      list = (parsed as { whitelist: unknown[] }).whitelist;
    } else {
      return {
        entries: [],
        skippedCount: 0,
        error:
          'Invalid whitelist.json structure. Expected a JSON array of { "mac", "name", "date_added" } objects.',
      };
    }

    const today = formatDateOnly();
    const deduped = new Map<string, WhitelistEntry>();
    let skippedCount = 0;

    for (const item of list) {
      if (!item || typeof item !== 'object') {
        skippedCount += 1;
        continue;
      }
      const record = item as Record<string, unknown>;
      const macRaw = typeof record.mac === 'string' ? record.mac : '';
      if (!isValidMac(macRaw)) {
        skippedCount += 1;
        continue;
      }
      const normalized = normalizeMac(macRaw);
      const nameRaw =
        typeof record.name === 'string' && record.name.trim().length > 0
          ? record.name.trim()
          : `Authorized Host (${normalized.slice(-5)})`;
      const dateRaw =
        typeof record.date_added === 'string' && record.date_added.trim().length > 0
          ? record.date_added.trim()
          : today;

      deduped.set(normalized, {
        mac: normalized,
        name: nameRaw,
        date_added: dateRaw,
      });
    }

    return {
      entries: Array.from(deduped.values()),
      skippedCount,
    };
  } catch {
    return {
      entries: [],
      skippedCount: 0,
      error: 'Could not parse JSON file. Check syntax and try again.',
    };
  }
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportActivityCsv(logs: ActivityLogEntry[]): string {
  const header = 'timestamp,ip_address,mac_address,hostname,status';
  const rows = logs.map((entry) =>
    [
      escapeCsvCell(entry.timestamp),
      escapeCsvCell(entry.ip_address),
      escapeCsvCell(normalizeMac(entry.mac_address)),
      escapeCsvCell(entry.hostname),
      escapeCsvCell(entry.status),
    ].join(',')
  );
  const filename = `adds_log_${formatDateOnly()}.csv`;
  triggerFileDownload(
    [header, ...rows].join('\n'),
    filename,
    'text/csv;charset=utf-8'
  );
  return filename;
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export interface ParsedCsvResult {
  rows: ActivityLogEntry[];
  skippedCount: number;
  error?: string;
}

export function parseActivityCsv(rawText: string): ParsedCsvResult {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { rows: [], skippedCount: 0, error: 'CSV file is empty.' };
  }

  const headerCells = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const hasHeader =
    headerCells.includes('ip_address') || headerCells.includes('mac_address');

  const tsIdx = hasHeader ? headerCells.indexOf('timestamp') : 0;
  const ipIdx = hasHeader ? headerCells.indexOf('ip_address') : 1;
  const macIdx = hasHeader ? headerCells.indexOf('mac_address') : 2;
  const hostIdx = hasHeader ? headerCells.indexOf('hostname') : 3;
  const statusIdx = hasHeader ? headerCells.indexOf('status') : 4;

  if (ipIdx < 0 || macIdx < 0) {
    return {
      rows: [],
      skippedCount: 0,
      error:
        'Missing required CSV columns. Expected: timestamp,ip_address,mac_address,hostname,status',
    };
  }

  const startRow = hasHeader ? 1 : 0;
  const parsedRows: ActivityLogEntry[] = [];
  let skippedCount = 0;

  for (let i = startRow; i < lines.length; i += 1) {
    const cells = splitCsvLine(lines[i]);
    const ip = cells[ipIdx] ?? '';
    const macRaw = cells[macIdx] ?? '';

    if (!ip || !isValidMac(macRaw)) {
      skippedCount += 1;
      continue;
    }

    const rawStatus = (cells[statusIdx] ?? '').toUpperCase();
    const status: AuthStatus =
      rawStatus === 'AUTHORIZED' ? 'AUTHORIZED' : 'UNAUTHORIZED';

    parsedRows.push({
      id: `csv-${Date.now()}-${i}`,
      timestamp: cells[tsIdx] || `${formatDateOnly()} 00:00:00`,
      ip_address: ip,
      mac_address: normalizeMac(macRaw),
      hostname: cells[hostIdx] || 'unknown-host',
      status,
    });
  }

  if (parsedRows.length === 0) {
    return {
      rows: [],
      skippedCount,
      error: 'No valid IP/MAC records were found in the imported CSV file.',
    };
  }

  return { rows: parsedRows, skippedCount };
}
