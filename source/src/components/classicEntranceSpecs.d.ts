export type ClassicEntranceVariant =
  | 'motor_trike' | 'gilded_hypercar' | 'flight_supercar' | 'red_sports_car' | 'rosso_wings'
  | 'obsidian_supercar' | 'pearl_roadster' | 'gold_convertible' | 'midnight_motorcycle';
export type ClassicEntranceSpec = Readonly<{
  durationMs: number;
  direction: 'left' | 'right' | 'center';
  light: 'embers' | 'gilded' | 'flight' | 'wings' | 'streak';
  glow: string;
  accent: string;
}>;
export function classicEntranceSpec(variant?: string): ClassicEntranceSpec | undefined;
export function resolveClassicEntrance(sku?: string | null, name?: string | null): ClassicEntranceVariant | undefined;
