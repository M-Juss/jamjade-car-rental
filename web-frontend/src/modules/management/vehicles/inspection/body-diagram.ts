export type VehicleBodyDiagram = "car" | "van";

export function bodyDiagramForSeats(seats: number | string | null | undefined): VehicleBodyDiagram {
  return Number(seats) >= 10 ? "van" : "car";
}
