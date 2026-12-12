#!/usr/bin/env python3
"""Publish task folders and recorded runs as lazy-loaded, static website data.

Python 3.11+. Repeat --tasks and --results to combine multiple source folders.
Task roots may be a dataset, a release, a scenarios directory, or one scenario.
Result roots may be a results directory or one release directory.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import tomllib

SITE = Path(__file__).resolve().parent.parent
TEXT_TYPES = {".md", ".txt", ".py", ".toml", ".json", ".jsonl", ".yaml", ".yml", ".sh", ".patch", ".lock"}
IGNORED = {"node_modules", "__pycache__", "cache", ".git", ".venv", "venv"}


def safe_id(value):
    if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", value):
        raise ValueError(f"Invalid task or version identifier: {value!r}")
    return value


def source_files(folder):
    """Only read regular text files within this task; never follow symlinks."""
    files = []
    for path in sorted(folder.rglob("*")):
        relative = path.relative_to(folder)
        if any(part.startswith(".") or part in IGNORED for part in relative.parts):
            continue
        if any(folder.joinpath(*relative.parts[:index]).is_symlink() for index in range(1, len(relative.parts) + 1)):
            continue
        if not path.is_file() or (path.suffix not in TEXT_TYPES and path.name not in {"Dockerfile", "Makefile", "LICENSE"}):
            continue
        content = path.read_text(encoding="utf-8")
        files.append({"path": relative.as_posix(), "content": content, "bytes": path.stat().st_size})
    return files


def task_folders(root, release):
    if (root / release).is_dir():
        root = root / release
    if (root / "scenarios").is_dir():
        root = root / "scenarios"
    if (root / "scenario.toml").is_file():
        return [root]
    return sorted(path.parent for path in root.glob("*/scenario.toml") if not path.parent.is_symlink())


def collect(task_roots, result_roots, release):
    tasks, raw_runs = {}, {}
    for root in task_roots:
        if not root.is_dir():
            raise ValueError(f"Task folder does not exist: {root}")
        for folder in task_folders(root, release):
            config = tomllib.loads((folder / "scenario.toml").read_text())
            task_id = safe_id(config["id"])
            files = source_files(folder)
            paths = {item["path"] for item in files}
            contract = config.get("contract", "CONTRACT.md")
            episodes = [{key: episode[key] for key in ("id", "title", "type", "spec") if key in episode}
                        for episode in config.get("episode", [])]
            for required in [contract, *(episode.get("spec") for episode in episodes)]:
                if required and required not in paths:
                    raise ValueError(f"{task_id}: missing source file {required}")
            task = {"id": task_id, "name": config.get("name", task_id), "meta": config.get("meta", {}),
                    "language": config.get("language"), "budget": config.get("budget", {}),
                    "starter": config.get("starter", "starter"), "editable": config.get("code", {}).get("editable", []),
                    "contract": contract, "episodes": episodes, "files": files, "runs": []}
            if task_id in tasks and tasks[task_id] != task:
                raise ValueError(f"Conflicting task folders for {task_id}")
            tasks[task_id] = task
    if not tasks:
        raise ValueError("No scenario.toml files found in the supplied task folders")
    for root in result_roots:
        if not root.is_dir():
            raise ValueError(f"Results folder does not exist: {root}")
        root = root / release if (root / release).is_dir() else root
        for path in sorted(root.glob("*/*/*/*/seed*.json")):
            if path.is_symlink():
                continue
            record = json.loads(path.read_text())
            if record.get("provider") == "scripted":
                continue
            task_id = record["scenario"]
            if task_id not in tasks:
                continue
            if str(record["release"]).removeprefix("v") != release.removeprefix("v"):
                raise ValueError(f"Release mismatch: {path}")
            identity = [task_id, record["provider"], record["model"], record["architecture"], record["seed"]]
            run_id = hashlib.sha256(json.dumps(identity).encode()).hexdigest()[:20]
            relative = f"{task_id}/runs/{run_id}.json"
            if relative in raw_runs:
                if raw_runs[relative] != record:
                    raise ValueError(f"Conflicting copies of run {identity}")
                continue
            raw_runs[relative] = record
            tasks[task_id]["runs"].append({
                "id": run_id, "model": record["model"], "modelId": record.get("model_id"),
                "architecture": record["architecture"], "provider": record["provider"],
                "vendor": record.get("vendor"), "seed": record["seed"], "finished": record.get("finished"),
                "usage": record.get("usage", {}), "metrics": record.get("metrics", {}),
                "wallSeconds": record.get("wall_seconds"),
                "path": relative,
            })
    return tasks, raw_runs


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")


def publish(task_roots, result_roots, release, output):
    safe_id(release)
    tasks, runs = collect(task_roots, result_roots, release)
    catalog = []
    for task_id, task in sorted(tasks.items()):
        task["runs"].sort(key=lambda run: (run["model"], run["architecture"], run["provider"], run["seed"]))
        write_json(output / release / task_id / "task.json", task)
        catalog.append({"id": task_id, "name": task["name"], "family": task["meta"].get("family"),
                        "episodes": len(task["episodes"]), "files": len(task["files"]), "runs": len(task["runs"])})
    for relative, run in runs.items():
        write_json(output / release / relative, run)
    write_json(output / release / "catalog.json", catalog)
    print(f"{release}: {len(tasks)} tasks, {sum(len(t['files']) for t in tasks.values())} source files, {len(runs)} runs → {output}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tasks", type=Path, action="append", help="Task source folder (repeatable)")
    parser.add_argument("--results", type=Path, action="append", help="Recorded results folder (repeatable)")
    parser.add_argument("--release", default="v0.3")
    parser.add_argument("--output", type=Path, default=SITE / "public" / "tasks")
    args = parser.parse_args()
    publish(args.tasks or [SITE.parent / "unhuman-bench"],
            args.results or [SITE.parent / "unhuman-bench-run" / "results"], args.release, args.output)


if __name__ == "__main__":
    main()
