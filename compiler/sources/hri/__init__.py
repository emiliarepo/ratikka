"""Helsinki Region Infoshare (HRI) acquisition helpers."""
import json
from pathlib import Path


def geojson_files(folder, pattern='*'):
    """The selected layers and their expected hashes, in filename order."""
    glob = f'{pattern}.geojson'
    paths = sorted(folder.glob(glob))
    manifest = folder/'manifest.json'
    if not manifest.is_file():
        return [(path, None) for path in paths]
    rows = json.loads(manifest.read_bytes())['files']
    hashes = {row['path']: row['sha256'] for row in rows if Path(row['path']).match(glob)}
    difference = hashes.keys() ^ {path.name for path in paths}
    if difference:
        raise ValueError(f'Files disagree with {manifest}: {sorted(difference)}')
    return [(path, hashes[path.name]) for path in paths]
