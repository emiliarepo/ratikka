"""Draw the matched line 12 paths and HSL stops on a cached cell."""
import argparse
import json

from PIL import Image, ImageDraw, ImageFont

from acquire import CACHE, CREDIT, KEYS, PX, ROUTES, SIDE, bounds


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("i", type=int)
    parser.add_argument("k", type=int)
    parser.add_argument("--crop", type=int, nargs=4, metavar=("LEFT", "TOP", "RIGHT", "BOTTOM"),
                        default=(0, 0, PX, PX), help="pixel edges from NW")
    parser.add_argument("--show", action="store_true")
    args = parser.parse_args()
    l, t, r, b = args.crop
    if not (0 <= l < r <= PX and 0 <= t < b <= PX):
        parser.error("crop must be inside the cell")
    cell = f"{args.i}_{args.k}"
    west, _, _, north = bounds(args.i, args.k)

    def pixel(e, n):
        return ((e - west) * PX / SIDE, (north - n) * PX / SIDE)

    routes = json.loads(ROUTES.read_bytes())["routes"]
    with Image.open(CACHE / "tiles" / f"{cell}.jpg") as source:
        im = source.copy()
    draw = ImageDraw.Draw(im, "RGBA")
    font = ImageFont.load_default(size=17)
    for key, color in zip(KEYS, ("#00ffff", "#ff407e")):
        route = routes[key]
        draw.line([pixel(*p) for p in route["points"]], fill=color+"bd", width=3)
        for stop in route["stops"]:
            x, y = pixel(stop["x"], stop["y"])
            if l <= x < r and t <= y < b:
                draw.ellipse((x-8, y-8, x+8, y+8), outline=color, width=3)
                label = f"{stop['code']} {stop['name']}"
                tx = max(l+2, min(x+12, r-draw.textlength(label, font=font)-4))
                draw.text((tx, max(t+2, min(y-20, b-21))), label, font=font,
                          fill=color, stroke_width=2, stroke_fill="black")
    view = im.crop(args.crop)
    sheet = Image.new("RGB", (max(view.width, 580), view.height+54), "#15191e")
    sheet.paste(view)
    draw = ImageDraw.Draw(sheet)
    draw.text((8, view.height+4), f"{cell}   N up   12-0 cyan   12-1 pink   rings = stops", font=font)
    draw.text((8, view.height+28), CREDIT + "  2026  |  HSL  |  © OpenStreetMap contributors", font=ImageFont.load_default(size=14))
    path = CACHE / f"review_{cell}.png"
    sheet.save(path)
    print(path)
    if args.show:
        sheet.show()


if __name__ == "__main__":
    main()
