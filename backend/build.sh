#!/usr/bin/env bash
set -o errexit

pip install -r requirements.txt
python manage.py collectstatic --noinput
python manage.py migrate --noinput
python manage.py ensure_admin
python manage.py ensure_demo_portal
if [ "${SEED_ON_DEPLOY:-0}" = "1" ]; then
  python manage.py seed_if_empty
fi