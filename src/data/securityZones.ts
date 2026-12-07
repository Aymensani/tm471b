import {
  AccessLevel,
  DataDomainId,
  SecurityZone,
  SensitivityLevel,
  ZoneId,
} from '../types/adds';

/**
 * Sensitivity-based network segmentation for the 192.168.1.0/24 office LAN.
 *
 * The /24 is split into /27 VLAN segments, one per department. Each segment
 * owns a class of sensitive data and may only reach the data domains granted
 * to it in ACCESS_POLICY (least privilege): HR reaches HR records, Finance
 * reaches financial records, and so on.
 *
 * Zones are resolved from the host part of the IPv4 address, so every host
 * (scanned, passively sniffed, imported from CSV or injected as an intruder)
 * lands in a zone without any extra metadata.
 */
export const SECURITY_ZONES: SecurityZone[] = [
  {
    id: 'core',
    name: 'Core Network',
    shortName: 'Core',
    vlanId: 1,
    hostRange: [1, 31],
    sensitivity: 'INTERNAL',
    dataDomain: 'network',
    description: 'Gateway, firewall and access points. Routes between VLANs and enforces the access policy.',
  },
  {
    id: 'it',
    name: 'IT & Security',
    shortName: 'IT',
    vlanId: 10,
    hostRange: [32, 63],
    sensitivity: 'RESTRICTED',
    dataDomain: 'it',
    description: 'Directory services, admin credentials, backups and security tooling.',
  },
  {
    id: 'hr',
    name: 'Human Resources',
    shortName: 'HR',
    vlanId: 20,
    hostRange: [64, 95],
    sensitivity: 'CONFIDENTIAL',
    dataDomain: 'hr',
    description: 'Employee PII, contracts, performance reviews, medical and payroll records.',
  },
  {
    id: 'finance',
    name: 'Finance',
    shortName: 'Finance',
    vlanId: 30,
    hostRange: [96, 127],
    sensitivity: 'RESTRICTED',
    dataDomain: 'finance',
    description: 'General ledger, invoices, banking details, tax filings and budgets.',
  },
  {
    id: 'exec',
    name: 'Executive Management',
    shortName: 'Executive',
    vlanId: 40,
    hostRange: [128, 159],
    sensitivity: 'CONFIDENTIAL',
    dataDomain: 'exec',
    description: 'Board minutes, strategy, M&A and legal documents.',
  },
  {
    id: 'guest',
    name: 'Guest & IoT',
    shortName: 'Guest/IoT',
    vlanId: 99,
    hostRange: [160, 254],
    sensitivity: 'PUBLIC',
    dataDomain: null,
    description: 'Visitor devices and smart-building IoT. Internet access only, isolated from all internal data.',
  },
];

export const DATA_DOMAINS: { id: DataDomainId; label: string; owner: ZoneId }[] = [
  { id: 'network', label: 'Network Config', owner: 'core' },
  { id: 'it', label: 'IT Systems', owner: 'it' },
  { id: 'hr', label: 'HR Records', owner: 'hr' },
  { id: 'finance', label: 'Financial Data', owner: 'finance' },
  { id: 'exec', label: 'Executive Docs', owner: 'exec' },
];

/**
 * Inter-VLAN access policy: which data domains each zone may reach.
 * Anything not listed is NONE (default-deny).
 */
export const ACCESS_POLICY: Record<ZoneId, Partial<Record<DataDomainId, AccessLevel>>> = {
  core: { network: 'FULL' },
  // IT administers infrastructure but has no access to business data.
  it: { network: 'FULL', it: 'FULL' },
  hr: { hr: 'FULL' },
  // Finance reads payroll totals from HR to run payroll; nothing else.
  finance: { finance: 'FULL', hr: 'READ' },
  // Executives read HR and Finance reports for oversight.
  exec: { exec: 'FULL', hr: 'READ', finance: 'READ' },
  guest: {},
};

const ZONE_BY_ID = new Map(SECURITY_ZONES.map((z) => [z.id, z]));

export function getZoneById(id: ZoneId): SecurityZone {
  return ZONE_BY_ID.get(id) ?? SECURITY_ZONES[SECURITY_ZONES.length - 1];
}

/** Resolve the VLAN / security zone from the last octet of an IPv4 address. */
export function getZoneForIp(ip: string): SecurityZone {
  const octet = Number(ip.trim().split('.')[3]);
  if (Number.isFinite(octet)) {
    const zone = SECURITY_ZONES.find(
      (z) => octet >= z.hostRange[0] && octet <= z.hostRange[1]
    );
    if (zone) return zone;
  }
  // Unknown / out-of-range hosts are treated as untrusted guests.
  return getZoneById('guest');
}

export function getAccessLevel(zone: ZoneId, domain: DataDomainId): AccessLevel {
  return ACCESS_POLICY[zone][domain] ?? 'NONE';
}

/** Data domains a zone may reach, with their access level. */
export function getAccessibleDomains(zone: ZoneId) {
  return DATA_DOMAINS.map((d) => ({ ...d, level: getAccessLevel(zone, d.id) })).filter(
    (d) => d.level !== 'NONE'
  );
}

export function isSensitiveZone(zone: SecurityZone): boolean {
  return zone.sensitivity === 'CONFIDENTIAL' || zone.sensitivity === 'RESTRICTED';
}

export function formatZoneRange(zone: SecurityZone, subnetPrefix = '192.168.1'): string {
  return `${subnetPrefix}.${zone.hostRange[0]}–.${zone.hostRange[1]}`;
}

export const SENSITIVITY_STYLES: Record<
  SensitivityLevel,
  { label: string; fill: string; stroke: string; text: string; badge: string }
> = {
  PUBLIC: {
    label: 'Public',
    fill: '#f8fafc',
    stroke: '#94a3b8',
    text: '#475569',
    badge: 'bg-slate-100 text-slate-700 border-slate-300',
  },
  INTERNAL: {
    label: 'Internal',
    fill: '#eef2ff',
    stroke: '#6366f1',
    text: '#3730a3',
    badge: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  CONFIDENTIAL: {
    label: 'Confidential',
    fill: '#fff7ed',
    stroke: '#ea580c',
    text: '#9a3412',
    badge: 'bg-orange-50 text-orange-800 border-orange-200',
  },
  RESTRICTED: {
    label: 'Restricted',
    fill: '#fdf2f8',
    stroke: '#be185d',
    text: '#831843',
    badge: 'bg-pink-50 text-pink-800 border-pink-200',
  },
};
