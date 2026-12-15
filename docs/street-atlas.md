# Streetfront texture lifetime

The old 2048 × 2048 sheet reserved 64 slots for business names, door numbers, and street signs. Unloading a tile released its geometry but kept its label keys. On dc06c62 the 65th distinct label threw `Streetfront atlas full` with only one tile in use. The failure was a lifetime limit in the label map. The reproduction did not exhaust WebGL texture units.

The kit now owns a 2048 × 1024 window sheet. Each tile draws its distinct labels into sheets of up to 32 rows, each 512 × 64 pixels. A projecting blade and its shop sign share a row. The last sheet uses only the rows it needs. Each sheet adds a mesh and material, so a tile with signs takes an extra draw per visible sheet. Adjacent tiles can duplicate a label.

A replacement tile can coexist with the old tile until the city removes the old group. The group's cleanup releases its label textures, canvas storage, materials, and geometry. During context loss the game's `releaseGraphics` instead keeps the canvases intact for upload on restoration. No change to city selection or recovery is required.

## Reproduce the checks

Run `npm ci` with a prepared city and the local audio assets installed. Run `.venv/bin/python qa/street_atlas.py` with Playwright Chromium available. The script writes captures under `.local/captures/street-atlas/`.

- The isolated WebGL scene cycles through 97 different shops one at a time. It then draws 81 shops together, overlaps eight replacement builds, loses and restores the context, unloads, and returns. The test compares rendered pixels and checks Three.js resource counts.
- The city replay captures line 12 at 80 m in both directions on Light and High at 15 and 60 Hz. It then visits 14 camera positions twice in one session, including Mikonkatu, the eastern districts, and Pasila. The rates are simulation steps.

## Local results

The dense tile used four textures and five geometries with culling disabled. Its canvases held 19,005,440 bytes of RGBA pixels. Each replacement returned to the same resource counts. After unload, one shared texture and zero geometries remained. Kit disposal left zero of each.

On the F fixture, Mikonkatu returned to six sheets and 13,369,344 bytes. The counter visits canvases attached to streetfront meshes. Where no such meshes are resident, it omits the kit's shared 8 MiB window sheet. Each live label row adds 128 KiB to that base. The previous sheet always used 16 MiB. These sizes exclude mipmaps, browser overhead, and GPU copies. The run did not measure physical device memory or frame delivery.
