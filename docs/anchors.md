# Bespoke building supports

Line 2 southbound from Messukeskus exposed daylight between the eastern tower and Ratapihantie. Verify the street edge and the open railway, cycleway and pedestrian corridor independently. The [crossing](ylitys.md) uses the surveyed deck elevation.

## Running the survey

With the city installed, run `npm run build`, then `node qa/anchors.mjs`. The latter writes one JSON object. Import `triplaAnchors()` for the same object or supply a city directory URL with a trailing slash. `samples` and its failing subset `findings` are ordered by physical feature and local world x,z in metres rounded to millimetres. Neither camera nor route enters the key. A failed data load throws. Consumers should check `findings.length`.

Use `checkAnchors(root, anchors, floor)` for another landmark. Specify local u,v plan coordinates, a world floor level hint, and a world height inside the intended load or at the upper limit of a clearance. Supply the player surface query at that level. Tripla uses hydrated terrain triangles, Ground, Pasilansilta and railway providers. An elevated deck can therefore support a building while a lower passage stays open. Do not select the highest surface unconditionally.

Use closed outward-wound structural solids and avoid decorations at the sample line. Vertical triangle intersections give the connected base below the load, allowing 2 mm at touching joints. A positive gap over 5 cm fails. Buried bases have negative gaps. A missing load has null base and gap. A clearance fails on geometry between 5 cm above the floor and its upper limit. Samples are explicit and sparse. This cannot prove a whole corridor clear or infer intended supports from arbitrary open shells. Overlapping solids in one batch can make face pairing ambiguous.

## Eastern tower

The street photograph from Ratapihantie shows a continuous silver screen, round openings, a darker corner entrance, regular office windows and a deep copper reveal. The two adjoining municipal records b873086 and b873087 set the envelope. Local u increases towards the road, and v increases south. The model uses an east wall at u 77.3 m. The two lower runs extend along v −141 to −89.4 m and −70.6 to −41 m. They are recessed behind the glazing and extend below the road surface. The return depth, exact perforation pattern and lettering are design approximations.

Footways w737833349 and w733305105 cross the gap below Opastinsilta. Keep u 68 and 73 clear along the railway, u 78.2 clear on the street and both elevated decks open. These checks are independent of whether the tower appears to float. The 80 load samples and 316 clearance samples pass on the central city. Horizontal rays at half-metre intervals also test that rail-facing gaps have not been mistaken for public entrances.

Run `python qa/ratapiha.py` for the street-angle comparison, reverse, evening and underpass captures and cab and seated views of both directions at 15 and 60 simulation steps per second. Inspect `.local/captures/ratapiha/portrait.png` first. The route cameras follow line 2 from 408 m on 2-1 and 5,930 m on 2-0. The columns and overhead equipment can obscure the screen. The lower yard remains sparse and some lane markings are missing. The camera checks exercise the central city.

The geometry snapshots in the tests describe the new masonry, glazing, window grid and screened corner. The support checks are separate from the byte comparisons, so updating a snapshot cannot accept a missing wall.
