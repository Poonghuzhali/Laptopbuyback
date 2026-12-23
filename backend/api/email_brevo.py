import json
import logging
import urllib.error
import urllib.request

from .email_from import parse_sender
from .mail_errors import MailError

logger = logging.getLogger(__name__)

BREVO_SMTP_URL = 'https://api.brevo.com/v3/smtp/email'
BREVO_CONTACTS_URL = 'https://api.brevo.com/v3/contacts'


def send_via_brevo(api_key, from_email, to_email, subject, text_body, html_body, to_name=''):
    """Send mail through Brevo HTTPS as the configured Gmail sender, to the new account email."""
    sender_name, sender_email = parse_sender(from_email)
    if not sender_email or '@' not in sender_email:
        raise MailError(
            'Set DEFAULT_FROM_EMAIL to Vetri Buyback <poonghuzhaliselvan@gmail.com> on Render → lappify-api → Environment, '
            'and verify that same address in Brevo → Senders & IP.'
        )

    _upsert_brevo_contact(api_key, to_email, to_name)

    recipient = {'email': to_email}
    if (to_name or '').strip():
        recipient['name'] = to_name.strip()[:70]

    payload = {
        'sender': {'name': sender_name or 'Vetri Buyback', 'email': sender_email},
        'replyTo': {'name': sender_name or 'Vetri Buyback', 'email': sender_email},
        'to': [recipient],
        'subject': subject,
        'htmlContent': html_body,
        'textContent': text_body,
        'tags': ['vendor-otp'],
        'headers': {
            'X-Mailin-custom': 'vetri-buyback-otp',
            'charset': 'utf-8',
        },
    }
    status, body = _brevo_request(api_key, BREVO_SMTP_URL, payload)
    if status not in (200, 201):
        raise MailError(_brevo_http_hint(status, body))
    try:
        parsed = json.loads(body) if body else {}
    except json.JSONDecodeError:
        parsed = {}
    if not parsed.get('messageId'):
        logger.warning('Brevo accepted send but returned no messageId: %s', body)


def _upsert_brevo_contact(api_key, email, name):
    """Transactional mail delivers more reliably when the recipient exists as a Brevo contact."""
    attributes = {}
    parts = (name or '').strip().split(None, 1)
    if parts:
        attributes['FIRSTNAME'] = parts[0][:50]
        if len(parts) > 1:
            attributes['LASTNAME'] = parts[1][:50]
    payload = {'email': email, 'updateEnabled': True}
    if attributes:
        payload['attributes'] = attributes
    try:
        status, body = _brevo_request(api_key, BREVO_CONTACTS_URL, payload)
        if status in (200, 201, 204):
            return
        if status == 400 and 'already exist' in (body or '').lower():
            return
        logger.warning('Brevo contact upsert status %s: %s', status, body)
    except MailError:
        logger.exception('Brevo contact upsert failed; continuing with send')


def _brevo_request(api_key, url, payload):
    request = urllib.request.Request(
        url,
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
            return response.status, body
    except urllib.error.HTTPError as exc:
        err_body = exc.read().decode('utf-8', errors='replace')
        logger.error('Brevo HTTP %s %s: %s', exc.code, url, err_body)
        if url == BREVO_CONTACTS_URL:
            return exc.code, err_body
        raise MailError(_brevo_http_hint(exc.code, err_body)) from exc
    except urllib.error.URLError as exc:
        logger.exception('Brevo connection failed: %s', url)
        raise MailError(f'Could not reach Brevo. {exc.reason}') from exc


def _brevo_http_hint(status_code, body):
    lowered = (body or '').lower()
    if status_code in (401, 403):
        return 'Brevo rejected the API key. Set BREVO_API_KEY on Render → lappify-api → Environment.'
    if 'sender' in lowered or 'not valid' in lowered or status_code == 400:
        return (
            'Brevo rejected the sender. In Brevo → Senders & IP, add and verify poonghuzhaliselvan@gmail.com, '
            'then set DEFAULT_FROM_EMAIL=Vetri Buyback <poonghuzhaliselvan@gmail.com> on Render and redeploy.'
        )
    return 'Could not send the verification email via Brevo. Check BREVO_API_KEY and DEFAULT_FROM_EMAIL on Render.'
