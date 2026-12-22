"""Inventory possible R1–R4 signs and rail speed signals without promoting them."""
import json
from pathlib import Path
import re

import osmium

cache = Path(__file__).resolve().parents[3]/'.local/sources'
walks = json.loads((cache/'rails/walks.json').read_bytes())
routes = {k: {node for node,_,_ in path if isinstance(node, int)}
          for k,path in walks.items() if k.startswith(('11-', '12-', '13-'))}
keys = ('traffic_sign', 'traffic_sign:forward', 'traffic_sign:backward',
        'railway:signal:speed_limit', 'railway:signal:speed_limit_distant')
objects = osmium.FileProcessor(str(cache/'osm/Helsinki.osm.pbf'), osmium.osm.NODE | osmium.osm.WAY)
for obj in objects.with_filter(osmium.filter.KeyFilter(*keys)):
    if not any(k.startswith('railway:signal:speed_limit') or
               (k in keys and re.search(r'(?:^|:|;)R[1-4](?:\D|$)', v, re.I))
               for k,v in obj.tags):
        continue
    nodes = {obj.id} if obj.is_node() else {n.ref for n in obj.nodes}
    print(json.dumps(dict(id=f'{obj.type_str()}{obj.id}', tags=dict(obj.tags),
                          touches=[k for k,ids in routes.items() if nodes & ids])))
