import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { seedDemoUser } from "@/lib/demo/seed";
import { DEMO_EMAIL } from "@/lib/demo/generator";
import { formatINR } from "@/lib/money";

/**
 * Loads the fictional "Aditi Rao" demo profile. Safe to run repeatedly: the
 * demo user's financial data is replaced, other users are never touched
 * (the seed runs as the demo user under row-level security).
 */
async function main() {
  const prisma = new PrismaClient();
  try {
    const result = await seedDemoUser(prisma);
    console.log(`Demo user ${DEMO_EMAIL} ${result.created ? "created" : "refreshed"}.`);
    console.log(`Period: ${result.range.from} to ${result.range.to}`);
    console.log(`Transactions: ${result.transactions} (+ ${result.transfers} transfers, ${result.transfers * 2} transfer legs)`);
    for (const [account, paise] of Object.entries(result.closingBalancesPaise)) {
      console.log(`  ${account.padEnd(8)} closing balance ${formatINR(paise)}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
