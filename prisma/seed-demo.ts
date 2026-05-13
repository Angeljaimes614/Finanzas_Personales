/**
 * Seed de DEMO para tener datos en el dashboard.
 * Borra transacciones y deudas del usuario de dev e inserta ~40 transacciones
 * distribuidas en los últimos 60 días y 3 deudas (2 me deben, 1 yo debo).
 *
 * Uso: npm run seed:demo
 */
import { PrismaClient, TransactionKind, DebtDirection, MessageSource } from '@prisma/client';

const prisma = new PrismaClient();

const DEV_USER_ID =
  process.env.DEV_DEFAULT_USER_ID ?? '00000000-0000-0000-0000-000000000001';

type Tx = {
  kind: TransactionKind;
  amount: number;
  category: string;
  merchant?: string;
  description?: string;
  daysAgo: number;
};

const CATEGORIES = {
  comida:          ['Domino\'s', 'Starbucks', 'McDonald\'s', 'Pizza Hut', 'Cafe Centro'],
  transporte:      ['Uber', 'Cabify', 'Gasolinera Pemex', 'Peaje Autopista'],
  servicios:       ['Netflix', 'Spotify', 'CFE', 'Telmex', 'Agua SAPAL'],
  entretenimiento: ['Cinépolis', 'Steam', 'PlayStation Store', 'Bar La Esquina'],
  ropa:            ['Zara', 'H&M', 'Adidas Store'],
  salud:           ['Farmacia Guadalajara', 'Hospital Angeles'],
  hogar:           ['Home Depot', 'IKEA', 'Liverpool'],
};

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function rnd(min: number, max: number): number {
  return Math.round((Math.random() * (max - min) + min) * 100) / 100;
}

function makeTransactions(): Tx[] {
  const txs: Tx[] = [];

  // Ingresos: 1 nómina por mes, últimos 2 meses
  txs.push({ kind: TransactionKind.INCOME, amount: 12500, category: 'salario', description: 'Nómina quincena', daysAgo: 5 });
  txs.push({ kind: TransactionKind.INCOME, amount: 12500, category: 'salario', description: 'Nómina quincena', daysAgo: 20 });
  txs.push({ kind: TransactionKind.INCOME, amount: 12500, category: 'salario', description: 'Nómina quincena', daysAgo: 35 });
  txs.push({ kind: TransactionKind.INCOME, amount: 12500, category: 'salario', description: 'Nómina quincena', daysAgo: 50 });
  txs.push({ kind: TransactionKind.INCOME, amount: 800,   category: 'freelance', description: 'Proyecto extra', daysAgo: 12 });
  txs.push({ kind: TransactionKind.INCOME, amount: 350,   category: 'reembolso', description: 'Devolución amigo', daysAgo: 28 });

  // Gastos: distribuidos en 60 días, variedad de categorías
  const expensePool: Array<[string, number, number]> = [
    // [category, minAmount, maxAmount]
    ['comida',          80,  350],
    ['transporte',      40,  180],
    ['entretenimiento', 90,  450],
    ['ropa',           200, 1200],
    ['salud',          150,  700],
    ['hogar',          200, 1500],
  ];

  // 30 gastos aleatorios
  for (let i = 0; i < 30; i++) {
    const [cat, mn, mx] = expensePool[Math.floor(Math.random() * expensePool.length)];
    const merchants = (CATEGORIES as any)[cat] as string[];
    txs.push({
      kind: TransactionKind.EXPENSE,
      amount: rnd(mn, mx),
      category: cat,
      merchant: merchants ? pick(merchants) : undefined,
      daysAgo: Math.floor(Math.random() * 60),
    });
  }

  // Pagos de servicios fijos (recurrentes mensuales)
  const bills: Array<[string, number, number[]]> = [
    ['Netflix',   149, [5, 35]],
    ['Spotify',   119, [10, 40]],
    ['CFE',       620, [15, 45]],
    ['Telmex',    389, [20, 50]],
  ];
  for (const [merch, amt, days] of bills) {
    for (const d of days) {
      txs.push({
        kind: TransactionKind.BILL_PAYMENT,
        amount: amt,
        category: 'servicios',
        merchant: merch,
        daysAgo: d,
      });
    }
  }

  // 2 inversiones
  txs.push({ kind: TransactionKind.INVESTMENT, amount: 1500, category: 'inversión', description: 'Fondo de inversión', daysAgo: 8 });
  txs.push({ kind: TransactionKind.INVESTMENT, amount: 500,  category: 'inversión', description: 'Compra acciones', daysAgo: 42 });

  return txs;
}

async function main() {
  await prisma.user.upsert({
    where: { id: DEV_USER_ID },
    update: {},
    create: { id: DEV_USER_ID, name: 'Usuario de prueba' },
  });

  await prisma.transaction.deleteMany({ where: { userId: DEV_USER_ID } });
  await prisma.debt.deleteMany({ where: { userId: DEV_USER_ID } });

  const txs = makeTransactions();
  const now = Date.now();

  for (const t of txs) {
    await prisma.transaction.create({
      data: {
        userId: DEV_USER_ID,
        kind: t.kind,
        amount: t.amount,
        currency: 'USD',
        category: t.category,
        merchant: t.merchant ?? null,
        description: t.description ?? null,
        occurredAt: new Date(now - t.daysAgo * 24 * 60 * 60 * 1000),
        source: MessageSource.TEXT,
        rawMessage: `[demo] ${t.kind} ${t.amount} ${t.category}${t.merchant ? ' @' + t.merchant : ''}`,
      },
    });
  }

  // 3 deudas
  await prisma.debt.createMany({
    data: [
      {
        userId: DEV_USER_ID,
        counterparty: 'Carlos',
        direction: DebtDirection.THEY_OWE_ME,
        amount: 250,
        currency: 'USD',
        description: 'Le presté para la renta',
        occurredAt: new Date(now - 10 * 24 * 60 * 60 * 1000),
        source: MessageSource.TEXT,
        rawMessage: '[demo] le presté 250 a Carlos',
      },
      {
        userId: DEV_USER_ID,
        counterparty: 'María',
        direction: DebtDirection.THEY_OWE_ME,
        amount: 80,
        currency: 'USD',
        description: 'Almuerzo compartido',
        occurredAt: new Date(now - 3 * 24 * 60 * 60 * 1000),
        source: MessageSource.TEXT,
        rawMessage: '[demo] María me debe 80',
      },
      {
        userId: DEV_USER_ID,
        counterparty: 'Pedro',
        direction: DebtDirection.I_OWE,
        amount: 500,
        currency: 'USD',
        description: 'Adelanto por el viaje',
        occurredAt: new Date(now - 18 * 24 * 60 * 60 * 1000),
        source: MessageSource.TEXT,
        rawMessage: '[demo] le debo 500 a Pedro',
      },
    ],
  });

  console.log(`Seed demo listo: ${txs.length} transacciones + 3 deudas para usuario ${DEV_USER_ID}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
