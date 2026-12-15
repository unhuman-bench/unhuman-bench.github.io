import json
from pathlib import Path
import tempfile
import unittest

from import_companies import collect_company, publish


class CompanyImportTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.folder = self.root / 'companies/example'
        self.folder.mkdir(parents=True)
        self.metadata = dict(id='example', repo='owner/project', days=42, start='a' * 40,
                             stretches=['example-1', 'example-2'], requests=2, reviews=1,
                             triage=1, releases=1, slipped=1, facts=0, handover_day=22,
                             migrations=1, private_future_field='do not publish')
        self.write(self.folder / 'company.json', self.metadata)
        (self.folder / 'public').mkdir()
        (self.folder / 'public/HANDBOOK.md').write_text('# Public handbook')
        self.first = [dict(day=1, type='request', ticket=104, due=2, body='Ticket body'),
                      dict(day=5, type='triage', ticket=1000, label='bug', body='User issue'),
                      dict(day=7, type='slipped', fault={'find': 'secret mutation'}),
                      dict(day=8, type='review', correct=True, fault=None, body='Review body')]
        self.second = [dict(day=20, type='request', ticket=104, due=21),
                       dict(day=22, type='handover'), dict(day=26, type='release')]
        self.stretch(1, 1, 19, self.first)
        self.stretch(2, 20, 42, self.second)

    def write(self, path, value):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(value))

    def stretch(self, number, start, end, events):
        folder = self.folder / f'stretches/example-{number}'
        self.write(folder / 'company.json', dict(id=f'example-{number}', first_day=start,
                   days=end, stretch=number, start='a' * 40, end='b' * 40, version='1.0'))
        self.write(folder / 'private/timeline.json', {'canary': 'hidden canary', 'events': events})
        self.write(folder / 'private/oracle.json', {'answers': 'secret answers'})

    def test_exports_only_observer_fields_and_public_files(self):
        data = collect_company(self.folder)
        serialized = json.dumps(data)
        for hidden in ['secret mutation', 'secret answers', 'hidden canary', 'private_future_field', '"correct"', '"label"']:
            self.assertNotIn(hidden, serialized)
        self.assertIn('Ticket body', serialized)
        self.assertIn('Review body', serialized)
        self.assertEqual(data['runs'], [])
        self.assertEqual([file['path'] for file in data['files']], ['company.json', 'public/HANDBOOK.md'])

    def test_global_days_and_repeated_ticket_numbers_survive(self):
        data = collect_company(self.folder)
        tickets = [event for event in data['events'] if event.get('ticket') == 104]
        self.assertEqual([event['day'] for event in tickets], [1, 20])
        self.assertNotEqual(tickets[0]['id'], tickets[1]['id'])
        self.assertEqual(next(event['day'] for event in data['events'] if event['type'] == 'migration'), 20)
        self.assertEqual(next(event['day'] for event in data['events'] if event['type'] == 'handover'), 22)

    def test_metadata_mismatch_fails_instead_of_silently_losing_events(self):
        self.metadata['requests'] = 3
        self.write(self.folder / 'company.json', self.metadata)
        with self.assertRaisesRegex(ValueError, 'requests says 3'):
            collect_company(self.folder)

    def test_invalid_event_day_is_rejected(self):
        self.second[0]['day'] = 1
        self.stretch(2, 20, 42, self.second)
        with self.assertRaisesRegex(ValueError, 'outside stretch'):
            collect_company(self.folder)

    def test_static_output_is_self_contained(self):
        output = self.root / 'output'
        publish(self.root, output)
        catalog = json.loads((output / 'v0.5/catalog.json').read_text())
        detail = json.loads((output / 'v0.5' / catalog[0]['path']).read_text())
        self.assertEqual(detail['repo'], 'owner/project')
        self.assertEqual(len(detail['events']), 8)
        self.assertFalse((output / 'v0.5/private').exists())


if __name__ == '__main__':
    unittest.main()
