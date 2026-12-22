import json
import logging
import urllib.error
import urllib.request

from .email_from import parse_sender
from .mail_errors import MailError

logger = logging.getLogger(__name__)


def send_via_brevo(api_key, from_email, to_email, subject, text_body, html_body):
    """Send mail through Brevo's HTTPS API (works on Render free tier)."""
    sender_name, sender_email = parse_sender(from_email)
    if not sender_email:
        raise MailError(
            'Set DEFAULT_FROM_EMAIL on Render → lappify-api → Environment (use a sender verified in Brevo).'
        )

    payload = {
        'sender': {'name': sender_name, 'email': sender_email},
        'to': [{'email': to_email}],
        'subject': subject,
        'htmlContent': html_body,
        'textContent': text_body,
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
            if response.status not in (200, 201):
                body = response.read().decode('utf-8', errors='replace')
                logger.error('Brevo unexpected status %s: %s', response.status, body)
                raise MailError('Email provider returned an unexpected response. Check BREVO_API_KEY and DEFAULT_FROM_EMAIL.')
    except urllib.error.HTTPError as exc:
        body = exc.read().decode('utf-8', errors='replace')
        logger.error('Brevo HTTP %s: %s', exc.code, body)
        raise MailError(_brevo_http_hint(exc.code, body)) from exc
    except urllib.error.URLError as exc:
        logger.exception('Brevo connection failed')
        raise MailError(f'Could not reach the email provider (Brevo). {exc.reason}') from exc


def _brevo_http_hint(status_code, body):
    lowered = (body or '').lower()
    if status_code in (401, 403):
        return 'Brevo rejected the API key. Set a valid BREVO_API_KEY on Render → lappify-api → Environment.'
    if 'sender' in lowered or 'not valid' in lowered or status_code == 400:
        return (
            'Brevo rejected the sender address. In Brevo → Senders & IP, verify the email you use in '
            'DEFAULT_FROM_EMAIL (for example Vetri Buyback <noreply@yourdomain.com>).'
        )
    return 'Could not send the verification email via Brevo. Check BREVO_API_KEY and DEFAULT_FROM_EMAIL on Render.'