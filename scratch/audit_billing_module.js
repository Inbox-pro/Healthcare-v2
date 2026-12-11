const fs = require('fs');
const path = require('path');

const p = path.join(__dirname, '..', 'frontend', 'src', 'components', 'modules', 'BillingModule.tsx');
const content = fs.readFileSync(p, 'utf8');

const lines = content.split('\n');
console.log('BillingModule lines:', lines.length);

const apiUsages = lines.filter(l => l.includes('billingApi') || l.includes('addInvoice') || l.includes('updateInvoice') || l.includes('recordPayment'));
console.log('Billing actions:');
apiUsages.forEach(u => console.log('  ' + u.trim()));

