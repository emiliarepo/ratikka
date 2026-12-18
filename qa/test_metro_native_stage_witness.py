"""Keep viewport proofs from collapsing into preserved JS object checks."""
from copy import deepcopy
from unittest import TestCase, main

from metro_native_stage_witness import require_native_progress, require_native_stage

PHASES=('streetStart','in-upper','in-middle','in-stair','platform',
        'out-stair','out-middle','out-upper','streetReturn')

def receipt():
    return dict(defaultClears=0,emerges=0,replaced=0,clockMismatch=0,
      phases={k:dict(stage=2,metro=0,foreign=0,hidden=0,room=0 if k.startswith('street') else 2,depth=2)
              for k in PHASES})

class Witness(TestCase):
    def test_positive_path(self):
        full=receipt()
        self.assertIs(require_native_stage(full),full)

    def test_inbound_checkpoint_never_counts_as_a_round_trip(self):
        partial=receipt()
        del partial['phases']['streetReturn']
        require_native_progress(partial)
        with self.assertRaises(AssertionError):
            require_native_stage(partial)

    def test_foreign_pass_is_caught_even_if_objects_and_clocks_match(self):
        full=receipt()
        for kind in ('metro','foreign','hidden'):
            bad=deepcopy(full)
            bad['phases']['in-stair'][kind]=1
            with self.assertRaises(AssertionError):
                require_native_progress(bad)

    def test_no_platform_draw_or_missing_depth_are_not_native_evidence(self):
        full=receipt()
        bad=deepcopy(full)
        bad['phases']['platform'].update(stage=0,room=0)
        with self.assertRaises(AssertionError):
            require_native_stage(bad)
        bad=deepcopy(full)
        bad['phases']['platform']['depth']=0
        with self.assertRaises(AssertionError):
            require_native_stage(bad)

if __name__=='__main__':
    main()
