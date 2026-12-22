"""Repeatable north-up review sheet for both directions of line 12."""
import json

from PIL import Image, ImageDraw

from extract import OUT

routes = json.loads((OUT/"routes.json").read_text())["routes"]
tracks = json.loads((OUT/"tracks.geojson").read_text())["features"]
sheet = Image.new("RGB", (1440, 1120), "white")


def panel(x, y, width, height, centre, scale, label):
    tile = Image.new("RGB", (width-4, height-4), "#f3f5f6")
    draw = ImageDraw.Draw(tile)

    def xy(p):
        return width/2+(p[0]-centre[0])*scale, height/2-(p[1]-centre[1])*scale

    for track in tracks:
        coords = list(map(xy, track["geometry"]["coordinates"]))
        draw.line(coords, "#86919c", max(1, round(1.7*scale)))
    for key, color in (("12-0", "#ce3821"), ("12-1", "#006bbc")):
        route = routes[key]
        draw.line(list(map(xy, route["points"])), color, max(1, round(.7*scale)))
        for stop in route["stops"]:
            u, v = xy((stop["x"], stop["y"]))
            draw.ellipse((u-3, v-3, u+3, v+3), fill=color)
    draw.text((10, 8), label, fill="#192d3e")
    sheet.paste(tile, (x, y))


panel(0, 0, 1440, 400, (25499900, 6673450), .215, "12-0 red / 12-1 blue / OSM grey / HSL platforms dots")
for i, (name, index) in enumerate([("Rautatientori", 0), ("Hakaniemi", 3), ("Nihti", 5),
                                  ("Korkeasaari", 6), ("Kruunuvuori", 7), ("Yliskyla", 12)]):
    stop = routes["12-0"]["stops"][index]
    panel(480*(i%3), 400+360*(i//3), 480, 360, (stop["x"], stop["y"]), 2, name)
sheet.save(OUT/"review.png")
