// Brands offered in the garage dropdown. "Other" lets the rider type their own.
// Malaysia and the wider region first, then the global names. Plain data: no user-facing sentences.
export const BIKE_BRANDS = [
  "Yamaha", "Honda", "Kawasaki", "Suzuki", "Modenas", "Harley-Davidson", "Triumph", "Ducati",
  "BMW Motorrad", "KTM", "Benelli", "Royal Enfield", "Aprilia", "MV Agusta", "Husqvarna",
  "CFMoto", "QJ Motor", "Benda", "Voge", "Zontes", "GPX", "WMoto", "Vespa", "SYM", "Kymco", "Indian",
] as const;

export const CAR_BRANDS = [
  "Toyota", "Honda", "Proton", "Perodua", "Nissan", "Mazda", "Mitsubishi", "Subaru", "Suzuki",
  "Hyundai", "Kia", "Ford", "Volkswagen", "BMW", "Mercedes-Benz", "Audi", "Porsche", "Volvo",
  "Lexus", "MINI", "Tesla", "BYD", "Chery", "Geely", "Ferrari", "Lamborghini",
] as const;

export type GarageKind = "bike" | "car";
export type GarageVehicle = { kind: GarageKind; brand: string; model: string; main?: boolean };
export const MAX_GARAGE = 6;

export function brandsFor(kind: GarageKind): readonly string[] {
  return kind === "bike" ? BIKE_BRANDS : CAR_BRANDS;
}

export function vehicleLabel(v: GarageVehicle) {
  return [v.brand, v.model].filter(Boolean).join(" ");
}
