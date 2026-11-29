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
    const validatedData = CreateVehicleSchema.parse(body);

    const vehicle = await VehicleService.createVehicle(
      (await params).garageId,
      validatedData,
      userId
    );

    return NextResponse.json(vehicle, { status: 201 });
  } catch (error: any) {
    const status =
      error instanceof VehicleConflictError ? 409 : errorStatus(error);
    return NextResponse.json(
      { error: error.message || "Erro ao cadastrar veículo", details: error.errors },
      { status }
    );
  }
}
