/**
 * How the sanity suite is requested from the command line.
 * The default `npm test` argv does not match, so TodoMVC CI never enters this path.
 */

export function wantsSanitySuite(argv: readonly string[]): boolean {
  return argv.some((arg) => {
    const value = arg.split('=')[0] ?? arg;
    if (value === 'sanity' || value.endsWith('/sanity') || value.endsWith('\\sanity')) return true;
    return /[/\\]sanity[/\\]/.test(value);
  });
}

export function validateSanityUrl(url: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`SANITY_URL is not a valid URL: ${url}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`SANITY_URL must be http or https. Received ${parsed.protocol}`);
  }
  return parsed;
}

export function assertSanityUrl(argv: readonly string[], env: NodeJS.ProcessEnv): void {
  if (!wantsSanitySuite(argv)) return;
  const url = env.SANITY_URL?.trim();
  if (!url) {
    console.error('');
    console.error('Missing target URL for the sanity suite.');
    console.error('');
    console.error('  SANITY_URL=https://example.com npx playwright test sanity');
    console.error('  npm run sanity -- --url=https://example.com');
    console.error('');
    process.exit(1);
  }
  try {
    validateSanityUrl(url);
  } catch (error) {
    console.error('');
    console.error(error instanceof Error ? error.message : String(error));
    console.error('');
    process.exit(1);
  }
}
