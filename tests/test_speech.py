import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from media.score import speech
from scripts import package_site


class Speech(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.output = self.root/speech.OUTPUT
        patcher = patch.object(package_site, 'ROOT', self.root)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.git('init', '-q')
        for name in speech.SOURCES:
            file = self.root/'media/score'/name
            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_text('reviewed')
        self.commit('before speech')
        for group, manifest, row in [
            ('stops', 'manifest.json', dict(id='H0001', codes=['H0001'], fi='A', sv='B',
                                            path='clips/H0001.mp3', sha256=speech.digest(b'stop'))),
            ('voices', 'inventory.json', dict(id='bird-fi', role='bird', lang='fi', cue=0.1,
                                              dialogue='A', subtitle='B', mp3=speech.digest(b'voice'))),
        ]:
            folder = self.root/'.local'/group
            (folder/'clips').mkdir(parents=True)
            (folder/'clips'/(row['id']+'.mp3')).write_bytes(group[:-1].encode())
            (folder/manifest).write_text(json.dumps({'clips': [dict(row, duration=2, seed='private')]}))
        (self.root/speech.LOCK).write_text(json.dumps(speech.review(self.root)))
        self.commit('reviewed')

    def git(self, *args):
        return subprocess.check_output(['git', *args], cwd=self.root)

    def commit(self, message):
        self.git('add', 'media/score')
        self.git('-c', 'user.name=Test', '-c', 'user.email=test@example.org',
                 'commit', '-qm', message)

    def test_optional_and_revision(self):
        self.assertEqual(list(package_site.speech('HEAD')), [])
        speech.install(self.root)
        self.assertEqual(list(package_site.speech('HEAD~')), [])
        (self.root/'media/score/voices/lines.tsv').write_text('new')
        self.commit('changed dialogue')
        with self.assertRaises(ValueError):
            list(package_site.speech('HEAD'))
        self.assertEqual(len(dict(package_site.speech('HEAD~'))), 3)

    def test_allowlist(self):
        speech.install(self.root)
        for name in ('voices/old.mp3', 'audition.mp3', 'master.wav', 'model.onnx', 'inventory.json'):
            (self.output/name).write_bytes(b'private')
        files = dict(package_site.speech('HEAD'))
        self.assertEqual(set(files), {'audio/speech/'+name for name in
                                     ('index.json', 'stops/H0001.mp3', 'voices/bird-fi.mp3')})
        self.assertNotIn(b'private', b''.join(files.values()))
        self.assertEqual(json.loads(files['audio/speech/index.json'])['voices'][0]['cue'], 0.1)

    def test_missing_tampered_and_symlink(self):
        speech.install(self.root)
        clip = self.output/'voices/bird-fi.mp3'
        clip.write_bytes(b'bad')
        with self.assertRaises(ValueError):
            list(package_site.speech('HEAD'))
        clip.unlink()
        with self.assertRaises(ValueError):
            list(package_site.speech('HEAD'))
        clip.symlink_to(self.root/'.local/voices/clips/bird-fi.mp3')
        with self.assertRaises(ValueError):
            list(package_site.speech('HEAD'))
        with self.assertRaises(ValueError):
            speech.install(self.root)

    def test_changed_input_and_index(self):
        speech.install(self.root)
        (self.root/'.local/voices/clips/bird-fi.mp3').write_bytes(b'tampered')
        with self.assertRaises(ValueError):
            speech.install(self.root)
        (self.output/'index.json').write_bytes(b'private')
        with self.assertRaises(ValueError):
            list(package_site.speech('HEAD'))

    def test_unsafe_input_and_changed_metadata(self):
        manifest = self.root/'.local/stops/manifest.json'
        data = json.loads(manifest.read_bytes())
        for field, value in [('path', '../audition.mp3'), ('id', '../a'), ('fi', 'private')]:
            row = dict(data['clips'][0], **{field: value})
            manifest.write_text(json.dumps({'clips': [row]}))
            with self.assertRaises(ValueError):
                speech.install(self.root)
        self.assertFalse(self.output.exists())
