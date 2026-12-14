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
            original = (ROOT / ".gitignore").read_text() + "/qa/traverse.mjs\n"
            rules.write_text(original)
            for name in ("src/main.ts", "src/marine/index.ts", "tooling/scripts/vendor.mts",
                         "browser-tooling/qa/traverse.ts", "tooling/native/desktop/main.cts"):
                path = repo / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.touch()
            subprocess.run(["git", "add", "."], cwd=repo, check=True)
            command = [sys.executable, str(ROOT / "qa/check_ignores.py")]
            subprocess.run(command, cwd=repo, check=True)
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
                ("/web/marine/*.js", "web/marine/unrelated.js"),
                ("*.ts", "src/main.ts"),
                ("**/target/", "src/target/index.ts"),
            ):
                with self.subTest(rule=rule):
                    rules.write_text(original + rule + "\n")
                    result = subprocess.run(command, cwd=repo, text=True, capture_output=True)
                    self.assertEqual(result.returncode, 1, result.stderr)
                    self.assertIn(path, result.stdout)
