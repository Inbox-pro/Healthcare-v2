const fs = require('fs');
const path = require('path');

const p = path.join(__dirname, '..', 'frontend', 'src', 'context', 'HMSContext.tsx');
const content = fs.readFileSync(p, 'utf8');

const lines = content.split('\n');
lines.forEach((line, idx) => {
  if (line.includes('const admitPatient =') || line.includes('const dischargeInpatient =')) {
    console.log(`\nLine ${idx+1}: ${line}`);
    for (let j = idx; j < Math.min(idx + 40, lines.length); j++) {
      console.log(`  ${j+1}: ${lines[j]}`);
    }
  }
});

