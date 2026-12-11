const fs = require('fs');
const path = require('path');

function findPkg(dir) {
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', 'dist'].includes(item.name)) continue;
    const full = path.join(dir, item.name);
    if (item.isDirectory()) findPkg(full);
    else if (item.name === 'package.json') console.log(full);
  }
}
findPkg('.');

