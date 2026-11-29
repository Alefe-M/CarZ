import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { SaleDomainError, SaleService } from "@/lib/services/sale.service";
import { CreateSaleTransactionSchema } from "@/lib/validations/sale.schema";
import { authorizeGarageRequest, errorStatus, getRequestUserId } from "@/lib/authorization";
import { GarageRole } from "@prisma/client";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ garageId: string }> }
) {
  try {
    await authorizeGarageRequest(request, (await params).garageId, GarageRole.VENDEDOR);
    const sales = await SaleService.listSales((await params).garageId);
    return NextResponse.json(sales);
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Erro ao listar vendas" },
      { status: errorStatus(error) }
    );
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ garageId: string }> }
) {
  let sellerUserId: string;
  try {
    await authorizeGarageRequest(request, (await params).garageId, GarageRole.VENDEDOR);
    sellerUserId = await getRequestUserId(request);
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Acesso negado." },
      { status: errorStatus(error) }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }

  try {
    const validatedData = CreateSaleTransactionSchema.parse(body);
    const sale = await SaleService.createSale((await params).garageId, sellerUserId, validatedData);
    return NextResponse.json(sale, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message ?? "Dados da venda inválidos.", details: error.issues },
        { status: 400 }
      );
    }

    if (error instanceof SaleDomainError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    console.error("[POST /sales] Erro ao registrar venda:", error);
    return NextResponse.json(
      { error: "Erro interno ao registrar a venda." },
      { status: 500 }
    );
  }
}
