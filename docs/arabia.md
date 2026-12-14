# Arabianranta 6 and 8

Local CPU work, 14 December 2026. No public release or visual acceptance.
Use the matched HSL week and OSM rails, Kaari YLRE and city terrain.
Run `python -m pytest tests/test_arabia.py` with these caches available.

* Both services run through H0327 on their own return. The inbound working
  continues empty from H0826 or H0129 to the departure road. The extra marker
  is outside the 21 or 15 scheduled calls. Eiranranta adds 117 m and the
  Töölö yard circuit adds 665 m. The latter is a feasible directed move,
  not a confirmed dispatch instruction. GTFS trips lack vehicle block IDs.
* The 56 boarding bands reuse shared edges. New measurements in
  `compiler/arabia.py` identify OSM ways and municipal parts, with zero
  for missing counterparts. H0827 and H0327 use nodes n8474984280 and
  n313940852 with estimated usable limits before the curves. Shorten H0320
  at the siding. The two Ruusulankatu edges use OSM outlines. Test all
  76 calls including connector markers against all ten Valmet door jambs.
* Apply `correct` once inside Alignment. Tie 6 to 12 across Pitkäsilta
  and register its bridge ranges. Exclude ties between 6/8 and 13/11
  within 20 m of (923, −3456). Fit upper rails to the Vallila crown and
  Junatie slab plus 35 mm. Run `prepare` after Vallila, Rata and Ylitys,
  before railhead clearance. Call `supported` from north.supported.
* Wallininkatu spans line 8. Hämeentie spans Junatie and Vallilanlaakso.
  The short deck profiles are DEM estimates. The railway underpass uses a
  modelled 4.9% eastern ramp to stay below the soffit. Verify combined
  grades, trolley wire, deck approaches, depot switches, passenger and
  pedestrian views in the integrated build. The isolated test fits the
  municipal raster alone and omits shared network constraints.
