import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const devUserId =
    process.env.DEV_DEFAULT_USER_ID ?? '00000000-0000-0000-0000-000000000001';

  await prisma.user.upsert({
    where: { id: devUserId },
    update: {},
    create: {
      id: devUserId,
      name: 'Usuario de prueba',
    },
  });

  console.log(`Seed listo. Usuario de prueba: ${devUserId}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
