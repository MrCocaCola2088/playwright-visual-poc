import type { NavigationContext } from '../types';
import { validateNavigationContext } from '../validate';

/**
 * English homepage, probed read-only in headless Chromium on 2026-12-06.
 * The page has no banner, main, or contentinfo roles. Key regions use the
 * heading and link roles where those exist, and #menu / #footer where the
 * accessible tree has no landmark.
 *
 * There is no chat widget and no pricing table on this URL. "Check our offers"
 * is the offers call to action; pricing is the page it opens.
 * The API sample in the page is a fixed 2020 payload, not a live clock.
 */

const HEADER_SNAPSHOT = `- link "Logo Eurosign Sign better, Sign cheaper":
  - /url: https://www.eurosign.com/en/
  - img "Logo Eurosign"
  - text: Sign better, Sign cheaper
- list:
  - listitem:
    - link "Electronic Signature":
      - /url: https://www.eurosign.com/en/electronic-signature/
  - listitem:
    - link "Pricing":
      - /url: https://www.eurosign.com/en/pricing/
  - listitem:
    - link "API":
      - /url: https://www.eurosign.com/en/api/
  - listitem:
    - link "Industries":
      - /url: "#"
  - listitem:
    - link "FAQ":
      - /url: https://www.eurosign.com/en/faq/
  - listitem:
    - link "Contact":
      - /url: https://www.eurosign.com/en/contact/
- list:
  - listitem:
    - link "Sign In":
      - /url: https://app.eurosign.com/login/
  - listitem:
    - link "BOOK A DEMO":
      - /url: https://www.eurosign.com/en/book-a-demo/`;

const HERO_SNAPSHOT = `- heading "Sign your documents in accordance with EU and International regulations" [level=1]`;

const FOOTER_SNAPSHOT = `- link "Eurosign logo Sign better, Sign cheaper":
  - /url: https://www.eurosign.com/en/
  - img "Eurosign logo"
  - text: Sign better, Sign cheaper
- heading "Electronic Signature" [level=4]
- link "Electronic Signature":
  - /url: https://www.eurosign.com/en/electronic-signature/
- link "What Makes Eurosign Different":
  - /url: https://www.eurosign.com/en/what-makes-eurosign-different/
- link "Check our offers":
  - /url: https://www.eurosign.com/en/pricing/
- link "Documents":
  - /url: https://www.eurosign.com/en/docs/
- heading "Resources" [level=4]
- link "FAQ":
  - /url: https://www.eurosign.com/en/faq/
- link "Request a Demo":
  - /url: https://www.eurosign.com/en/book-a-demo/
- link "API":
  - /url: https://www.eurosign.com/en/api/
- heading "Contact" [level=4]
- link "contact@eurosign.com":
  - /url: mailto:contact@eurosign.com
- link "+44 20 3038 3901":
  - /url: tel:+442030383901
- text: © Eurosign - All rights reserved - Made with ❤ in Paris
- link "Terms of Service":
  - /url: https://www.eurosign.com/en/docs/terms-of-use/
- link "Privacy":
  - /url: https://www.eurosign.com/en/docs/privacy-policy/
- link "Legal Information":
  - /url: https://www.eurosign.com/en/docs/legal-information/
- link "Status":
  - /url: https://eurosign.statuspage.io/`;

export const eurosignHome: NavigationContext = {
  id: 'eurosign-home',
  application: 'Eurosign',
  url: 'https://www.eurosign.com/en/',
  navPath:
    'Open the English homepage and wait until the header (#menu) and the h1 are visible. Do not book a demo, sign in, or dismiss the cookie notice. The offers call to action is the first "Check our offers" link in the hero.',
  keyRegions: [
    {
      id: 'site-header',
      description: 'Header bar: logo, primary links, Sign In, and Book a demo',
      locator: { by: 'css', selector: '#menu' },
    },
    {
      id: 'hero-heading',
      description: 'Hero headline',
      locator: {
        by: 'role',
        role: 'heading',
        name: 'Sign your documents in accordance with EU and International regulations',
        level: 1,
      },
    },
    {
      id: 'offers-cta',
      description: 'Hero call to action, Check our offers, which opens pricing',
      locator: { by: 'role', role: 'link', name: 'Check our offers', exact: true, nth: 0 },
    },
    {
      id: 'footer',
      description: 'Footer: logo, link columns, and legal line',
      locator: { by: 'css', selector: '#footer' },
    },
  ],
  dynamicRegions: [
    {
      id: 'hero-demo',
      description: 'Tablet in the hero that plays the product demo',
      locator: { by: 'css', selector: '.frame-video' },
      reason: 'A video inside the tablet advances on its own. A later visit shows a different frame, which is not a layout change.',
      mask: true,
    },
    {
      id: 'cookie-banner',
      description: 'Cookie notice fixed at the corner of the viewport',
      locator: { by: 'css', selector: '#cookie-bottom' },
      reason: 'The consent notice appears until someone dismisses it, and its copy is not part of the page contract.',
      mask: true,
    },
    {
      id: 'logo-marquee',
      description: 'Scrolling strip of customer logos',
      locator: { by: 'css', selector: '.listIconClient' },
      reason: 'The logos are a marquee. Two copies of the strip move continuously, so a later capture shows different logos in the same slot.',
      mask: true,
    },
    {
      id: 'language-selector',
      description: 'Language menu in the utility bar',
      locator: { by: 'css', selector: 'li.language' },
      reason: 'The label follows the locale, and the menu lists every language the site publishes. That list changes without a layout regression.',
      mask: true,
    },
    {
      id: 'accessibility-toolbar',
      description: 'Accessibility control (typography, spacing, contrast)',
      locator: { by: 'role', role: 'link', name: 'Accessibility' },
      reason: 'Opening it restyles the page (dyslexia font, line spacing, contrast). Those pixels are a visitor setting, not a release.',
      mask: true,
    },
  ],
  ariaSnapshots: [
    {
      description: 'Header links',
      target: { by: 'css', selector: '#menu' },
      snapshot: HEADER_SNAPSHOT,
    },
    {
      description: 'Hero headline',
      target: {
        by: 'role',
        role: 'heading',
        name: 'Sign your documents in accordance with EU and International regulations',
        level: 1,
      },
      snapshot: HERO_SNAPSHOT,
    },
    {
      description: 'Footer links and legal line',
      target: { by: 'css', selector: '#footer' },
      snapshot: FOOTER_SNAPSHOT,
    },
  ],
  landmarks: [],
  stabilizeCssPath: 'fixtures/eurosign-stabilize.css',
  notes:
    'Read-only. No chat widget was present. No pricing table is on this URL. The API code sample uses fixed 2020 dates and is not declared dynamic. The page exposes no banner, navigation, main, or contentinfo roles.',
};

validateNavigationContext(eurosignHome);
