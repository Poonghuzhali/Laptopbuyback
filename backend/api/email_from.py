import re

_FROM_RE = re.compile(r'^(.+?)\s*<([^>]+)>$')


def parse_sender(from_email, default_name='Vetri Buyback'):
    raw = (from_email or '').strip()
    match = _FROM_RE.match(raw)
    if match:
        return match.group(1).strip().strip('"'), match.group(2).strip()
    return default_name, raw