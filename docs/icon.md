# RATIKKA icon

The icon is the pantograph from the wordmark, raised to the wire over a tram roof, in front of a low Baltic sun. It carries no text or route number. The owner chose this direction on 22 December 2026.

| File | Used for |
| --- | --- |
| [web/identity/icon.svg](../web/identity/icon.svg) | Browser tab, and the source of every raster size |
| [web/identity/apple-touch-icon.png](../web/identity/apple-touch-icon.png) | Phone home screen, square because the phone rounds it |
| [native/desktop/RATIKKA.icon](../native/desktop/RATIKKA.icon/icon.json) | Mac app, in Icon Composer’s layered format |
| `native/desktop/icon.ico`, `icon.png` | Windows executable, and Windows and Linux windows |

macOS 26 and newer draw the Mac icon as Liquid Glass. Its dark style is a night scene with a cream pantograph and an amber sun. The clear and tinted styles use a white pantograph, because the dark one disappears there. Older systems get a flat version from the same file.

## Change it

Keep the pantograph the same shape as in `web/identity/ratikka.svg`. Edit the SVG and the matching layers in `RATIKKA.icon`, then run `PYTHONPATH=qa .venv/bin/python qa/icon.py`. Sizes below 32 pixels leave out the wire. Inspect the 16, 32 and 48 pixel images at one image pixel per screen pixel.

Preview a Mac style with the tool inside Xcode’s Icon Composer. Check `Default`, `Dark`, `TintedDark`, `ClearLight` and `ClearDark`.

```sh
"$(xcode-select -p)/../Applications/Icon Composer.app/Contents/Executables/ictool" native/desktop/RATIKKA.icon \
  --export-image --output-file .local/icon.png --platform macOS --rendition Default --width 512 --height 512 --scale 2
```
