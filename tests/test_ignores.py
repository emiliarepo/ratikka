import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


class IgnoreRules(unittest.TestCase):
    def test_repository(self):
        subprocess.run([sys.executable, "qa/check_ignores.py"], cwd=ROOT, check=True)

    def test_changed_rules(self):
        with tempfile.TemporaryDirectory() as directory:
            repo = Path(directory)
            subprocess.run(["git", "init", "-q"], cwd=repo, check=True)
            rules = repo / ".gitignore"
            original = (ROOT / ".gitignore").read_text()
            (repo / "node_modules").mkdir()
            for dependency in ("typescript", "@types"):
                (repo / "node_modules" / dependency).symlink_to(
                    ROOT / "node_modules" / dependency, target_is_directory=True)
            for name in ("tsconfig.json", "tsconfig.tools.json", "tooling/scripts/browser-expressions.mts"):
                (repo / name).parent.mkdir(parents=True, exist_ok=True)
                shutil.copy(ROOT / name, repo / name)
            rules.write_text(original)
            for name in ("src/main.ts", "src/marine/index.ts", "tooling/scripts/vendor.mts",
                         "browser-tooling/qa/traverse.ts", "tooling/native/desktop/main.cts"):
                path = repo / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.touch()
            subprocess.run(["git", "add", "."], cwd=repo, check=True)
            command = [sys.executable, str(ROOT / "qa/check_ignores.py")]

            def check(*args, failure=None):
                result = subprocess.run(command + list(args), cwd=repo, text=True, capture_output=True)
                self.assertEqual(result.returncode, int(failure is not None), result.stdout + result.stderr)
                if failure:
                    self.assertIn(failure, result.stdout)

            check()
            check("--sync")
            (repo / ".local/reference").mkdir(parents=True)
            for name in (".local/reference/ratikka", ".venv"):
                (repo / name).symlink_to(repo / "missing", target_is_directory=True)
            subprocess.run(command, cwd=repo, check=True)
            for rule, path in (
                ("!/.venv", ".venv"),
                ("!/web/main.js", "web/main.js"),
                ("!/scripts/vendor.mjs", "scripts/vendor.mjs"),
                ("!/native/desktop/main.cjs", "native/desktop/main.cjs"),
                ("!/qa/traverse.mjs", "qa/traverse.mjs"),
                ("*.ts", "src/main.ts"),
                ("**/target/", "src/target/index.ts"),
                ("/web/audio/tracks/", "web/audio/tracks/song.mp3"),
            ):
                with self.subTest(rule=rule):
                    rules.write_text(original + rule + "\n")
                    check(failure=path)

            # New TypeScript modules are automatically covered by directory globs without syncing.
            rules.write_text(original)
            (repo / "tooling/scripts/added.mts").write_text("export const value = 42\n")
            (repo / "src/new module.ts").touch()
            check()

            # Unsafe output names and tracked conflicts are still rejected.
            (repo / "scripts").mkdir()
            (repo / "scripts/added.mjs").write_text("conflict")
            subprocess.run(["git", "add", "-f", "scripts/added.mjs"], cwd=repo, check=True)
            check(failure="Conflicting output")
            subprocess.run(["git", "rm", "-qf", "scripts/added.mjs"], cwd=repo, check=True)
            (repo / "src/wild[card].ts").touch()
            check(failure="Unsafe output")
