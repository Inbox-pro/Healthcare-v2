const fs = require('fs');
const path = require('path');

const hmsContextPath = path.join(__dirname, '..', 'frontend', 'src', 'context', 'HMSContext.tsx');
const content = fs.readFileSync(hmsContextPath, 'utf8');

const lines = content.split('\n');
console.log('HMSContext total lines:', lines.length);

const apiCalls = lines.filter(l => l.includes('Api.') || l.includes('patientsApi') || l.includes('appointmentsApi') || l.includes('doctorsApi'));
console.log('API service calls in HMSContext:', apiCalls.length);
apiCalls.forEach(c => console.log('  ' + c.trim()));

const storageLoads = lines.filter(l => l.includes('localStorage.getItem'));
console.log('\nLocalStorage loads in HMSContext:', storageLoads.length);
storageLoads.forEach(s => console.log('  ' + s.trim()));

