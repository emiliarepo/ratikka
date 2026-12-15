# Metro routes and street entrances

Choose M1 or M2 in the regular **Drive** and **Ride along** line list. The map shows the shared route as far as the installed platforms in both directions. The in-game line diagram shows the current position. Select a row to focus on its platform or tap the map to find a stop. The destination signs on the trains retain HSL's full service names.

The shoreline follows the atlas coast. The city still limits walking starts to available surfaces. [The coastal replay](../qa/coast_map.py) starts walks on Kruunuvuorensilta in the planner and the live map with a separate open-water control. Of the 597 centreline samples in the installed crossing, 297 have no terrain tile. The deck check covers the bridge independently of the tile grid.

## Street pins

Call `pages.map.setMetro(data, accessPoints(data.stations))` once after
`readMetro` succeeds. The map has no metro download of its own. Without
registration the entrance list stays empty and the tram map and search
keep their existing controls.

In **Explore on foot**, select an M entry under **Start near** or tap a sign.
In **City map**, search by Finnish or Swedish station name, street or exit
letter. Choose **Metro** for the full list. Selecting **Walk here** uses the
street approach and bearing from [the entrance survey](metro-entrances.md).
The street text identifies a nearby street or square, not a postal address.

The walk planner reads `map.entrances()`. Pass the selected row to the
point picker, preserve its bearing and focus on `(x,z,360)`. The rows omit
the tram route key so the planner treats them as points. The existing
tram selection supplies the simulation route. Entrance IDs disambiguate
letters shared across stations. A new station needs a validated approach
and a covered street tile. Street captions in `src/kartta/index.ts` are optional.

At 0.2 CSS pixels per metre the map draws orange M signs and the fitted
track between passenger terminals. The dot anchors each sign to the street.
The map adds station names at 0.36 pixels per metre and nearby streets at
0.65 when space allows. Tram paths, labels and map controls can displace
or suppress signs. Live trams take tap priority. The search list remains
available at every zoom.

## Repeat the checks

With the matching city and walk planner installed, run

```sh
npm run build && npm run typecheck
node --test tests/metro-map.test.mjs tests/metro-entrances.test.mjs tests/finder.test.mjs tests/appearance.test.mjs
.venv/bin/python qa/metro_map.py
```

Use `--standalone` only to register the layer in a planner build without
MetroClient. The default checks production registration. Screenshots go
to `.local/captures/metro-map`. The two viewports are 1440 × 900 and
390 × 844 with touch. Compare both directions of 12 and 15 at line fit,
then the centre at x −395, z −60 with a 1,400 m short axis. Inspect each
approach with a 360 m short axis in both themes. The Kamppi A tap targets
the sign 24 CSS pixels above the anchor. Live searches launch walks and
check the player position and bearing after each load.

The local three-station build passed all six entrances on both viewports
with temporary walk planner integration and standalone registration.
It also released the hidden map canvases after launch. This run did not
exercise the additional Ruoholahti or Hakaniemi approaches.

The eight-station comparison used the integrated client. Both viewports
passed all 18 entrances. Searching for “Fiskehamnen A” returns two doors.
The test selects each by its visible street caption, then checks the
street coordinates and the direction the walker faces. The five Sörnäinen
results name nearby streets around Kurvi. “Brändö A” opens the approach
at Ukko-Pekan porras.
