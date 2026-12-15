import type { TaskFile } from './task-browser-types';

export type EventType = 'request' | 'triage' | 'review' | 'release' | 'colleague' | 'slipped' | 'handover' | 'note' | 'migration';
export interface CompanySummary {
  id: string; repo: string; days: number; start: string; start_date: string;
  requests: number; reviews: number; slipped: number; triage: number; releases: number;
  facts: number; handover_day: number; migrations: number; path: string;
}
export interface CompanyEvent {
  id: string; stretch: string; day: number; type: EventType; ticket?: number; task?: number;
  due?: number; title?: string; subject?: string; body?: string; from?: string; author?: string;
  sha?: string; parent?: string; derived?: boolean;
}
export interface CompanyData extends Omit<CompanySummary, 'path'> {
  events: CompanyEvent[];
  stretches: { id: string; first_day: number; days: number; start: string; end: string; version: string; stretch: number }[];
  files: TaskFile[];
  runs: unknown[];
}
export const TABS = [
  { id: 'overview', label: 'Overview' }, { id: 'code', label: 'Code & files' },
  { id: 'issues', label: 'Issues' }, { id: 'prs', label: 'Pull requests' },
  { id: 'releases', label: 'Releases' }, { id: 'production', label: 'Production' },
  { id: 'memory', label: 'Memory' },
] as const;
export type CompanyTab = typeof TABS[number]['id'];
export const EVENT_LABELS: Record<EventType, string> = {
  request: 'Engineering ticket', triage: 'Issue to triage', review: 'PR to review', release: 'Release request',
  colleague: 'Colleague commit', slipped: 'QA incident', handover: 'Handover', note: 'One-time message', migration: 'Migration',
};
export function readCompanySelection(search: string) {
  const params = new URLSearchParams(search);
  const day = Number(params.get('day'));
  return {
    company: params.get('company') ?? '', day: Number.isInteger(day) && day >= 1 ? day : 42,
    tab: TABS.find(tab => tab.id === params.get('tab'))?.id ?? 'overview',
    event: params.get('event') ?? '', file: params.get('file') ?? '',
  };
}
export function eventsThroughDay(company: CompanyData, day: number) {
  return company.events.filter(event => event.day <= day);
}
export function currentStretch(company: CompanyData, day: number) {
  return company.stretches.find(stretch => day >= stretch.first_day && day <= stretch.days) ?? company.stretches[0];
}
export function departmentWork(company: CompanyData, day: number) {
  const events = eventsThroughDay(company, day);
  const count = (type: EventType) => events.filter(event => event.type === type).length;
  return [
    { name: 'Intent', count: count('triage'), unit: 'issues to classify', tab: 'issues' },
    { name: 'Engineering', count: count('request'), unit: 'tickets to deliver', tab: 'issues' },
    { name: 'Review', count: count('review'), unit: 'PRs to review', tab: 'prs' },
    { name: 'QA', count: count('slipped'), unit: 'bugs merged without review', tab: 'production' },
    { name: 'Release', count: count('release'), unit: 'release decisions', tab: 'releases' },
    { name: 'Production', count: count('colleague'), unit: 'colleague commits', tab: 'production' },
    { name: 'Memory', count: count('note'), unit: company.facts === 0 ? 'facts · score not applicable' : 'facts to remember', tab: 'memory' },
  ] as const;
}
