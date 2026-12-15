import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from scripts import package_site


STAGE_IMPORT = b"import {Fleet, loadOperatorMark, loadValmet} from './fleet.js';\n"


class PublicSitePackage(unittest.TestCase):
    def test_soundtrack_requires_complete_verified_inventory(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            tracks = root/'web/audio/tracks'
            tracks.mkdir(parents=True)
            index = root/'.local/score/take.json'
            index.parent.mkdir(parents=True)
            output = {}
            for key in ('menu','bay','city','night','dawn','arcade','lamps','ferry'):
                path = tracks/(key+'.mp3')
                path.write_bytes(b'ID3'+key.encode())
                output[path.name] = hashlib.sha256(path.read_bytes()).hexdigest()
            ledger = dict(composition=hashlib.sha256(b'source'*3).hexdigest(),output=output)
            index.write_text(json.dumps(ledger))
            with patch.object(package_site,'ROOT',root), patch.object(package_site,'git',return_value=b'source'):
                self.assertEqual(set(dict(package_site.soundtrack('HEAD'))),
                                 {'audio/tracks/'+name for name in output})
                (tracks/'lamps.mp3').write_bytes(b'ID3wrong')
                with self.assertRaisesRegex(ValueError,'Unverified'):
                    list(package_site.soundtrack('HEAD'))
                del output['lamps.mp3']
                index.write_text(json.dumps(ledger))
                with self.assertRaisesRegex(ValueError,'inventory'):
                    list(package_site.soundtrack('HEAD'))

    def test_operator_mark_is_removed_from_old_and_emitted_stage_code(self):
        for call in (
            b'loadOperatorMark().catch(()=>false)',
            b'loadOperatorMark().catch(() => false)',
            b'loadOperatorMark ( ).catch( (\n) => false )',
        ):
            with self.subTest(call=call):
                source = STAGE_IMPORT + b'await Promise.all([loadValmet(),' + call + b']);'
                self.assertEqual(package_site.public_stage(source), (
                    b"import {Fleet, loadValmet} from './fleet.js';\n"
                    b'await Promise.all([loadValmet(),false]);'))

    def test_unmarked_stage_unchanged_and_unknown_loader_forms_refused(self):
        unchanged = b"import {Fleet} from './fleet.js';"
        self.assertEqual(package_site.public_stage(unchanged), unchanged)
        for new_form in (
            b'loadOperatorMark().then(showMark)',
            b'loadOperatorMark().catch(() => false); loadOperatorMark()',
            b'component.loadOperatorMark().catch(() => false)',
        ):
            with self.subTest(new_form=new_form):
                with self.assertRaisesRegex(ValueError, 'operator mark loader'):
                    package_site.public_stage(STAGE_IMPORT + new_form)

    def test_tracked_and_compiled_modules_share_the_public_package_filters(self):
        for generated in (False, True):
            with self.subTest(generated=generated), TemporaryDirectory() as work:
                root, destination = Path(work) / 'repo', Path(work) / 'staging'
                city = root / 'web' / 'city'
                city.mkdir(parents=True)
                extras = ('piers.rc', 'traffic.rc', 'walkers.rc', 'marine.rc')
                meta = {'partial': False, 'extras': extras, 'cells': []}
                for name in (*package_site.BUNDLES, *extras):
                    (city / name).write_bytes(json.dumps(meta).encode() if name == 'city.json' else b'asset')
                for name in package_site.VENDOR:
                    path = root / 'web' / 'vendor' / name
                    path.parent.mkdir(parents=True, exist_ok=True)
                    path.write_bytes(b'vendor')
                stage = STAGE_IMPORT + b'await Promise.all([loadOperatorMark().catch(() => false)]);'
                tracked = {'web/index.html': b'<!doctype html>', 'web/old-qa/test.js': b'test'}
                modules = [('view/scene.js', b'export {};'), ('quays/test.js', b'test')]
                if generated:
                    modules.append(('view/stage.js', stage))
                else:
                    tracked['web/view/stage.js'] = stage

                def git(*args):
                    if args[0] == 'rev-parse':
                        return b'fixture\n'
                    if args[0] == 'ls-tree':
                        return '\n'.join(tracked).encode()
                    if args[0] == 'show':
                        return tracked[args[1].split(':', 1)[1]]
                    raise AssertionError(args)

                with (
                    patch.object(package_site, 'ROOT', root),
                    patch.object(package_site, 'git', git),
                    patch.object(package_site, 'compiled_modules', lambda _: iter(modules)),
                    patch.object(package_site, 'soundtrack', lambda _: ()),
                ):
                    package_site.assemble(destination, 'appgprj_test', 'fixture')
                dist = destination / 'dist'
                self.assertFalse(list(dist.rglob('test.js')))
                self.assertTrue((dist / 'view' / 'scene.js').is_file())
                self.assertEqual((dist / 'view' / 'stage.js').read_bytes(), package_site.public_stage(stage))


if __name__ == '__main__':
    unittest.main()
