import json
import logging
import urllib.error
import urllib.request

from .mail_errors import MailError

logger = logging.getLogger(__name__)


def send_via_resend(api_key, from_email, to_email, subject, text_body, html_body):
    """Send mail through Resend's HTTPS API (works on Render free tier; SMTP ports are blocked)."""
    payload = {
        'from': from_email,
        'to': [to_email],
        'subject': subject,
        'html': html_body,
        'text': text_body,
    }
    request = urllib.request.Request(
        'https://api.resend.com/emails',
        data=json.dumps(payload).encode('utf-8'),
        headers={
            'Authorization': f'Bearer {api_key}',
            'Content-Type': 'application/json',
            'User-Agent': 'VetriBuyback/1.0',
        },
        method='POST',
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            if response.status not in (200, 201):
                body = response.read().decode('utf-8', errors='replace')
                logger.error('Resend unexpected status %s: %s', response.status, body)
                raise MailError('Email provider returned an unexpected response. Check RESEND_API_KEY and DEFAULT_FROM_EMAIL.')
    except urllib.error.HTTPError as exc:
        body = exc.read().decode('utf-8', errors='replace')
        logger.error('Resend HTTP %s: %s', exc.code, body)
        hint = _resend_http_hint(exc.code, body)
        raise MailError(hint) from exc
    except urllib.error.URLError as exc:
        logger.exception('Resend connection failed')
        raise MailError(f'Could not reach the email provider (Resend). {exc.reason}') from exc


def _resend_http_hint(status_code, body):
    lowered = (body or '').lower()
    if status_code == 401 or status_code == 403:
        return 'Resend rejected the API key. Set a valid RESEND_API_KEY on Render → lappify-api → Environment.'
    if status_code == 422 or 'domain' in lowered or 'from' in lowered:
        return (
            'Resend rejected the sender address. Verify your domain in the Resend dashboard and set '
            'DEFAULT_FROM_EMAIL to an address on that domain (for example Vetri Buyback <noreply@yourdomain.com>).'
        )
    return 'Could not send the verification email via Resend. Check RESEND_API_KEY and DEFAULT_FROM_EMAIL on Render.'