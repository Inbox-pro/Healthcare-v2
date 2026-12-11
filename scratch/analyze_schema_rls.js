const fs = require('fs');
const path = require('path');

const schemaPath = path.join(__dirname, '../backend/prisma/schema.prisma');
const migrationPath = path.join(
  __dirname,
  '../backend/prisma/migrations/20261014120000_enable_row_level_security/migration.sql'
);

const schemaContent = fs.readFileSync(schemaPath, 'utf8');
const migrationContent = fs.readFileSync(migrationPath, 'utf8');

// Parse models regex
const modelRegex = /model\s+(\w+)\s+\{([\s\S]*?)\n\}/g;
let match;
const models = {};

while ((match = modelRegex.exec(schemaContent)) !== null) {
  const modelName = match[1];
  const body = match[2];

  let tableName = modelName;
  const mapMatch = body.match(/@@map\("([^"]+)"\)/);
  if (mapMatch) tableName = mapMatch[1];

  const lines = body.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('//'));
  const fields = {};

  for (const line of lines) {
    if (line.startsWith('@@')) continue;
    const parts = line.split(/\s+/);
    if (parts.length >= 2) {
      const fieldName = parts[0];
      const fieldType = parts[1];
      fields[fieldName] = {
        type: fieldType,
        isNullable: fieldType.endsWith('?'),
        raw: line
      };
    }
  }

  models[tableName] = {
    modelName,
    tableName,
    hasHospitalId: !!fields['hospitalId'],
    hospitalIdNullable: fields['hospitalId'] ? fields['hospitalId'].isNullable : null,
    hasPatientId: !!fields['patientId'],
    patientIdNullable: fields['patientId'] ? fields['patientId'].isNullable : null,
    fields
  };
}

console.log('Total Prisma Models parsed:', Object.keys(models).length);

const target7 = [
  'medicine_categories',
  'suppliers',
  'medicine_batches',
  'stock_movements',
  'pharmacy_dispenses',
  'lab_categories',
  'lab_samples'
];

console.log('\n--- TARGET 7 TABLES DETAILS ---');
for (const t of target7) {
  const m = models[t];
  if (!m) {
    console.log(t, ': NOT FOUND IN SCHEMA');
  } else {
    console.log(t, ':', {
      modelName: m.modelName,
      hasHospitalId: m.hasHospitalId,
      hospitalIdNullable: m.hospitalIdNullable,
      hasPatientId: m.hasPatientId,
      patientIdNullable: m.patientIdNullable,
      inMigration: migrationContent.includes(`'${t}'`) || migrationContent.includes(`"${t}"`)
    });
  }
}

// Find all models with hospitalId
const tablesWithHospitalId = Object.values(models).filter(m => m.hasHospitalId);
console.log(`\nModels with hospitalId (${tablesWithHospitalId.length}):`);

const coverageMatrix = [];

for (const m of Object.values(models)) {
  const inMigration = migrationContent.includes(`'${m.tableName}'`) || migrationContent.includes(`"${m.tableName}"`);
  
  // Check relations to find parent if no hospitalId
  let parentTable = null;
  if (!m.hasHospitalId) {
    for (const [fName, fMeta] of Object.entries(m.fields)) {
      if (fMeta.raw.includes('@relation') && fMeta.raw.includes('fields:')) {
        // e.g. invoice Invoice @relation(fields: [invoiceId], references: [id])
        const typeWithoutOpt = fMeta.type.replace('?', '');
        const parentModel = Object.values(models).find(other => other.modelName === typeWithoutOpt);
        if (parentModel && parentModel.hasHospitalId) {
          parentTable = parentModel.tableName;
        }
      }
    }
  }

  coverageMatrix.push({
    modelName: m.modelName,
    tableName: m.tableName,
    hasHospitalId: m.hasHospitalId,
    hospitalIdNullable: m.hospitalIdNullable,
    hasPatientId: m.hasPatientId,
    parentTable,
    inMigration
  });
}

// Print non-covered tables that have hospitalId or parentTable with hospitalId
const missingCoverage = coverageMatrix.filter(c => (c.hasHospitalId || c.parentTable) && !c.inMigration);
console.log('\n--- TABLES REQUIRING RLS BUT MISSING IN MIGRATION ---');
console.table(missingCoverage);

// Print detailed schema definitions for all missing tables
console.log('\n--- DETAILED RELATIONS FOR MISSING TABLES ---');
for (const item of missingCoverage) {
  const m = models[item.tableName];
  console.log(`\nModel: ${m.modelName} (Table: ${m.tableName})`);
  console.log(`  hasHospitalId: ${m.hasHospitalId} (nullable: ${m.hospitalIdNullable})`);
  console.log(`  hasPatientId: ${m.hasPatientId} (nullable: ${m.patientIdNullable})`);
  console.log('  Key Fields / Relations:');
  for (const [fName, fMeta] of Object.entries(m.fields)) {
    if (fName.includes('Id') || fMeta.raw.includes('@relation') || fName === 'id') {
      console.log(`    ${fMeta.raw}`);
    }
  }
}

