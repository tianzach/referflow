/**
 * `npm run db:seed`: create or refresh the demo accounts (issue #26, AC7). Safe to run again; it
 * resets their name, role, password and the referrer's profile. Needs DATABASE_URL and
 * DEMO_PASSWORD, which is never printed.
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { Prisma } from "@/generated/prisma/client";
import { Role } from "@/generated/prisma/enums";
import { BCRYPT_COST, parseSignUp } from "@/lib/auth/sign-up-input";
import { db } from "@/lib/db";
import { DEMO_ACCOUNTS, DEMO_REFERRER_PROFILE } from "@/server/demo-accounts";

async function main(): Promise<void> {
  const password = process.env.DEMO_PASSWORD ?? "";
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

  for (const role of [Role.CANDIDATE, Role.REFERRER]) {
    // The demo accounts follow the same rules as a real sign-up, so a weak DEMO_PASSWORD fails here.
    const parsed = parseSignUp({ ...DEMO_ACCOUNTS[role], password, role });
    if (!parsed.ok) {
      const problems = Object.entries(parsed.error.fieldErrors)
        .map(([field, message]) => `${field === "password" ? "DEMO_PASSWORD" : field}: ${message}`)
        .join("; ");
      throw new Error(`Can't seed the demo ${role.toLowerCase()}. ${problems}`);
    }
    const { email, name } = parsed.value;
    const profile =
      role === Role.REFERRER
        ? { upsert: { create: DEMO_REFERRER_PROFILE, update: DEMO_REFERRER_PROFILE } }
        : undefined;

    await db.user.upsert({
      where: { email },
      create: {
        email,
        name,
        role,
        passwordHash,
        ...(profile && { referrerProfile: { create: DEMO_REFERRER_PROFILE } }),
      },
      update: { name, role, passwordHash, ...(profile && { referrerProfile: profile }) },
    });
    console.log(`Seeded the demo ${role.toLowerCase()} (${email}).`);
  }
}

main()
  .catch((error: unknown) => {
    // A validation error quotes the call's arguments, password hash included: name it only.
    if (error instanceof Prisma.PrismaClientValidationError) {
      console.error("Prisma rejected the seed data (PrismaClientValidationError).");
    } else {
      console.error(error instanceof Error ? error.message : "Seeding failed.");
    }
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
