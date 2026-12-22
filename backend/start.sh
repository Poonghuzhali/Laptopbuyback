#!/usr/bin/env bash
set -o errexit

python manage.py ensure_admin
python manage.py ensure_demo_portal
exec gunicorn config.wsgi:application --bind "0.0.0.0:${PORT}" --workers 2 --timeout 120