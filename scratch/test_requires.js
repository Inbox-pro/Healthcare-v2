const path = require('path');
const fs = require('fs');

const p = path.resolve(process.cwd(), 'backend/node_modules');
process.env.NODE_PATH = p;
require('module').Module._initPaths();

const ambPath = path.resolve(process.cwd(), 'backend/dist/ambulance/ambulance.service.js');
console.log('Amb file exists:', fs.existsSync(ambPath));
const { AmbulanceService } = require(ambPath);
console.log('AmbulanceService loaded:', typeof AmbulanceService);

const docPath = path.resolve(process.cwd(), 'backend/dist/documents/documents.service.js');
const { DocumentsService } = require(docPath);
console.log('DocumentsService loaded:', typeof DocumentsService);

const insPath = path.resolve(process.cwd(), 'backend/dist/insurance/insurance.service.js');
const { InsuranceService } = require(insPath);
console.log('InsuranceService loaded:', typeof InsuranceService);

const aptPath = path.resolve(process.cwd(), 'backend/dist/appointments/appointments.service.js');
const { AppointmentsService } = require(aptPath);
console.log('AppointmentsService loaded:', typeof AppointmentsService);

