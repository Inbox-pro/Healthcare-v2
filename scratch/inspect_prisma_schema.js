const fs = require('fs');
const path = require('path');

const schemaPath = path.join(__dirname, '..', 'backend', 'prisma', 'schema.prisma');
const schema = fs.readFileSync(schemaPath, 'utf8');

const lines = schema.split('\n');
let currentModel = null;
const models = {};

lines.forEach((line, idx) => {
  const trimmed = line.trim();
  if (trimmed.startsWith('model ')) {
    currentModel = trimmed.split(' ')[1];
    models[currentModel] = { fields: [], indexes: [], foreignKeys: [] };
  } else if (currentModel) {
    if (trimmed.startsWith('}')) {
      currentModel = null;
    } else if (trimmed.startsWith('@@index') || trimmed.startsWith('@@unique')) {
      models[currentModel].indexes.push(trimmed);
    } else if (trimmed.length > 0 && !trimmed.startsWith('//')) {
      const parts = trimmed.split(/\s+/);
      const fieldName = parts[0];
      const fieldType = parts[1];
      models[currentModel].fields.push({ name: fieldName, type: fieldType, raw: trimmed });
      if (trimmed.includes('@relation')) {
        models[currentModel].foreignKeys.push({ fieldName, raw: trimmed });
      }
    }
  }
});

console.log('Total Models in Prisma:', Object.keys(models).length);

// Check models with hospitalId but no index on hospitalId
const missingHospitalIdIndex = [];
// Check foreign key fields without indexes
const missingFkIndex = [];

for (const [mName, mData] of Object.entries(models)) {
  const hasHospitalId = mData.fields.some(f => f.name === 'hospitalId');
  const hasHospitalIndex = mData.indexes.some(i => i.includes('hospitalId'));
  if (hasHospitalId && !hasHospitalIndex) {
    missingHospitalIdIndex.push(mName);
  }

  // Check fields ending in Id (e.g. patientId, doctorId, appointmentId)
  mData.fields.forEach(f => {
    if (f.name.endsWith('Id') && f.name !== 'id' && f.name !== 'hospitalId') {
      const isIndexed = mData.indexes.some(i => i.includes(f.name)) || f.raw.includes('@unique');
      if (!isIndexed) {
        missingFkIndex.push(`${mName}.${f.name}`);
      }
    }
  });
}

console.log('\n--- Models with hospitalId lacking @@index([hospitalId]) --- (' + missingHospitalIdIndex.length + ')');
missingHospitalIdIndex.forEach(m => console.log('  ' + m));

console.log('\n--- Foreign Keys / ID References without indexes --- (' + missingFkIndex.length + ')');
missingFkIndex.slice(0, 30).forEach(fk => console.log('  ' + fk));
if (missingFkIndex.length > 30) {
  console.log(`  ... and ${missingFkIndex.length - 30} more`);
}

