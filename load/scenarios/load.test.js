/**
 * Inbox Health HMS - Standard Load Test Scenario
 * Simulates expected normal hospital operational traffic with multi-role workflows.
 */
import http from 'k6/http';
import { sleep, group } from 'k6';
import { BASE_URL, STAGES, THRESHOLDS, assertSafeTargetUrl } from '../config/load-test.config.js';
import { getAuthHeaders } from '../helpers/auth.js';
import { checkSuccess, checkJson } from '../helpers/checks.js';
import { createSyntheticPatient, createSyntheticVitals, uniqueId } from '../helpers/data.js';
import { createSummaryHandler } from '../helpers/reporter.js';

assertSafeTargetUrl(BASE_URL);

export const options = {
  stages: STAGES.load.stages,
  thresholds: THRESHOLDS.load,
};

export const handleSummary = createSummaryHandler('load', 'Normal Load Test');

export default function () {
  const headers = getAuthHeaders('admin');
  const vuId = __VU;
  const iterId = __ITER;

  // 1. Executive & Administrative Overview
  group('Admin & Dashboard Operations', function () {
    const resStats = http.get(`${BASE_URL}/dashboard/stats`, { headers, tags: { name: 'GET /dashboard/stats' } });
    checkSuccess(resStats, 'Dashboard Stats');

    const resDept = http.get(`${BASE_URL}/departments`, { headers, tags: { name: 'GET /departments' } });
    checkSuccess(resDept, 'Departments List');

    const resAudit = http.get(`${BASE_URL}/audit-logs?limit=20`, { headers, tags: { name: 'GET /audit-logs' } });
    checkSuccess(resAudit, 'Audit Logs');
  });

  // 2. Outpatient & Appointment Workflows
  group('OPD & Patient Management', function () {
    const resPatients = http.get(`${BASE_URL}/patients?limit=20`, { headers, tags: { name: 'GET /patients' } });
    checkSuccess(resPatients, 'Patients List');

    const resAppts = http.get(`${BASE_URL}/appointments?limit=20`, { headers, tags: { name: 'GET /appointments' } });
    checkSuccess(resAppts, 'Appointments List');

    const resAvail = http.get(`${BASE_URL}/doctor-availability`, { headers, tags: { name: 'GET /doctor-availability' } });
    checkSuccess(resAvail, 'Doctor Availability');

    // Create a synthetic patient every 10 iterations to test write throughput safely
    if (iterId % 10 === 0) {
      const patientPayload = JSON.stringify(createSyntheticPatient(`${vuId}_${iterId}_${uniqueId()}`));
      const resCreate = http.post(`${BASE_URL}/patients`, patientPayload, {
        headers,
        tags: { name: 'POST /patients (synthetic)' },
      });
      checkSuccess(resCreate, 'Create Synthetic Patient');
    }
  });

  // 3. Clinical & Inpatient Operations
  group('IPD & Clinical Workflows', function () {
    const resIpd = http.get(`${BASE_URL}/ipd/admissions?limit=15`, { headers, tags: { name: 'GET /ipd/admissions' } });
    checkSuccess(resIpd, 'IPD Admissions');

    const resConsult = http.get(`${BASE_URL}/consultations?limit=15`, { headers, tags: { name: 'GET /consultations' } });
    checkSuccess(resConsult, 'Consultations List');

    const resEr = http.get(`${BASE_URL}/emergency/cases?limit=15`, { headers, tags: { name: 'GET /emergency/cases' } });
    checkSuccess(resEr, 'Emergency Triage');
  });

  // 4. Diagnostic & Pharmacy Operations
  group('Pharmacy, Lab & Diagnostics', function () {
    const resMeds = http.get(`${BASE_URL}/pharmacy/medicines?limit=20`, { headers, tags: { name: 'GET /pharmacy/medicines' } });
    checkSuccess(resMeds, 'Pharmacy Medicines');

    const resStock = http.get(`${BASE_URL}/pharmacy/stock?limit=20`, { headers, tags: { name: 'GET /pharmacy/stock' } });
    checkSuccess(resStock, 'Pharmacy Stock');

    const resLab = http.get(`${BASE_URL}/laboratory/orders?limit=20`, { headers, tags: { name: 'GET /laboratory/orders' } });
    checkSuccess(resLab, 'Lab Orders');

    const resRad = http.get(`${BASE_URL}/radiology/orders?limit=20`, { headers, tags: { name: 'GET /radiology/orders' } });
    checkSuccess(resRad, 'Radiology Orders');
  });

  // 5. Financial & Support Services
  group('Billing & Operational Services', function () {
    const resBilling = http.get(`${BASE_URL}/billing/invoices?limit=20`, { headers, tags: { name: 'GET /billing/invoices' } });
    checkSuccess(resBilling, 'Billing Invoices');

    const resBlood = http.get(`${BASE_URL}/blood-bank/stock`, { headers, tags: { name: 'GET /blood-bank/stock' } });
    checkSuccess(resBlood, 'Blood Bank Stock');

    const resAmb = http.get(`${BASE_URL}/ambulances`, { headers, tags: { name: 'GET /ambulances' } });
    checkSuccess(resAmb, 'Ambulances List');
  });

  sleep(1);
}

