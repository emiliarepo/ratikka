"""Cache Helsinki's junction register. Only the junction, never a pole survey."""
import json
from pathlib import Path
from urllib.request import urlopen

URL = ('https://kartta.hel.fi/ws/geoserver/avoindata/wfs?service=WFS&version=2.0.0'
       '&request=GetFeature&typeNames=avoindata:Liikennevalot_piste'
       '&srsName=EPSG:3879&outputFormat=application/json')

if __name__ == '__main__':
    root = Path(__file__).resolve().parents[3]/'.local/sources/signals'
    root.mkdir(exist_ok=True, parents=True)
    with urlopen(URL, timeout=60) as response:
        raw = response.read()
    register = json.loads(raw)
    if not register['features'] or register.get('numberMatched') != len(register['features']):
        raise ValueError('Missing or truncated junction register')
    (root/'lights.tmp').write_bytes(raw)
    (root/'lights.tmp').replace(root/'lights.json')
