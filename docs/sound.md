# RATIKKA sound

Import `createSoundscape` from [the browser module](../web/audio/index.js). Create one instance per simulation. Call `update` with a complete frame even before starting, then call `await sound.start()` directly from a click or key handler. Until then there is no AudioContext. Bind `sound.bell()` to a press. Call `suspend()` when pausing, `resume()` on return and `dispose()` on teardown. These methods can be awaited. A disposed instance stays closed. Muting fades the master and skips new impacts, while suspension freezes the audio clock too.

```js
sound.update({
  time, dt, view, speed, traction, brake, curvature, doors, walking, distance,
  bridge, weather, hour, wind, volume, muted, watery, city
});
```

Use simulation seconds, signed speed and walking pace in m/s, signed curvature in rad/m, signed traction in [−1, 1], horizontal tram distance in metres and local hour in [0, 24]. Brake, door progress, wind, volume, waterfront exposure and city density range from zero to one. Bridge and mute are booleans. Views are cab, saloon, exterior and walk. Rain adds a stereo bed and scattered drops. Snow softens street noise and changes shoe contact. Overcast and clear share dry acoustics.

## Sound design and provenance

All sounds are original runtime synthesis using oscillators, filtered seeded noise and short envelopes. There are no sampled assets, third-party sound licences, microphone requests, downloads or analytics. The module retains the latest frame locally for startup and pause handling.

[Škoda's X54 sheet](https://admin.skodagroup.com/wp-content/uploads/2024/09/TRAM-FORCITY-SMART-ARTIC-JOKERI_Produktovy-list_Skoda_A4_EN_PREVIEW.pdf) and [environmental declaration](https://admin.skodagroup.com/wp-content/uploads/2024/01/Tram-forctiry-smart-artic-X54-EPD-Document.pdf) describe the pivoting bogies and eight-axle arrangement. The paired wheel impacts suggest the nearest bogie. Their spacing and the occasional rail discontinuities are estimates. The electric drive draws on [Škoda's Artic description](https://www.skodagroup.com/reference/artic-helsinki) of regenerative braking. Two synthesized switching bands crossfade at 4.1–6.4 m/s, shift under braking and fade out on coast, leaving gear mesh and rail noise. Frequencies, switch points, chime sequences and bell modes are artistic choices. No measured X54 spectra or calibrated sound levels were available.

The cab filters wheel and street noise more strongly than the saloon. Opening doors admits more street sound. Exterior distance reduces vehicle level and treble independently of local ambience. Stereo placement suggests the door side, curve, footsteps and gulls. The interface supplies no listener bearing, so the tram stays centred outdoors. The closing cue starts with motion because the input has no advance close request.

## Chromium checks

Run `PYTHONPATH=. .venv/bin/python .local/audio/check.py` from the project root on the development Mac. The harness is local and ignored. It uses qa/browser.py on loopback. A real click starts one context, repeated start reuses it, suspension and resumption change its state, and double disposal leaves it closed.

To repeat the mix test independently, substitute a stereo OfflineAudioContext at 48 kHz for AudioContext, with a no-op resume on the wrapper. Advance the real offline context with scheduled suspensions at each simulation frame. Render 34 seconds at 15 and 60 updates/s. Use one second each of cab idle, traction at 12 m/s, saloon coast, braking, reverse traction, bridge curve, near and 500 m exterior coast, saloon door opening, cab closing, walking, waterfront rain, snow, idle, bell and muted bell. Hold idle until 20 s, accelerate linearly to 22 m/s at 26 s and brake to rest at 32 s. At 26 s overlap exterior rain, curve, bridge and bell for a stress test. Allow two seconds of idle at the end. Count started sources minus ended sources and check every sample for clipping.

Measured stereo sample peaks were 0.481 at 15 Hz and 0.445 at 60 Hz. RMS over the final 800 ms of each one-second window was approximately −41 dBFS at idle, −29 under traction at 12 m/s, −30 and −45 for near and distant exterior coast, and −22 during the stress test. The muted window reached the test floor of −140 dBFS. Both renders returned to 17 continuous sources after all one-shots ended. This checks source lifetime and digital levels. Physical speaker playback and the integrated simulator still need listening checks.
