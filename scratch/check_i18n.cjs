const fs = require('fs');
const path = require('path');

const localesDir = path.resolve(__dirname, '../frontend/src/i18n/locales');
const files = ['en.json', 'de.json', 'nl.json'];
const data = {};

let hasError = false;

for (const file of files) {
  const filePath = path.join(localesDir, file);
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    data[file] = JSON.parse(raw);
    console.log(`PASS: ${file} is valid JSON (${Object.keys(data[file]).length} top-level keys).`);
  } catch (err) {
    console.error(`FAIL: ${file} JSON parse error:`, err.message);
    hasError = true;
  }
}

if (!hasError) {
  function getDeepKeys(obj, prefix = '') {
    let keys = [];
    for (const [k, v] of Object.entries(obj)) {
      const fullKey = prefix ? `${prefix}.${k}` : k;
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        keys = keys.concat(getDeepKeys(v, fullKey));
      } else {
        keys.push(fullKey);
      }
    }
    return keys;
  }

  const enKeys = new Set(getDeepKeys(data['en.json']));
  const deKeys = new Set(getDeepKeys(data['de.json']));
  const nlKeys = new Set(getDeepKeys(data['nl.json']));

  console.log(`Key counts: EN=${enKeys.size}, DE=${deKeys.size}, NL=${nlKeys.size}`);

  const missingInDe = [...enKeys].filter(k => !deKeys.has(k));
  const missingInNl = [...enKeys].filter(k => !nlKeys.has(k));
  const extraInDe = [...deKeys].filter(k => !enKeys.has(k));
  const extraInNl = [...nlKeys].filter(k => !enKeys.has(k));

  console.log(`Missing in DE (relative to EN): ${missingInDe.length}`);
  if (missingInDe.length > 0) console.log('Sample missing in DE:', missingInDe.slice(0, 5));
  console.log(`Missing in NL (relative to EN): ${missingInNl.length}`);
  if (missingInNl.length > 0) console.log('Sample missing in NL:', missingInNl.slice(0, 5));
  console.log(`Extra in DE: ${extraInDe.length}`);
  console.log(`Extra in NL: ${extraInNl.length}`);
}

