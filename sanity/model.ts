export type CheckStatus = 'pass' | 'warn' | 'fail';

export type CheckResult = {
  id: string;
  title: string;
  status: CheckStatus;
  /** One or two sentences a reader can act on. */
  summary: string;
  evidence: string[];
};

export type ScreenshotShot = {
  label: string;
  /** Absolute or cwd-relative file path of a JPEG. */
  file: string;
  width: number;
  height: number;
  note?: string;
};

export type AuditReport = {
  requestedUrl: string;
  finalUrl: string;
  /** Hostname without a leading www, used as the report title. */
  displayHost: string;
  dateLabel: string;
  checkedAtIso: string;
  elapsedMs: number;
  checks: CheckResult[];
  screenshots: ScreenshotShot[];
};

export type Priority = 'High' | 'Medium';

export type Recommendation = {
  priority: Priority;
  title: string;
  text: string;
};
