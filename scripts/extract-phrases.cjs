const fs = require('fs');
const path = require('path');

const frontendRoot = fs.existsSync(path.resolve(__dirname, '../frontend/src')) ? path.resolve(__dirname, '../frontend') : fs.existsSync(path.resolve(__dirname, 'frontend/src')) ? path.resolve(__dirname, 'frontend') : __dirname;
const modulesDir = path.resolve(frontendRoot, 'src/components/modules');
const files = fs.readdirSync(modulesDir).filter(f => f.endsWith('.tsx'));

const extractedPhrases = new Set();

files.forEach(file => {
  const content = fs.readFileSync(path.join(modulesDir, file), 'utf8');
  // Match text inside >...< tags
  const matches = content.match(/>([^<>{}\n\r]+)</g);
  if (matches) {
    matches.forEach(m => {
      let text = m.slice(1, -1).trim();
      text = text.replace(/&bull;/g, '•').replace(/&amp;/g, '&').replace(/&rarr;/g, '→').replace(/&nbsp;/g, ' ');
      if (text.length > 1 && text.length < 80 && !/^[\d\s.,:;!?%$\-+*#\/\\(\)\[\]]+$/.test(text)) {
        if (!text.startsWith('function') && !text.startsWith('const ') && !text.startsWith('import ') && !text.includes('=>') && !text.includes('return ') && !text.includes('{') && !text.includes('}')) {
          extractedPhrases.add(text);
        }
      }
    });
  }

  // Placeholders
  const placeholderMatches = content.match(/placeholder=["']([^"']+)["']/g);
  if (placeholderMatches) {
    placeholderMatches.forEach(p => {
      const text = p.replace(/^placeholder=["']/, '').replace(/["']$/, '').trim();
      if (text && text.length > 1) extractedPhrases.add(text);
    });
  }

  // Titles
  const titleMatches = content.match(/title=["']([^"']+)["']/g);
  if (titleMatches) {
    titleMatches.forEach(p => {
      const text = p.replace(/^title=["']/, '').replace(/["']$/, '').trim();
      if (text && text.length > 1 && !text.includes('{')) extractedPhrases.add(text);
    });
  }
});

const list = Array.from(extractedPhrases).sort();
fs.writeFileSync(path.resolve(__dirname, 'extracted_phrases.json'), JSON.stringify(list, null, 2), 'utf8');
console.log('Saved', list.length, 'phrases to extracted_phrases.json');
