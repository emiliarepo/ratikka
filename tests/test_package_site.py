import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import re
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
        rules = []
        pattern, headers = None, []
        for line in package_site.CLOUDFLARE_HEADERS.splitlines():
            if not line.strip():
                continue
            if not line[0].isspace():
                if pattern is not None:
                    rules.append((pattern, headers))
                pattern, headers = line.strip(), []
            elif ':' in line:
                k, v = line.strip().split(':', 1)
                headers.append((k.strip().lower(), v.strip()))
        if pattern is not None:
            rules.append((pattern, headers))

        def cache_controls(path):
            matched = []
            for pat, hdrs in rules:
                if pat == '/*' or pat == path or (pat.endswith('*') and path.startswith(pat[:-1])) or (pat.startswith('/*.') and path.endswith(pat[2:])):
                    matched.extend(v for k, v in hdrs if k == 'cache-control')
            return matched

        def max_age(value):
            m = re.search(r'max-age=(\d+)', value)
            return int(m[1]) if m else 0

        # No path may match two Cache-Control rules (Cloudflare joins them into one invalid header).
        sample_paths = [
            '/', '/play/', '/again/', '/data.html', '/city/city.json',
            '/city/r/' + 'a' * 64 + '/city.json', '/city/tiles/0_0.rc',
            '/app/ui-style-12345678.css', '/app/Manrope-12345678.woff2',
            '/identity/fonts/Manrope.woff2', '/identity/ratikka.svg',
            '/ui/style.css', '/landing/page.css', '/materials/colour.ktx2',
            '/prints/ilta.svg', '/vendor/basis/basis_transcoder.js',
        ]
        for path in sample_paths:
            self.assertLessEqual(len(cache_controls(path)), 1, f'Duplicate Cache-Control for {path}')

        # Versioned city and /app/* are immutable; unhashed static paths revalidate.
        self.assertEqual(cache_controls('/city/r/' + 'a' * 64 + '/city.json'), ['public, max-age=31536000, immutable'])
        self.assertEqual(cache_controls('/app/ui-style-12345678.css'), ['public, max-age=31536000, immutable'])
        for unhashed in ('/identity/fonts/Manrope.woff2', '/identity/ratikka.svg', '/ui/style.css',
                         '/landing/page.css', '/materials/colour.ktx2', '/prints/ilta.svg',
                         '/vendor/basis/basis_transcoder.js'):
            for cc in cache_controls(unhashed):
                self.assertLessEqual(max_age(cc), 60, f'Unhashed path {unhashed} cached too long: {cc}')

        # Every rule keeping files longer than 60s (outside legacy media rules) is content-addressed.
        legacy_media = {'/city/tiles/*', '/audio/*', '/adverts/*'}
        for pat, hdrs in rules:
            if pat in legacy_media:
                continue
            for k, v in hdrs:
                if k == 'cache-control' and max_age(v) > 60:
                    self.assertIn(pat, {'/app/*', '/city/r/*'}, f'Long cache on non-hashed rule {pat}: {v}')

        html = (package_site.ROOT / 'web/index.html').read_text()
        self.assertIn('Manrope.woff2', html)
        self.assertIn('Finlandica.woff2', html)
        self.assertNotIn('.ttf', html)

    def test_hash_assets_rewrites_html_css_js_and_desktop_serves_them(self):
        import posixpath
        import runpy
        desktop = runpy.run_path(str(package_site.ROOT / 'desktop/package.py'))
        with TemporaryDirectory() as work:
            root = Path(work)
            site, city, app, here = root / 'site', root / 'city', root / 'app', root / 'here'
            files = {
                'play/index.html': (
                    f'<head><meta name="ratikka-app" content="{"a" * 40}">'
                    f'<meta name="ratikka-city" content="PLACEHOLDER">'
                    '<link rel="icon" href="../identity/icon.svg">'
                    '<link rel="preload" href="../identity/fonts/Manrope.woff2" as="font">'
                    '<link rel="stylesheet" href="../ui/style.css">'
                    '<img src="../identity/ratikka.svg"><script>guard()</script></head>'
                ).encode(),
                'index.html': (
                    '<link rel="stylesheet" href="/landing/style.css">'
                    '<picture><source srcset="/identity/ratikka.svg"><img src="/identity/ratikka-dark.svg"></picture>'
                ).encode(),
                'data.html': b'<link rel="stylesheet" href="/landing/page.css"><img src="/identity/ratikka.svg">',
                'ui/style.css': b"@font-face{src:url(../identity/fonts/Manrope.woff2) format('woff2')}#still{background:url(../identity/menu-portrait.webp)}",
                'identity/menu-portrait.webp': b'portrait',
                'landing/style.css': b"@font-face{src:url(/identity/fonts/Finlandica.woff2) format('woff2')}",
                'landing/page.css': b"@font-face{src:url(/identity/fonts/Manrope.woff2) format('woff2')}",
                'landing/plain.css': b'body{margin:0}',
                'identity/fonts/Manrope.woff2': b'woff2-manrope',
                'identity/fonts/Finlandica.woff2': b'woff2-finlandica',
                'identity/fonts/finlandica-LICENSE.txt': b'ofl',
                'identity/fonts/manrope-LICENSE.txt': b'ofl',
                'materials/LICENSE.txt': b'cc',
                'vendor/LICENSE': b'mit',
                'identity/icon.svg': b'<svg id="i"/>',
                'identity/ratikka.svg': b'<svg id="r"/>',
                'identity/ratikka-dark.svg': b'<svg id="d"/>',
                'app/index-AAAA1111.js': b"plain.href='/landing/plain.css'",
            }
            city_data = {'city.json': b'{}'}
            release = json.dumps({'format': 3, 'files': {k: hashlib.sha256(v).hexdigest() for k, v in city_data.items()}}).encode()
            rev = hashlib.sha256(release).hexdigest()
            files['play/index.html'] = files['play/index.html'].replace(b'PLACEHOLDER', rev.encode())
            for name, data in files.items():
                p = site / name
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_bytes(data)
            for name, data in {**city_data, 'release.json': release}.items():
                p = city / name
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_bytes(data)
            for name in ('main.cjs', 'shell.cjs', 'update.cjs', 'icon.png'):
                p = here / name
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_bytes(b'ok')

            moved = package_site.hash_assets(site)
            self.assertEqual(len(moved), 9)
            self.assertNotIn('landing/plain.css', moved)
            self.assertTrue((site / 'landing/plain.css').is_file())
            # Every file in app/ carries an 8-char content hash, and bundled scripts stay untouched.
            for f in (site / 'app').iterdir():
                self.assertRegex(f.name, r'-[0-9a-fA-F]{8}\.(js|css|woff2|svg|webp)$')
            self.assertEqual((site / 'app/index-AAAA1111.js').read_text(), "plain.href='/landing/plain.css'")
            # Every HTML/CSS link resolves to an existing file.
            for html_rel in ('play/index.html', 'index.html', 'data.html'):
                text = (site / html_rel).read_text()
                for ref in re.findall(r'\b(?:href|src|srcset)="([^"]+)"', text):
                    target = ref.lstrip('/') if ref.startswith('/') else posixpath.normpath(posixpath.join(posixpath.dirname(html_rel), ref))
                    self.assertTrue((site / target).is_file(), f'{html_rel} -> {ref} ({target}) missing')
            for css_path in (site / 'app').glob('*.css'):
                for ref in re.findall(r'url\(([^)]+)\)', css_path.read_text()):
                    ref = ref.strip('\'"')
                    target = ref.lstrip('/') if ref.startswith('/') else posixpath.normpath(posixpath.join('app', ref))
                    self.assertTrue((site / target).is_file(), f'{css_path.name} -> {ref} ({target}) missing')

            # Desktop stage includes all hashed assets referenced by play/index.html and data.html.
            desktop['stage'].__globals__['HERE'] = here
            desktop['stage'](site, city, '2.24.0', app)
            manifest = json.loads((app / 'assets.json').read_text())
            self.assertIn(moved['identity/menu-portrait.webp'], manifest['files'])
            for html_rel in ('play/index.html', 'data.html'):
                text = (app / 'web' / html_rel).read_text()
                for ref in re.findall(r'\b(?:href|src|srcset)="([^"]+)"', text):
                    target = ref.lstrip('/') if ref.startswith('/') else posixpath.normpath(posixpath.join(posixpath.dirname(html_rel), ref))
                    self.assertIn(target, manifest['files'], f'Desktop missing {target} from {html_rel}')
