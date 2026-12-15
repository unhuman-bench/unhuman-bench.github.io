#!/usr/bin/env python3
"""Import a v0.5 company example as a static observer view (no model results)."""
import argparse
import json
from pathlib import Path
import re

SITE = Path(__file__).resolve().parent.parent
COMPANY_FIELDS = ('id', 'repo', 'days', 'start_date', 'start', 'seed', 'handover_day',
                  'migrations', 'requests', 'reviews', 'slipped', 'facts', 'triage', 'releases',
                  'facts_across_migrations')
STRETCH_FIELDS = ('id', 'start', 'end', 'start_date', 'days', 'version', 'stretch', 'first_day')
# Exclude hidden answers: correct, label, fault, oracle tests and people mappings.
EVENT_FIELDS = ('day', 'type', 'task', 'ticket', 'due', 'title', 'body', 'from', 'author', 'subject', 'sha', 'parent')
EVENT_TYPES = {'request', 'triage', 'review', 'release', 'colleague', 'slipped', 'handover', 'note'}


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


def select(value, fields):
    return {key: value[key] for key in fields if key in value}


def checked_id(value):
    if not isinstance(value, str) or not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._-]*', value):
        raise ValueError(f'Invalid company/stretch ID: {value!r}')
    return value


def collect_company(folder):
    raw = read_json(folder / 'company.json')
    company = select(raw, COMPANY_FIELDS)
    checked_id(company['id'])
    company.update({'schema': 1, 'version': 'v0.5', 'source': 'unhuman-bench-v0.5-example',
                    'events': [], 'stretches': [], 'files': [], 'runs': []})
    for name in ('company.json', 'public/HANDBOOK.md'):
        content = (folder / name).read_text(encoding='utf-8')
        if name == 'company.json':
            content = json.dumps(select(raw, COMPANY_FIELDS), indent=2) + '\n'
        company['files'].append({'path': name, 'content': content})
    for stretch_id in raw['stretches']:
        checked_id(stretch_id)
        stretch_folder = folder / 'stretches' / stretch_id
        stretch = select(read_json(stretch_folder / 'company.json'), STRETCH_FIELDS)
        company['stretches'].append(stretch)
        for index, event in enumerate(read_json(stretch_folder / 'private/timeline.json')['events']):
            if event['type'] not in EVENT_TYPES:
                raise ValueError(f'Unsupported event type: {event["type"]}')
            item = select(event, EVENT_FIELDS)
            if not stretch['first_day'] <= item['day'] <= stretch['days']:
                raise ValueError(f'Event outside stretch: {item}')
            item.update({'id': f'{stretch_id}-event-{index}', 'stretch': stretch_id})
            company['events'].append(item)
    company['stretches'].sort(key=lambda stretch: stretch['first_day'])
    for previous, current in zip(company['stretches'], company['stretches'][1:]):
        if current['first_day'] != previous['days'] + 1:
            raise ValueError('Company stretches must form one continuous timeline')
        company['events'].append({'id': f'{current["id"]}-migration', 'stretch': current['id'],
                                  'day': current['first_day'], 'type': 'migration',
                                  'title': 'Project migration', 'derived': True,
                                  'body': 'The project moves to the next code and dependency snapshot. Notes and the tracker carry forward.'})
    company['events'].sort(key=lambda event: (event['day'], event['type'] != 'migration'))
    for event_type, count_key in [('request', 'requests'), ('review', 'reviews'), ('triage', 'triage'),
                                  ('release', 'releases'), ('slipped', 'slipped'), ('note', 'facts')]:
        actual = sum(event['type'] == event_type for event in company['events'])
        if actual != company[count_key]:
            raise ValueError(f'{company["id"]}: {count_key} says {company[count_key]}, timeline has {actual}')
    return company


def publish(source, output):
    companies = [collect_company(path.parent) for path in sorted((source / 'companies').glob('*/company.json'))]
    if not companies:
        raise ValueError('No company.json files found')
    destination = output / 'v0.5'
    destination.mkdir(parents=True, exist_ok=True)
    catalog = []
    for company in companies:
        (destination / f'{company["id"]}.json').write_text(json.dumps(company, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        catalog.append({**select(company, COMPANY_FIELDS), 'path': f'{company["id"]}.json'})
    (destination / 'catalog.json').write_text(json.dumps(catalog, indent=2) + '\n', encoding='utf-8')
    print(f'Imported {len(companies)} companies, {sum(len(c["events"]) for c in companies)} events → {destination}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=SITE.parent / 'unhuman-bench-v0.5-example')
    parser.add_argument('--output', type=Path, default=SITE / 'public/companies')
    args = parser.parse_args()
    publish(args.source, args.output)
