# Opaque panel ownership

Within one opaque batch, the last eligible face owns the overlap. A wall,
beam or pitched paint box can share a face with another part in that batch.
Keep independently moving parts in separate batches. The rule runs once
when building the mesh and adds no draw calls.

The splitter compares coordinates after float32 packing. For a rectangle
with one edge parallel to a coordinate axis, the other edge can slope.
Project onto the two coordinates that form a rectangle. Group candidates
by depth at the projected origin, then check both endpoints for collinearity.
Two walls can cross the origin at different angles. A shared intercept alone
does not establish ownership. Restore depth along that line for every cut
and interpolate corner colours in the original face coordinates.

On a rotated end cap in a coordinate plane, remove only an identical pair
of triangles. Cutting its bounding rectangle would erase visible corners.
Leave partial cap overlaps, arbitrary compound rotations and twisted panels
alone. Independently rounded edges can leave a residual overlap if the
packed planes differ. Station batches keep their existing local projection.
Tram paint keeps its surface IDs. Livery, transparent layers and custom city
shaders stay outside the splitter.

## Recheck

After building, run `node --test tests/panels.test.mjs`. The tests sample
packed triangles, including a reversed inset, a neighbouring plane and a
pitched paint box. For a browser comparison, use the square and road shots
in `qa/ground.py` with `qa/routebook.py`'s TAKE, clear summer weather,
an 800 × 500 viewport, cab and street cameras, quality 0 and 2, and 15 and
60 Hz steps. Compare against the same city and cameras before the change.
