from django.core import management
from django.core.management.base import BaseCommand

from api.models import BuybackRequest


class Command(BaseCommand):
    help = 'Run seed_data once when the database has no buyback rows yet.'

    def handle(self, *args, **options):
        if BuybackRequest.objects.exists():
            self.stdout.write('Buyback data already present; skipping seed_data.')
            return
        self.stdout.write('Empty database detected; running seed_data...')
        management.call_command('seed_data')