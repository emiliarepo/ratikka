# City tiles and walking surfaces

The TypeScript sources for city loading and walking compile to the same module URLs used by the game. Build before running the tests. The browser imports the emitted `core/spatial.js` from a module worker created with a Blob URL. The worker entry in `src/core/files.ts` must stay self-contained after type erasure. Pass the imported hydrator into the entry function and keep its remaining runtime dependencies on browser globals.

## Decoding and ownership

`file` and `fetchCity` return unknown JSON. The consumer validates the fields it reads. A reader fetches bytes on the host for custom WebKit schemes. The worker accepts gzip or decoded JSON, runs the same `hydrate` function as the main thread, and transfers the height, material, occupancy, optional edge and building triangle buffers back to the page. A failed worker falls back to main-thread reads. A malformed tile rejects its individual job.

Hydration mutates the downloaded tile and its buildings in place. Pass each raw payload once. The reader checks the version, tile coordinates, grid lengths, polygon rings, triangle grouping and walking feature tuples. The 193 by 193 height lattice and occupancy bits include the outer sample. The material lattice includes a one-cell border at each side. Both one and three samples per metre occur in the local city. The optional edge stream belongs to the detailed grid. Renderer-specific fields remain present and unknown until their own consumers check them.

Ground metadata supports deck-only probes with just cell keys. A terrain query needs sea height and material names. Levels checks walking geometry independently of route chainages and indexes deck samples and crossings. Neither the per-step collision code nor the main thread revalidates the worker's hydrated data.

## Reproduction

Run the strict build and the type tests, then run the Node suite. The focused checks are available with `node --test tests/tiles.test.mjs tests/walls.test.mjs tests/crossings.test.mjs`. Real-city cases need the compiled local city under `web/city`. Use `python3 qa/tiles.py` with the project Playwright environment for Chromium and WebKit. It checks concurrent worker replies, buffers against main-thread decoding, a malformed payload, uncompressed recovery, and a separate page whose content security policy blocks workers. It opens no game scene.
