const { BrowserSession } = require('./browser_harness');
const path = require('path');
const bcrypt = require(path.resolve('backend/node_modules/bcrypt'));
const { PrismaClient } = require(path.resolve('backend/node_modules/@prisma/client'));
const prisma = new PrismaClient();

async function checkPatient() {
  const b = new BrowserSession(9230);
  const ts = Date.now();
  const email = 'check.patient.' + ts + '@hms.org';
  const pass = 'CheckPatient2026!';
  const hosp = await prisma.hospital.findFirst({ where: { status: 'Active' } });
  const hash = await bcrypt.hash(pass, 10);
  const u = await prisma.user.create({
    data: {
      email,
      name: 'Test Patient',
      role: 'patient',
      passwordHash: hash,
      hospitalId: hosp.id,
      status: 'Active',
      isActive: true,
    }
  });

  try {
    await b.launch();
    await b.navigate('http://localhost:3000/login', 2500);
    await b.type('input[type="email"]', email);
    await b.type('input[type="password"]', pass);
    await b.click('#btn-login-submit');
    await new Promise(r => setTimeout(r, 4000));
    const text = await b.evaluate('document.body.innerText');
    console.log('--- PATIENT RENDERED TEXT (first 600 chars) ---');
    console.log(text.substring(0, 600));
    const token = await b.evaluate('localStorage.getItem("inbox_hms_access_token")');
    console.log('Token length:', token ? token.length : 0);
    await b.screenshot('check_patient.png');
  } finally {
    await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    await prisma.$disconnect();
    await b.close();
  }
}
checkPatient();

