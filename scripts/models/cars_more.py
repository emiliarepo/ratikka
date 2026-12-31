"""The other half of the cars: the taxi, the old saloon, the electric crossover, the old estate and the small round one. cars.py draws them all."""
import cars
from cars import BESIDE, LOOKS, REACH, SHEETS, assembled  # noqa: F401  build.py asks for these


def shapes(levels=2):
    return cars.shapes(levels, range(5, 10))
