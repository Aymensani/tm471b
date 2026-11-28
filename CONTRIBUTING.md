# Contributing to ADDS Web Dashboard

Thank you for your interest in contributing to the ADDS LAN Security Dashboard.

## Development Workflow

1. Fork the repository and create a descriptive feature branch from `main`:
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. Install dependencies and run the dev server:
   ```bash
   npm install
   npm run dev
   ```
3. Keep changes focused, modular, and strictly typed in TypeScript.
4. Verify your changes pass type-checking and production bundling before opening a pull request:
   ```bash
   npm run lint
   npm run build
   ```

## Standards & Scope

- Preserve full compatibility with the Python/Scapy desktop engine schemas:
  - `whitelist.json`: `{ "mac": "aa:bb:cc:11:22:33", "name": "...", "date_added": "YYYY-MM-DD" }[]`
  - `adds_log_YYYY-MM-DD.csv`: `timestamp,ip_address,mac_address,hostname,status`
- Keep all storage strictly local (`localStorage` / local file I/O) with zero external telemetry or third-party tracking.
- Avoid native `window.alert()`, `window.confirm()`, or `window.prompt()` calls; use the in-app modals and toast system.
