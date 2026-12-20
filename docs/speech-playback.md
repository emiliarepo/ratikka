# Speech playback

Install the [reviewed local speech package](voices.md#install-the-reviewed-speech-locally) to hear voices.

On a tram, the next stop call starts after departure with the doors closed. The tram must travel forward at least 0.25 m/s and clear the previous stop by 16 m or a quarter of the gap, whichever is shorter. The target must still be at least 12 m ahead. The client skips calls on foot and beyond the last passenger stop.

For a street conversation, bring the camera within 12 m of a visible speaker. Stop calls take priority. See [sound settings](sound.md) for captions and volume.

## Playback API

The [soundscape](../src/audio/index.ts) creates one [speech player](../src/audio/speech.ts) with `createSpeech(context, bus, onCaption)` on its separate speech bus. Feed requests only while audio is enabled and running. The callback receives the Finnish and Swedish stop names together or the encounter’s English subtitle when the source starts, then `null` on end or interruption.

- Call `sayStop(code)` once per announcement. A platform code selects its bilingual clip. Each request replaces any earlier speech, including pending loads. The announcement connects directly to the bus.
- Call `visit(role, distance, inside, pan, visible)` each eligible frame for the selected neighbourhood role, using metres and stereo pan from −1 to +1. Entry within 12 m starts one attempt. The cue runs from entry, including loading time. Gain falls with distance and fades out between 12 and 18 m. Inside a tram, gain drops to 46% and a 2.5 kHz low-pass filter softens the voice. The cab, window seat and aisle count as inside.
- At 18 m or on a role change the visit ends. A passer-by can briefly hide a performer. Pass `visible=false` to prevent starting a line while hidden and keep the same visit. Call `cancelVisit()` when the encounter disappears or becomes ineligible. It leaves announcements alone.
- Call `silence()` on pause or mute to cancel speech and retain the current visit. Stop feeding requests while silent. Call `reset()` for a new session and `dispose()` before closing the context. Neither operation closes the shared context.

The first request fetches one optional index per instance. A missing index leaves the instance silent. Only the selected MP3 is requested and decoded. No decoded cache survives playback. Requests expire after 900 ms for encounters and 2 s for stops. Cancellation aborts clip fetches and invalidates outstanding decodes and cue timers.

## Checks

Run `npm run build && node --test tests/speech.test.mjs` for lifecycle and simulated audio tests. In the integrated client, check both directions of line 12, compare the same visitor inside and on foot, cross the stereo centre, then pause or mute during a cue and during speech. Check that captions clear, visits stay quiet until re-entry and stop announcements stay centred.
