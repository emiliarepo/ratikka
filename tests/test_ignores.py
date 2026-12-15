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

            check("--sync")
            original = rules.read_text()
            check()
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
                    check(failure=path)

            rules.write_text(original + "# keep this comment\n")
            source = repo / "tooling/scripts/added.mts"
            source.write_text("export const value = 42\n")
            (repo / "src/new module.ts").touch()
            (repo / "src/types.d.ts").touch()
            (repo / "tooling/scripts/skip.ts").touch()
            check(failure="scripts/added.mjs")
            check("--sync")
            updated = rules.read_text()
            self.assertTrue(updated.endswith("# keep this comment\n"))
            self.assertIn("/scripts/added.mjs\n", updated)
            self.assertIn("/web/new module.js\n", updated)
            self.assertNotIn("/web/types.d.js", updated)
            self.assertNotIn("/scripts/skip.js", updated)
            check("--sync")
            self.assertEqual(updated, rules.read_text())

            (repo / "scripts").mkdir()
            old = repo / "scripts/added.mjs"
            old.write_text("leave me alone")
            source.rename(repo / "tooling/scripts/renamed.mts")
            (repo / "src/new module.ts").unlink()
            check(failure="Stale generated rule")
            check("--sync")
            check()
            self.assertIn("/scripts/renamed.mjs\n", rules.read_text())
            self.assertEqual(old.read_text(), "leave me alone")
            for name in ("scripts/added.mjs", "scripts/neighbor.mjs", "web/new module.js",
                         "src/target/app", "other/target/debug/app"):
                result = subprocess.run(["git", "check-ignore", name], cwd=repo)
                self.assertEqual(result.returncode, 1, name)

            saved = rules.read_bytes()
            source.touch()
            check("--sync", failure="Review existing file")
            subprocess.run(["git", "add", "scripts/added.mjs"], cwd=repo, check=True)
            check("--sync", failure="Conflicting output")
            self.assertEqual(saved, rules.read_bytes())
            source.unlink()
            (repo / "src/wild[card].ts").touch()
            check("--sync", failure="Unsafe output")
            self.assertEqual(saved, rules.read_bytes())
            rules.write_bytes(saved.replace(b"# END generated", b"/../outside.js\n# END generated"))
            invalid = rules.read_bytes()
            check("--sync", failure="Unsafe output")
            self.assertEqual(invalid, rules.read_bytes())
