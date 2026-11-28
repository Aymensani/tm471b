import {
  ActivityLogEntry,
  AlertEvent,
  DeviceType,
  LanDevice,
  ScanRunMetric,
  WhitelistEntry,
} from '../types/adds';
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
 * Initial whitelist.json registry (8 authorized devices out of the 11-device home/SOHO testbed).
 * The remaining 3 devices open as UNAUTHORIZED per user selection.
 */
export const INITIAL_WHITELIST: WhitelistEntry[] = [
  {
    mac: '50:c7:bf:1a:42:01',
    name: 'Main Wi-Fi Router',
    date_added: '2026-09-12',
  },
  {
    mac: 'a4:4c:c8:71:9b:14',
    name: 'Admin Workstation Laptop',
    date_added: '2026-09-12',
  },
  {
    mac: '3c:22:fb:84:1e:29',
    name: 'Owner iPhone 15 Pro',
    date_added: '2026-09-15',
  },
  {
    mac: 'a8:23:fe:62:09:44',
    name: 'Living Room Smart TV',
    date_added: '2026-09-18',
  },
  {
    mac: '3c:d9:2b:31:5a:88',
    name: 'Office LaserJet Printer',
    date_added: '2026-09-20',
  },
  {
    mac: 'c0:56:27:49:bc:12',
    name: 'Upstairs Wi-Fi Extender',
    date_added: '2026-10-02',
  },
  {
    mac: '18:b4:30:92:4d:76',
    name: 'Hallway Smart Thermostat',
    date_added: '2026-10-14',
  },
  {
    mac: 'f4:f5:d8:55:2c:90',
    name: 'Kitchen Smart Speaker',
    date_added: '2026-10-21',
  },
];

interface RawTestbedHost {
  id: string;
  ip: string;
  mac: string;
  hostname: string;
  deviceType: DeviceType;
}

/**
 * 11-device realistic home/SOHO IPv4 LAN testbed (192.168.1.0/24):
 * Router, Laptop, 2 Smartphones, Smart TV, Printer, Wi-Fi Extender,
 * Tablet, Gaming Console, Smart Thermostat, Smart Speaker.
 */
const RAW_TESTBED_HOSTS: RawTestbedHost[] = [
  {
    id: 'host-router',
    ip: '192.168.1.1',
    mac: '50:c7:bf:1a:42:01',
    hostname: 'archer-ax55.lan',
    deviceType: 'Router',
  },
  {
    id: 'host-extender',
    ip: '192.168.1.2',
    mac: 'c0:56:27:49:bc:12',
    hostname: 'linksys-re7000.lan',
    deviceType: 'Wi-Fi Extender',
  },
  {
    id: 'host-laptop',
    ip: '192.168.1.10',
    mac: 'a4:4c:c8:71:9b:14',
    hostname: 'thinkpad-x1.lan',
    deviceType: 'Laptop',
  },
  {
    id: 'host-phone-1',
    ip: '192.168.1.14',
    mac: '3c:22:fb:84:1e:29',
    hostname: 'iphone-15-pro.lan',
    deviceType: 'Smartphone',
  },
  {
    id: 'host-phone-2',
    ip: '192.168.1.19',
    mac: 'bc:14:85:9c:33:d2',
    hostname: 'galaxy-s24-guest.lan',
    deviceType: 'Smartphone',
  },
  {
    id: 'host-tv',
    ip: '192.168.1.22',
    mac: 'a8:23:fe:62:09:44',
    hostname: 'lg-webos-tv.lan',
    deviceType: 'Smart TV',
  },
  {
    id: 'host-printer',
    ip: '192.168.1.25',
    mac: '3c:d9:2b:31:5a:88',
    hostname: 'hp-laserjet-m404.lan',
    deviceType: 'Printer',
  },
  {
    id: 'host-tablet',
    ip: '192.168.1.31',
    mac: 'f0:18:98:4b:e7:61',
    hostname: 'ipad-air-unreg.lan',
    deviceType: 'Tablet',
  },
  {
    id: 'host-console',
    ip: '192.168.1.38',
    mac: 'f8:46:1c:d3:70:a5',
    hostname: 'ps5-lounge.lan',
    deviceType: 'Gaming Console',
  },
  {
    id: 'host-thermostat',
    ip: '192.168.1.44',
    mac: '18:b4:30:92:4d:76',
    hostname: 'nest-thermostat.lan',
    deviceType: 'Smart Thermostat',
  },
  {
    id: 'host-speaker',
    ip: '192.168.1.48',
    mac: 'f4:f5:d8:55:2c:90',
    hostname: 'nest-audio-kitchen.lan',
    deviceType: 'Smart Speaker',
  },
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
  const authorizedCounts = [8, 8, 7, 8, 8, 8];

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
      severity: 'WARNING',
      ip: d.ip,
      mac: d.mac,
      hostname: d.hostname,
      vendor: d.vendor,
      message: `Unrecognized MAC ${d.mac} (${d.vendor}) detected at ${d.ip} during baseline ARP sweep.`,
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
    ipOctet: 177,
    mac: '00:c0:ca:9f:41:b8',
    hostname: 'kali-wlan0.local',
    deviceType: 'Laptop',
  },
  {
    ipOctet: 184,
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
    ipOctet: 206,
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
    ipOctet: 229,
    mac: 'de:ad:be:44:91:c3',
    hostname: 'anon-randomized.lan',
    deviceType: 'Unknown',
  },
];

export const PASSIVE_JOIN_POOL: IntruderTemplate[] = [
  {
    ipOctet: 64,
    mac: 'dc:a6:32:19:4e:a0',
    hostname: 'pi-home-bridge.lan',
    deviceType: 'IoT Device',
  },
  {
    ipOctet: 72,
    mac: '44:65:0d:38:fa:11',
    hostname: 'echo-dot-bedroom.lan',
    deviceType: 'Smart Speaker',
  },
  {
    ipOctet: 89,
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
  whitelist: 'adds_whitelist_v1',
  config: 'adds_scan_config_v1',
  alertPrefs: 'adds_alert_prefs_v1',
  logs: 'adds_activity_logs_v1',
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
  if (lower.includes('thinkpad') || lower.includes('macbook') || lower.includes('laptop') || lower.includes('latitude')) return 'Laptop';
  if (lower.includes('raspberry') || lower.includes('esp32') || lower.includes('iot')) return 'IoT Device';
  return 'Unknown';
}

export function getTodayIsoDate(): string {
  return formatDateOnly();
}
