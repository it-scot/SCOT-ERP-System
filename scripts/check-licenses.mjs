import { readFileSync } from 'node:fs';

const lockfiles = ['backend/package-lock.json', 'frontend/package-lock.json'];

function isDenied(license) {
  const text = String(license).toUpperCase();
  if (text.includes(' OR ')) return text.split(' OR ').every(isDenied);
  if (text.includes(' AND ')) return text.split(' AND ').some(isDenied);
  if (text.includes('AGPL') || text.includes('SSPL') || text.includes('EUPL')) return true;
  return text.includes('GPL') && !text.includes('LGPL');
}

const violations = [];

for (const file of lockfiles) {
  const lock = JSON.parse(readFileSync(file, 'utf8'));
  for (const [name, meta] of Object.entries(lock.packages ?? {})) {
    if (!name || meta.dev) continue;
    const license = meta.license;
    if (!license || typeof license !== 'string') continue;
    if (isDenied(license)) violations.push(`${file}: ${name} (${license})`);
  }
}

if (violations.length) {
  console.error('Copyleft licenses are not allowed in production dependencies:');
  for (const line of violations) console.error(`  ${line}`);
  process.exit(1);
}

console.log('Production dependency licenses passed.');
