import { NextRequest, NextResponse } from "next/server";
import { VehicleService } from "@/lib/services/vehicle.service";
import { authorizeGarageRequest, errorStatus } from "@/lib/authorization";
import { GarageRole } from "@prisma/client";
import {
  applyVehicleVisibility,
  VehicleVisibilityInput,
} from "@/lib/policies/vehicle-visibility";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ garageId: string; id: string }> }
) {
  try {
    const { role } = await authorizeGarageRequest(request, (await params).garageId, GarageRole.MECANICO);
    const vehicle = await VehicleService.getVehicleById(
      (await params).garageId,
      (await params).id
    );

    // Veículo fora da visão do papel é tratado como não encontrado.
    const visivel = applyVehicleVisibility(role, vehicle as VehicleVisibilityInput);
    if (!visivel) {
      throw new Error("Veículo não encontrado nesta garagem.");
    }

    return NextResponse.json(visivel);
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Erro ao consultar veículo" },
      { status: errorStatus(error) === 400 ? 404 : errorStatus(error) }
    );
  }
}
