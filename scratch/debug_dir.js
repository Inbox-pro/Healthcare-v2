const fs = require('fs');
try {
  const items = fs.readdirSync('.');
  console.log('readdirSync items count:', items.length);
  for (const name of items) {
    const stat = fs.statSync(name);
    if (stat.isDirectory()) {
      console.log('Dir:', name);
    } else {
      console.log('File:', name);
    }
  }
} catch (e) {
  console.error('Error:', e);
}

