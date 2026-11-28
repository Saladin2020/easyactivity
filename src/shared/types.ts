/** Easy Activity document format (`easyactivity/1`): farming, fishing, transit stops, boat trips, foraging and kites. */
export interface Name { th: string; en: string; ms?: string }
export type Season = "hot" | "rainy" | "cool";
export type Daypart = "dawn" | "day" | "dusk" | "night";
export type Weather = "clear" | "cloudy" | "rain" | "storm" | "wind" | "fog";

export type CropArt = "leafy" | "chili" | "rice" | "corn" | "melon" | "grass";
export interface CropDef {
  id: string;
  name: Name;
  /** Easy Items ids: the seed you plant and the produce you harvest. */
  seed: string;
  produce: string;
  /** Watered days from planting to ripe. */
  days: number;
  seasons: Season[];
  yield: [number, number];
  xp: number;
  art: CropArt;
  /** Paddy crops grow in flooded plots and never dry out in the rainy season. */
  paddy?: boolean;
  /** After harvest the plant goes back this many days instead of being cleared (chili, lemongrass). */
  regrow?: number;
}

export type SpotKind = "canal" | "pier" | "sea" | "reef" | "deep";
export type FishShape = "round" | "long" | "flat" | "squid" | "crab" | "shrimp";
export interface FishDef {
  id: string;
  /** Easy Items id put in the bag. */
  item: string;
  name: Name;
  where: SpotKind[];
  time: Daypart[];
  /** Multiplier on weight per weather (missing = 1). */
  weather?: Partial<Record<Weather, number>>;
  weight: number;
  /** Length range in cm (seeded per catch). */
  size: [number, number];
  /** 1 (calm) … 5 (fights hard): faster tension surges, slower reeling. */
  power: number;
  minLevel?: number;
  xp: number;
  art: { shape: FishShape; body: string; belly: string; fin: string; stripe?: string };
}
export interface FishSpot { id: string; name: Name; kind: SpotKind; town?: string; x?: number; bite: number }

export type StopKind = "bus" | "songthaew" | "pier";
export interface Stop { id: string; name: Name; town: string; x: number; kind: StopKind }
export interface Route {
  id: string;
  name: Name;
  kind: "bus" | "songthaew";
  /** Easy Scene vehicle part drawn nose-right. */
  vehicle: string;
  stops: string[];
  first: string;
  last: string;
  /** Minutes between departures from each end. */
  every: number;
  /** Minutes from one stop to the next. */
  hop: number;
  /** Minutes the vehicle waits with doors open. */
  dwell: number;
  fare: number;
  color?: string;
}
export interface BoatTrip {
  id: string;
  name: Name;
  /** A `pier` stop. */
  from: string;
  /** Sea fishing spots this trip can reach. */
  spots: string[];
  /** Minutes out to sea. */
  minutes: number;
  fare: number;
  from_time: string;
  to_time: string;
  /** Weather that keeps the boat at the pier. */
  blocked: Weather[];
  /** Easy Scene scene id of the open-sea scene. */
  scene: string;
}
export interface ForageEntry { item: string; weight: number; seasons?: Season[]; time?: Daypart[] }
export interface ForageSpot { id: string; name: Name; town: string; x: number; kind: "beach" | "forest" | "field"; perDay: number; table: ForageEntry[] }
export interface KiteDef { wind: Partial<Record<Weather, number>>; seconds: number; reward: { item: string; at: number }[] }

export interface ActivityDoc {
  format: "easyactivity/1";
  id: string;
  name: Name;
  crops: CropDef[];
  fish: FishDef[];
  spots: FishSpot[];
  stops: Stop[];
  routes: Route[];
  boats: BoatTrip[];
  forage: ForageSpot[];
  kite?: KiteDef;
}
export interface ItemStack { item: string; n: number }
