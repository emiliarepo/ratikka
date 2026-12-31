from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from threading import Event, Thread
from time import sleep, time
import unittest
from unittest import mock

from qa import turn


class Turns(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.folder = Path(temporary.name)
        self.order = []
        self.free = mock.patch.object(turn, 'free', return_value=99).start()
        self.addCleanup(mock.patch.stopall)

    def join(self, name, leave, urgent=False, kind='browser', room=lambda: False, alone=False):
        def go():
            with turn.turn(self.folder, kind, urgent, room, .01, alone):
                self.order.append(name)
                leave.wait(5)
        thread = Thread(target=go)
        line = self.folder / kind
        drawn = len(list(line.glob('*')))
        thread.start()
        self.addCleanup(thread.join)
        self.addCleanup(leave.set)
        until = time() + 10
        while len(list(line.glob('*'))) == drawn and name not in self.order and time() < until:
            sleep(.01)
        sleep(.08)
        return thread

    def expect(self, order):
        """A busy computer may take its time, so wait for the order before looking at it."""
        until = time() + 10
        while self.order != order and time() < until:
            sleep(.01)
        self.assertEqual(self.order, order)

    def test_first_come_first_served_and_urgent_goes_ahead(self):
        first, rest = Event(), Event()
        rest.set()
        self.join('first', first, alone=True)
        waiting = [self.join('second', rest, alone=True), self.join('third', rest, alone=True), self.join('urgent', rest, urgent=True, alone=True)]
        self.expect(['first'])
        first.set()
        for thread in waiting:
            thread.join()
        self.expect(['first', 'urgent', 'second', 'third'])
        self.assertEqual(list((self.folder / 'browser').iterdir()), [])

    @mock.patch.object(turn, 'PATIENCE', .05)
    def test_who_has_waited_long_goes_before_a_new_urgent_job(self):
        first, rest = Event(), Event()
        rest.set()
        self.join('first', first, alone=True)
        waiting = [self.join('old', rest, alone=True), self.join('urgent', rest, urgent=True, alone=True)]
        first.set()
        for thread in waiting:
            thread.join()
        self.expect(['first', 'old', 'urgent'])

    @mock.patch.dict(turn.SLOTS, browser=(2, 3))
    def test_more_run_side_by_side_only_with_room(self):
        leave = Event()
        for name in 'abc':
            self.join(name, leave, kind='heavy')
        self.expect(['a', 'b'])
        # Browsers have a line of their own, with two places and one more while there is room.
        for name in 'def':
            self.join(name, leave)
        self.expect(['a', 'b', 'd', 'e'])
        self.join('g', leave, urgent=True, room=lambda: True)
        self.expect(['a', 'b', 'd', 'e', 'g'])

    @mock.patch.dict(turn.SLOTS, browser=(3, 3))
    def test_short_memory_holds_back_the_third_browser_and_a_build_beside_three(self):
        self.free.return_value = turn.LOW - .1
        leave, first = Event(), Event()
        self.join('a', first)
        self.join('b', leave)
        self.expect(['a', 'b'])
        waiting = [self.join('third', leave), self.join('short', leave, kind='quick')]
        self.join('build', leave, kind='build')
        self.expect(['a', 'b', 'build'])
        waiting.append(self.join('second build', leave, kind='build'))
        self.expect(['a', 'b', 'build'])
        self.free.return_value = turn.LOW
        leave.set()
        for thread in waiting:
            thread.join()
        self.assertEqual(sorted(self.order[3:]), ['second build', 'short', 'third'])

    def test_with_no_memory_the_line_still_moves(self):
        self.free.return_value = 0
        first, rest = Event(), Event()
        self.join('a', first)
        self.join('b', rest)
        third = self.join('third', rest, kind='quick')
        self.expect(['a', 'b'])
        first.set()
        self.expect(['a', 'b', 'third'])
        rest.set()
        third.join()

    def test_free_memory_is_a_number_of_gigabytes(self):
        mock.patch.stopall()
        self.assertTrue(0 < turn.free() < 4096)

    def test_a_build_inside_another_turn_waits_for_nobody(self):
        with mock.patch.dict('os.environ', RATIKKA_TURN='browser'), mock.patch.object(turn, 'turn', side_effect=AssertionError):
            self.assertEqual(turn.work(self.folder, 'build', ['sh', '-c', 'exit 4']), 4)

    def test_a_short_turn_is_ended(self):
        with mock.patch.object(turn, 'QUICK', .3):
            self.assertEqual(turn.work(self.folder, 'quick', ['sh', '-c', 'sleep 20']), 124)

    def test_who_measures_time_runs_alone(self):
        first, measure, rest = Event(), Event(), Event()
        self.join('first', first)
        self.join('measure', measure, alone=True)
        # Nobody passes the one who waits to be alone.
        self.join('last', rest, room=lambda: True)
        self.expect(['first'])
        first.set()
        sleep(.1)
        self.expect(['first', 'measure'])
        measure.set()
        sleep(.1)
        self.expect(['first', 'measure', 'last'])

    def test_a_killed_job_does_not_block_the_line(self):
        hold = ('import sys,time;from pathlib import Path;from qa.turn import turn\n'
                'with turn(Path(sys.argv[1]),"browser"):print("in",flush=True);time.sleep(60)')
        child = subprocess.Popen([sys.executable, '-c', hold, str(self.folder)], stdout=subprocess.PIPE, text=True)
        self.addCleanup(child.stdout.close)
        self.assertEqual(child.stdout.readline(), 'in\n')
        done = Event()
        done.set()
        after = self.join('after', done, alone=True)
        self.expect([])
        child.kill()
        child.wait()
        after.join(5)
        self.expect(['after'])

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
