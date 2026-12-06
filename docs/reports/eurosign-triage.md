# Eurosign visual triage

## Live second visit

Verdict: `likely-noise`. 71970 changed pixels overlap dynamic region `hero-demo`. That is likely noise.

This is a real second load, not an injected change.

## Simulated: hero call to action recolored

Not a real release. The first "Check our offers" button was recolored in the browser.

Verdict: `likely-regression`. 12740 changed pixels overlap key region `offers-cta`. Treat that as a real regression.

## Simulated: logo marquee shifted

Not a real release. The customer-logo strip was slid sideways in the browser.

Verdict: `likely-noise`. 70846 changed pixels overlap dynamic region `logo-marquee[1]`, `logo-marquee[0]`. That is likely noise.
