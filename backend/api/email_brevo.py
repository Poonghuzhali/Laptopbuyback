import json
import logging
import urllib.error
import urllib.request

from .email_from import FREE_MAIL_DOMAINS, parse_sender
from .mail_errors import MailError

logger = logging.getLogger(__name__)


def send_via_brevo(api_key, from_email, to_email, subject, text_body, html_body):
    """Send mail through Brevo's HTTPS API (works on Render free tier)."""
    sender_name, sender_email = parse_sender(from_email)
    if not sender_email or '@' not in sender_email:
        raise MailError(
            'Set DEFAULT_FROM_EMAIL on Render → lappify-api → Environment (use a sender verified in Brevo).'
        )

    sender_name, sender_email = _preferred_sender(api_key, sender_name, sender_email)
    payload = {
        'sender': {'name': sender_name or 'Vetri Buyback', 'email': sender_email},
        'replyTo': {'email': sender_email, 'name': sender_name or 'Vetri Buyback'},
        'to': [{'email': to_email}],
        'subject': subject,
        'htmlContent': html_body,
        'textContent': text_body,
        'tags': ['vendor-otp'],
    }
    request = urllib.request.Request(
        'https://api.brevo.com/v3/smtp/email',
        data=json.dumps(payload).encode('utf-8'),
        headers={
            'api-key': api_key,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'User-Agent': 'VetriBuyback/1.0',
        },
        method='POST',
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            body = response.read().decode('utf-8', errors='replace')
            if response.status not in (200, 201):
                logger.error('Brevo unexpected status %s: %s', response.status, body)
                raise MailError('Email provider returned an unexpected response. Check BREVO_API_KEY and DEFAULT_FROM_EMAIL.')
            try:
                parsed = json.loads(body) if body else {}
            except json.JSONDecodeError:
                parsed = {}
            if not parsed.get('messageId'):
                logger.warning('Brevo accepted send but returned no messageId: %s', body)
    except urllib.error.HTTPError as exc:
        err_body = exc.read().decode('utf-8', errors='replace')
        logger.error('Brevo HTTP %s: %s', exc.code, err_body)
        raise MailError(_brevo_http_hint(exc.code, err_body)) from exc
    except urllib.error.URLError as exc:
        logger.exception('Brevo connection failed')
        raise MailError(f'Could not reach the email provider (Brevo). {exc.reason}') from exc


def _preferred_sender(api_key, name, email):
    domain = email.rsplit('@', 1)[-1].lower()
    if domain not in FREE_MAIL_DOMAINS:
        return name, email
    try:
        senders = _brevo_get(api_key, 'https://api.brevo.com/v3/senders')
        for item in senders.get('senders') or []:
            candidate = (item.get('email') or '').strip()
            if not item.get('active') or '@' not in candidate:
                continue
            cand_domain = candidate.rsplit('@', 1)[-1].lower()
            if cand_domain not in FREE_MAIL_DOMAINS:
                return (item.get('name') or name or 'Vetri Buyback'), candidate
    except Exception:
        logger.exception('Could not list Brevo senders; using configured DEFAULT_FROM_EMAIL')
    return name, email


def _brevo_get(api_key, url):
    request = urllib.request.Request(
        url,
        headers={
            'api-key': api_key,
            'Accept': 'application/json',
            'User-Agent': 'VetriBuyback/1.0',
        },
        method='GET',
    )
    with urllib.request.urlopen(request, timeout=15) as response:
        return json.loads(response.read().decode('utf-8') or '{}')


def _brevo_http_hint(status_code, body):
    lowered = (body or '').lower()
    if status_code in (401, 403):
        return 'Brevo rejected the API key. Set a valid BREVO_API_KEY on Render → lappify-api → Environment.'
    if 'sender' in lowered or 'not valid' in lowered or status_code == 400:
        return (
            'Brevo rejected the sender address. In Brevo → Senders & IP, verify the email you use in '
            'DEFAULT_FROM_EMAIL. Do not send From a Gmail address if you have a domain sender; Gmail From-addresses '
            'are rewritten and often land in Spam as *@t-sender-sib.com.'
        )
    return 'Could not send the verification email via Brevo. Check BREVO_API_KEY and DEFAULT_FROM_EMAIL on Render.'
