const path = require('path');
require(path.join(__dirname, '../backend/node_modules/dotenv')).config({
  path: path.join(__dirname, '../backend/.env'),
});
const { PrismaClient } = require(
  path.join(__dirname, '../backend/node_modules/@prisma/client')
);
const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL } },
});

async function main() {
  const h = await prisma.hospital.findUnique({
    where: { id: 'c6c44227-9ef1-4232-8825-ae16428f6214' },
  });
  console.log('Hospital found:', h ? { id: h.id, name: h.name, isActive: h.isActive } : 'NOT FOUND');

  const allHospitals = await prisma.hospital.findMany({
    select: { id: true, name: true, isActive: true },
    take: 5,
  });
  console.log('Sample hospitals:', allHospitals);
  await prisma.$disconnect();
}
main();

