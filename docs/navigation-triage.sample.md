# Diff triage: likely regression

Kind: sample. These pixels were drawn to show the three buckets; this is not a live failure.

**Verdict: likely-regression.** 1 changed pixel overlaps key region `primary-nav`. Treat that as a real regression. 1 changed pixel overlaps dynamic region `launch-countdown`. That is likely noise. 1 changed pixel sits outside every declared region and needs a look.

- Page: spacex-home (https://www.spacex.com/)
- Screenshot: `spacex-home-viewport.png`
- Changed pixels: 3 (channel tolerance 24)
- Image: 20×10

| Bucket | Pixels | Read as |
| --- | ---: | --- |
| Key region | 1 | Likely a real regression |
| Dynamic region | 1 | Likely noise |
| Undeclared | 1 | Needs review |

## Regions with changed pixels

- key `primary-nav` — 1 px — Primary navigation bar (logo, section links, Upcoming Launches control) — box 0,0 20×8
- dynamic `launch-countdown` — 1 px — Launch countdown and date chips — The text is a clock or a launch window and changes without a layout change. — box 0,0 6×3

Overlap rule: The smallest region that contains a changed pixel wins. On a tie, a masked dynamic region wins over a key region; an unmasked backdrop does not. A pixel in no region is undeclared.
