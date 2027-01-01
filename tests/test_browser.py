from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest import mock

from qa import browser, immersion, metro_walks


class Page:
    def __init__(self, context=None):
        self.context, self.closed = context, False

    def is_closed(self):
        return self.closed

    def close(self):
        self.closed = True


class MetroWalks(unittest.TestCase):
    def test_timeout_discards_the_player_before_another_walk(self):
        page = Page()
        page.wait_for_function = mock.Mock(side_effect=metro_walks.PlaywrightTimeout('late'))
        result = metro_walks.timed(page, 'walk', {}, 12)
        self.assertFalse(result['ok'])
        self.assertTrue(page.is_closed())

    def test_a_blocked_walk_is_reported_once_and_keeps_the_page(self):
        page = Page()
        page.wait_for_function = mock.Mock()
        stuck = {'ok': False, 'error': 'stuck'}
        page.wait_for_function.return_value.json_value.return_value = stuck
        self.assertEqual(metro_walks.timed(page, 'walk', {}, 12), stuck)
        page.wait_for_function.assert_called_once()
        self.assertFalse(page.is_closed())


class Context:
    def __init__(self, folder):
        self.folder, self.pages, self.closed = Path(folder), [Page(self)], False

    def new_page(self):
        self.pages.append(Page(self))
        return self.pages[-1]

    def close(self):
        self.closed = True


class KeptShaders(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.folder = Path(temporary.name)
        self.pw = mock.Mock()
        self.pw.chromium.executable_path = 'chrome.exe'
        self.pw.chromium.launch_persistent_context.side_effect = lambda folder, **_: Context(folder)

    def kept(self):
        kept = browser.Kept(self.pw, self.folder)
        self.addCleanup(kept.close)
        return kept

    def test_only_the_shaders_outlive_a_run(self):
        shaders = self.folder / '0' / browser.SHADERS
        shaders.mkdir(parents=True)
        (shaders / 'data_0').write_text('compiled')
        saves = self.folder / '0/Default/Local Storage'
        saves.mkdir()
        (saves / 'save').write_text('an old game')
        (self.folder / '0/Local State').write_text('settings')
        self.kept().new_page()
        left = {path.relative_to(self.folder / '0').as_posix() for path in (self.folder / '0').rglob('*')}
        self.assertEqual(left, {'Default', browser.SHADERS, browser.SHADERS + '/data_0'})

    def test_two_runs_never_share_a_profile(self):
        first, second = self.kept(), self.kept()
        one, other = first.new_page(), second.new_page()
        self.assertNotEqual(one.context.folder, other.context.folder)
        first.close()
        self.assertTrue(one.context.closed)
        self.assertEqual(self.kept().new_page().context.folder, one.context.folder)

    def test_a_second_page_beside_the_first_gets_the_ordinary_browser(self):
        kept = self.kept()
        first = kept.new_page()
        self.pw.chromium.launch.assert_not_called()
        self.assertIs(kept.new_page(), self.pw.chromium.launch().new_page())
        first.close()
        self.assertIsInstance(kept.new_page(), Page)
        self.assertTrue(first.context.closed)


class WithoutWebGPU(unittest.TestCase):
    def open(self, *apis):
        page = mock.Mock()
        answers = iter(apis)
        page.evaluate.side_effect = lambda script, *_: next(answers) if 'display.api' in script else None
        client = mock.Mock()
        client.new_page.return_value = page
        with mock.patch.multiple(immersion, install=mock.DEFAULT, expose_player=mock.DEFAULT, keep_step=mock.DEFAULT), \
                mock.patch.dict('os.environ'):
            immersion.os.environ.pop('FALLBACK', None)
            return page, immersion.open_game(client, 'http://game', [], 640)

    def test_a_picture_is_never_taken_with_the_fallback(self):
        page, opened = self.open('WebGL 2', 'WebGPU')
        self.assertIs(page, opened)
        self.assertEqual(page.goto.call_count, 2)
        with self.assertRaisesRegex(SystemExit, 'WebGL 2'):
            self.open('WebGL 2', 'WebGL 2')
