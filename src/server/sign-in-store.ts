import bcrypt from "bcryptjs";
import type { SignInStore } from "@/lib/auth/sign-in";
import { db } from "@/lib/db";

/** attemptSignIn's data access: users and the SignInAttempt log in PostgreSQL. */
export const signInStore: SignInStore = {
  findUserByEmail: (email) =>
    db.user.findUnique({
      where: { email },
      select: { id: true, name: true, role: true, passwordHash: true },
    }),
  comparePassword: (password, hash) => bcrypt.compare(password, hash),
  recordAttempt: async (email, at) => {
    const attempt = await db.signInAttempt.create({
      data: { email, createdAt: at },
      select: { id: true },
    });
    return attempt.id;
  },
  attemptsSince: async (email, since, exceptId) => {
    const attempts = await db.signInAttempt.findMany({
      where: { email, createdAt: { gte: since }, NOT: { id: exceptId } },
      select: { createdAt: true },
    });
    return attempts.map((attempt) => attempt.createdAt);
  },
  // deleteMany, not delete: a parallel successful sign-in may already have cleared the row.
  forgetAttempt: async (id) => {
    await db.signInAttempt.deleteMany({ where: { id } });
  },
  clearAttempts: async (email) => {
    await db.signInAttempt.deleteMany({ where: { email } });
  },
};
