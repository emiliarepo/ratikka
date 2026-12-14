# National Museum of Finland from Mannerheimintie

Local branch, 15 December 2026. Both line 4 cab approaches exposed the generic apartment windows running into the spire. The south layer now replaces the visual owner of **b740067** only. The entrance faces the southbound end of the site. Its profile is clearest from the northbound tram. The opposite approach first shows the tower above the long street wing.

## Measurements and references

[Helsinki register and LoD2 survey](helsinki-sources.md) © City of Helsinki, Urban Measurement Services, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Mannerheimintie 34, RATU 2861, VTJ-PRT 103199797P, BID_c2f9176b-976c-44b6-9e04-e5ed18ae0123. The [plan](../src/landmarks/kansallinen/plan.ts) gives the three municipal rings in centimetre-rounded metres around E 25496222.7 N 6673561.3, EPSG:3879. Local X runs east and north in the ratio .891 to .454. Base 9.96, street ridge 33.42, tower shoulder 53.52, belfry roof 57.4 and peak 68.22 are N2000 metres. The new pitched spans and tower use surveyed sections. The two courtyards stay open. The terrain, collision polygons and neighbouring buildings are unchanged. The stair skin follows a sampled terrain profile with no new walking level.

[Entrance photograph](https://commons.wikimedia.org/wiki/File:Kansallismuseo_Helsinki.jpg) and [street view photograph](https://bajolaluzdelaaurora.art.blog/2022/03/14/museo-nacional-de-finlandia/) informed the ashlar courses, gables, contrasting brick stages, copper edging, paired openings and oriel. No source mesh or photograph ships. [Museovirasto](https://www.museovirasto.fi/fi/ajankohtaista/museoviraston-paatoimipaikka-siirtyy-kansallismuseon-kiinteistoon) reports renovation completed in August 2026. [Senate Properties](https://www.senaatti.fi/hankkeet/kansallismuseon-peruskorjaus-ja-laajennus/) describes public reopening in spring 2027. The doors are closed. Temporary fences, exact December yard conditions and the new extension are outside this model.

## Local checks

    npm ci --ignore-scripts
    npm run build
    npm run typecheck
    node --test tests/kansallinen.test.mjs tests/landmark-replacements.test.mjs
    python3 qa/kansallinen.py

All five tests passed with the network city, including the ring comparison, collision probes, single owner, open courts, peak and duplicate triangle checks. One indexed mesh and one material per active site. Low uses 5,362 triangles and high uses 8,750. No textures or local lights.

The [camera pass](../qa/kansallinen.py) uses the X54 and static city decoration in WebGL 2, clear summer light, 960 × 580. Line 4 north and south cab centres are 2870 and 4890 m. The outward window seat and standing aisle use 2948 and 4955 m. The walking cameras start at (-759,-539) and (-758,-555), 1.65 m above terrain. Local files under .local/captures/kansallinen use tier-direction-view-step.png. Step 0 is the reference, 15 and 60 advance one simulation step at 8 m/s by tram or 1.4 m/s on foot. These are fixed position comparisons, with no speed benchmark or full traffic simulation. At 1 m intervals from 130 m before to 50 m beyond each Kansallismuseo stop, interpolated paths for 1, 1T, 2 and 10 were within 0.025 m of line 4 in both directions.

No obvious new depth fighting across the 48 captures. The window framing crops the spire at close range. The aisle mainly sees the base. The grassy sides of the steps, sparse yard, simplified north and rear wings and flat stone colours remain visible approximations. The checks do not establish continuous motion stability or verify a public build.
