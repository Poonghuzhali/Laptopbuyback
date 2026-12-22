import smtplib

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.utils.html import escape


class MailError(Exception):
    pass


def send_otp_email(email, name, code):
    """Send a vendor registration OTP email using Django's configured SMTP backend."""
    backend = getattr(settings, 'EMAIL_BACKEND', '')
    from_email = (getattr(settings, 'DEFAULT_FROM_EMAIL', '') or '').strip()
    if backend == 'django.core.mail.backends.smtp.EmailBackend':
        host = (getattr(settings, 'EMAIL_HOST', '') or '').strip()
        user = (getattr(settings, 'EMAIL_HOST_USER', '') or '').strip()
        password = getattr(settings, 'EMAIL_HOST_PASSWORD', '') or ''
        if not host:
            raise MailError('SMTP is not configured on the server. Set EMAIL_HOST in backend/.env.')
        if host.lower() not in ('localhost', '127.0.0.1', '::1') and (not user or not password):
            raise MailError(
                'SMTP credentials are missing. Set EMAIL_HOST_USER and EMAIL_HOST_PASSWORD in backend/.env and restart the backend server.'
            )
        if user and not password:
            raise MailError('SMTP password is missing. Set EMAIL_HOST_PASSWORD in backend/.env and restart the backend server.')
    if not from_email:
        raise MailError('Sender email is not configured on the server. Set DEFAULT_FROM_EMAIL in backend/.env.')

    safe_name = escape((name or 'there').strip() or 'there')
    safe_code = escape(str(code))
    subject = 'Your Vetri Buyback verification code'
    text_body = (
        f'Hello {(name or "there").strip() or "there"},\n\n'
        f'Your Vetri Buyback verification code is {code}.\n'
        'It expires in 10 minutes. If you did not request this, you can ignore this email.\n'
    )
    html_body = (
        f'<p>Hello {safe_name},</p>'
        f'<p>Your Vetri Buyback verification code is '
        f'<strong style="font-size:22px;letter-spacing:3px">{safe_code}</strong>.</p>'
        '<p>It expires in 10 minutes. If you did not request this, you can ignore this email.</p>'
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
            'SMTP authentication failed. Check EMAIL_HOST_USER and EMAIL_HOST_PASSWORD (use a Gmail App Password for smtp.gmail.com) in backend/.env.'
        ) from exc
    except smtplib.SMTPSenderRefused as exc:
        raise MailError(
            'SMTP rejected the sender address or requires authentication. Check DEFAULT_FROM_EMAIL, EMAIL_HOST_USER, and EMAIL_HOST_PASSWORD in backend/.env.'
        ) from exc
    except (smtplib.SMTPException, OSError) as exc:
        detail = f' ({exc})' if settings.DEBUG and str(exc) else ''
        raise MailError(f'Could not send the verification email via SMTP{detail}. Check your SMTP settings and try again.') from exc

    if sent < 1:
        raise MailError('Could not send the verification email via SMTP.')
