export type AuthStatus = 'AUTHORIZED' | 'UNAUTHORIZED';

export type ActiveView =
  | 'dashboard'
  | 'scanner'
  | 'whitelist'
  | 'logs'
  | 'alerts';

export type DeviceType =
  | 'Router'
  | 'Laptop'
  | 'Smartphone'
  | 'Smart TV'
  | 'Printer'
  | 'Wi-Fi Extender'
  | 'Tablet'
  | 'Gaming Console'
  | 'Smart Thermostat'
  | 'Smart Speaker'
  | 'Workstation'
  | 'Server'
  | 'IoT Device'
  | 'Unknown';

export interface WhitelistEntry {
  mac: string;
  name: string;
  date_added: string;
}

export interface LanDevice {
  id: string;
  ip: string;
  mac: string;
  originalMac: string;
  hostname: string;
  deviceType: DeviceType;
  vendor: string;
  lastSeen: string;
  isOnline: boolean;
  missedBySleep: boolean;
  isSpoofed: boolean;
  spoofedFromMac?: string;
  isSimulatedIntruder?: boolean;
  discoveredVia: 'ACTIVE_ARP' | 'PASSIVE_ARP' | 'CSV_IMPORT';
}

export interface ClassifiedDevice extends LanDevice {
  status: AuthStatus;
  whitelistName: string | null;
  zoneId: ZoneId;
}

/** Data-classification levels used for sensitivity-based segmentation. */
export type SensitivityLevel = 'PUBLIC' | 'INTERNAL' | 'CONFIDENTIAL' | 'RESTRICTED';

/** Department / VLAN security zones. */
export type ZoneId = 'core' | 'it' | 'hr' | 'finance' | 'exec' | 'guest';

/** Classes of sensitive data, each owned by one zone. */
export type DataDomainId = 'network' | 'it' | 'hr' | 'finance' | 'exec';

export type AccessLevel = 'FULL' | 'READ' | 'NONE';

export interface SecurityZone {
  id: ZoneId;
  name: string;
  shortName: string;
  vlanId: number;
  /** Inclusive range of the last IPv4 octet belonging to this zone. */
  hostRange: [number, number];
  sensitivity: SensitivityLevel;
  /** The data domain this zone owns (null = holds no internal data). */
  dataDomain: DataDomainId | null;
  description: string;
}

export interface ScanRunMetric {
  id: string;
  timestamp: string;
  label: string;
  durationSec: number;
  authorizedCount: number;
  unauthorizedCount: number;
  totalActive: number;
  source: 'ACTIVE_ARP' | 'PASSIVE_ARP' | 'CSV_IMPORT';
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  ip_address: string;
  mac_address: string;
  hostname: string;
  status: AuthStatus;
}

export type AlertEventType =
  | 'UNAUTHORIZED_DEVICE'
  | 'MAC_SPOOFING'
  | 'PASSIVE_DETECTION'
  | 'TEST_ALERT';

export interface AlertEvent {
  id: string;
  timestamp: string;
  type: AlertEventType;
  severity: 'CRITICAL' | 'WARNING' | 'INFO';
  ip: string;
  mac: string;
  previousMac?: string;
  hostname: string;
  vendor: string;
  message: string;
  resolved: boolean;
}

export interface ScanConfig {
  subnetCidr: string;
  autoScanEnabled: boolean;
  autoScanIntervalSec: number;
  arpTimeoutSec: number;
  simulateDeepSleepDrop: boolean;
  passiveArpMode: boolean;
}

export interface AlertPreferences {
  visualModalEnabled: boolean;
  audioAlertEnabled: boolean;
  audioMuted: boolean;
}

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: 'info' | 'success' | 'warning' | 'danger';
}
