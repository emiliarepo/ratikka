"""Fetch the fonts of the posters, with their licences. All are SIL OFL 1.1, and none ships with the game."""
from pathlib import Path
from urllib.parse import quote
from urllib.request import urlopen

OUT = Path(__file__).resolve().parents[2] / '.local/adverts/fonts'
SOURCE = 'https://raw.githubusercontent.com/google/fonts/main/ofl/'
FONTS = {
    'Schibsted': 'schibstedgrotesk/SchibstedGrotesk[wght].ttf', 'Onest': 'onest/Onest[wght].ttf',
    'Unbounded': 'unbounded/Unbounded[wght].ttf', 'Newsreader': 'newsreader/Newsreader[opsz,wght].ttf',
    'SpaceGrotesk': 'spacegrotesk/SpaceGrotesk[wght].ttf', 'Hanken': 'hankengrotesk/HankenGrotesk[wght].ttf',
    'Archivo': 'archivo/Archivo[wdth,wght].ttf', 'Sora': 'sora/Sora[wght].ttf',
    'Fraunces': 'fraunces/Fraunces[SOFT,WONK,opsz,wght].ttf',
}

if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for name, path in FONTS.items():
        for file, url in ((name + '.ttf', path), (name + '-OFL.txt', path.split('/')[0] + '/OFL.txt')):
            with urlopen(SOURCE + quote(url, safe='/,')) as answer:
                (OUT / file).write_bytes(answer.read())
        print(name)
