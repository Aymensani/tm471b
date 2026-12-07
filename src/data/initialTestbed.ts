import {
  ActivityLogEntry,
  AlertEvent,
  DeviceType,
  LanDevice,
  ScanRunMetric,
  WhitelistEntry,
} from '../types/adds';
import { getZoneForIp, isSensitiveZone } from './securityZones';
import { formatDateOnly, formatTimestamp, resolveOuiVendor } from '../utils/ouiLookup';

function minutesAgoTimestamp(minutesAgo: number): string {
  const dt = new Date(Date.now() - minutesAgo * 60_000);
  return formatTimestamp(dt);
}

function minutesAgoShortLabel(minutesAgo: number): string {
  const dt = new Date(Date.now() - minutesAgo * 60_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

/**
 * Initial whitelist.json registry: 14 authorized devices across the six
 * department VLANs of the office testbed. The remaining 3 hosts open as
 * UNAUTHORIZED (two of them inside sensitive HR / Finance segments).
 */
export const INITIAL_WHITELIST: WhitelistEntry[] = [
  // Core Network (VLAN 1)
  { mac: '50:c7:bf:1a:42:01', name: 'Core Router / Firewall', date_added: '2026-09-12' },
  { mac: 'c0:56:27:49:bc:12', name: 'Office Wireless Access Point', date_added: '2026-09-12' },
  // IT & Security (VLAN 10)
  { mac: 'a4:4c:c8:71:9b:14', name: 'IT Admin Workstation', date_added: '2026-09-12' },
  { mac: 'd4:3b:04:6e:21:a0', name: 'Domain Controller (AD)', date_added: '2026-09-12' },
  // Human Resources (VLAN 20)
  { mac: 'f8:63:3f:2a:7c:15', name: 'HR Manager Laptop', date_added: '2026-09-15' },
  { mac: 'b4:b5:2f:4c:91:0e', name: 'HRIS Server (Employee PII)', date_added: '2026-09-15' },
  { mac: '3c:22:fb:84:1e:29', name: 'HR Recruiter iPhone', date_added: '2026-09-15' },
  // Finance (VLAN 30)
  { mac: '3c:a9:f4:58:d2:31', name: 'Finance Accountant Workstation', date_added: '2026-09-18' },
  { mac: '9c:8e:99:17:a4:62', name: 'ERP / Accounting Server', date_added: '2026-09-18' },
  { mac: '3c:d9:2b:31:5a:88', name: 'Finance LaserJet Printer', date_added: '2026-09-20' },
  // Executive Management (VLAN 40)
  { mac: '7c:d1:c3:0a:55:e2', name: 'CEO MacBook Pro', date_added: '2026-10-02' },
  { mac: 'a8:23:fe:62:09:44', name: 'Boardroom Display', date_added: '2026-10-02' },
  // Guest & IoT (VLAN 99)
  { mac: '18:b4:30:92:4d:76', name: 'Lobby Smart Thermostat', date_added: '2026-10-14' },
  { mac: 'f4:f5:d8:55:2c:90', name: 'Staff Lounge Smart Speaker', date_added: '2026-10-21' },
];

interface RawTestbedHost {
  id: string;
  ip: string;
  mac: string;
  hostname: string;
  deviceType: DeviceType;
}

/**
 * 17-device office LAN testbed (192.168.1.0/24) segmented into department
 * VLANs by data sensitivity (see data/securityZones.ts):
 *   .1–.31    Core Network          (Internal)
 *   .32–.63   IT & Security         (Restricted)
 *   .64–.95   Human Resources       (Confidential)
 *   .96–.127  Finance               (Restricted)
 *   .128–.159 Executive Management  (Confidential)
 *   .160–.254 Guest & IoT           (Public)
 */
const RAW_TESTBED_HOSTS: RawTestbedHost[] = [
  // Core Network
  { id: 'host-router', ip: '192.168.1.1', mac: '50:c7:bf:1a:42:01', hostname: 'core-fw-archer.corp.lan', deviceType: 'Router' },
  { id: 'host-ap', ip: '192.168.1.2', mac: 'c0:56:27:49:bc:12', hostname: 'office-ap-re7000.corp.lan', deviceType: 'Wi-Fi Extender' },
  // IT & Security
  { id: 'host-it-admin', ip: '192.168.1.33', mac: 'a4:4c:c8:71:9b:14', hostname: 'it-admin-thinkpad.corp.lan', deviceType: 'Laptop' },
  { id: 'host-dc', ip: '192.168.1.40', mac: 'd4:3b:04:6e:21:a0', hostname: 'dc01-ad.corp.lan', deviceType: 'Server' },
  // Human Resources
  { id: 'host-hr-laptop', ip: '192.168.1.66', mac: 'f8:63:3f:2a:7c:15', hostname: 'hr-laptop-01.corp.lan', deviceType: 'Laptop' },
  { id: 'host-hris', ip: '192.168.1.70', mac: 'b4:b5:2f:4c:91:0e', hostname: 'hris-srv.corp.lan', deviceType: 'Server' },
  { id: 'host-hr-phone', ip: '192.168.1.75', mac: '3c:22:fb:84:1e:29', hostname: 'iphone-hr-recruiter.corp.lan', deviceType: 'Smartphone' },
  { id: 'host-hr-rogue-phone', ip: '192.168.1.88', mac: 'bc:14:85:9c:33:d2', hostname: 'galaxy-s24-guest.lan', deviceType: 'Smartphone' },
  // Finance
  { id: 'host-fin-ws', ip: '192.168.1.98', mac: '3c:a9:f4:58:d2:31', hostname: 'finance-ws-01.corp.lan', deviceType: 'Workstation' },
  { id: 'host-erp', ip: '192.168.1.100', mac: '9c:8e:99:17:a4:62', hostname: 'erp-finance-srv.corp.lan', deviceType: 'Server' },
  { id: 'host-fin-printer', ip: '192.168.1.110', mac: '3c:d9:2b:31:5a:88', hostname: 'hp-laserjet-fin.corp.lan', deviceType: 'Printer' },
  { id: 'host-fin-rogue-tablet', ip: '192.168.1.115', mac: 'f0:18:98:4b:e7:61', hostname: 'ipad-air-unreg.lan', deviceType: 'Tablet' },
  // Executive Management
  { id: 'host-ceo-laptop', ip: '192.168.1.130', mac: '7c:d1:c3:0a:55:e2', hostname: 'ceo-macbook.corp.lan', deviceType: 'Laptop' },
  { id: 'host-boardroom-tv', ip: '192.168.1.140', mac: 'a8:23:fe:62:09:44', hostname: 'boardroom-tv.corp.lan', deviceType: 'Smart TV' },
  // Guest & IoT
  { id: 'host-thermostat', ip: '192.168.1.170', mac: '18:b4:30:92:4d:76', hostname: 'nest-thermostat.lan', deviceType: 'Smart Thermostat' },
  { id: 'host-speaker', ip: '192.168.1.175', mac: 'f4:f5:d8:55:2c:90', hostname: 'nest-audio-lounge.lan', deviceType: 'Smart Speaker' },
  { id: 'host-console', ip: '192.168.1.190', mac: 'f8:46:1c:d3:70:a5', hostname: 'ps5-lounge.lan', deviceType: 'Gaming Console' },
];

export function createInitialLanDevices(): LanDevice[] {
  const nowTs = formatTimestamp();
  return RAW_TESTBED_HOSTS.map((host) => ({
    id: host.id,
    ip: host.ip,
    mac: host.mac,
    originalMac: host.mac,
    hostname: host.hostname,
    deviceType: host.deviceType,
    vendor: resolveOuiVendor(host.mac),
    lastSeen: nowTs,
    isOnline: true,
    missedBySleep: false,
    isSpoofed: false,
    discoveredVia: 'ACTIVE_ARP',
  }));
}

export function createInitialScanHistory(): ScanRunMetric[] {
  // 6 historical scans averaging exactly 14.3s (matching project benchmark < 30s target)
  const durations = [14.1, 13.8, 15.2, 14.6, 13.9, 14.2];
  const unauthorizedCounts = [1, 2, 2, 2, 3, 3];
  const authorizedCounts = [14, 14, 13, 14, 14, 14];

  return durations.map((dur, idx) => {
    const minsAgo = (durations.length - 1 - idx) * 5;
    const auth = authorizedCounts[idx];
    const unauth = unauthorizedCounts[idx];
    return {
      id: `scan-init-${idx + 1}`,
      timestamp: minutesAgoTimestamp(minsAgo),
      label: minutesAgoShortLabel(minsAgo),
      durationSec: dur,
      authorizedCount: auth,
      unauthorizedCount: unauth,
      totalActive: auth + unauth,
      source: 'ACTIVE_ARP',
    };
  });
}

export function createInitialActivityLogs(
  devices: LanDevice[],
  whitelistMap: Map<string, WhitelistEntry>
): ActivityLogEntry[] {
  const ts = minutesAgoTimestamp(1);
  return devices.map((d, i) => ({
    id: `log-init-${i + 1}`,
    timestamp: ts,
    ip_address: d.ip,
    mac_address: d.mac,
    hostname: d.hostname,
    status: whitelistMap.has(d.mac) ? 'AUTHORIZED' : 'UNAUTHORIZED',
  }));
}

export function createInitialAlertHistory(
  devices: LanDevice[],
  whitelistMap: Map<string, WhitelistEntry>
): AlertEvent[] {
  const ts = minutesAgoTimestamp(1);
  return devices
    .filter((d) => !whitelistMap.has(d.mac))
    .map((d, idx) => ({
      id: `alert-init-${idx + 1}`,
      timestamp: ts,
      type: 'UNAUTHORIZED_DEVICE',
      severity: isSensitiveZone(getZoneForIp(d.ip)) ? 'CRITICAL' : 'WARNING',
      ip: d.ip,
      mac: d.mac,
      hostname: d.hostname,
      vendor: d.vendor,
      message: `Unrecognized MAC ${d.mac} (${d.vendor}) detected at ${d.ip} in ${getZoneForIp(d.ip).name} VLAN ${getZoneForIp(d.ip).vlanId} [${getZoneForIp(d.ip).sensitivity}] during baseline ARP sweep.`,
      resolved: false,
    }));
}

export interface IntruderTemplate {
  ipOctet: number;
  mac: string;
  hostname: string;
  deviceType: DeviceType;
}

export const SIMULATED_INTRUDER_POOL: IntruderTemplate[] = [
  {
    ipOctet: 105,
    mac: '00:c0:ca:9f:41:b8',
    hostname: 'kali-wlan0.local',
    deviceType: 'Laptop',
  },
  {
    ipOctet: 84,
    mac: 'b8:27:eb:6c:2a:f1',
    hostname: 'raspberrypi-probe.lan',
    deviceType: 'IoT Device',
  },
  {
    ipOctet: 193,
    mac: '24:0a:c4:e8:11:09',
    hostname: 'esp32-sensor-node.lan',
    deviceType: 'IoT Device',
  },
  {
    ipOctet: 45,
    mac: '00:e0:4c:77:8e:3a',
    hostname: 'unknown-usb-nic.lan',
    deviceType: 'Workstation',
  },
  {
    ipOctet: 215,
    mac: '64:cc:2e:54:a2:7c',
    hostname: 'redmi-note-guest.lan',
    deviceType: 'Smartphone',
  },
  {
    ipOctet: 145,
    mac: 'de:ad:be:44:91:c3',
    hostname: 'anon-randomized.lan',
    deviceType: 'Unknown',
  },
];

export const PASSIVE_JOIN_POOL: IntruderTemplate[] = [
  {
    ipOctet: 92,
    mac: 'dc:a6:32:19:4e:a0',
    hostname: 'pi-home-bridge.lan',
    deviceType: 'IoT Device',
  },
  {
    ipOctet: 200,
    mac: '44:65:0d:38:fa:11',
    hostname: 'echo-dot-bedroom.lan',
    deviceType: 'Smart Speaker',
  },
  {
    ipOctet: 120,
    mac: 'd0:67:e5:a3:14:6b',
    hostname: 'dell-latitude-vis.lan',
    deviceType: 'Laptop',
  },
];

export const SPOOFED_MAC_POOL: string[] = [
  '00:c0:ca:aa:13:37',
  'de:41:9c:7b:02:f4',
  '00:e0:4c:99:22:01',
  'b8:27:eb:ff:08:5c',
];

export const STORAGE_KEYS = {
  whitelist: 'adds_whitelist_v2',
  config: 'adds_scan_config_v1',
  alertPrefs: 'adds_alert_prefs_v1',
  logs: 'adds_activity_logs_v2',
};

export function inferDeviceTypeFromHostname(hostname: string, vendor: string): DeviceType {
  const lower = `${hostname} ${vendor}`.toLowerCase();
  if (lower.includes('router') || lower.includes('gateway') || lower.includes('archer')) return 'Router';
  if (lower.includes('extender') || lower.includes('repeater') || lower.includes('mesh')) return 'Wi-Fi Extender';
  if (lower.includes('iphone') || lower.includes('galaxy') || lower.includes('pixel') || lower.includes('phone') || lower.includes('redmi')) return 'Smartphone';
  if (lower.includes('ipad') || lower.includes('tablet')) return 'Tablet';
  if (lower.includes('tv') || lower.includes('webos') || lower.includes('bravia')) return 'Smart TV';
  if (lower.includes('printer') || lower.includes('laserjet') || lower.includes('hp inc')) return 'Printer';
  if (lower.includes('ps5') || lower.includes('xbox') || lower.includes('playstation') || lower.includes('nintendo')) return 'Gaming Console';
  if (lower.includes('thermostat') || lower.includes('ecobee')) return 'Smart Thermostat';
  if (lower.includes('speaker') || lower.includes('echo') || lower.includes('audio')) return 'Smart Speaker';
  if (lower.includes('srv') || lower.includes('server') || lower.includes('dc01')) return 'Server';
  if (lower.includes('thinkpad') || lower.includes('macbook') || lower.includes('laptop') || lower.includes('latitude')) return 'Laptop';
  if (lower.includes('raspberry') || lower.includes('esp32') || lower.includes('iot')) return 'IoT Device';
  return 'Unknown';
}

export function getTodayIsoDate(): string {
  return formatDateOnly();
}
