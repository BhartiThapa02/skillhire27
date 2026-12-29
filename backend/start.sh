#!/bin/sh
set -e
python manage.py migrate --noinput
python manage.py prepare_site
exec gunicorn config.wsgi --bind "0.0.0.0:${PORT:-8000}" --workers 1 --threads 6 --timeout 60 --no-control-socket --access-logfile -