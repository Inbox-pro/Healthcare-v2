
require('dotenv').config();

const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const readline = require('readline/promises');

const prisma = new PrismaClient();

async function main() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  try {
    const email = (
      await rl.question('Enter your Super Admin email: ')
    ).trim().toLowerCase();

    const user = await prisma.user.findFirst({
      where: {
        email,
        role: 'super_admin',
      },
      select: {
        id: true,
        email: true,
        role: true,
      },
    });

    if (!user) {
      throw new Error(
        'No Super Admin found for that exact email.'
      );
    }

    const confirm = await rl.question(
      `Reset password for ${user.email}? Type YES: `
    );

    if (confirm !== 'YES') {
      console.log('Cancelled. No changes made.');
      return;
    }

    const temporaryPassword =
      'Hms!' + crypto.randomBytes(12).toString('hex');

    const passwordHash = await bcrypt.hash(
      temporaryPassword,
      10
    );

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    console.log('\nPassword reset successful.');
    console.log('Email:', user.email);
    console.log('Temporary password:', temporaryPassword);
    console.log('Save it securely; it will not be shown again.');
  } finally {
    rl.close();
    await prisma.$disconnect();
  }
}

main().catch(async (error) => {
  console.error('Password reset failed:', error.message);
  await prisma.$disconnect();
  process.exitCode = 1;
});
