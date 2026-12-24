"""Settings for all tests."""
import os

# Some tests replace a rule, which the key of a kept result cannot see. So no test may use or fill the stage cache.
os.environ['RATIKKA_STAGE_CACHE'] = ''
