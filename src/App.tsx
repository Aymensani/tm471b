import {
  Activity,
  AlertTriangle,
  Bell,
  Clock,
  FileSpreadsheet,
  LayoutDashboard,
  Menu,
  Play,
  Radar,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityLogsView } from './components/ActivityLogsView';
import { AlertsComplianceView } from './components/AlertsComplianceView';
import { DashboardView } from './components/DashboardView';
import {
  ConfirmModal,
  DeviceNameModal,
  ManualWhitelistModal,
  ToastContainer,
  UnauthorizedAlertModal,
} from './components/Modals';
import { NetworkScannerView } from './components/NetworkScannerView';
import { WhitelistManagerView } from './components/WhitelistManagerView';
import {
  createInitialActivityLogs,
  createInitialAlertHistory,
  createInitialLanDevices,
  createInitialScanHistory,
  getTodayIsoDate,
  inferDeviceTypeFromHostname,
  INITIAL_WHITELIST,
  PASSIVE_JOIN_POOL,
  SIMULATED_INTRUDER_POOL,
  SPOOFED_MAC_POOL,
  STORAGE_KEYS,
} from './data/initialTestbed';
import { getZoneForIp, isSensitiveZone } from './data/securityZones';
import {
  ActiveView,
  ActivityLogEntry,
  AlertEvent,
  AlertPreferences,
  ClassifiedDevice,
  LanDevice,
  ScanConfig,
  ScanRunMetric,
  ToastItem,
  WhitelistEntry,
} from './types/adds';
import { playDualToneAlert } from './utils/audioAlert';
import {
  exportActivityCsv,
  exportWhitelistJson,
  parseActivityCsv,
  parseWhitelistJson,
} from './utils/fileIo';
import {
  formatShortTime,
  formatTimestamp,
  normalizeMac,
  resolveOuiVendor,
} from './utils/ouiLookup';

const DEFAULT_SCAN_CONFIG: ScanConfig = {
  subnetCidr: '192.168.1.0/24',
  autoScanEnabled: false,
  autoScanIntervalSec: 30,
  arpTimeoutSec: 2,
  simulateDeepSleepDrop: true,
  passiveArpMode: false,
};

const DEFAULT_ALERT_PREFS: AlertPreferences = {
  visualModalEnabled: true,
  audioAlertEnabled: true,
  audioMuted: false,
};

function loadWhitelistFromStorage(): WhitelistEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.whitelist);
    if (!raw) return INITIAL_WHITELIST;
    const parsed = parseWhitelistJson(raw);
    if (parsed.error || parsed.entries.length === 0) {
      return INITIAL_WHITELIST;
    }
    return parsed.entries;
  } catch {
    return INITIAL_WHITELIST;
  }
}

function loadConfigFromStorage(): ScanConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.config);
    if (!raw) return DEFAULT_SCAN_CONFIG;
    const parsed = JSON.parse(raw) as Partial<ScanConfig>;
    return {
      ...DEFAULT_SCAN_CONFIG,
      ...parsed,
      autoScanIntervalSec: Math.min(
        3600,
        Math.max(10, Number(parsed.autoScanIntervalSec) || 30)
      ),
      arpTimeoutSec: Math.min(
        10,
        Math.max(0.5, Number(parsed.arpTimeoutSec) || 2)
      ),
    };
  } catch {
    return DEFAULT_SCAN_CONFIG;
  }
}

function loadAlertPrefsFromStorage(): AlertPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.alertPrefs);
    if (!raw) return DEFAULT_ALERT_PREFS;
    return {
      ...DEFAULT_ALERT_PREFS,
      ...(JSON.parse(raw) as Partial<AlertPreferences>),
    };
  } catch {
    return DEFAULT_ALERT_PREFS;
  }
}

