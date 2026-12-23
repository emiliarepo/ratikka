"""Put a second build with the WebGPU graphics beside the packaged beta, at /webgpu/.

Only the beta deployment runs this. A released site is packaged without it and so has
neither the page nor the setting that leads there.
"""
import argparse
from pathlib import Path
import shutil

FOLDER = 'webgpu'
MAX_FILES = 5_000  # Pages takes 20,000 files for a site.
TAG = '<meta name="ratikka-graphics" content="{}">'
BACK = ('<p style="position:absolute;left:0;right:0;bottom:max(12px,env(safe-area-inset-bottom));z-index:30;margin:0;'
        'text-align:center"><a href="../play/" style="color:#fcf9eb;font:600 16px sans-serif;padding:14px">'
        'Go back to the usual graphics</a></p>')


def tagged(html, build):
    if html.count('<head>') != 1 or 'name="ratikka-graphics"' in html:
        raise ValueError('Unexpected page head')
    return html.replace('<head>', '<head>\n  ' + TAG.format(build))


def webgpu_page(html):
    """Take the shared scripts, and offer the way back before any script has run."""
    # A game page from /play/ names everything one folder up. Its own files sit beside it here.
    html = html.replace('"../', '"./')
    if './app/' not in html:
        raise ValueError('The WebGPU site is not bundled')
    html = tagged(html, 'webgpu').replace('"./app/', '"../app/')
    for place in ('<div id="load"', '<div id="recovery"'):
        start = html.find(place)
        if start < 0:
            raise ValueError('No place for the way back: ' + place)
        end = html.index('>', start) + 1
        html = html[:end] + '\n    ' + BACK + html[end:]
    return html


def game(site):
    """The game page of a packaged site. Until the branch has the front page, its game is at /."""
    moved = site / 'play/index.html'
    return moved if moved.is_file() else site / 'index.html'


def combine(beta, webgpu):
    """Scripts go to the shared /app/, where the city and the sounds are found as usual.

    Everything is checked before the beta changes, so a failure leaves it as it was.
    """
    page = webgpu_page(game(webgpu).read_text())
    front = tagged(game(beta).read_text(), 'usual')
    if (beta / FOLDER).exists():
        raise ValueError('The beta already has a ' + FOLDER + ' folder')
    shared, own = [], []
    for file in sorted(p for p in webgpu.rglob('*') if p.is_file()):
        name = file.relative_to(webgpu)
        if name.parts[0] == 'app':
            if not (beta / name).exists():
                shared.append(name)
            elif (beta / name).read_bytes() != file.read_bytes():
                raise ValueError('Two different scripts share the name ' + name.as_posix())
        elif name.parts[0] == 'audio':
            if not (beta / name).exists():
                shared.append(name)
        elif name.as_posix() not in ('index.html', 'play/index.html', 'news.html', '404.html', '_headers') and name.parts[0] != 'landing':
            own.append(name)
    count = sum(p.is_file() for p in beta.rglob('*')) + len(shared) + len(own) + 1
    if count > MAX_FILES:
        raise ValueError(f'{count} files are too many')
    for names, folder in ((shared, beta), (own, beta / FOLDER)):
        for name in names:
            (folder / name).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(webgpu / name, folder / name)
    (beta / FOLDER / 'index.html').write_text(page)
    # Last, so the setting only shows once there is something behind it.
    game(beta).write_text(front)
    return count


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('beta', type=Path, help='packaged beta, changed in place')
    parser.add_argument('webgpu', type=Path, help='packaged site of the webgpu branch')
    args = parser.parse_args()
    print(f'{combine(args.beta, args.webgpu)} files with the WebGPU build')
