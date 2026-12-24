from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from threading import Event, Thread
from time import sleep
import unittest
from unittest import mock

from qa import turn


class Turns(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.folder = Path(temporary.name)
        self.order = []

    def join(self, name, leave, urgent=False, kind='browser', room=lambda: False):
        def go():
            with turn.turn(self.folder, kind, urgent, room, .01):
                self.order.append(name)
                leave.wait(5)
        thread = Thread(target=go)
        thread.start()
        self.addCleanup(thread.join)
        self.addCleanup(leave.set)
        sleep(.08)
        return thread

    def test_first_come_first_served_and_urgent_goes_ahead(self):
        first, rest = Event(), Event()
        rest.set()
        self.join('first', first)
        waiting = [self.join('second', rest), self.join('third', rest), self.join('urgent', rest, urgent=True)]
        self.assertEqual(self.order, ['first'])
        first.set()
        for thread in waiting:
            thread.join()
        self.assertEqual(self.order, ['first', 'urgent', 'second', 'third'])
        self.assertEqual(list((self.folder / 'browser').iterdir()), [])

    def test_more_run_side_by_side_only_with_room(self):
        leave = Event()
        for name in 'abc':
            self.join(name, leave, kind='heavy')
        self.assertEqual(self.order, ['a', 'b'])
        # Browsers have a line of their own, with one place and two more while there is room.
        self.join('d', leave, room=lambda: True)
        self.join('e', leave, room=lambda: True)
        self.assertEqual(self.order, ['a', 'b', 'd', 'e'])
        (self.folder / 'alone').touch()
        self.join('f', leave, room=lambda: True)
        self.assertEqual(self.order, ['a', 'b', 'd', 'e'])

    def test_a_killed_job_does_not_block_the_line(self):
        hold = ('import sys,time;from pathlib import Path;from qa.turn import turn\n'
                'with turn(Path(sys.argv[1]),"browser"):print("in",flush=True);time.sleep(60)')
        child = subprocess.Popen([sys.executable, '-c', hold, str(self.folder)], stdout=subprocess.PIPE, text=True)
        self.addCleanup(child.stdout.close)
        self.assertEqual(child.stdout.readline(), 'in\n')
        done = Event()
        done.set()
        after = self.join('after', done)
        self.assertEqual(self.order, [])
        child.kill()
        child.wait()
        after.join(5)
        self.assertEqual(self.order, ['after'])

    def test_the_command_keeps_its_answer_and_the_wait_is_recorded(self):
        self.assertEqual(turn.work(self.folder, 'heavy', ['sh', '-c', 'exit 3']), 3)
        self.assertIn('"code": 3', (self.folder / 'log.jsonl').read_text())
        with self.assertRaises(SystemExit):
            with mock.patch.dict('os.environ', RATIKKA_TURN='heavy'):
                turn.work(self.folder, 'browser', ['true'])


if __name__ == '__main__':
    unittest.main()
