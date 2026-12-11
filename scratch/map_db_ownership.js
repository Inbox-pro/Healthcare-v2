const fs = require('fs');
const path = require('path');

const backendSrc = path.join(__dirname, '..', 'backend', 'src');
const list = fs.readdirSync(backendSrc);

const results = [];

list.forEach(dir => {
  const full = path.join(backendSrc, dir);
  if (fs.statSync(full).isDirectory()) {
    const serviceFiles = fs.readdirSync(full).filter(f => f.endsWith('.service.ts'));
    serviceFiles.forEach(sf => {
      const sp = path.join(full, sf);
      const content = fs.readFileSync(sp, 'utf8');
      const hasMongoose = content.includes('@InjectModel') || content.includes('Model<');
      const hasPrisma = content.includes('PrismaService') || content.includes('this.prisma');
      let pattern = 'NONE';
      if (hasMongoose && hasPrisma) pattern = 'DUAL (Mongoose + Prisma)';
      else if (hasPrisma) pattern = 'PRISMA ONLY (PostgreSQL)';
      else if (hasMongoose) pattern = 'MONGOOSE ONLY (MongoDB)';

      results.push({
        module: dir,
        service: sf,
        pattern,
        hasMongoose,
        hasPrisma
      });
    });
  }
});

console.log('=== SERVICE PERSISTENCE MAPPING ===');
results.forEach(r => {
  console.log(`${r.module.padEnd(22)} ${r.service.padEnd(32)}: ${r.pattern}`);
});

const dualCount = results.filter(r => r.pattern.includes('DUAL')).length;
const prismaCount = results.filter(r => r.pattern.includes('PRISMA ONLY')).length;
const mongoCount = results.filter(r => r.pattern.includes('MONGOOSE ONLY')).length;
console.log(`\nTotals: ${dualCount} DUAL, ${prismaCount} PRISMA ONLY, ${mongoCount} MONGOOSE ONLY, Total: ${results.length}`);

