const fs = require('fs');
const path = require('path');

function getAllFiles(dir, exts = ['.ts', '.tsx', '.js', '.jsx', '.json']) {
  let results = [];
  const list = fs.readdirSync(dir);
  for (const file of list) {
    if (['node_modules', '.git', 'dist', 'build', '.cache'].includes(file)) continue;
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat && stat.isDirectory()) {
      results = results.concat(getAllFiles(fullPath, exts));
    } else {
      if (exts.includes(path.extname(fullPath))) {
        results.push(fullPath);
      }
    }
  }
  return results;
}

const srcDir = path.resolve(__dirname, '../frontend/src');
const allSrcFiles = getAllFiles(srcDir);
const allProjectFiles = getAllFiles(path.resolve(__dirname, '..'), ['.ts', '.tsx', '.js', '.jsx', '.json', '.cjs', '.mjs', '.html']);

const unreferenced = [];

for (const file of allSrcFiles) {
  const baseName = path.basename(file, path.extname(file));
  const fileName = path.basename(file);
  if (['main', 'App', 'index', 'vite-env.d'].includes(baseName)) continue;
  if (file.includes('locales')) continue;

  let refCount = 0;
  for (const sFile of allProjectFiles) {
    if (sFile === file) continue;
    const content = fs.readFileSync(sFile, 'utf8');
    if (content.includes(baseName)) {
      refCount++;
      break;
    }
  }

  if (refCount === 0) {
    unreferenced.push({
      file: path.relative(path.resolve(__dirname, '..'), file),
      size: fs.statSync(file).size
    });
  }
}

console.log('Unreferenced files in frontend/src:\n', JSON.stringify(unreferenced, null, 2));

