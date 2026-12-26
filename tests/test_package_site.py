import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from urllib.parse import urlsplit

from PIL import Image

from scripts import package_site


STAGE_IMPORT = b"import {Fleet, loadOperatorMark, loadValmet} from './fleet.js';\n"


def _player_source(pieces):
    entries = ',\n'.join(f"  {piece}:['Title','2:00',-19]" for piece in pieces)
    return f'export const tracks={{\n{entries}\n}} as const\n'.encode()


class PublicSitePackage(unittest.TestCase):
    def test_share_preview_is_available_without_scripts(self):
        fields = {}

        class Preview(HTMLParser):
            def handle_starttag(self, tag, attrs):
                row = dict(attrs)
                if tag == 'meta':
                    fields[row.get('property', row.get('name'))] = row.get('content')
                if tag == 'link' and row.get('rel') == 'canonical':
                    fields['canonical'] = row.get('href')

        web = package_site.ROOT / 'web'
        Preview().feed((web / 'landing/index.html').read_text().split('</head>')[0])
        self.assertEqual(fields['og:url'], fields['canonical'])
        self.assertEqual(fields['og:url'], 'https://ratikka.emiliarepo.dev/')
        self.assertEqual(fields['twitter:card'], 'summary_large_image')
        for field in ('title', 'image', 'image:alt', 'description'):
            self.assertTrue(fields['og:' + field])
            self.assertEqual(fields['og:' + field], fields['twitter:' + field])
        self.assertEqual(fields['og:description'], fields['description'])
        self.assertTrue(fields['og:image'].startswith(fields['canonical']))
        art = web / urlsplit(fields['og:image']).path.lstrip('/')
        self.assertLess(art.stat().st_size, 1_000_000)
        with Image.open(art) as image:
            self.assertEqual(image.size, (1200, 630))
            self.assertEqual(image.size, tuple(int(fields['og:image:' + s]) for s in ('width', 'height')))
            self.assertEqual(Image.MIME[image.format], fields['og:image:type'])
            image.verify()

    def test_soundtrack_matches_the_player_of_the_selected_revision(self):
        pieces = ('tango', 'metro', 'bay')
        files = {f'web/audio/tracks/{key}.mp3': b'ID3' + key.encode() for key in pieces}

        def git(*args):
            if args[0] == 'ls-tree':
                self.assertIn('release', args)
                return '\n'.join(sorted(files)).encode()
            revision, path = args[1].split(':', 1)
            self.assertEqual((args[0], revision), ('show', 'release'))
            return _player_source(pieces) if path == 'src/audio/score.ts' else files[path]

        with patch.object(package_site, 'git', side_effect=git):
            self.assertEqual({'web/' + name: data for name, data in package_site.soundtrack('release')}, files)
            files['web/audio/tracks/unknown.mp3'] = b'ID3'
            with self.assertRaisesRegex(ValueError, 'inventory: unknown.mp3'):
                list(package_site.soundtrack('release'))
            del files['web/audio/tracks/unknown.mp3']
            files['web/audio/tracks/metro.mp3'] = b'<html>'
            with self.assertRaisesRegex(ValueError, 'Invalid score asset metro.mp3'):
                list(package_site.soundtrack('release'))
            del files['web/audio/tracks/metro.mp3']
            with self.assertRaisesRegex(ValueError, 'inventory: metro.mp3'):
                list(package_site.soundtrack('release'))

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
                extras = ('piers.rc', 'traffic.rc', 'walkers.rc', 'marine.rc', 'metro.rc')
                meta = {'partial': False, 'extras': extras, 'cells': []}
                for name in (*package_site.BUNDLES, *extras):
                    (city / name).write_bytes(json.dumps(meta).encode() if name == 'city.json' else b'asset')
                for name in ('LICENSE', 'build/three.nodes.js'):
                    path = root / 'web' / 'vendor' / name
                    path.parent.mkdir(parents=True, exist_ok=True)
                    path.write_bytes(b'vendor')
                stage = STAGE_IMPORT + b'await Promise.all([loadOperatorMark().catch(() => false)]);'
                tracked = {'package.json': b'{}', 'web/index.html': b'<!doctype html>', 'web/old-qa/test.js': b'test',
                           'web/identity/ratikka-helsinki.png': b'illustration'}
                modules = [('render/sample.js', b'export {};'), ('quays/test.js', b'test')]
                if generated:
                    modules.extend([('scene/stage.js', stage), ('scene/metro-client.js', b'export {};')])
                else:
                    tracked['web/scene/stage.js'] = stage

                def git(*args):
                    if args[0] == 'rev-parse':
                        return b'fixture\n'
                    if args[0] == 'ls-tree':
                        return '\n'.join(k for k in tracked if k.startswith('web/')).encode()
                    if args[0] == 'show':
                        return tracked[args[1].split(':', 1)[1]]
                    raise AssertionError(args)

                with (
                    patch.object(package_site, 'ROOT', root),
                    patch.object(package_site, 'git', git),
                    patch.object(package_site, 'compiled_modules', lambda _: iter(modules)),
                    patch.object(package_site, 'soundtrack', lambda _: ()),
                ):
                    package_site.assemble(destination, 'fixture')
                dist = destination / 'dist'
                self.assertEqual((dist / 'city/metro.rc').is_file(), generated)
                metadata = json.loads((dist / 'city/city.json').read_bytes())
                self.assertEqual('metro.rc' in metadata['extras'], generated)
                self.assertFalse(list(dist.rglob('test.js')))
                self.assertTrue((dist / 'vendor' / 'build' / 'three.nodes.js').is_file())
                self.assertTrue((dist / 'render' / 'sample.js').is_file())
                self.assertEqual((dist / 'scene' / 'stage.js').read_bytes(), package_site.public_stage(stage))
                self.assertEqual((dist / 'identity' / 'ratikka-helsinki.png').read_bytes(), b'illustration')


if __name__ == '__main__':
    unittest.main()


class ModuleSources(unittest.TestCase):
    def test_committed_tree_is_packagable(self):
        modules = set(package_site.module_sources('HEAD'))
        self.assertIn('src/scene/stage.ts', modules)
        self.assertTrue(all(name.endswith('.ts') for name in modules))

    def test_station_notes_are_not_runtime_modules(self):
        tree = b'src/metro/example/README.md\nsrc/metro/example/index.ts\n'
        with patch.object(package_site, 'git', return_value=tree):
            self.assertEqual(list(package_site.module_sources('HEAD')), ['src/metro/example/index.ts'])
        with patch.object(package_site, 'git', return_value=tree+b'src/unexpected.js\n'):
            with self.assertRaisesRegex(ValueError, 'Unexpected source type'):
                list(package_site.module_sources('HEAD'))

    def test_headers_cache_versioned_city_and_woff2_fonts(self):
        self.assertIn('/city/r/*\n  Cache-Control: public, max-age=31536000, immutable', package_site.CLOUDFLARE_HEADERS)
        self.assertIn('/identity/fonts/*\n  Cache-Control: public, max-age=31536000, immutable', package_site.CLOUDFLARE_HEADERS)
        html = (package_site.ROOT / 'web/index.html').read_text()
        self.assertIn('Manrope.woff2', html)
        self.assertIn('Finlandica.woff2', html)
        self.assertNotIn('.ttf', html)
