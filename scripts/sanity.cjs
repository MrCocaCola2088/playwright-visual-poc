/**
 * npm run sanity -- --url=https://example.com
 * Optional: --out=path/to/report.pdf
 */
const { spawnSync } = require('child_process');
const path = require('path');

function flag(argv, name) {
  const withEquals = argv.find((arg) => arg.startsWith(`--${name}=`));
  if (withEquals) return withEquals.slice(name.length + 3);
  const index = argv.indexOf(`--${name}`);
  if (index !== -1 && argv[index + 1] && !argv[index + 1].startsWith('--')) return argv[index + 1];
  return undefined;
}

const argv = process.argv.slice(2);
const url = (flag(argv, 'url') || process.env.SANITY_URL || '').trim();
if (!url) {
  console.error('Missing target URL.');
  console.error('');
  console.error('  SANITY_URL=https://example.com npx playwright test sanity');
  console.error('  npm run sanity -- --url=https://example.com');
  process.exit(1);
}
try {
  const parsed = new URL(url);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('protocol');
} catch {
  console.error(`Not an http(s) URL: ${url}`);
  process.exit(1);
}

const env = { ...process.env, SANITY_URL: url };
const out = flag(argv, 'out');
if (out) env.SANITY_REPORT_PATH = path.resolve(out);

const cli = path.join(__dirname, '..', 'node_modules', '@playwright', 'test', 'cli.js');
const result = spawnSync(process.execPath, [cli, 'test', 'tests/sanity', '--project=sanity'], {
  stdio: 'inherit',
  env,
});
process.exit(result.status === null ? 1 : result.status);
