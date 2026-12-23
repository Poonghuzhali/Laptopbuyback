import logging
import smtplib
import socket

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.utils.html import escape

from .email_brevo import send_via_brevo
from .email_resend import send_via_resend
from .mail_errors import MailError

logger = logging.getLogger(__name__)

RENDER_SMTP_FREE_TIER_HINT = (
    'Render free web services block outbound SMTP on ports 587 and 465, so Gmail SMTP cannot work on the current plan. '
    'Either upgrade lappify-api to any paid instance, or set BREVO_API_KEY on Render (HTTPS email — see README).'
)


def send_otp_email(email, name, code):
    """Send vendor OTP email (Brevo/Resend HTTPS on Render free tier, else Django SMTP)."""
    brevo_key = (getattr(settings, 'BREVO_API_KEY', '') or '').strip()
    resend_key = (getattr(settings, 'RESEND_API_KEY', '') or '').strip()
    from_email = (getattr(settings, 'DEFAULT_FROM_EMAIL', '') or '').strip()

    safe_name = escape((name or 'there').strip() or 'there')
    safe_code = escape(str(code))
    subject = f'{code} is your Vetri Buyback verification code'
    text_body = (
        f'Hello {(name or "there").strip() or "there"},\n\n'
        f'Your Vetri Buyback verification code is {code}.\n'
        'It expires in 10 minutes. If you did not request this, you can ignore this email.\n'
        'If this is not in your inbox, check Spam and Promotions. The sender may look like *@t-sender-sib.com.\n'
    )
    html_body = (
        '<html><body style="font-family:Arial,sans-serif;color:#111827">'
        f'<p>Hello {safe_name},</p>'
        f'<p>Your Vetri Buyback verification code is</p>'
        f'<p style="font-size:28px;letter-spacing:6px;font-weight:700">{safe_code}</p>'
        '<p>It expires in 10 minutes. If you did not request this, you can ignore this email.</p>'
        '<p style="color:#6B7280;font-size:13px">If you do not see this in Inbox, check Spam / Promotions. '
        'Mail sent through Brevo from a Gmail address may appear from *@t-sender-sib.com.</p>'
        '</body></html>'
    )

    if brevo_key:
        if not from_email:
            raise MailError(
                'Set DEFAULT_FROM_EMAIL on Render → lappify-api → Environment (must be a sender verified in Brevo).'
            )
        send_via_brevo(brevo_key, from_email, email, subject, text_body, html_body, to_name=name)
        return

    if not settings.DEBUG and not brevo_key and not resend_key:
        raise MailError(
            'OTP email is not configured for production. On Render → lappify-api → Environment, set BREVO_API_KEY '
            '(Brevo API key, starts with xkeysib-) and DEFAULT_FROM_EMAIL (sender verified in Brevo → Senders), then redeploy. '
            'Gmail SMTP does not work on Render’s free plan.'
        )

    if resend_key:
        if not from_email:
            raise MailError(
                'Set DEFAULT_FROM_EMAIL on Render → lappify-api → Environment (must be a sender verified in Resend).'
            )
        send_via_resend(resend_key, from_email, email, subject, text_body, html_body)
        return

    backend = getattr(settings, 'EMAIL_BACKEND', '')
    if backend == 'django.core.mail.backends.smtp.EmailBackend':
        host = (getattr(settings, 'EMAIL_HOST', '') or '').strip()
        user = (getattr(settings, 'EMAIL_HOST_USER', '') or '').strip()
        password = getattr(settings, 'EMAIL_HOST_PASSWORD', '') or ''
        config_hint = (
            'Add EMAIL_HOST, EMAIL_HOST_USER, EMAIL_HOST_PASSWORD, and DEFAULT_FROM_EMAIL on Render → lappify-api → Environment, then redeploy.'
            if not settings.DEBUG
            else 'Set EMAIL_HOST in backend/.env and restart the backend server.'
        )
        if not host:
            raise MailError(f'SMTP is not configured on the server. {config_hint}')
        if host.lower() not in ('localhost', '127.0.0.1', '::1') and (not user or not password):
            raise MailError(f'SMTP credentials are missing. {config_hint}')
        if user and not password:
            raise MailError(f'SMTP password is missing. {config_hint}')
    if not from_email:
        raise MailError(
            'Sender email is not configured on the server. Set DEFAULT_FROM_EMAIL on Render → lappify-api → Environment.'
            if not settings.DEBUG
            else 'Sender email is not configured on the server. Set DEFAULT_FROM_EMAIL in backend/.env.'
        )

    message = EmailMultiAlternatives(
        subject=subject,
        body=text_body,
        from_email=from_email,
        to=[email],
    )
    message.attach_alternative(html_body, 'text/html')

    try:
        sent = message.send(fail_silently=False)
    except smtplib.SMTPAuthenticationError as exc:
        raise MailError(
            'SMTP authentication failed. Check EMAIL_HOST_USER and EMAIL_HOST_PASSWORD (use a Gmail App Password for smtp.gmail.com).'
        ) from exc
    except smtplib.SMTPSenderRefused as exc:
        raise MailError(
            'SMTP rejected the sender address. Use DEFAULT_FROM_EMAIL that matches EMAIL_HOST_USER for Gmail.'
        ) from exc
    except (TimeoutError, socket.timeout) as exc:
        logger.exception('SMTP timeout sending OTP')
        raise MailError(RENDER_SMTP_FREE_TIER_HINT) from exc
    except OSError as exc:
        logger.exception('SMTP connection error sending OTP')
        errno = getattr(exc, 'errno', None)
        if errno in (101, 113) or 'unreachable' in str(exc).lower():
            raise MailError(RENDER_SMTP_FREE_TIER_HINT) from exc
        detail = f' ({exc})' if settings.DEBUG else ''
        raise MailError(f'Could not connect to the SMTP server{detail}. {RENDER_SMTP_FREE_TIER_HINT}') from exc
    except smtplib.SMTPException as exc:
        logger.exception('SMTP error sending OTP')
        detail = f' ({exc})' if settings.DEBUG and str(exc) else ''
        raise MailError(f'Could not send the verification email via SMTP{detail}. Check your SMTP settings and try again.') from exc

    if sent < 1:
        raise MailError('Could not send the verification email via SMTP.')
