from pathlib import Path
import os
from tempfile import TemporaryDirectory
import unittest

from qa.worktrees import parse, reasons, scan


def tree(path, **more):
    return {'path': path, 'locked': False, 'links': set(), 'days': 9, 'unsaved': 0, 'pushed': True, **more}


class Worktrees(unittest.TestCase):
    def test_reads_the_list_of_git(self):
        rows = parse('worktree /a\nHEAD 12\nbranch refs/heads/main\n\nworktree /b c\nHEAD 34\ndetached\nlocked\n')
        self.assertEqual([(r['path'], r['branch'], r['locked']) for r in rows], [('/a', 'main', False), ('/b c', '', True)])

    def test_offers_only_what_nobody_needs(self):
        self.assertEqual(reasons(tree('/w/a'), [], set(), 1), [])
        for change, word in (({'unsaved': 2}, 'unsaved'), ({'pushed': False}, 'only here'), ({'days': .5}, 'touched'),
                             ({'locked': True}, 'locked')):
            self.assertIn(word, ' '.join(reasons(tree('/w/a', **change), [], set(), 1)))
        self.assertEqual(reasons(tree('/w/a'), [], {'/w/a/web'}, 1), ['process running'])
        self.assertEqual(reasons(tree('/w/a'), [], {'/w/ab'}, 1), [])
        self.assertEqual(reasons(tree('/w/a'), [tree('/w/b', links={'/w/a/city'})], set(), 1), ['linked from b'])
        self.assertEqual(reasons(tree('/w/a'), [tree('/w/a/.local/c')], set(), 1), ['holds c'])

    def test_a_chain_of_links_needs_every_step(self):
        with TemporaryDirectory() as folder:
            root = Path(folder).resolve()
            for name in ('one', 'two', 'three/city'):
                (root / name).mkdir(parents=True)
            os.symlink(root / 'three/city', root / 'two/city')
            os.symlink('../two/city', root / 'one/city')
            self.assertEqual(scan(root / 'one')[1], {str(root / 'two/city'), str(root / 'three/city')})


if __name__ == '__main__':
    unittest.main()
