"""Which city a tool may change. It needs no packages, as the jobs that pack the site have none."""
from pathlib import Path


def own_city(text):
    """A city that a tool may change in place. A link would change the city of somebody else."""
    path = Path(text)
    if path.is_symlink():
        raise ValueError
    return path
