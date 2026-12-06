import type { NavigationContext } from '../types';
import { validateNavigationContext } from '../validate';

/**
 * Public homepage, probed in headless Chromium on 2026-12-06.
 *
 * The header and footer are stable chrome. The rest of the page is autoplaying
 * video, launch countdowns, and campaign slides ("Go For Orbit", flight dates).
 * Those are dynamic on purpose: a pixel change there is noise, a pixel change
 * in the nav or footer is the contract.
 *
 * Accessible names are copied from the live tree, including "Earch Orbit".
 */

const BANNER_SNAPSHOT = `- banner:
  - navigation:
    - link:
      - /url: /
      - img
    - text: Vehicles
    - list "SpaceX vehicles menu":
      - listitem:
        - link "Go to Dragon page":
          - /url: /vehicles/dragon
          - text: Dragon
      - listitem:
        - link "Go to Falcon 9 page":
          - /url: /vehicles/falcon-9
          - text: Falcon 9
      - listitem:
        - link "Go to Falcon Heavy page":
          - /url: /vehicles/falcon-heavy
          - text: Falcon Heavy
      - listitem:
        - link "Go to Starfall page":
          - /url: /starfall
          - text: Starfall
      - listitem:
        - link "Go to Starship page":
          - /url: /vehicles/starship
          - text: Starship
    - text: Human Spaceflight
    - list "SpaceX Human Spaceflight menu":
      - listitem:
        - link "Go to Overview page":
          - /url: /humanspaceflight/overview
          - text: Overview
      - listitem:
        - link "Go to Space Station page":
          - /url: /humanspaceflight/iss
          - text: Space Station
      - listitem:
        - link "Go to Earch Orbit page":
          - /url: /humanspaceflight/earth
          - text: Earth Orbit
      - listitem:
        - link "Go to The Moon page":
          - /url: /humanspaceflight/moon
          - text: The Moon
      - listitem:
        - link "Go to Mars & Beyond page":
          - /url: /humanspaceflight/mars
          - text: Mars & Beyond
    - link "Starlink website":
      - /url: https://starlink.com
      - text: Starlink
    - link "Starshield":
      - /url: /starshield
    - text: SPACEXSI
    - list "SpaceXSI menu":
      - listitem:
        - link "Go to Grok's page":
          - /url: https://spacexsi.com
          - text: GROK
      - listitem:
        - link "Go to AI Satellite page":
          - /url: /spacexsi/starmind
          - text: STARMIND
    - link "Open the terafab website":
      - /url: https://terafab.ai
      - text: Terafab
    - text: Company
    - list "SpaceX company menu":
      - listitem:
        - link "Go to careers page":
          - /url: /careers
          - text: Careers
      - listitem:
        - link "Go to content page":
          - /url: /content
          - text: Content
      - listitem:
        - link "Go to investor relations page":
          - /url: https://ir.spacex.com
          - text: Investors
      - listitem:
        - link "Go to mission page":
          - /url: /mission
          - text: Mission
      - listitem:
        - link "Go to sites page":
          - /url: /sites
          - text: Sites
      - listitem:
        - link "Go to updates page":
          - /url: /updates
          - text: Updates
    - text: Shop
    - list "Shop menu":
      - listitem:
        - link "Go to the SpaceX Shop":
          - /url: https://shop.spacex.com
          - text: SpaceX
      - listitem:
        - link "Go to the xAI Shop":
          - /url: https://shop.x.com
          - text: SPACEXSI
    - text: Upcoming Launches
    - img`;

const FOOTER_SNAPSHOT = `- contentinfo:
  - navigation:
    - link "SpaceX X":
      - /url: https://x.com/SpaceX
      - button:
        - img
    - navigation:
      - link "SpaceX careers page":
        - /url: /careers
        - text: Careers
      - link "Go to investor relations page":
        - /url: https://ir.spacex.com
        - text: Investors
      - link "SpaceX Privacy Policy":
        - /url: assets/media/privacy_policy_spacex.pdf
        - text: Privacy Policy
      - link "Information for SpaceX suppliers":
        - /url: /supplier
        - text: Suppliers
      - link "SpaceX updates page":
        - /url: /updates
        - text: Updates
    - text: © 2026 SpaceX`;

export const spacexHome: NavigationContext = {
  id: 'spacex-home',
  application: 'SpaceX',
  url: 'https://www.spacex.com/',
  navPath:
    'Open the homepage and wait until the header navigation and the footer are present. Do not open Upcoming Launches; the countdown behind that control changes with the clock. Screenshot the primary navigation and the footer. Leave hero videos and campaign slides out of the pixel contract.',
  keyRegions: [
    {
      id: 'primary-nav',
      description: 'Primary navigation bar (logo, section links, Upcoming Launches control)',
      locator: {
        by: 'role',
        role: 'navigation',
        within: { by: 'role', role: 'banner' },
      },
    },
    {
      id: 'footer',
      description: 'Footer bar (social link, policy links, copyright)',
      locator: { by: 'role', role: 'contentinfo' },
    },
  ],
  dynamicRegions: [
    {
      id: 'hero-video',
      description: 'Autoplaying background and section videos',
      locator: { by: 'css', selector: 'video' },
      reason: 'Video frames advance on their own. The box covers the viewport, so it is not masked (that would paint over the header); screenshots set video opacity to 0 and pin the page background to black.',
      mask: false,
    },
    {
      id: 'launch-countdown',
      description: 'Launch countdown and date chips',
      locator: { by: 'css', selector: '.countdown' },
      reason: 'The text is a clock or a launch window and changes without a layout change.',
      mask: true,
    },
    {
      id: 'featured-campaign',
      description: 'Homepage feature stories',
      locator: { by: 'css', selector: 'featured-media' },
      reason: 'Campaign headlines, dates, and flight names rotate (for example "Go For Orbit" and the current Starship flight). A pixel change here is content, not a chrome regression.',
      mask: false,
    },
    {
      id: 'featured-missions',
      description: 'Upcoming-launch strip',
      locator: { by: 'css', selector: '.featured-missions' },
      reason: 'The manifest lists whichever launches are next, so the copy changes as the schedule changes.',
      mask: true,
    },
  ],
  ariaSnapshots: [
    {
      description: 'Header navigation, including closed menus that stay in the accessibility tree',
      target: { by: 'role', role: 'banner' },
      snapshot: BANNER_SNAPSHOT,
    },
    {
      description: 'Footer links and copyright',
      target: { by: 'role', role: 'contentinfo' },
      snapshot: FOOTER_SNAPSHOT,
    },
  ],
  landmarks: [
    {
      role: 'banner',
      description: 'Site header. The banner element can be a zero-height wrapper; the visible bar is the navigation inside it.',
      visible: false,
    },
    {
      role: 'navigation',
      description: 'Primary navigation',
      within: { by: 'role', role: 'banner' },
      visible: true,
    },
    {
      role: 'contentinfo',
      description: 'Footer',
      visible: true,
    },
  ],
  stabilizeCssPath: 'fixtures/spacex-stabilize.css',
  notes:
    'No consent banner was present in headless Chromium. Viewport is fixed at 1280×800, animations are disabled, reduced motion is on, locale is en-US, and the timezone is UTC. The copyright year is part of the footer contract and changes once a year. Hero campaign text is intentionally not a key region.',
};

validateNavigationContext(spacexHome);
