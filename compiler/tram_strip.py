"""Recognise misregistered, unknown-finish transit reservations in YLRE."""
import shapely as sh

from .layout import GRASS, ROAD


def outside_run(line, strip, margin=1.):
    """Longest continuous centreline excursion in metres, excluding end approaches."""
    # Do not count lines simply entering or leaving the polygon.
    pieces = sh.get_parts(line.difference(strip.buffer(margin)))
    return max((part.length for part in pieces if part.geom_type == 'LineString'
                and all(sh.Point(end).distance(strip) <= margin + .001
                        for end in (part.coords[0], part.coords[-1]))), default=0.)


def skewed_pair(city, strip):
    """Require a long, narrow reservation with two independently mapped tram ways."""
    g = strip.g
    if (strip.get('material') != ROAD or strip.get('alatyyppi') != 'Ajorata, muu'
            or strip.get('bridge','no') != 'no' or strip.get('tunnel','no') != 'no'
            or str(strip.get('layer','0')) != '0' or str(strip.get('level','0')) != '0'
            or strip.get('alueen_kayttotarkoitus') != 'Joukkoliikennekatu'
            or strip.get('materiaali') != 'Ei tiedossa' or not strip.get('alueen_nimi')
            or g.geom_type != 'Polygon' or not g.is_valid or g.interiors
            or g.length < 200 or not 5 < 2*g.area/g.length < 8):
        return None
    tracks = [t for t in city.tracks.near(g, 4) if not t.get('operating')]
    if len(tracks) != 2 or city.platforms.touches(g, 1):
        return None
    if tracks[0].g.distance(tracks[1].g) < 2:
        return None
    corridor = g.buffer(4)
    for t in tracks:
        if (t.get('railway') != 'tram' or t.get('name') != strip.get('alueen_nimi')
                or t.get('bridge') or t.get('tunnel') or t.get('layer', '0') != '0'
                or t.get('level', '0') != '0' or t.get('embedded_rails')
                or t.g.intersection(corridor).length < .44*g.length):
            return None
    if any(w.get('highway') for w in city.ways.near(g)):
        return None
    if max(outside_run(piece, g) for t in tracks
           for piece in sh.get_parts(t.g.intersection(corridor))) >= 30:
        return tracks


def resolve_reservations(city):
    for strip in city.streets:
        pair = skewed_pair(city, strip)
        if pair:
            # Leave both source geometries intact. Space.make_beds supplies
            # the track finish and the adjacent verge fills the spare width.
            strip.p.update(material=GRASS, road=False)
            city.issue(strip, 'tram_reservation', 'Unknown finish, displaced from ' +
                       ', '.join(t.id for t in pair))
