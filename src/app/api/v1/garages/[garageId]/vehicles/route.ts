import { NextRequest, NextResponse } from "next/server";
import { VehicleService, VehicleConflictError } from "@/lib/services/vehicle.service";
import { CreateVehicleSchema } from "@/lib/validations/vehicle.schema";
import { VehicleStatus } from "@prisma/client";
import { authorizeGarageRequest, errorStatus } from "@/lib/authorization";
import { GarageRole } from "@prisma/client";
import {
  applyVehicleVisibility,
  visibleVehicleStatuses,
  VehicleVisibilityInput,
} from "@/lib/policies/vehicle-visibility";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ garageId: string }> }
) {
  try {
    const { role } = await authorizeGarageRequest(request, (await params).garageId, GarageRole.MECANICO);
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") as VehicleStatus | null;
    const search = searchParams.get("search") || undefined;

    const vehicles = await VehicleService.listVehicles(
      (await params).garageId,
      {
        status: status || undefined,
        search,
      },
      visibleVehicleStatuses(role)
    );

    const visiveis = vehicles
      .map((vehicle) => applyVehicleVisibility(role, vehicle as VehicleVisibilityInput))
      .filter((vehicle): vehicle is NonNullable<typeof vehicle> => vehicle !== null);

    return NextResponse.json(visiveis);
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Erro ao listar veículos" },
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
    const parsed = CreateVehicleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message ?? "Dados do veículo inválidos.",
          details: parsed.error.issues.map((i) => ({ campo: i.path.join("."), mensagem: i.message })),
        },
        { status: 400 }
      );
    }

    const vehicle = await VehicleService.createVehicle(
      (await params).garageId,
      parsed.data,
      userId
    );

    return NextResponse.json(vehicle, { status: 201 });
  } catch (error: any) {
    const status =
      error instanceof VehicleConflictError ? 409 : errorStatus(error);
    if (status === 500) console.error("Erro ao cadastrar veículo:", error);
    const mensagem = status === 500 ? "Erro interno ao cadastrar o veículo." : error.message || "Não foi possível cadastrar o veículo.";
    return NextResponse.json({ error: mensagem }, { status });
  }
}
