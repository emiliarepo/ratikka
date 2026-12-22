"""Print the verified prefix for src/town/ground/horizon-stream.ts. Usage: horizon_prefix.py STAGE/city/horizon.rc"""
from hashlib import sha256
from pathlib import Path
import sys
import zlib

data = Path(sys.argv[1]).read_bytes()
inflate, end, tail = zlib.decompressobj(31), 0, b''
# The skyline key follows both terrain grids. Leave room for the inflater to
# deliver every byte before it.
while b'"skyline":' not in tail:
    assert end < len(data), 'No skyline in this pack'
    tail = tail[-12:] + inflate.decompress(data[end:end + 4096])
    end += 4096
end = min(len(data), end + 65536)
print(f"  '{sha256(data).hexdigest()}':\n    {{bytes:{end},sha256:'{sha256(data[:end]).hexdigest()}'}},")
