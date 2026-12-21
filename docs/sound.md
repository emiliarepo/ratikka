# RATIKKA sound

Open **Settings → Sound** to adjust **Master volume**, **Tram and city**, **Speech** and **Music**. To hear announcements more clearly, lower **Tram and city** or **Music**. **Music on journeys** controls how often a piece starts. Choose **Off** to keep speech and effects without music.

**Next stop in Finnish and Swedish** and **Street conversations** work independently. **Show speech captions** displays both stop names or an English subtitle when a line starts. Muting audio or setting **Speech** or **Master volume** to zero also stops captions. For a local build, see [installing reviewed speech](voices.md#install-the-reviewed-speech-locally).

## Soundscape integration

Import `createSoundscape` from [the soundscape module](../src/audio/index.ts). Create one instance per simulation. Call `update` with a complete frame even before starting, then call `await sound.start()` directly from a click or key handler. Bind `sound.bell()` to a press. Call `suspend()` when pausing, `resume()` on return and `dispose()` on teardown. These methods can be awaited. A disposed instance stays closed. Muting fades the master and skips new impacts, while suspension freezes the audio clock too.

```js
sound.update({
  stock, time, dt, view, speed, traction, brake, curvature, doors, walking, distance,
  bridge, weather, hour, wind, volume, muted, watery, city
});
```

Use simulation seconds, signed speed and walking pace in m/s, signed curvature in rad/m, signed traction in [−1, 1], horizontal tram distance in metres and local hour in [0, 24]. Brake, door progress, wind, volume, waterfront exposure and city density range from zero to one. Bridge and mute are booleans. Views are cab, saloon, exterior and walk. Rain adds a stereo bed and scattered drops. Snow softens street noise and changes shoe contact. Overcast and clear share dry acoustics.

## Sound design and provenance

The client synthesizes tram and street effects with oscillators, filtered seeded noise and short envelopes. It loads the [original score](score.md) and [speech clips](speech-playback.md) as MP3s on demand. The effects and speech have separate gain controls.

[Škoda's X54 sheet](https://admin.skodagroup.com/wp-content/uploads/2024/09/TRAM-FORCITY-SMART-ARTIC-JOKERI_Produktovy-list_Skoda_A4_EN_PREVIEW.pdf) and [environmental declaration](https://admin.skodagroup.com/wp-content/uploads/2024/01/Tram-forctiry-smart-artic-X54-EPD-Document.pdf) describe the pivoting bogies and eight-axle arrangement. The paired wheel impacts suggest the nearest bogie. Their spacing and the occasional rail discontinuities are estimates. The electric drive draws on [Škoda's Artic description](https://www.skodagroup.com/reference/artic-helsinki) of regenerative braking. Two synthesized switching bands crossfade at 4.1–6.4 m/s, shift under braking and fade out on coast, leaving gear mesh and rail noise. Frequencies, switch points, chime sequences and bell modes are artistic choices. No measured X54 spectra or calibrated sound levels were available.

The cab filters wheel and street noise more strongly than the saloon. Opening doors admits more street sound. Exterior distance reduces vehicle level and treble independently of local ambience. Stereo placement suggests the door side, curve, footsteps and gulls. The interface supplies no listener bearing, so the tram stays centred outdoors. The closing cue starts with motion because the input has no advance close request.

The three [outdoor raves](events.md#pop-up-parks) rotate with the evening programme. Only a stage drawn on clear meadow ground supplies a cue. The camera determines distance and stereo position. The effects mixer loads one stereo loop on approach. Treble and volume fall with distance. Leaving the 145 m radius stops playback and releases the buffer. No rave music loads at startup.

The three MP3s in `web/audio/raves` come from the owner’s Phase Garden project at c696b00. Render Autopilot with makeBank and exportWave at 48 kHz, seed 45038117, no gestures, worlds 2 (Helios), 6 (Switchyard) and 0 (Orchid). Skip 24 bars and take 32 bars at 132, 136 and 128 BPM respectively. Crossfade the following 100 ms into the start and encode at 160 kbps.


## Chromium checks

After building the client, run `.venv/bin/python -m qa.audio` from the repository root with Playwright Chromium installed. The [audio check](../qa/audio.py) starts one context from a click, tests suspension and resumption, then closes it twice.

The offline check renders 54 seconds of stereo audio at 48 kHz with 15 and 60 updates per second. It checks peak level, muted output, distance attenuation, traction and source cleanup. The last 20 seconds cover all three sets, stereo placement, on-demand decoding, distance, mute, zero volume and departure. For speech and caption checks, see [speech playback](speech-playback.md).
