import gzip
import json
from pathlib import Path
import runpy
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
DESKTOP = runpy.run_path(str(ROOT / 'native' / 'desktop' / 'package.py'))['assemble']
SITE = DESKTOP.__globals__['SITE']
STAGE = (
    b"import {Fleet, loadOperatorMark, loadValmet} from './fleet.js';\n"
    b'await Promise.all([loadOperatorMark().catch(() => false)]);'
)


class DesktopAssets(unittest.TestCase):
    def test_old_revision_launcher_inputs_are_read_from_git_not_the_checkout(self):
        def git(*args):
            if args == ('ls-tree', '-r', '--name-only', 'old', 'tooling/native/desktop/'):
                return b''
            if args[0] == 'show':
                return args[1].encode()
            raise AssertionError(args)

        helper = DESKTOP.__globals__['desktop_modules']
        with patch.dict(DESKTOP.__globals__, SITE=dict(SITE, git=git)):
            modules = helper('old')
        self.assertEqual(modules, {name:f'old:native/desktop/{name}'.encode()
                                   for name in ('main.cjs','shell.cjs','smoke.cjs')})

    def test_desktop_uses_the_same_generated_filters_as_sites(self):
        for generated in (False, True):
            with self.subTest(generated=generated), TemporaryDirectory() as work:
                root = Path(work).resolve()
                here = root / 'native' / 'desktop'
                here.mkdir(parents=True)
                for name in ('main.cjs', 'shell.cjs'):
                    (here / name).write_bytes(b'const fixture=true;')
                local = root / 'web'
                meta = {'version': 1, 'partial': False, 'extras': ['metro.rc'], 'cells': ['0_0']}
                for name in (*SITE['BUNDLES'], 'tiles/0_0.rc', 'metro.rc'):
                    target = local / 'city' / name
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_bytes(json.dumps(meta).encode() if name == 'city.json'
                        else gzip.compress(b'{}') if name.endswith('.rc') else b'asset')
                for name in SITE['VENDOR']:
                    target = local / 'vendor' / name
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_bytes(b'vendor')
                tracked = {
                    'web/index.html': b'<script type="importmap">{}</script>',
                    'web/data.html': b'Credits',
                    'web/identity/fonts/finlandica-LICENSE.txt': b'font',
                    'web/identity/fonts/manrope-LICENSE.txt': b'font',
                    'web/old-qa/test.js': b'legacy QA',
                }
                generated_modules = [('main.js', b'export {};'), ('quays/test.js', b'compiled QA')]
                if generated:
                    generated_modules.extend([('view/stage.js', STAGE), ('metro/client.js', b'export {};')])
                else:
                    tracked['web/view/stage.js'] = STAGE

                def git(*args):
                    if args[0] == 'rev-parse':
                        return b'fixture\n'
                    if args[0] == 'ls-tree':
                        return ''.join(f'100644 blob {path}\t{path}\0' for path in tracked).encode()
                    if args[:2] == ('cat-file', 'blob'):
                        return tracked[args[2]]
                    raise AssertionError(args)

                tracked['web/identity/ratikka-helsinki.png'] = b'preview'
                speech = [('audio/speech/index.json', b'{}'), ('audio/speech/stops/H0001.mp3', b'call')]
                helpers = dict(SITE, git=git, compiled_modules=lambda _: iter(generated_modules), soundtrack=lambda _: (),
                               speech=lambda _: speech)
                def launchers(commit):
                    self.assertEqual(commit, 'fixture')
                    return {name:(here/name).read_bytes() for name in ('main.cjs','shell.cjs')}

                with patch.dict(DESKTOP.__globals__, ROOT=root, HERE=here, SITE=helpers, desktop_modules=launchers):
                    app = DESKTOP('fixture')
                manifest = json.loads(app['assets.json'])['files']
                self.assertFalse(any(name.endswith('/test.js') for name in manifest))
                self.assertEqual('city/metro.rc' in manifest, generated)
                metadata = json.loads(app['web/city/city.json'])
                self.assertEqual('metro.rc' in metadata['extras'], generated)
                self.assertNotIn('city/vehicle-mark.json', manifest)
                self.assertIn('main.js', manifest)
                self.assertEqual(app['web/identity/ratikka-helsinki.png'], b'preview')
                for name, data in speech:
                    self.assertIn(name, manifest)
                    self.assertEqual(app['web/'+name], data)
                self.assertEqual(app['web/view/stage.js'], SITE['public_stage'](STAGE))
                self.assertNotIn(b'loadOperatorMark', app['web/view/stage.js'])


if __name__ == '__main__':
    unittest.main()
