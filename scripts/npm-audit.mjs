import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const allow = new Set(
  JSON.parse(readFileSync(new URL('./audit-allowlist.json', import.meta.url), 'utf8')),
);
const directories = process.argv.slice(2);
const blocking = [];

for (const directory of directories) {
  const result = spawnSync('npm', ['audit', '--omit=dev', '--json'], {
    cwd: directory,
    encoding: 'utf8',
    shell: true,
  });
  const raw = result.stdout || '';
  if (!raw) {
    throw new Error(result.stderr || `npm audit failed in ${directory}`);
  }
  const report = JSON.parse(raw);
  for (const [name, vuln] of Object.entries(report.vulnerabilities ?? {})) {
    if (vuln.severity !== 'high' && vuln.severity !== 'critical') continue;
    const ids = [];
    for (const item of vuln.via ?? []) {
      const url = typeof item === 'object' && item ? item.url : '';
      const match = String(url).match(/GHSA-[0-9a-z-]+/i);
      if (match) ids.push(match[0]);
    }
    const fresh = ids.filter((id) => !allow.has(id));
    if (ids.length === 0 || fresh.length > 0) {
      if (ids.length === 0) continue;
      blocking.push(`${directory}: ${name} ${fresh.join(', ')}`);
    }
  }
}

if (blocking.length) {
  console.error('Dependency audit found vulnerabilities that are not on the allowlist:');
  for (const line of blocking) console.error(`  ${line}`);
  process.exit(1);
}

console.log('Dependency audit passed. Known transitive advisories are listed in scripts/audit-allowlist.json.');
