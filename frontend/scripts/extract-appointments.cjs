const fs = require('fs');
const content = fs.readFileSync('src/components/modules/AppointmentsModule.tsx', 'utf8');
const en = JSON.parse(fs.readFileSync('src/i18n/locales/en.json', 'utf8'));

const strings = new Set();

// toast strings
const toastMatches = content.matchAll(/(title|message):\s*['"]([^'"]+)['"]/g);
for (const m of toastMatches) strings.add(m[2]);

// JSX text between > and <
const jsxMatches = content.matchAll(/>([^<>{}\n]+)</g);
for (const m of jsxMatches) {
  const s = m[1].trim();
  if (s && s.length > 1 && !s.startsWith('$') && !s.startsWith('#') && !/^\d+$/.test(s) && !s.startsWith('(')) {
    strings.add(s);
  }
}

// placeholders and titles
const attrMatches = content.matchAll(/(placeholder|title|aria-label)=['"]([^'"]+)['"]/g);
for (const m of attrMatches) strings.add(m[2]);

console.log('Total extracted candidates:', strings.size);
const missing = [];
for (const s of strings) {
  if (!en[s] && !en.phrases?.[s] && !en.common?.[s] && !en.statuses?.[s] && !en.roles?.[s]) {
    missing.push(s);
  }
}
console.log('Missing count:', missing.length);
console.log('Missing list:', JSON.stringify(missing, null, 2));

