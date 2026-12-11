const { PrismaClient } = require('C:/Users/MEET PATEL/Desktop/Inbox-Managment-main/backend/node_modules/@prisma/client');
const prisma = new PrismaClient({
  datasources: {
    db: {
      url: 'postgresql://app_user:isolated_test_pass_2026@127.0.0.1:5433/inbox_health_hms_isolated_test',
    },
  },
});

async function check() {
  await prisma.$connect();
  const res = await prisma.$queryRawUnsafe("SELECT column_name, data_type, column_default FROM information_schema.columns WHERE table_name = 'prescription_items'");
  console.log('Columns in prescription_items:', res);

  const res2 = await prisma.$queryRawUnsafe("SELECT column_name, data_type, column_default FROM information_schema.columns WHERE table_name = 'prescriptions'");
  console.log('Columns in prescriptions:', res2);

  const res3 = await prisma.$queryRawUnsafe("SELECT column_name, data_type, column_default FROM information_schema.columns WHERE table_name = 'medicines'");
  console.log('Columns in medicines:', res3.map(r => r.column_name));

  const res4 = await prisma.$queryRawUnsafe("SELECT column_name, data_type, column_default FROM information_schema.columns WHERE table_name = 'medicine_batches'");
  console.log('Columns in medicine_batches:', res4.map(r => r.column_name));

  await prisma.$disconnect();
}
check().catch(console.error);
