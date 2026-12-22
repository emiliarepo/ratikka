"""Walkable edges of the five civic sites. See docs/landmark-evidence.md for sources."""
import numpy as np
import shapely as sh


def _place(center, direction, ring):
    dx, dz = direction
    return sh.Polygon(np.asarray(ring) @ np.array([[dx, dz], [-dz, dx]]) + center)


def footprints():
    # Keep the open ground under Oodi's cantilever. The outer balcony and
    # tapering ground-floor glazing are separate edges on Helle Kannilan aukio.
    oodi = _place((-437.47, -424.56), (.049698, .998764), [
        (-75, 15.95), (-41.8, 14.6), (-25.3, 13.3), (-8.8, 9.2), (-6.5, 12.3),
        (-3.1, 14.2), (2.9, 14.3), (7.1, 12.3), (8.8, 9.2), (15.9, 9.1),
        (34.8, 10.3), (75, 15.95), (54, -15.95), (-75, -15.95)])
    # The simplified downward faces at Kallio omit two corners of the stacks.
    angles = np.arange(15)*np.pi/14
    kirjasto = _place((428.26, -1532.14), (.799183, .601087), [
        *zip(8.75*np.cos(angles), -9.58-5.3*np.sin(angles)),
        (-11.2, -9.6), (-11.2, 13), (-4.57, 13), (-4.57, 14.95),
        (-1.84, 14.95), (-1.84, 16.58), (1.84, 16.58), (1.84, 14.95),
        (4.57, 14.95), (4.57, 13), (11.2, 13), (11.2, -9.6)])
    # Preserve the courtyard opening between the parish wing and the nave.
    paavali = _place((775.56, -3073.43), (.731517, .681823), [
        (-27.96, 20.9), (-16.37, 20.9), (-16.37, -3.84), (9.58, -3.84),
        (9.58, 23.5), (16, 23.5), (16, 26.29), (23.4, 26.29), (23.4, 23.5),
        (28, 23.5), (28, -17.1), (24.87, -17.1), (24.87, -23.48),
        (13.45, -23.48), (13.45, -17.1), (11.4, -17.1), (11.4, -9.9),
        (10.96, -9.9), (10.96, -17.5), (3.3, -17.5), (3.3, -15.95), (-27.96, -15.95)])
    return {'b793735': oodi, 'b746149': kirjasto, 'b741006': paavali}
