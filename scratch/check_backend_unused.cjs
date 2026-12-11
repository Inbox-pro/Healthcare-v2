const fs = require('fs');
const path = require('path');

function getAllFiles(dir, exts = ['.ts', '.js']) {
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

const srcDir = path.resolve(__dirname, '../backend/src');
const allSrcFiles = getAllFiles(srcDir);
const allProjectFiles = getAllFiles(path.resolve(__dirname, '..'), ['.ts', '.tsx', '.js', '.jsx', '.json', '.cjs', '.mjs', '.sql']);

const unreferenced = [];

for (const file of allSrcFiles) {
  const baseName = path.basename(file, path.extname(file));
  if (['main', 'app.module', 'app.controller', 'app.service'].includes(baseName)) continue;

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

console.log('Unreferenced files in backend/src:\n', JSON.stringify(unreferenced, null, 2));

