import type { DefaultSession } from "next-auth";
import type { Role } from "@/generated/prisma/enums";

// The session carries the user's id and role (issue #26, AC6). Policy checks take `{ id, role }`.
declare module "next-auth" {
  interface User {
    role?: Role;
  }
  interface Session {
    user: { id: string; role: Role } & DefaultSession["user"];
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    id: string;
    role: Role;
  }
}
