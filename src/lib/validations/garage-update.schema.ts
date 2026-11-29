import { z } from "zod";

/** Dados editáveis da garagem pela administração. O slug não muda (quebraria os links). */
export const UpdateGarageSchema = z.object({
  name: z.string().trim().min(2, "Nome da garagem é obrigatório").optional(),
  documentCnpjCpf: z.string().trim().max(18).optional(),
  phone: z.string().trim().max(20).optional(),
  email: z.string().trim().email("E-mail inválido").or(z.literal("")).optional(),
  address: z.string().trim().max(200).optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().length(2, "UF deve ter 2 letras").optional(),
});

export type UpdateGarageInput = z.infer<typeof UpdateGarageSchema>;