function loadLogsFromStorage(
  initialDevices: LanDevice[],
  whitelistMap: Map<string, WhitelistEntry>
): ActivityLogEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.logs);
    if (!raw) {
      return createInitialActivityLogs(initialDevices, whitelistMap);
    }
    const parsed = JSON.parse(raw) as ActivityLogEntry[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
    return createInitialActivityLogs(initialDevices, whitelistMap);
  } catch {
    return createInitialActivityLogs(initialDevices, whitelistMap);
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Persistent Whitelist Registry
  const [whitelist, setWhitelist] = useState<WhitelistEntry[]>(() =>
    loadWhitelistFromStorage()
  );

  // O(1) Lookup Map keyed by normalized lowercase MAC
  const whitelistMap = useMemo(() => {
    const map = new Map<string, WhitelistEntry>();
    for (const entry of whitelist) {
      map.set(normalizeMac(entry.mac), entry);
    }
    return map;
  }, [whitelist]);

  const [scanConfig, setScanConfig] = useState<ScanConfig>(() =>
    loadConfigFromStorage()
  );
  const [alertPrefs, setAlertPrefs] = useState<AlertPreferences>(() =>
    loadAlertPrefsFromStorage()
  );

  // Live LAN State
  const [devices, setDevices] = useState<LanDevice[]>(() =>
    createInitialLanDevices()
  );
  const [scanHistory, setScanHistory] = useState<ScanRunMetric[]>(() =>
    createInitialScanHistory()
  );
  const [activityLogs, setActivityLogs] = useState<ActivityLogEntry[]>(() =>
    loadLogsFromStorage(createInitialLanDevices(), new Map(loadWhitelistFromStorage().map((w) => [normalizeMac(w.mac), w])))
  );
  const [alerts, setAlerts] = useState<AlertEvent[]>(() =>
    createInitialAlertHistory(
      createInitialLanDevices(),
      new Map(loadWhitelistFromStorage().map((w) => [normalizeMac(w.mac), w]))
    )
  );

  // Scan execution & timer state
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [countdownSec, setCountdownSec] = useState<number>(
    scanConfig.autoScanIntervalSec
  );

  // Simulation rotation counters
  const intruderCursorRef = useRef(0);
  const spoofCursorRef = useRef(0);
  const passiveCursorRef = useRef(0);
  const scanIntervalRef = useRef<number | null>(null);

  // Modals & Toasts
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [alertModalState, setAlertModalState] = useState<{
    open: boolean;
    isTest: boolean;
  }>({ open: false, isTest: false });
  const [nameModalState, setNameModalState] = useState<{
    open: boolean;
    mode: 'authorize' | 'edit';
    mac: string;
    initialName: string;
    ip?: string;
    vendor?: string;
  }>({
    open: false,
    mode: 'authorize',
    mac: '',
    initialName: '',
  });
  const [manualWhitelistOpen, setManualWhitelistOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => void;
  }>({
    open: false,
    title: '',
    description: '',
    confirmLabel: 'Confirm',
    onConfirm: () => {},
  });

  // Sync persistent stores to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.whitelist, JSON.stringify(whitelist));
    } catch {
      // Ignore storage quota errors
    }
  }, [whitelist]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.config, JSON.stringify(scanConfig));
    } catch {
      // Ignore storage quota errors
    }
  }, [scanConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.alertPrefs, JSON.stringify(alertPrefs));
    } catch {
      // Ignore storage quota errors
    }
  }, [alertPrefs]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.logs,
        JSON.stringify(activityLogs.slice(0, 500))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [activityLogs]);

  // Derived Classified Devices (instant O(1) reclassification on any whitelist mutation)
  const classifiedDevices = useMemo<ClassifiedDevice[]>(() => {
    return devices.map((dev) => {
      const normalized = normalizeMac(dev.mac);
      const entry = whitelistMap.get(normalized);
      return {
        ...dev,
        mac: normalized,
        status: entry ? 'AUTHORIZED' : 'UNAUTHORIZED',
        whitelistName: entry ? entry.name : null,
        zoneId: getZoneForIp(dev.ip).id,
      };
    });
  }, [devices, whitelistMap]);

  const activeUnauthorized = useMemo(
    () =>
      classifiedDevices.filter(
        (d) => d.isOnline && d.status === 'UNAUTHORIZED'
      ),
    [classifiedDevices]
  );

  const activeSpoofed = useMemo(
    () => classifiedDevices.filter((d) => d.isOnline && d.isSpoofed),
    [classifiedDevices]
  );

  const openAlertsCount = useMemo(
    () => alerts.filter((a) => !a.resolved).length,
    [alerts]
  );

  // Toast helper
  const pushToast = useCallback(
    (
      title: string,
      description?: string,
      variant: ToastItem['variant'] = 'info'
    ) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Dual-Channel Alert dispatcher (FR4 + FR5)
  const fireDualChannelAlert = useCallback(
    (options: { isSpoofing?: boolean; isTest?: boolean; forceModal?: boolean }) => {
      const { isSpoofing = false, isTest = false, forceModal = false } = options;

      if (alertPrefs.audioAlertEnabled && !alertPrefs.audioMuted) {
        playDualToneAlert(isSpoofing);
      }

      if (alertPrefs.visualModalEnabled || forceModal) {
        setAlertModalState({ open: true, isTest });
      }
    },
    [alertPrefs.audioAlertEnabled, alertPrefs.audioMuted, alertPrefs.visualModalEnabled]
  );

  // Core Active ARP Scan runner
  const runActiveScan = useCallback(
    (overrideDevices?: LanDevice[], reasonLabel?: string) => {
      if (isScanning) return;

      setIsScanning(true);
      setScanProgress(8);

      const snapshotDevices = overrideDevices ?? devices;
      let progress = 8;

      if (scanIntervalRef.current) {
        window.clearInterval(scanIntervalRef.current);
      }

      scanIntervalRef.current = window.setInterval(() => {
        progress = Math.min(100, progress + 18);
        setScanProgress(progress);

        if (progress >= 100) {
          if (scanIntervalRef.current) {
            window.clearInterval(scanIntervalRef.current);
            scanIntervalRef.current = null;
          }

          const nowTs = formatTimestamp();
          // Realistic scan benchmark duration hovering around 14.3s (< 30s target)
          const simulatedDuration = Number(
            (13.1 + Math.random() * 2.5).toFixed(1)
          );

          const updatedDevices: LanDevice[] = snapshotDevices.map((dev) => {
            // Model 2/10 (20%) deep-sleep smartphone drop when checkbox enabled
            if (
              scanConfig.simulateDeepSleepDrop &&
              dev.deviceType === 'Smartphone' &&
              !dev.isSimulatedIntruder &&
              !dev.isSpoofed
            ) {
              const dropped = Math.random() < 0.2;
              if (dropped) {
                return {
                  ...dev,
                  isOnline: false,
                  missedBySleep: true,
                };
              }
            }
            return {
              ...dev,
              isOnline: true,
              missedBySleep: false,
              lastSeen: nowTs,
            };
          });

          setDevices(updatedDevices);

          const onlineDevices = updatedDevices.filter((d) => d.isOnline);
          const unauthOnline = onlineDevices.filter(
            (d) => !whitelistMap.has(normalizeMac(d.mac))
          );
          const authCount = onlineDevices.length - unauthOnline.length;
          const unauthCount = unauthOnline.length;

          // Append to recent scan metrics
          setScanHistory((prev) => [
            ...prev.slice(-11),
            {
              id: `scan-${Date.now()}`,
              timestamp: nowTs,
              label: formatShortTime(nowTs).slice(0, 5),
              durationSec: simulatedDuration,
              authorizedCount: authCount,
              unauthorizedCount: unauthCount,
              totalActive: onlineDevices.length,
              source: 'ACTIVE_ARP',
            },
          ]);

          // Append daily CSV activity logs (FR6)
          const newLogRows: ActivityLogEntry[] = onlineDevices.map((dev, i) => ({
            id: `log-${Date.now()}-${i}`,
            timestamp: nowTs,
            ip_address: dev.ip,
            mac_address: normalizeMac(dev.mac),
            hostname: dev.hostname,
            status: whitelistMap.has(normalizeMac(dev.mac))
              ? 'AUTHORIZED'
              : 'UNAUTHORIZED',
          }));
          setActivityLogs((prev) => [...newLogRows, ...prev].slice(0, 500));

          // Log alerts for any newly detected unauthorized hosts
          if (unauthOnline.length > 0) {
            const newAlertEntries: AlertEvent[] = unauthOnline.map((dev, idx) => {
              const zone = getZoneForIp(dev.ip);
              const sensitive = isSensitiveZone(zone);
              return {
                id: `alert-${Date.now()}-${idx}`,
                timestamp: nowTs,
                type: dev.isSpoofed ? 'MAC_SPOOFING' : 'UNAUTHORIZED_DEVICE',
                // Unknown hosts inside a Confidential/Restricted segment can reach sensitive data.
                severity: dev.isSpoofed || sensitive ? 'CRITICAL' : 'WARNING',
                ip: dev.ip,
                mac: normalizeMac(dev.mac),
                previousMac: dev.spoofedFromMac,
                hostname: dev.hostname,
                vendor: dev.vendor,
                message: dev.isSpoofed
                  ? `ARP/IP binding mismatch on ${dev.ip} (${zone.name} VLAN ${zone.vlanId}): expected ${dev.spoofedFromMac}, observed ${dev.mac}.`
                  : `Unrecognized MAC ${dev.mac} (${dev.vendor}) discovered at ${dev.ip} in ${zone.name} VLAN ${zone.vlanId} [${zone.sensitivity}]${
                      reasonLabel ? ` during ${reasonLabel}` : ''
                    }.`,
                resolved: false,
              };
            });

            setAlerts((prev) => [...newAlertEntries, ...prev].slice(0, 120));
            fireDualChannelAlert({
              isSpoofing: unauthOnline.some((d) => d.isSpoofed),
            });
          } else {
            pushToast(
              'ARP Scan Complete',
              `All ${onlineDevices.length} active devices verified authorized (${simulatedDuration.toFixed(
                1
              )}s).`,
              'success'
            );
          }

          setIsScanning(false);
          setScanProgress(0);
          setCountdownSec(scanConfig.autoScanIntervalSec);
        }
      }, 150);
    },
    [
      isScanning,
      devices,
      scanConfig.simulateDeepSleepDrop,
      scanConfig.autoScanIntervalSec,
      whitelistMap,
      fireDualChannelAlert,
      pushToast,
    ]
  );

  // Clean up active scan interval on unmount
  useEffect(() => {
    return () => {
      if (scanIntervalRef.current) {
        window.clearInterval(scanIntervalRef.current);
      }
    };
  }, []);

  // Auto-Scan countdown timer (FR8)
  useEffect(() => {
    if (!scanConfig.autoScanEnabled) {
      setCountdownSec(scanConfig.autoScanIntervalSec);
      return;
    }

    const timer = window.setInterval(() => {
      setCountdownSec((prev) => {
        if (isScanning) return prev;
        if (prev <= 1) {
          runActiveScan(undefined, 'scheduled auto-scan');
          return scanConfig.autoScanIntervalSec;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [
    scanConfig.autoScanEnabled,
    scanConfig.autoScanIntervalSec,
    isScanning,
    runActiveScan,
  ]);

  // Passive ARP Listener handler (wakes deep-sleep devices or catches newly joining host)
  const triggerPassiveArpCapture = useCallback(() => {
    const nowTs = formatTimestamp();
    const sleepingHost = devices.find((d) => d.missedBySleep);

    if (sleepingHost) {
      const wokenDevices = devices.map((d) =>
        d.id === sleepingHost.id
          ? {
              ...d,
              isOnline: true,
              missedBySleep: false,
              lastSeen: nowTs,
              discoveredVia: 'PASSIVE_ARP' as const,
            }
          : d
      );
      setDevices(wokenDevices);
      const isAuth = whitelistMap.has(normalizeMac(sleepingHost.mac));

      setActivityLogs((prev) =>
        [
          {
            id: `log-passive-${Date.now()}`,
            timestamp: nowTs,
            ip_address: sleepingHost.ip,
            mac_address: normalizeMac(sleepingHost.mac),
            hostname: sleepingHost.hostname,
            status: (isAuth ? 'AUTHORIZED' : 'UNAUTHORIZED') as
              | 'AUTHORIZED'
              | 'UNAUTHORIZED',
          },
          ...prev,
        ].slice(0, 500)
      );

      setAlerts((prev) =>
        [
          {
            id: `alert-passive-${Date.now()}`,
            timestamp: nowTs,
            type: 'PASSIVE_DETECTION' as const,
            severity: 'INFO' as const,
            ip: sleepingHost.ip,
            mac: normalizeMac(sleepingHost.mac),
            hostname: sleepingHost.hostname,
            vendor: sleepingHost.vendor,
            message: `Passive ARP listener captured wake-up frame from sleeping host ${sleepingHost.hostname} (${sleepingHost.ip}).`,
            resolved: isAuth,
          },
          ...prev,
        ].slice(0, 120)
      );

      pushToast(
        'Passive ARP Frame Captured',
        `Waking host ${sleepingHost.hostname} (${sleepingHost.ip}) re-detected immediately.`,
        'info'
      );
      return;
    }

    // Otherwise detect a newly joining host from the passive pool
    const template =
      PASSIVE_JOIN_POOL[passiveCursorRef.current % PASSIVE_JOIN_POOL.length];
    passiveCursorRef.current += 1;

    const subnetPrefix =
      scanConfig.subnetCidr.split('/')[0].split('.').slice(0, 3).join('.') ||
      '192.168.1';
    const ip = `${subnetPrefix}.${template.ipOctet}`;
    const alreadyPresent = devices.some(
      (d) => normalizeMac(d.mac) === normalizeMac(template.mac)
    );

    if (alreadyPresent) {
      pushToast(
        'Passive ARP Heartbeat',
        `Verified gratuitous ARP broadcast on ${scanConfig.subnetCidr}; no new unrecognized hosts.`,
        'info'
      );
      return;
    }

    const vendor = resolveOuiVendor(template.mac);
    const newHost: LanDevice = {
      id: `passive-${Date.now()}`,
      ip,
      mac: normalizeMac(template.mac),
      originalMac: normalizeMac(template.mac),
      hostname: template.hostname,
      deviceType: template.deviceType,
      vendor,
      lastSeen: nowTs,
      isOnline: true,
      missedBySleep: false,
      isSpoofed: false,
      discoveredVia: 'PASSIVE_ARP',
    };

    const nextDevices = [...devices, newHost];
    setDevices(nextDevices);

    const isAuth = whitelistMap.has(newHost.mac);
    const newLog: ActivityLogEntry = {
      id: `log-passive-${Date.now()}`,
      timestamp: nowTs,
      ip_address: newHost.ip,
      mac_address: newHost.mac,
      hostname: newHost.hostname,
      status: isAuth ? 'AUTHORIZED' : 'UNAUTHORIZED',
    };
    setActivityLogs((prev) => [newLog, ...prev].slice(0, 500));

    const newAlert: AlertEvent = {
      id: `alert-passive-${Date.now()}`,
      timestamp: nowTs,
      type: isAuth ? 'PASSIVE_DETECTION' : 'UNAUTHORIZED_DEVICE',
      severity: isAuth
        ? 'INFO'
        : isSensitiveZone(getZoneForIp(newHost.ip))
        ? 'CRITICAL'
        : 'WARNING',
      ip: newHost.ip,
      mac: newHost.mac,
      hostname: newHost.hostname,
      vendor: newHost.vendor,
      message: `Passive ARP sniffer caught new host ${newHost.hostname} (${newHost.mac}) joining at ${newHost.ip} in ${getZoneForIp(newHost.ip).name} VLAN ${getZoneForIp(newHost.ip).vlanId}.`,
      resolved: isAuth,
    };
    setAlerts((prev) => [newAlert, ...prev].slice(0, 120));

    if (!isAuth) {
      fireDualChannelAlert({ isSpoofing: false });
    }
    pushToast(
      'Passive ARP Join Detected',
      `${newHost.hostname} (${newHost.ip}) joined subnet via scapy.sniff(filter="arp").`,
      isAuth ? 'info' : 'warning'
    );
  }, [devices, scanConfig.subnetCidr, whitelistMap, fireDualChannelAlert, pushToast]);

  // Automatic background Passive ARP sniffing interval when toggle is active
  useEffect(() => {
    if (!scanConfig.passiveArpMode) return;
    const interval = window.setInterval(() => {
      if (!isScanning) {
        triggerPassiveArpCapture();
      }
    }, 18000);
    return () => window.clearInterval(interval);
  }, [scanConfig.passiveArpMode, isScanning, triggerPassiveArpCapture]);

  // Simulate Intruder button handler
  const handleSimulateIntruder = useCallback(() => {
    if (isScanning) return;

    const template =
      SIMULATED_INTRUDER_POOL[
        intruderCursorRef.current % SIMULATED_INTRUDER_POOL.length
      ];
    intruderCursorRef.current += 1;

    const subnetPrefix =
      scanConfig.subnetCidr.split('/')[0].split('.').slice(0, 3).join('.') ||
      '192.168.1';
    const usedIps = new Set(devices.map((d) => d.ip));
    let octet = template.ipOctet;
    while (usedIps.has(`${subnetPrefix}.${octet}`) && octet < 250) {
      octet += 1;
    }

    const nowTs = formatTimestamp();
    const intruderMac = normalizeMac(template.mac);
    const vendor = resolveOuiVendor(intruderMac);

    const existingIndex = devices.findIndex(
      (d) => normalizeMac(d.mac) === intruderMac
    );
    const intruderDevice: LanDevice = {
      id: `intruder-${Date.now()}`,
      ip: `${subnetPrefix}.${octet}`,
      mac: intruderMac,
      originalMac: intruderMac,
      hostname: template.hostname,
      deviceType: template.deviceType,
      vendor,
      lastSeen: nowTs,
      isOnline: true,
      missedBySleep: false,
      isSpoofed: false,
      isSimulatedIntruder: true,
      discoveredVia: 'ACTIVE_ARP',
    };

    const nextDevices =
      existingIndex >= 0
        ? devices.map((d, idx) => (idx === existingIndex ? intruderDevice : d))
        : [...devices, intruderDevice];

    setDevices(nextDevices);
    pushToast(
      'Intruder Injected on LAN',
      `Scanning subnet for unrecognized host ${intruderDevice.ip} (${intruderDevice.mac})...`,
      'danger'
    );
    runActiveScan(nextDevices, 'intruder detection sweep');
  }, [isScanning, scanConfig.subnetCidr, devices, pushToast, runActiveScan]);

  // Simulate MAC Spoofing button handler (targets 192.168.1.1 first, then rotates active IPs)
  const handleSimulateMacSpoofing = useCallback(() => {
    const candidates = devices.filter((d) => d.isOnline && !d.isSpoofed);
    if (candidates.length === 0) {
      pushToast(
        'Spoofing Already Active',
        'Restore an existing spoofed host before running another spoofing simulation.',
        'warning'
      );
      return;
    }

    // Prioritize gateway 192.168.1.1 first to match specification
    const gatewayTarget = candidates.find(
      (d) => d.ip.endsWith('.1') || d.deviceType === 'Router'
    );
    const target =
      gatewayTarget ?? candidates[spoofCursorRef.current % candidates.length];
    const spoofedMac =
      SPOOFED_MAC_POOL[spoofCursorRef.current % SPOOFED_MAC_POOL.length];
    spoofCursorRef.current += 1;

    const nowTs = formatTimestamp();
    const newVendor = resolveOuiVendor(spoofedMac);

    const updatedDevices = devices.map((d) =>
      d.id === target.id
        ? {
            ...d,
            mac: normalizeMac(spoofedMac),
            vendor: newVendor,
            isSpoofed: true,
            spoofedFromMac: normalizeMac(d.originalMac),
            lastSeen: nowTs,
          }
        : d
    );

    setDevices(updatedDevices);

    setActivityLogs((prev) =>
      [
        {
          id: `log-spoof-${Date.now()}`,
          timestamp: nowTs,
          ip_address: target.ip,
          mac_address: normalizeMac(spoofedMac),
          hostname: target.hostname,
          status: 'UNAUTHORIZED' as const,
        },
        ...prev,
      ].slice(0, 500)
    );

    setAlerts((prev) =>
      [
        {
          id: `alert-spoof-${Date.now()}`,
          timestamp: nowTs,
          type: 'MAC_SPOOFING' as const,
          severity: 'CRITICAL' as const,
          ip: target.ip,
          mac: normalizeMac(spoofedMac),
          previousMac: normalizeMac(target.originalMac),
          hostname: target.hostname,
          vendor: newVendor,
          message: `ARP/IP binding anomaly on ${target.ip} (${target.hostname}): MAC address abruptly changed from ${target.originalMac} to ${spoofedMac}.`,
          resolved: false,
        },
        ...prev,
      ].slice(0, 120)
    );

    pushToast(
      'ARP / IP Binding Anomaly Detected',
      `${target.ip} MAC changed from ${target.originalMac} to ${spoofedMac}.`,
      'danger'
    );
    fireDualChannelAlert({ isSpoofing: true });
  }, [devices, pushToast, fireDualChannelAlert]);

  const handleRestoreSpoofedDevice = useCallback(
    (deviceId: string) => {
      const target = devices.find((d) => d.id === deviceId);
      if (!target) return;

      const restoredMac = normalizeMac(target.originalMac);
      setDevices((prev) =>
        prev.map((d) =>
          d.id === deviceId
            ? {
                ...d,
                mac: restoredMac,
                vendor: resolveOuiVendor(restoredMac),
                isSpoofed: false,
                spoofedFromMac: undefined,
                lastSeen: formatTimestamp(),
              }
            : d
        )
      );

      setAlerts((prev) =>
        prev.map((a) =>
          a.ip === target.ip && a.type === 'MAC_SPOOFING'
            ? { ...a, resolved: true }
            : a
        )
      );

      pushToast(
        'Baseline MAC Restored',
        `IP ${target.ip} verified back to original hardware binding (${restoredMac}).`,
        'success'
      );
    },
    [devices, pushToast]
  );

  const handleRestoreSpoofedByIp = useCallback(
    (ip: string) => {
      const target = devices.find((d) => d.ip === ip && d.isSpoofed);
      if (target) {
        handleRestoreSpoofedDevice(target.id);
      }
    },
    [devices, handleRestoreSpoofedDevice]
  );

  // Whitelist Mutations (FR2 & FR3)
  const addOrUpdateWhitelist = useCallback(
    (entry: WhitelistEntry, toastTitle: string) => {
      const normalized = normalizeMac(entry.mac);
      setWhitelist((prev) => {
        const exists = prev.some((w) => normalizeMac(w.mac) === normalized);
        if (exists) {
          return prev.map((w) =>
            normalizeMac(w.mac) === normalized
              ? { ...w, name: entry.name.trim() }
              : w
          );
        }
        return [
          ...prev,
          {
            mac: normalized,
            name: entry.name.trim(),
            date_added: entry.date_added || getTodayIsoDate(),
          },
        ];
      });

      // Automatically resolve open unauthorized alerts for this MAC
      setAlerts((prev) =>
        prev.map((a) =>
          normalizeMac(a.mac) === normalized &&
          a.type === 'UNAUTHORIZED_DEVICE'
            ? { ...a, resolved: true }
            : a
        )
      );

      pushToast(toastTitle, `${entry.name.trim()} (${normalized})`, 'success');
    },
    [pushToast]
  );

  const handleOpenAuthorizeModal = useCallback((device: ClassifiedDevice) => {
    const defaultName =
      device.whitelistName ||
      device.hostname
        .replace(/\.lan$|\.local$/i, '')
        .replace(/[-_]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());

    setNameModalState({
      open: true,
      mode: 'authorize',
      mac: device.mac,
      initialName: defaultName,
      ip: device.ip,
      vendor: device.vendor,
    });
  }, []);

  const handleQuickAuthorizeFromAlert = useCallback(
    (device: ClassifiedDevice) => {
      const suggested = device.hostname
        .replace(/\.lan$|\.local$/i, '')
        .replace(/[-_]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
      addOrUpdateWhitelist(
        {
          mac: device.mac,
          name: suggested,
          date_added: getTodayIsoDate(),
        },
        'Device Added to Whitelist'
      );
    },
    [addOrUpdateWhitelist]
  );

  const handleRequestRemoveFromWhitelist = useCallback(
    (mac: string, displayName: string) => {
      const normalized = normalizeMac(mac);
      setConfirmState({
        open: true,
        title: 'Remove Device from Whitelist?',
        description: `Removing "${displayName}" (${normalized}) from whitelist.json will immediately reclassify this host as UNAUTHORIZED across all active tables and charts.`,
        confirmLabel: 'Remove from Whitelist',
        onConfirm: () => {
          setWhitelist((prev) =>
            prev.filter((w) => normalizeMac(w.mac) !== normalized)
          );
          setConfirmState((prev) => ({ ...prev, open: false }));
          pushToast(
            'Removed from Whitelist',
            `${displayName} (${normalized}) is now flagged UNAUTHORIZED.`,
            'warning'
          );
        },
      });
    },
    [pushToast]
  );

  // Import whitelist.json
  const handleImportWhitelistFile = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const parsed = parseWhitelistJson(text);
        if (parsed.error) {
          pushToast('Whitelist Import Failed', parsed.error, 'danger');
          return;
        }
        setWhitelist(parsed.entries);
        pushToast(
          'whitelist.json Imported',
          `Loaded ${parsed.entries.length} authorized MAC entries${
            parsed.skippedCount > 0
              ? ` (${parsed.skippedCount} invalid skipped)`
              : ''
          }. All hosts reclassified.`,
          'success'
        );
      };
      reader.onerror = () => {
        pushToast('File Read Error', 'Unable to read selected JSON file.', 'danger');
      };
      reader.readAsText(file);
    },
    [pushToast]
  );

  // Import real Python/Scapy CSV log
  const handleImportPythonCsvFile = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const parsed = parseActivityCsv(text);
        if (parsed.error) {
          pushToast('CSV Import Failed', parsed.error, 'danger');
          return;
        }

        // Deduplicate latest device rows by MAC to populate scanner/dashboard
        const latestByMac = new Map<string, ActivityLogEntry>();
        for (const row of parsed.rows) {
          latestByMac.set(normalizeMac(row.mac_address), row);
        }

        const importedDevices: LanDevice[] = Array.from(
          latestByMac.values()
        ).map((row, index) => {
          const mac = normalizeMac(row.mac_address);
          const vendor = resolveOuiVendor(mac);
          return {
            id: `csv-host-${Date.now()}-${index}`,
            ip: row.ip_address,
            mac,
            originalMac: mac,
            hostname: row.hostname,
            deviceType: inferDeviceTypeFromHostname(row.hostname, vendor),
            vendor,
            lastSeen: row.timestamp,
            isOnline: true,
            missedBySleep: false,
            isSpoofed: false,
            discoveredVia: 'CSV_IMPORT',
          };
        });

        setDevices(importedDevices);
        setActivityLogs((prev) => [...parsed.rows, ...prev].slice(0, 500));

        const authCount = importedDevices.filter((d) =>
          whitelistMap.has(d.mac)
        ).length;
        const unauthCount = importedDevices.length - authCount;
        const nowTs = formatTimestamp();

        setScanHistory((prev) => [
          ...prev.slice(-11),
          {
            id: `scan-csv-${Date.now()}`,
            timestamp: nowTs,
            label: 'CSV',
            durationSec: 0.4,
            authorizedCount: authCount,
            unauthorizedCount: unauthCount,
            totalActive: importedDevices.length,
            source: 'CSV_IMPORT',
          },
        ]);

        pushToast(
          'Python CSV Log Imported',
          `Loaded ${parsed.rows.length} log entries (${importedDevices.length} unique hosts) from ${file.name}.`,
          'success'
        );
      };
      reader.onerror = () => {
        pushToast('File Read Error', 'Unable to read selected CSV file.', 'danger');
      };
      reader.readAsText(file);
    },
    [whitelistMap, pushToast]
  );

  // Test Dual-Channel Alert handler
  const handleTestDualChannelAlert = useCallback(() => {
    const nowTs = formatTimestamp();
    setAlerts((prev) =>
      [
        {
          id: `alert-test-${Date.now()}`,
          timestamp: nowTs,
          type: 'TEST_ALERT' as const,
          severity: 'INFO' as const,
          ip: '192.168.1.0/24',
          mac: 'ff:ff:ff:ff:ff:ff',
          hostname: 'adds-self-test',
          vendor: 'ADDS Alert Engine',
          message:
            'Manual dual-channel alert verification triggered (FR4 Visual Modal + FR5 1000 Hz / 1200 Hz Web Audio).',
          resolved: true,
        },
        ...prev,
      ].slice(0, 120)
    );

    if (alertPrefs.audioAlertEnabled && !alertPrefs.audioMuted) {
      playDualToneAlert(false);
    } else if (alertPrefs.audioMuted) {
      pushToast(
        'Audio Currently Muted',
        'Unmute audio in the top action bar to hear the 1000 Hz → 1200 Hz dual-tone beep.',
        'warning'
      );
    }

    if (alertPrefs.visualModalEnabled) {
      setAlertModalState({ open: true, isTest: true });
    } else {
      pushToast(
        'Visual Modal Disabled',
        'Enable the FR4 Visual Pop-up Alert toggle to display modal alerts.',
        'info'
      );
    }
  }, [alertPrefs, pushToast]);

  const navItems: {
    id: ActiveView;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }[] = [
    { id: 'dashboard', label: 'Dashboard Overview', icon: LayoutDashboard },
    { id: 'scanner', label: 'Network Scanner', icon: Radar },
    {
      id: 'whitelist',
      label: 'Whitelist Manager',
      icon: ShieldCheck,
      count: whitelist.length,
    },
    {
      id: 'logs',
      label: 'Activity Logs',
      icon: FileSpreadsheet,
      count: activityLogs.length,
    },
    {
      id: 'alerts',
      label: 'Alerts & Compliance',
      icon: Bell,
      count: openAlertsCount > 0 ? openAlertsCount : undefined,
    },
  ];

  const viewTitleMap: Record<ActiveView, string> = {
    dashboard: 'Dashboard Overview',
    scanner: 'Network Scanner',
    whitelist: 'Whitelist Manager',
    logs: 'Activity Logs',
    alerts: 'Alerts, Spoofing & Compliance',
  };

  return (
    <div className="min-h-screen flex bg-[#f8fafc] text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Deep Navy Sidebar (#0f172a) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#0f172a] text-slate-100 flex flex-col border-r border-slate-800 transform transition-transform duration-200 ease-out lg:translate-x-0 lg:static lg:shrink-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 h-16 border-b border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-[#4f46e5] flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4 text-white" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight text-white whitespace-nowrap">
                ADDS Console
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                LAN Device Security
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav
          aria-label="Primary navigation"
          className="flex-1 px-3 py-4 space-y-1 overflow-y-auto"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveView(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#4f46e5] text-white'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.count === 'number' && (
                  <span
                    className={`font-mono tabular-nums text-[11px] ${
                      item.id === 'alerts' && !isActive
                        ? 'text-red-400 font-semibold'
                        : isActive
                        ? 'text-indigo-100'
                        : 'text-slate-400'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Quiet operational subnet summary at bottom of sidebar */}
        <div className="px-5 py-4 border-t border-slate-800 text-xs text-slate-400 space-y-1.5">
          <div className="flex items-center justify-between">
            <span>Target Subnet</span>
            <span className="font-mono text-slate-200">
              {scanConfig.subnetCidr}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>Passive Listener</span>
            <span
              className={
                scanConfig.passiveArpMode
                  ? 'text-sky-400 font-medium'
                  : 'text-slate-500'
              }
            >
              {scanConfig.passiveArpMode ? 'Active' : 'Standby'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>Active Alerts</span>
            <span
              className={`font-mono tabular-nums font-medium ${
                activeUnauthorized.length > 0
                  ? 'text-red-400'
                  : 'text-emerald-400'
              }`}
            >
              {activeUnauthorized.length} unauth
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Persistent Top Action Bar */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
          <div className="px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-base font-semibold text-slate-900 truncate">
                  {viewTitleMap[activeView]}
                </h1>
              </div>
            </div>

            {/* Required Persistent Action Controls */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => runActiveScan(undefined, 'manual ARP sweep')}
                disabled={isScanning}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#4f46e5] text-white hover:bg-[#4338ca] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                {isScanning ? `Scanning ${scanProgress}%` : 'Start Scan'}
              </button>

              <button
                type="button"
                onClick={() =>
                  setScanConfig((prev) => ({
                    ...prev,
                    autoScanEnabled: !prev.autoScanEnabled,
                  }))
                }
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  scanConfig.autoScanEnabled
                    ? 'bg-indigo-50 border-indigo-300 text-indigo-800'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Auto-Scan</span>
                <span className="font-mono tabular-nums font-semibold">
                  {scanConfig.autoScanEnabled
                    ? `${countdownSec}s`
                    : `${scanConfig.autoScanIntervalSec}s`}
                </span>
              </button>

              <button
                type="button"
                onClick={handleSimulateIntruder}
                disabled={isScanning}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-red-200 bg-[#fef2f2] text-[#721c24] hover:bg-red-100 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                Simulate Intruder
              </button>

              <button
                type="button"
                onClick={handleSimulateMacSpoofing}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-amber-300 bg-[#fffbeb] text-[#92400e] hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0"
              >
                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                Simulate MAC Spoofing
              </button>

              <button
                type="button"
                onClick={() =>
                  setAlertPrefs((prev) => ({
                    ...prev,
                    audioMuted: !prev.audioMuted,
                  }))
                }
                aria-label={
                  alertPrefs.audioMuted
                    ? 'Unmute audio alerts'
                    : 'Mute audio alerts'
                }
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  alertPrefs.audioMuted
                    ? 'bg-slate-100 border-slate-300 text-slate-600 hover:bg-slate-200'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {alertPrefs.audioMuted ? (
                  <>
                    <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                    Muted
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Audio On
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Active ARP Scan Progress Bar */}
          {isScanning && (
            <div className="h-1 w-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-[#4f46e5] transition-all duration-150 ease-out"
                style={{ width: `${scanProgress}%` }}
              />
            </div>
          )}
        </header>

        {/* Active MAC Spoofing Persistent Warning Strip (when anomaly active) */}
        {activeSpoofed.length > 0 && (
          <div className="bg-[#fffbeb] border-b border-amber-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#92400e]">
            <div className="flex items-center gap-2 font-medium">
              <ShieldAlert className="w-4 h-4 shrink-0 text-amber-700" />
              <span>
                ARP/IP Binding Anomaly detected on{' '}
                <span className="font-mono font-semibold">
                  {activeSpoofed.map((d) => d.ip).join(', ')}
                </span>{' '}
                — hardware address changed unexpectedly.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('alerts')}
              className="font-semibold underline underline-offset-2 hover:text-amber-950 whitespace-nowrap"
            >
              Inspect in Alerts &amp; Compliance
            </button>
          </div>
        )}

        {/* Main Workspace Container */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {activeView === 'dashboard' && (
            <DashboardView
              devices={classifiedDevices}
              scanHistory={scanHistory}
              onAuthorizeClick={handleOpenAuthorizeModal}
              onRemoveWhitelistClick={(device) =>
                handleRequestRemoveFromWhitelist(
                  device.mac,
                  device.whitelistName || device.hostname
                )
              }
              onRestoreSpoofed={handleRestoreSpoofedDevice}
            />
          )}

          {activeView === 'scanner' && (
            <NetworkScannerView
              devices={classifiedDevices}
              config={scanConfig}
              isScanning={isScanning}
              scanProgress={scanProgress}
              onUpdateConfig={(patch) =>
                setScanConfig((prev) => ({ ...prev, ...patch }))
              }
              onStartScan={() => runActiveScan(undefined, 'active scanner sweep')}
              onImportCsvFile={handleImportPythonCsvFile}
              onTriggerPassiveFrame={triggerPassiveArpCapture}
              onAuthorizeClick={handleOpenAuthorizeModal}
              onRemoveWhitelistClick={(device) =>
                handleRequestRemoveFromWhitelist(
                  device.mac,
                  device.whitelistName || device.hostname
                )
              }
              onRestoreSpoofed={handleRestoreSpoofedDevice}
            />
          )}

          {activeView === 'whitelist' && (
            <WhitelistManagerView
              whitelist={whitelist}
              activeDevices={classifiedDevices}
              onOpenManualAdd={() => setManualWhitelistOpen(true)}
              onEditEntry={(entry) =>
                setNameModalState({
                  open: true,
                  mode: 'edit',
                  mac: entry.mac,
                  initialName: entry.name,
                  vendor: resolveOuiVendor(entry.mac),
                })
              }
              onRequestRemoveEntry={(entry) =>
                handleRequestRemoveFromWhitelist(entry.mac, entry.name)
              }
              onImportJsonFile={handleImportWhitelistFile}
              onExportJson={() => {
                exportWhitelistJson(whitelist);
                pushToast(
                  'whitelist.json Exported',
                  `Downloaded ${whitelist.length} authorized MAC entries.`,
                  'success'
                );
              }}
            />
          )}

          {activeView === 'logs' && (
            <ActivityLogsView
              logs={activityLogs}
              onExportCsv={() => {
                const filename = exportActivityCsv(activityLogs);
                pushToast(
                  'Activity CSV Exported',
                  `Downloaded ${activityLogs.length} scan records to ${filename}.`,
                  'success'
                );
              }}
              onImportCsvFile={handleImportPythonCsvFile}
              onRequestClearLogs={() =>
                setConfirmState({
                  open: true,
                  title: 'Clear Daily Activity Logs?',
                  description: `This removes all ${activityLogs.length} scan log entries stored in this browser session. Export adds_log_${getTodayIsoDate()}.csv first if you need an archive.`,
                  confirmLabel: 'Clear Logs',
                  onConfirm: () => {
                    setActivityLogs([]);
                    setConfirmState((prev) => ({ ...prev, open: false }));
                    pushToast(
                      'Activity Logs Cleared',
                      'New scan sweeps will begin logging fresh CSV rows.',
                      'info'
                    );
                  },
                })
              }
            />
          )}

          {activeView === 'alerts' && (
            <AlertsComplianceView
              alertPreferences={alertPrefs}
              alerts={alerts}
              devices={classifiedDevices}
              onUpdatePreferences={(patch) =>
                setAlertPrefs((prev) => ({ ...prev, ...patch }))
              }
              onTestDualChannelAlert={handleTestDualChannelAlert}
              onResolveAlert={(alertId) =>
                setAlerts((prev) =>
                  prev.map((a) =>
                    a.id === alertId ? { ...a, resolved: true } : a
                  )
                )
              }
              onClearResolvedAlerts={() => {
                setAlerts((prev) => prev.filter((a) => !a.resolved));
                pushToast(
                  'Resolved Alerts Cleared',
                  'Only open security alerts remain in the feed.',
                  'info'
                );
              }}
              onAuthorizeByMac={(mac, ip, hostname) => {
                const cleanName = hostname
                  .replace(/\.lan$|\.local$/i, '')
                  .replace(/[-_]+/g, ' ')
                  .replace(/\b\w/g, (c) => c.toUpperCase());
                setNameModalState({
                  open: true,
                  mode: 'authorize',
                  mac,
                  initialName: cleanName,
                  ip,
                  vendor: resolveOuiVendor(mac),
                });
              }}
              onRestoreSpoofedByIp={handleRestoreSpoofedByIp}
            />
          )}
        </main>

        {/* Quiet operational status footer (strictly operational, no academic branding) */}
        <footer className="px-4 sm:px-6 py-3 border-t border-slate-200 bg-white text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            <span>
              ADDS LAN Companion Console · Local-only metadata storage
            </span>
          </div>
          <div className="font-mono tabular-nums text-slate-500">
            whitelist.json ({whitelist.length}) · adds_log_{getTodayIsoDate()}.csv
          </div>
        </footer>
      </div>

      {/* Global Modals & Toast Stack */}
      <UnauthorizedAlertModal
        isOpen={alertModalState.open}
        isTestAlert={alertModalState.isTest}
        onClose={() => setAlertModalState({ open: false, isTest: false })}
        unauthorizedDevices={activeUnauthorized}
        spoofedDevices={activeSpoofed}
        onQuickAuthorize={handleQuickAuthorizeFromAlert}
        onRestoreSpoofed={handleRestoreSpoofedDevice}
      />

      <DeviceNameModal
        isOpen={nameModalState.open}
        mode={nameModalState.mode}
        mac={nameModalState.mac}
        initialName={nameModalState.initialName}
        ip={nameModalState.ip}
        vendor={nameModalState.vendor}
        onCancel={() => setNameModalState((prev) => ({ ...prev, open: false }))}
        onSubmit={(friendlyName) => {
          addOrUpdateWhitelist(
            {
              mac: nameModalState.mac,
              name: friendlyName,
              date_added: getTodayIsoDate(),
            },
            nameModalState.mode === 'authorize'
              ? 'Device Authorized'
              : 'Whitelist Updated'
          );
          setNameModalState((prev) => ({ ...prev, open: false }));
        }}
      />

      <ManualWhitelistModal
        isOpen={manualWhitelistOpen}
        existingMacs={new Set(whitelist.map((w) => normalizeMac(w.mac)))}
        onCancel={() => setManualWhitelistOpen(false)}
        onAdd={(entry) => {
          addOrUpdateWhitelist(entry, 'Device Added to Whitelist');
          setManualWhitelistOpen(false);
        }}
      />

      <ConfirmModal
        isOpen={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        confirmLabel={confirmState.confirmLabel}
        onCancel={() => setConfirmState((prev) => ({ ...prev, open: false }))}
        onConfirm={confirmState.onConfirm}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
