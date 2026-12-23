import re

_FROM_RE = re.compile(r'^(.+?)\s*<([^>]+)>$')

FREE_MAIL_DOMAINS = {
    'gmail.com',
    'googlemail.com',
    'yahoo.com',
    'yahoo.co.in',
    'outlook.com',
    'hotmail.com',
    'live.com',
    'icloud.com',
    'me.com',
}


def sender_domain(from_email):
    _, address = parse_sender(from_email)
    if '@' not in address:
        return ''
    return address.rsplit('@', 1)[-1].lower()


def is_free_mailbox_domain(from_email):
    return sender_domain(from_email) in FREE_MAIL_DOMAINS


def parse_sender(from_email, default_name='Vetri Buyback'):
    raw = (from_email or '').strip()
    match = _FROM_RE.match(raw)
    if match:
        return match.group(1).strip().strip('"'), match.group(2).strip()
    return default_name, raw