# Tapiola H: Rossinmäenpolku and Helmakuja

The city’s [January 2025 pedestrian notice and map](https://www.espoo.fi/en/news/2025/01/changes-temporary-routes-tapiola-15-january-2025) identify the blue public approach along Rossinmäenpolku by Itätuulenkuja 5. The fitted walkway follows that approach, the small bridge and its bends, and the elevated Helmakuja apron to the existing signed H opening. It is not the old temporary bridge, the red closed approach in the notice, or a new mall entrance. Heights and widths are in-game fits, not a claim about surveyed as-built dimensions or current real-world access.

The fitted ribbon contacts the original setts and original apron, without altering terrain or retained buildings. Its uphill limit is 4.67%, modeled width 2.20–2.64 m, and minimum modeled lower street clearance 4.256 m over the 5.5 m test envelope. Verified in archived city 94502ad0…; its lower tile data stay unchanged. Same-map H custody is only requested for a loopback build with this exact checked asset profile. The real H vestibule, lift, footway, and island are drawn in the original city from the start; exterior and interior no longer exchange a mock façade. The real H level 1 → L cabin still uses its existing controls and the same platform flight. This change is not a cold Continue qualification, an additional entrance, or independent manual-driving coverage.

### Rehearse

1. Local exact checked city and candidate app only. In ordinary **Explore on foot**, select **Tapiola H**. Start on the original Rossinmäenpolku setts, at world coordinates (−7868.65, +8.911, −477.25).
2. Take the railing around the bends to the original Helmakuja upper deck. Follow the signed H doorway; never go down to the lower Itätuulenkuja street.
3. Once the real lift prompts, press **E** to go to the ticket hall. Walk the hall to platform M, then turn back at the physical stair and press **E** at the lift to return to Helmakuja.
4. Walk out through the same door and back across the bridge to the original setts. Check that the real façade was present before the crossing, bearing does not change without input, the HUD clock is continuous, and original street actors are never removed.
5. Observe the cabin while it is moving, not only at door-open endpoints. The native platform end coating should close false sky through the shell while both rail apertures and both escalators remain open.

After building and strict typechecking, point the RATIKKA_EXACT_H_PACK environment variable at the private verified archive and run the H approach, cabin, passage and Tapiola architecture tests. An exact run has no skipped tests. The local browser harness and its separate immutable app companion are not publication receipts. No deployment or main-branch change is implied.
