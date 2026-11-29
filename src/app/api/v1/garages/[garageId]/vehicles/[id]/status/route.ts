import { NextRequest, NextResponse } from "next/server";
import { VehicleService } from "@/lib/services/vehicle.service";
import { UpdateVehicleStatusSchema } from "@/lib/validations/vehicle.schema";
import { authorizeGarageRequest, errorStatus } from "@/lib/authorization";
import { GarageRole } from "@prisma/client";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ garageId: string; id: string }> }
) {
  try {
    const { userId } = await authorizeGarageRequest(request, (await params).garageId, GarageRole.GERENTE);
    const body = await request.json();
    const validatedData = UpdateVehicleStatusSchema.parse(body);

    const vehicle = await VehicleService.updateVehicleStatus(
      (await params).garageId,
      (await params).id,
      validatedData.status,
      validatedData.notes,
      userId
    );

    return NextResponse.json(vehicle);
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Erro ao atualizar status do veículo", details: error.errors },
      { status: errorStatus(error) }
    );
  }
}
