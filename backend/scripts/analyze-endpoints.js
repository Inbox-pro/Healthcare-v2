const fs = require('fs');
const path = require('path');

const endpoints = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '../discovered-endpoints.json'), 'utf8')
);

console.log('Total Discovered Endpoints:', endpoints.length);

const methodCounts = {};
const controllerCounts = {};
let authRequiredCount = 0;
let publicCount = 0;
let parameterizedCount = 0;

endpoints.forEach((ep) => {
  methodCounts[ep.method] = (methodCounts[ep.method] || 0) + 1;
  controllerCounts[ep.controller] = (controllerCounts[ep.controller] || 0) + 1;
  if (ep.authRequired) authRequiredCount++;
  else publicCount++;
  if (ep.routePath.includes(':')) parameterizedCount++;
});

console.log('\nMethod Breakdown:');
console.table(methodCounts);

console.log('\nAuthentication Requirement:');
console.log({ authRequired: authRequiredCount, public: publicCount });

console.log('\nParameterized vs Static:');
console.log({
  parameterized: parameterizedCount,
  static: endpoints.length - parameterizedCount,
});

console.log('\nControllers:');
console.table(controllerCounts);

