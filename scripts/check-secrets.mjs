import { execFileSync } from 'node:child_process';

const stagedOnly = process.argv.includes('--staged');
const selfTest = process.argv.includes('--self-test');

const SKIP_NAMES = new Set([
  'package-lock.json',
  'CHANGELOG_STATE.md',
]);

const BLOCKED_PATH =
  /(?:^|\/)(?:\.env(?:\.(?!example$|sample$)[^/]+)?|env\.production|images\.env|docker-compose\.override\.yml|credentials\.json|id_(?:rsa|ed25519|ecdsa|dsa))$|\.(?:pem|key|p12|pfx|ppk)$|service-account[^/]*\.json$/i;

const CONTENT_RULES = [
  {
    name: 'private key',
    re: /-----BEGIN (?:[A-Z0-9]+ )?PRIVATE KEY-----/,
  },
  {
    name: 'GitHub token',
    re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b|\bgithub_pat_[A-Za-z0-9_]{20,}\b/,
  },
  {
    name: 'AWS access key',
    re: /\bAKIA[0-9A-Z]{16}\b/,
  },
  {
    name: 'Slack token',
    re: /\bxox[baprs]-[0-9A-Za-z-]{10,}/,
  },
  {
    name: 'Google API key',
    re: /\bAIza[0-9A-Za-z\-_]{35}\b/,
  },
  {
    name: 'Stripe live secret',
    re: /\bsk_live_[0-9a-zA-Z]{16,}\b/,
  },
];

const ALLOWED_PASSWORDS = new Set([
  'scot123',
  'password',
  'PASSWORD',
  'changeme',
  'secret',
  'example',
  'replace-with-a-long-password',
]);

function git(args) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
}

function listedFiles() {
  const args = stagedOnly
    ? ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z']
    : ['ls-files', '-z'];
  return git(args).split('\0').filter(Boolean);
}

function fileText(file) {
  try {
    const raw = stagedOnly
      ? execFileSync('git', ['show', `:${file}`], { maxBuffer: 8 * 1024 * 1024 })
      : execFileSync('git', ['show', `HEAD:${file}`], { maxBuffer: 8 * 1024 * 1024 });
    if (raw.includes(0)) return null;
    return raw.toString('utf8');
  } catch {
    return null;
  }
}

function allowedPassword(value) {
  if (ALLOWED_PASSWORDS.has(value)) return true;
  if (
    value.includes('${') ||
    value.includes('YOUR_') ||
    value.startsWith('<') ||
    value.startsWith('replace-with-') ||
    value === '%s\\n' ||
    value === '%s' ||
    value === '-}' ||
    value.startsWith('-')
  ) {
    return true;
  }
  return false;
}

function looksLikeConfig(file) {
  return /\.(ya?ml|env|example)$/i.test(file) || file.includes('docker-compose');
}

function scanText(file, text, checkAssignments = true) {
  const findings = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((line, index) => {
    for (const rule of CONTENT_RULES) {
      if (rule.re.test(line)) {
        findings.push({ file, line: index + 1, name: rule.name });
      }
    }
    const url = line.match(/postgres(?:ql)?:\/\/[^:\s'"]+:([^@\s'"]+)@/i);
    if (url && !allowedPassword(url[1])) {
      findings.push({ file, line: index + 1, name: 'database password in a URL' });
    }
    if (!checkAssignments) return;
    const assigned = line.match(
      /\b(?:POSTGRES_PASSWORD|DATABASE_PASSWORD|VM_SSH_KEY|SECRET_KEY|API_KEY|INTERNAL_API_SECRET|JWT_SECRET|SESSION_SECRET|CLIENT_SECRET)\b\s*[:=]\s*['"]?([^'"\s#]+)/i,
    );
    if (assigned && !allowedPassword(assigned[1])) {
      findings.push({ file, line: index + 1, name: 'secret assignment' });
    }
  });
  return findings;
}

function scanFiles() {
  const findings = [];
  for (const file of listedFiles()) {
    const base = file.split('/').pop();
    if (SKIP_NAMES.has(base)) continue;
    if (BLOCKED_PATH.test(file.replaceAll('\\', '/'))) {
      findings.push({ file, line: 0, name: 'secret file' });
      continue;
    }
    const text = fileText(file);
    if (text) findings.push(...scanText(file, text, looksLikeConfig(file)));
  }
  return findings;
}

function assertFinding(label, text, expectHit) {
  const hits = scanText('sample', text);
  const hit = hits.length > 0;
  if (hit !== expectHit) {
    console.error(`Self-test failed: ${label}`);
    process.exit(1);
  }
}

if (selfTest) {
  assertFinding('private key', '-----BEGIN OPENSSH ' + 'PRIVATE KEY-----\nabc', true);
  assertFinding('github token', 'token ghp_' + 'a'.repeat(24), true);
  assertFinding('demo database url', 'postgresql://scot:scot123@localhost:5432/scot_erp', false);
  assertFinding(
    'real database url',
    'postgresql://scot:' + 's3cret-value-99' + '@db:5432/scot_erp',
    true,
  );
  assertFinding('placeholder password', 'POSTGRES_PASSWORD=replace-with-a-long-password', false);
  assertFinding('example file skipped by caller', 'PASSWORD=PASSWORD', false);
  console.log('Secret checks passed the self-test.');
  process.exit(0);
}

const findings = scanFiles();
if (findings.length === 0) {
  process.exit(0);
}

console.error('Commit blocked. Remove secrets before committing:');
for (const finding of findings) {
  const place = finding.line ? `${finding.file}:${finding.line}` : finding.file;
  console.error(`  ${place} — ${finding.name}`);
}
console.error('Keep passwords and keys in .env files or GitHub secrets. Those files are ignored.');
process.exit(1);
