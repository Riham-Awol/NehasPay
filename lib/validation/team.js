import { z } from "zod";
import { ROLE_KEYS } from "@/lib/auth/permissions";
import { emailSchema } from "./auth";

const roleKey = z.enum(Object.values(ROLE_KEYS), {
  errorMap: () => ({ message: "Select a role" }),
});

export const inviteMemberSchema = z.object({ email: emailSchema, roleKey });
export const changeRoleSchema = z.object({ membershipId: z.string().min(1).max(64), roleKey });
export const idSchema = z.string().min(1).max(64);
