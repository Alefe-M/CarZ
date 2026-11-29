import { z } from "zod";
import { GarageRoleEnum } from "./garage.schema";

export const CreateInviteSchema = z.object({
  email: z
    .string({ error: (issue) => (issue.input === undefined ? "E-mail é obrigatório" : "E-mail inválido") })
    .trim()
    .toLowerCase()
    .email("E-mail inválido"),
  role: GarageRoleEnum,
});

export const UpdateMemberRoleSchema = z.object({
  role: GarageRoleEnum,
});

export const AcceptInviteSchema = z.object({
  token: z.string().trim().min(1, "Token do convite é obrigatório").max(256),
});

export type CreateInviteInput = z.infer<typeof CreateInviteSchema>;
export type UpdateMemberRoleInput = z.infer<typeof UpdateMemberRoleSchema>;
export type AcceptInviteInput = z.infer<typeof AcceptInviteSchema>;
