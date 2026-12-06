export type VehicleBodyDiagram = "car" | "van";

export function bodyDiagramForSeats(seats: number | string | null | undefined): VehicleBodyDiagram {
  return Number(seats) >= 10 ? "van" : "car";
}

export function bodyDiagramForVehicleType(
  vehicleType: string | null | undefined,
  seats: number | string | null | undefined,
): VehicleBodyDiagram {
  switch (vehicleType?.trim().toLowerCase()) {
    case "sedan":
    case "suv":
      return "car";
    case "van":
      return "van";
    default:
      return bodyDiagramForSeats(seats);
  }
}
