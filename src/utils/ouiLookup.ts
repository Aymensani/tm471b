export const MAC_ADDRESS_REGEX = /^([0-9a-fA-F]{2}[:-]){5}[0-9a-fA-F]{2}$/;
export const CIDR_REGEX =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\/([89]|[12]\d|3[0-2])$/;

/**
 * Realistic IEEE OUI (Organizationally Unique Identifier) prefix table
 * covering common home/SOHO networking, mobile, workstation, and IoT vendors.
 */
const OUI_VENDOR_MAP: Record<string, string> = {
  // TP-Link
  '50:c7:bf': 'TP-Link Technologies',
  'b0:4e:26': 'TP-Link Technologies',
  'c0:25:e9': 'TP-Link Technologies',
  'd8:07:b6': 'TP-Link Technologies',
  'e8:de:27': 'TP-Link Technologies',
  // Belkin / Linksys
  'c0:56:27': 'Belkin / Linksys',
  '14:91:82': 'Belkin / Linksys',
  'ec:1a:59': 'Belkin / Linksys',
  '68:7f:74': 'Cisco-Linksys',
  // Apple
  '3c:22:fb': 'Apple, Inc.',
  'a4:83:e7': 'Apple, Inc.',
  'f0:18:98': 'Apple, Inc.',
  '7c:d1:c3': 'Apple, Inc.',
  'ac:bc:32': 'Apple, Inc.',
  '28:cf:e9': 'Apple, Inc.',
  // Intel
  '00:1b:21': 'Intel Corporate',
  '3c:a9:f4': 'Intel Corporate',
  'a4:4c:c8': 'Intel Corporate',
  'd4:3b:04': 'Intel Corporate',
  'f8:63:3f': 'Intel Corporate',
  // Google / Nest
  'f4:f5:d8': 'Google, Inc.',
  '30:fd:38': 'Google, Inc.',
  '54:60:09': 'Google, Inc.',
  '18:b4:30': 'Google Nest Labs',
  '64:16:66': 'Google Nest Labs',
  // Samsung
  'bc:14:85': 'Samsung Electronics',
  '8c:f5:a3': 'Samsung Electronics',
  'e4:92:fb': 'Samsung Electronics',
  '50:01:bb': 'Samsung Electronics',
  // HP
  '3c:d9:2b': 'HP Inc.',
  'b4:b5:2f': 'HP Inc.',
  '9c:8e:99': 'HP Inc.',
  'd8:9d:67': 'HP Inc.',
  // Raspberry Pi
  'b8:27:eb': 'Raspberry Pi Foundation',
  'dc:a6:32': 'Raspberry Pi Trading',
  'e4:5f:01': 'Raspberry Pi Trading',
  '2c:cf:67': 'Raspberry Pi Ltd',
  // Sony Interactive / PlayStation
  'f8:46:1c': 'Sony Interactive Entertainment',
  'a8:e3:ee': 'Sony Interactive Entertainment',
  '00:d9:d1': 'Sony Interactive Entertainment',
  // LG Electronics
  'a8:23:fe': 'LG Electronics',
  '64:bc:0c': 'LG Electronics',
  '34:4d:f7': 'LG Electronics',
  // Amazon / Echo
  '44:65:0d': 'Amazon Technologies',
  '74:c2:46': 'Amazon Technologies',
  'fc:65:de': 'Amazon Technologies',
  // Espressif / Generic IoT / Attack Kits
  '24:0a:c4': 'Espressif Systems',
  '30:ae:a4': 'Espressif Systems',
  '84:cc:a8': 'Espressif Systems',
  // Alfa / Realtek / USB Wi-Fi adapters (common intruder lab hardware)
  '00:c0:ca': 'ALFA Network Inc.',
  '00:e0:4c': 'Realtek Semiconductor',
  '74:da:38': 'Edimax Technology',
  // Dell / Lenovo / Xiaomi / Huawei
  'd0:67:e5': 'Dell Inc.',
  '98:fa:9b': 'LCFC (Lenovo)',
  '64:cc:2e': 'Xiaomi Communications',
  '48:46:fb': 'Huawei Technologies',
  // Ecobee / Ubiquiti / Netgear
  '44:61:32': 'ecobee Inc.',
  '78:8a:20': 'Ubiquiti Inc.',
  'a0:40:a0': 'NETGEAR',
};

export function normalizeMac(raw: string): string {
  return raw.trim().replace(/-/g, ':').toLowerCase();
}

export function isValidMac(raw: string): boolean {
  return MAC_ADDRESS_REGEX.test(raw.trim());
}

export function isValidCidr(raw: string): boolean {
  return CIDR_REGEX.test(raw.trim());
}

export function resolveOuiVendor(mac: string): string {
  const normalized = normalizeMac(mac);
  const prefix = normalized.slice(0, 8);
  if (OUI_VENDOR_MAP[prefix]) {
    return OUI_VENDOR_MAP[prefix];
  }
  // Check locally administered bit (second hex digit is 2, 6, a, or e)
  const secondChar = normalized.charAt(1);
  if (['2', '6', 'a', 'e'].includes(secondChar)) {
    return 'Locally Administered (Randomized MAC)';
  }
  return 'Unknown Vendor';
}

export function compareIpAddresses(ipA: string, ipB: string): number {
  const partsA = ipA.split('.').map((n) => parseInt(n, 10) || 0);
  const partsB = ipB.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 4; i += 1) {
    if (partsA[i] !== partsB[i]) {
      return partsA[i] - partsB[i];
    }
  }
  return 0;
}

export function formatTimestamp(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function formatDateOnly(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function formatShortTime(timestamp: string): string {
  const parts = timestamp.split(' ');
  return parts.length > 1 ? parts[1] : timestamp;
}
