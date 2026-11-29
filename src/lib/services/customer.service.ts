import prisma from "../prisma";
import { CreateCustomerInput } from "../validations/customer.schema";
import { recordAudit } from "../audit";

const CAMPOS_CLIENTE = ["name", "phone", "email", "address", "city", "state"] as const;

export class CustomerService {
  static async listCustomers(garageId: string) {
    return prisma.customer.findMany({ where: { garageId }, orderBy: { name: "asc" } });
  }

  /**
   * Cadastra ou atualiza um cliente pelo CPF/CNPJ dentro da garagem.
   * Quando o cliente já existe, os valores anteriores são registrados na auditoria.
   */
  static async createCustomer(garageId: string, input: CreateCustomerInput, userId: string) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.customer.findUnique({
        where: { garageId_documentCpfCnpj: { garageId, documentCpfCnpj: input.documentCpfCnpj } },
      });

      const dados = {
        name: input.name,
        phone: input.phone,
        email: input.email || null,
        address: input.address,
        city: input.city,
        state: input.state,
      };

      const customer = await tx.customer.upsert({
        where: { garageId_documentCpfCnpj: { garageId, documentCpfCnpj: input.documentCpfCnpj } },
        update: dados,
        create: { garageId, documentCpfCnpj: input.documentCpfCnpj, ...dados },
      });

      if (existing) {
        const antes: Record<string, unknown> = {};
        const depois: Record<string, unknown> = {};
        for (const campo of CAMPOS_CLIENTE) {
          if (String(existing[campo] ?? "") !== String(customer[campo] ?? "")) {
            antes[campo] = existing[campo];
            depois[campo] = customer[campo];
          }
        }
        await recordAudit(tx, {
          garageId,
          userId,
          action: "UPDATE",
          entity: "customer",
          entityId: customer.id,
          before: antes,
          after: depois,
        });
      } else {
        await recordAudit(tx, {
          garageId,
          userId,
          action: "CREATE",
          entity: "customer",
          entityId: customer.id,
          after: { name: customer.name, documentCpfCnpj: customer.documentCpfCnpj },
        });
      }

      return customer;
    });
  }
}
