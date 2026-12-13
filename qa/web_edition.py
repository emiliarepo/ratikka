"""Verify the exact deployed static assets, attribution and portable city data."""
import argparse
from contextlib import nullcontext
from pathlib import Path
import tarfile

from browser import ROOT, OUT, serve, chromium
import play


def check(url, directory, browser, profile):
    artifacts=OUT/'web-edition'
    artifacts.mkdir(parents=True,exist_ok=True)
    page=browser.new_page(viewport={'width':1024,'height':920},accept_downloads=True)
    page.goto(url.rstrip('/')+'/data.html')
    page.wait_for_selector('#save:enabled')
    page.screenshot(path=artifacts/'map-rights.png')
    with page.expect_download(timeout=180000) as download:
        page.click('#save')
    archive=artifacts/'ratikka-helsinki.tar'
    download.value.save_as(archive)
    with tarfile.open(archive,mode='r:') as data:
        names=set(data.getnames())
        assert 'vehicle-mark.json' not in names and 'README.txt' in names
        credit=data.extractfile('README.txt').read().decode()
        assert 'https://opendatacommons.org/licenses/odbl/1-0/' in credit
        assert '© OpenStreetMap contributors' in credit
        for name in names-{'README.txt'}:
            assert not name.startswith('/') and '..' not in name.split('/')
            assert data.extractfile(name).read()==(directory/'city'/name).read_bytes(),name
        expected={str(f.relative_to(directory/'city')) for f in (directory/'city').rglob('*') if f.is_file()}
        assert names==expected|{'README.txt'},names^expected
        print(len(expected),'exact matches to static payload, plus README')
    page.close()
    play.OUT=artifacts
    play.exercise(browser,url,profile)


if __name__=='__main__':
    args=argparse.ArgumentParser(description=__doc__)
    args.add_argument('dist',type=Path)
    args.add_argument('--url')
    args.add_argument('--profile',default='desktop',choices=('desktop','portrait','landscape'))
    opts=args.parse_args()
    base=nullcontext(opts.url.rstrip('/')) if opts.url else serve(opts.dist.resolve())
    with base as server,chromium() as client:
        check(server,opts.dist,client,opts.profile)
