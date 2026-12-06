#!/usr/bin/env python3
"""Record where and with what the quality run happened: quality/output/env.json.

    python3 collect_env.py REPO_ROOT OUT_FILE

Every command is optional: a tool that isn't installed is recorded as "not found".
"""
import json
import os
import platform
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone


def run(cmd, cwd=None, timeout=20):
    try:
        out = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=timeout)
        if out.returncode != 0:
            return ""  # e.g. "fatal: not a git repository" must not end up as the commit
        return (out.stdout + out.stderr).strip()  # java -version prints to stderr
    except (OSError, subprocess.SubprocessError):
        return ""


def first_line(text, pattern=None):
    for line in text.splitlines():
        if not pattern or re.search(pattern, line):
            return line.strip()
    return "not found"


def os_name():
    try:
        with open("/etc/os-release", encoding="utf-8") as fh:
            for line in fh:
                if line.startswith("PRETTY_NAME="):
                    return line.split("=", 1)[1].strip().strip('"')
    except OSError:
        pass
    return platform.platform()


def cpu_model():
    try:
        with open("/proc/cpuinfo", encoding="utf-8") as fh:
            for line in fh:
                if line.startswith("model name"):
                    return line.split(":", 1)[1].strip()
    except OSError:
        pass
    return platform.processor() or "unknown"


def ram_gb():
    try:
        with open("/proc/meminfo", encoding="utf-8") as fh:
            kb = int(fh.readline().split()[1])
        return f"{kb / 1024 / 1024:.1f} GB"
    except (OSError, ValueError, IndexError):
        return "unknown"


def main(repo_root, out):
    backend = os.path.join(repo_root, "backend")
    jmeter = os.path.join(os.environ["JMETER_HOME"], "bin", "jmeter") if os.environ.get("JMETER_HOME") else shutil.which("jmeter")
    venv_bin = os.path.join(repo_root, "quality", ".venv", "bin")
    st = os.path.join(venv_bin, "schemathesis")
    status = run(["git", "status", "--porcelain"], cwd=repo_root)
    env = {
        "generated_at": datetime.now(timezone.utc).astimezone().strftime("%Y-%m-%d %H:%M %Z"),
        "commit": run(["git", "rev-parse", "--short", "HEAD"], cwd=repo_root) or "unknown",
        "branch": run(["git", "rev-parse", "--abbrev-ref", "HEAD"], cwd=repo_root) or "unknown",
        "dirty": bool(status),
        "machine": [
            ["OS", os_name()],
            ["CPU", f"{cpu_model()}, {os.cpu_count()} logical CPUs"],
            ["RAM", ram_gb()],
            ["Java", first_line(run(["java", "-version"]), r"version")],
            ["Maven wrapper", first_line(run(["./mvnw", "-v"], cwd=backend, timeout=60), r"Apache Maven")],
            ["Node.js", run(["node", "--version"]) or "not found"],
            ["Database", first_line(run(["docker", "exec", os.environ.get("DB_CONTAINER", "group-matcher-mysql"),
                                         "mysql", "--version"]), r"Ver") or "not found"],
            ["Docker", first_line(run(["docker", "--version"]))],
        ],
        "tools": [
            ["Python", platform.python_version()],
            ["Apache JMeter", first_line(run([jmeter, "--version"], timeout=60), r"\d+\.\d+\.\d+") if jmeter else "not found"],
            ["Schemathesis", run([st, "--version"]) if os.path.exists(st) else "not found"],
            ["WeasyPrint", run([os.path.join(venv_bin, "python"), "-c",
                                "import weasyprint; print(weasyprint.__version__)"]) or "not found"],
        ],
    }
    if env["dirty"]:
        env["machine"].append(["Note", "working tree had uncommitted changes"])
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(env, fh, indent=2, ensure_ascii=False)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
