# Security Policy

## Scope & Privacy Posture

The ADDS web companion runs entirely in the user's browser with local-only metadata persistence (`localStorage` and local JSON/CSV file imports/exports). It does not transmit network data to external servers and performs zero packet payload inspection.

## Responsible Use

When pairing this dashboard with the Python/Scapy desktop scanning engine (`adds_lan_detector.py` / `adds_scapy_engine.py`), active Layer-2 ARP scanning must only be performed on networks you own or have explicit permission to administer.

## Reporting a Vulnerability

If you discover a security issue (such as unsafe CSV/JSON parsing, XSS, or dependency vulnerabilities):

1. **Do not** open a public issue with exploit details.
2. Use GitHub's **Private Vulnerability Reporting** feature under the repository's **Security** tab (or contact the repository maintainer directly).
3. Include clear reproduction steps and, if available, a suggested patch.
