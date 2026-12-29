"""One entry point for the *isolated development* Perception research stack.

Examples:
  python3.12 research/perception-stack/stackctl.py --inventory
  python3.12 research/perception-stack/stackctl.py --setup haystack
  python3.12 research/perception-stack/stackctl.py --run haystack
  python3.12 research/perception-stack/stackctl.py --setup all

Never connects to Perception production or downloads third-party benchmark datasets.
Setup requires >=10 GiB free local disk; use independent GitHub CI jobs otherwise.
"""
from __future__ import annotations
import argparse
import importlib.metadata
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import venv

ROOT = Path(__file__).resolve().parent
ENV_ROOT = ROOT / ".perception-stack-envs"
COMPONENTS = ("haystack", "docling", "beir", "langfuse")
MIN_AVAILABLE_BYTES = 10 * 1024 ** 3


def python_at(component: str) -> Path:
    name = "Scripts/python.exe" if os.name == "nt" else "bin/python"
    return ENV_ROOT / component / name


def guarded_env() -> dict[str, str]:
    # Explicit export disabled, even if the developer has credentials locally.
    env = os.environ.copy()
    for key in tuple(env):
        upper = key.upper()
        if (upper.endswith("_API_KEY") or upper.endswith("_SECRET")
                or upper in ("OPENAI_API_KEY", "LANGFUSE_PUBLIC_KEY", "LANGFUSE_SECRET_KEY",
                             "HF_TOKEN", "HUGGINGFACE_HUB_TOKEN")):
            env.pop(key, None)
    env.update({
        "HAYSTACK_TELEMETRY_ENABLED": "false",
        "LANGFUSE_TRACING_ENABLED": "false",
        "HF_HUB_OFFLINE": "1",
        "TRANSFORMERS_OFFLINE": "1",
        "DO_NOT_TRACK": "1",
    })
    return env


def setup(component: str) -> dict[str, str]:
    if shutil.disk_usage(ROOT).free < MIN_AVAILABLE_BYTES:
        raise RuntimeError(
            "Resource admission failed: less than 10 GiB free. "
            "Use isolated GitHub CI instead; do not clear other project files."
        )
    python = python_at(component)
    if not python.is_file():
        ENV_ROOT.mkdir(exist_ok=True)
        venv.EnvBuilder(with_pip=True).create(python.parent.parent)
    requirements = ROOT / "profiles" / f"{component}.txt"
    subprocess.run([
        str(python), "-m", "pip", "install", "--no-input",
        "--disable-pip-version-check", "--no-cache-dir", "-r", str(requirements)
    ], check=True, env=guarded_env())
    subprocess.run([str(python), "-m", "pip", "check"], check=True, env=guarded_env())
    return {"component": component, "status": "installed_separate_environment"}


def run(component: str) -> dict:
    python = python_at(component)
    if not python.is_file():
        raise RuntimeError(f"{component} missing isolated environment. Run --setup {component}.")
    proc = subprocess.run([
        str(python), str(ROOT / "stack_bundle.py"), "--component", component
    ], check=True, capture_output=True, text=True, env=guarded_env())
    return json.loads(proc.stdout)


def main() -> int:
    cli = argparse.ArgumentParser(description=__doc__)
    grp = cli.add_mutually_exclusive_group(required=True)
    grp.add_argument("--inventory", action="store_true")
    grp.add_argument("--setup", choices=(*COMPONENTS, "all"))
    grp.add_argument("--run", choices=(*COMPONENTS, "all"))
    options = cli.parse_args()
    if options.inventory:
        statuses = {
            comp: {"env_present": python_at(comp).is_file(),
                   "manifest": (ROOT / "profiles" / f"{comp}.txt").read_text().strip()}
            for comp in COMPONENTS
        }
        statuses["averitec"] = {
            "dataset_acquired": False, "status": "rights-gated",
            "fallback": "original-synthetic claim contract in stack_bundle.py"
        }
        print(json.dumps({"components": statuses, "production_ready": False}, indent=2))
        return 0
    targets = COMPONENTS if (options.setup or options.run) == "all" else (options.setup or options.run,)
    results = [setup(c) if options.setup else run(c) for c in targets]
    print(json.dumps({
        "results": results, "scope": "isolated development",
        "production_ready": False, "provider_calls": False
    }, indent=2))
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (RuntimeError, subprocess.CalledProcessError) as exc:
        print(f"Perception stack gate failed: {exc}", file=sys.stderr)
        raise SystemExit(1)
