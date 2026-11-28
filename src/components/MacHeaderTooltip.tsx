import { HelpCircle } from 'lucide-react';
import { useId, useState } from 'react';

export function MacHeaderTooltip() {
  const [open, setOpen] = useState(false);
  const tooltipId = useId();

  return (
    <span className="inline-flex items-center gap-1.5 relative">
      <span>MAC Address</span>
      <button
        type="button"
        aria-label="What is a MAC address?"
        aria-describedby={open ? tooltipId : undefined}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center justify-center rounded text-slate-400 hover:text-indigo-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 transition-colors"
      >
        <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      {open && (
        <span
          id={tooltipId}
          role="tooltip"
          className="absolute left-0 top-full mt-2 z-40 w-72 rounded-lg bg-slate-900 px-3.5 py-2.5 text-left text-xs font-normal normal-case tracking-normal leading-relaxed text-slate-100 shadow-lg border border-slate-700 pointer-events-none"
        >
          <span className="block font-semibold text-white mb-1">
            What is a MAC address?
          </span>
          A Media Access Control (MAC) address is a unique hardware serial
          number assigned to every Wi-Fi or Ethernet network card (for example,{' '}
          <span className="font-mono text-indigo-300">50:c7:bf:1a:42:01</span>).
          Unlike an IP address, which can change whenever a device reconnects,
          ADDS checks the MAC address to verify whether a device is trusted.
        </span>
      )}
    </span>
  );
}
