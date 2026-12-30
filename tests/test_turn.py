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

    def join(self, name, leave, urgent=False, kind='browser', room=lambda: False, alone=False):
        def go():
            with turn.turn(self.folder, kind, urgent, room, .01, alone):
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
        self.join('first', first, alone=True)
        waiting = [self.join('second', rest, alone=True), self.join('third', rest, alone=True), self.join('urgent', rest, urgent=True, alone=True)]
        self.assertEqual(self.order, ['first'])
        first.set()
        for thread in waiting:
            thread.join()
        self.assertEqual(self.order, ['first', 'urgent', 'second', 'third'])
        self.assertEqual(list((self.folder / 'browser').iterdir()), [])

    @mock.patch.dict(turn.SLOTS, browser=(2, 3))
    def test_more_run_side_by_side_only_with_room(self):
        leave = Event()
        for name in 'abc':
            self.join(name, leave, kind='heavy')
        self.assertEqual(self.order, ['a', 'b'])
        # Browsers have a line of their own, with two places and one more while there is room.
        for name in 'def':
            self.join(name, leave)
        self.assertEqual(self.order, ['a', 'b', 'd', 'e'])
        self.join('g', leave, urgent=True, room=lambda: True)
        self.assertEqual(self.order, ['a', 'b', 'd', 'e', 'g'])

    def test_who_measures_time_runs_alone(self):
        first, measure, rest = Event(), Event(), Event()
        self.join('first', first)
        self.join('measure', measure, alone=True)
        # Nobody passes the one who waits to be alone.
        self.join('last', rest, room=lambda: True)
        self.assertEqual(self.order, ['first'])
        first.set()
        sleep(.1)
        self.assertEqual(self.order, ['first', 'measure'])
        measure.set()
        sleep(.1)
        self.assertEqual(self.order, ['first', 'measure', 'last'])

    def test_a_killed_job_does_not_block_the_line(self):
        hold = ('import sys,time;from pathlib import Path;from qa.turn import turn\n'
                'with turn(Path(sys.argv[1]),"browser"):print("in",flush=True);time.sleep(60)')
        child = subprocess.Popen([sys.executable, '-c', hold, str(self.folder)], stdout=subprocess.PIPE, text=True)
        self.addCleanup(child.stdout.close)
        self.assertEqual(child.stdout.readline(), 'in\n')
        done = Event()
        done.set()
        after = self.join('after', done, alone=True)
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

    def test_flags_stand_before_or_behind_the_kind(self):
        for words in (['browser', '--alone', '--urgent', 'ls', '--alone'], ['--alone', '--urgent', 'browser', 'ls', '--alone']):
            with mock.patch.object(turn, 'home', return_value=self.folder), mock.patch.object(turn, 'work', return_value=0) as work:
                with self.assertRaises(SystemExit):
                    turn.main(words)
            work.assert_called_once_with(self.folder, 'browser', ['ls', '--alone'], True, True)


if __name__ == '__main__':
    unittest.main()
