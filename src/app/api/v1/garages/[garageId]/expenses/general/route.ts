import { NextRequest, NextResponse } from "next/server";
import { ExpenseService } from "@/lib/services/expense.service";
import { CreateGeneralExpenseSchema } from "@/lib/validations/expense.schema";
import { authorizeGarageRequest, errorStatus } from "@/lib/authorization";
import { GarageRole } from "@prisma/client";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ garageId: string }> }
) {
  try {
    await authorizeGarageRequest(request, (await params).garageId, GarageRole.GERENTE);
    const expenses = await ExpenseService.listGeneralExpenses((await params).garageId);
    return NextResponse.json(expenses);
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Erro ao listar despesas gerais" },
      { status: errorStatus(error) }
    );
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ garageId: string }> }
) {
  try {
    const { userId } = await authorizeGarageRequest(request, (await params).garageId, GarageRole.GERENTE);
    const body = await request.json();
    const validatedData = CreateGeneralExpenseSchema.parse(body);

    const expense = await ExpenseService.createGeneralExpense(
      (await params).garageId,
      validatedData,
      userId
    );

    return NextResponse.json(expense, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Erro ao cadastrar despesa geral", details: error.errors },
      { status: errorStatus(error) }
    );
  }
}
