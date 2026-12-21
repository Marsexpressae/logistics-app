import { round2 } from "./format.ts";
import type { Parcel } from "./types.ts";

/** The packages the warehouse has now: repacked ones are history, everything else (also returned and delivered) stays, in round then serial order. */
export const livePackages = (parcels: Parcel[]): Parcel[] =>
  parcels.filter((p) => p.status !== "repacked").sort((a, b) => (a.round ?? 1) - (b.round ?? 1) || a.seq - b.seq);

export const packageTotals = (parcels: Parcel[]) => ({ count: parcels.length, kg: round2(parcels.reduce((s, p) => s + Number(p.weight_kg), 0)) });
