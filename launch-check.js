const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = __dirname;
const required = [
  'index.html', 'styles.css', 'app.js', 'media.js', 'api.js', 'legal.js',
  'questions.js', 'config.js', 'manifest.webmanifest', 'sw.js',
  'vendor/supabase.js', 'supabase/schema.sql', 'supabase/seed_questions.sql',
  'supabase/functions/send-notifications/index.ts', '_headers', 'vercel.json'
];

const blockers = [];
const warnings = [];

for (const file of required) {
  if (!fs.existsSync(path.join(root, file))) blockers.push(`Missing required file: ${file}`);
}

const configText = fs.readFileSync(path.join(root, 'config.js'), 'utf8');
const urlMatch = configText.match(/supabaseUrl\s*:\s*['"`]([^'"`]*)['"]/);
const keyMatch = configText.match(/supabaseKey\s*:\s*['"`]([^'"`]*)['"]/);
const supportMatch = configText.match(/supportEmail\s*:\s*['"`]([^'"`]*)['"]/);
const supabaseUrl = urlMatch?.[1].trim() || '';
const supabaseKey = keyMatch?.[1].trim() || '';
const supportEmail = supportMatch?.[1].trim() || '';

if (!/^https:\/\/[^.\s]+\.supabase\.co\/?$/.test(supabaseUrl) && supabaseUrl) {
  blockers.push('supabaseUrl does not look like a standard Supabase HTTPS project URL');
}
if (!supabaseUrl || !supabaseKey) {
  warnings.push('Supabase is not configured; the app is intentionally in demo mode');
} else if (/service[_-]?role/i.test(supabaseKey) || supabaseKey.startsWith('eyJ') && supabaseKey.includes('.')) {
  try {
    const payload = JSON.parse(Buffer.from(supabaseKey.split('.')[1].replace(/-/g, '+').replace(/_/g, '/') + '==', 'base64').toString());
    if (payload.role === 'service_role') blockers.push('Never put a service_role key in config.js');
  } catch {}
}
if (!supportEmail || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(supportEmail)) {
  warnings.push('Add a monitored supportEmail before public launch');
}

for (const file of ['app.js', 'api.js', 'media.js', 'legal.js', 'sw.js']) {
  try {
    execFileSync(process.execPath, ['--check', path.join(root, file)], { stdio: 'ignore' });
  } catch {
    blockers.push(`JavaScript syntax check failed: ${file}`);
  }
}

try {
  execFileSync('python3', ['-c', "from pglast.parser import parse_sql; parse_sql(open('supabase/schema.sql').read())"], {
    cwd: root,
    stdio: 'ignore'
  });
} catch {
  warnings.push('Python SQL parser is unavailable; schema syntax could not be machine-checked');
}

console.log('\nBear With Me launch check');
console.log('==========================');

if (blockers.length) {
  console.log('\nBLOCKERS');
  blockers.forEach(item => console.log(`- ${item}`));
}
if (warnings.length) {
  console.log('\nWarnings');
  warnings.forEach(item => console.log(`- ${item}`));
}

if (!blockers.length && !warnings.length) {
  console.log('\nRepository setup is complete. External Supabase, domain, SMTP, moderation, and account setup still require manual verification.');
} else if (!blockers.length) {
  console.log('\nNo repository blockers found. External setup items remain above.');
} else {
  console.log('\nFix repository blockers before deployment.');
  process.exitCode = 1;
}
