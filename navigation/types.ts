import type { Page } from '@playwright/test';

/** Role argument accepted by Playwright's getByRole. */
export type AriaRole = Parameters<Page['getByRole']>[0];

/**
 * Machine-readable Navigation Context.
 *
 * The spec-file comment blocks remain the human notes from exploration.
 * This object is what a test or an agent loads: which URL to open, which
 * regions are the contract, which regions are allowed to move (and why),
 * and what the accessible tree should look like.
 *
 * Pixel diffs only say that something moved. These fields are how a failure
 * is separated into a real regression, declared noise, or an area nobody
 * claimed.
 */

export type LocatorBy = 'role' | 'label' | 'placeholder' | 'text' | 'testid' | 'css';

/** JSON-serializable locator. Role / ARIA is preferred for key regions. */
export type LocatorSpec = {
  by: LocatorBy;
  role?: AriaRole;
  /** Accessible name, label text, placeholder, or text content, depending on `by`. */
  name?: string;
  text?: string;
  testId?: string;
  selector?: string;
  exact?: boolean;
  /** Heading level, only for role "heading". */
  level?: number;
  /** Disambiguate when several elements match. */
  nth?: number;
  /** Resolve this locator inside another one. */
  within?: LocatorSpec;
};

export type Box = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type RegionSpec = {
  id: string;
  description: string;
  locator: LocatorSpec;
  /**
   * Why pixels here are not a regression. Required on dynamic regions
   * (a countdown, a video frame, a campaign slide, a consent banner).
   */
  reason?: string;
  /**
   * Paint over this region during toHaveScreenshot. Defaults to true for
   * dynamic regions. Set false for a full-bleed backdrop: masking it would
   * also cover a key region that sits on top (the transparent header).
   * Those backdrops are frozen with `stabilizeCssPath` instead, and they
   * still count as dynamic when a diff is triaged.
   */
  mask?: boolean;
};

export type AriaContract = {
  description: string;
  target: LocatorSpec;
  /** Playwright aria-snapshot YAML, the same text `toMatchAriaSnapshot` takes. */
  snapshot: string;
};

export type LandmarkSpec = {
  role: AriaRole;
  name?: string;
  description: string;
  within?: LocatorSpec;
  /**
   * When false, the landmark only has to be in the accessibility tree.
   * The SpaceX header banner is a zero-height wrapper; its navigation is
   * the visible bar.
   */
  visible?: boolean;
};

export type NavigationContext = {
  id: string;
  application: string;
  /** Absolute page URL. */
  url: string;
  /** How a person or an agent reaches the state under contract. */
  navPath: string;
  keyRegions: RegionSpec[];
  dynamicRegions: Array<RegionSpec & { reason: string }>;
  ariaSnapshots: AriaContract[];
  landmarks: LandmarkSpec[];
  /**
   * CSS file applied only while screenshots are taken (Playwright stylePath).
   * Path is relative to the repo root.
   */
  stabilizeCssPath?: string;
  notes?: string;
};

export type RegionKind = 'key' | 'dynamic';

/** A region box in screenshot coordinates, ready for diff triage. */
export type RegionBox = {
  id: string;
  kind: RegionKind;
  description: string;
  reason?: string;
  mask?: boolean;
  box: Box;
};

export type TriageVerdict = 'likely-noise' | 'likely-regression' | 'needs-review' | 'no-diff';

export type TriageKind = 'sample' | 'failure';

export type TriageRegionStat = {
  id: string;
  kind: RegionKind;
  description: string;
  reason?: string;
  mask?: boolean;
  pixels: number;
  box: Box;
};

export type TriageBucketRegion = {
  id: string;
  description: string;
  reason?: string;
  pixels: number;
};

export type TriageReport = {
  kind: TriageKind;
  verdict: TriageVerdict;
  summary: string;
  pageId: string;
  pageUrl: string;
  screenshot: string;
  changedPixels: number;
  tolerance: number;
  imageSize: { width: number; height: number };
  sizeMismatch?: {
    expected: { width: number; height: number };
    actual: { width: number; height: number };
  };
  buckets: {
    key: { pixels: number; regions: TriageBucketRegion[] };
    dynamic: { pixels: number; regions: TriageBucketRegion[] };
    undeclared: { pixels: number };
  };
  regions: TriageRegionStat[];
  rule: string;
};
