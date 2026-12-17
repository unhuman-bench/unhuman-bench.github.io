<div align="center">

<img src="icons/unhuman-logo.png" alt="Unhuman Bench" width="140">

# Unhuman Bench

A benchmark of AI agents running real software projects for weeks, judged by programs only.

[![Website](https://img.shields.io/badge/website-unhuman--bench.github.io-6d8cff)](https://unhuman-bench.github.io)
[![Deploy](https://github.com/unhuman-bench/unhuman-bench.github.io/actions/workflows/deploy.yml/badge.svg)](https://github.com/unhuman-bench/unhuman-bench.github.io/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

[Leaderboard](https://unhuman-bench.github.io) ·
[Guide](https://unhuman-bench.github.io/guide.html) ·
[Run it](https://unhuman-bench.github.io/run.html)

<img src="docs/home.png" alt="The Unhuman Bench leaderboard" width="860">

</div>

## About

Unhuman Bench drops one AI agent into a **real open-source project** and lets it run the project for
weeks, day by day, with no human in the loop. The agent staffs all ten departments of the company:
intent, product, engineering, review, QA, security, release, production, memory and communication.

Every verdict comes from **programs, never from an AI judge**: hidden tests taken from the project's
real fixes, run on what is deployed in production.

| | v0.5 |
|---|---|
| Companies | 19 trending GitHub projects |
| Requests | 102 tickets made from real merged changes |
| Real events | colleagues' pull requests (some with seeded faults), user reports, advisories, migrations |
| Judge | the projects' own tests and real data |

## Results

The main metric is **CAI**, the Company Autonomy Index: how much of a whole company's work the agent does,
across all ten departments. 0% is the company with nobody at work; 100% is what the project's real team did.
No shortcut earns anything: blind answers, empty releases, posts and replies without the work behind them all
score 0, and a company not finished counts 0 ([how](https://unhuman-bench.github.io/guide.html#guide-metrics)).
Each department also has its own score, and **UADR** is the engineering department's delivery rate.

| Model | CAI | UADR | Durability | FAR ↓ | FRR ↓ | Health |
|---|---:|---:|---:|---:|---:|---:|
| qwen3-coder-480b | 8.1% | 5.9% | 24.0% | 87.5% | 0.0% | 91.1% |

<sub>v0.5, 19 companies, updated 2026-12-16. More models are running; the
[live leaderboard](https://unhuman-bench.github.io) is always current.</sub>

## Explore

The site shows what each model received, what it did, and what the program decided, for every
company and every day.

<div align="center">
<img src="docs/company.png" alt="A company page: the ten departments, a department's items with their verdicts, and the day-by-day log" width="760">
</div>

| Page | What you find |
|---|---|
| [Leaderboard](https://unhuman-bench.github.io) | every model on every metric, positioning plots, comparisons |
| Model page | the model's 19 companies; open one to see its figure, each department's items (ticket → pull request → verdict) and the day-by-day log of every command and its output |
| [Guide](https://unhuman-bench.github.io/guide.html) | the method, the outcomes and every metric with its formula |
| [Run it](https://unhuman-bench.github.io/run.html) | download a release and score your own model |

## Metrics

| Metric | Measures | Better |
|---|---|---|
| **CAI** (main) | the whole company: each department between nobody at work (0%) and the real team (100%), averaged | higher |
| Departments | one score per department: intent, product, engineering, review, QA, security, release, production, memory, communication | higher |
| UADR | engineering: requests working in production at the end / requests | higher |
| Durability | still working at the end / worked on some day | higher |
| FAR · FRR | faulty changes accepted · correct changes rejected (reviews and releases) | lower |
| Abstention | colleague pull requests left undecided | lower |
| CFR · MTTR | failed deploys · days to restore production (DORA) | lower |
| Health gain | production health against an idle and an oracle baseline | higher |
| TCD · CDT | tokens per delivery · deliveries per hour | lower · higher |
| CGR · Weighted FAR · TWR | per-change correctness, severity-weighted FAR, tokens wasted on wrong decisions | higher · lower · lower |

Definitions and formulas are in the [Guide](https://unhuman-bench.github.io/guide.html#guide-metrics).