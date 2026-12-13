#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
python3 -c 'import sys; assert sys.version_info >= (3, 11), "Python 3.11 or newer is required"'
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt -e ./unhuman-bench-build -e ./unhuman-bench-run
.venv/bin/python verify.py
printf '\nReady. Activate with: source .venv/bin/activate\nThen: cd unhuman-bench-run\n'
