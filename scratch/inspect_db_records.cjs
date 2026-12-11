const { PrismaClient } = require('../backend/node_modules/@prisma/client');

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: 'postgresql://postgres:postgres@127.0.0.1:5433/inbox_health_hms_isolated_test',
    },
  },
});

async function main() {
  console.log('--- HOSPITALS IN DATABASE ---');
  const hospitals = await prisma.hospital.findMany();
  for (const h of hospitals) {
    console.log(`Hospital: id=${h.id}, code=${h.code}, name="${h.name}"`);
  }

  console.log('\n--- ALL MEDICINES IN DATABASE ---');
  const medicines = await prisma.medicine.findMany({
    include: { batches: true }
  });
  for (const m of medicines) {
    console.log(`Medicine: id=${m.id}, customId=${m.customId}, hospitalId=${m.hospitalId}, name="${m.name}", stock=${m.stockQuantity}, batches=${m.batches.length}`);
    for (const b of m.batches) {
      console.log(`   Batch: id=${b.id}, batchNumber=${b.batchNumber}, currentQty=${b.currentQuantity}, expiry=${b.expiryDate}`);
    }
  }

  console.log('\n--- ALL PRESCRIPTIONS IN DATABASE ---');
  const prescriptions = await prisma.prescription.findMany({
    include: { items: true, patient: true, doctor: true }
  });
  for (const p of prescriptions) {
    console.log(`Prescription: id=${p.id}, customId=${p.customId}, hospitalId=${p.hospitalId}, status=${p.status}, isDispensed=${p.isDispensed}, patient="${p.patient?.name}", doctor="${p.doctor?.name}"`);
    for (const item of p.items) {
      console.log(`   Item: id=${item.id}, medicineId=${item.medicineId}, medicineName="${item.medicineName}", qty=${item.quantity}`);
    }
  }
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());

