import { describe, it, expect } from "vitest";
import {
  findVehicleSlugLocal,
  parseBuybackShipName,
  stripManufacturer,
  type VehicleMap,
} from "../src/lib/fleet-import";
import { compactSlug, foldDiacritics, slugFromName, slugFromShipCode } from "../src/lib/slug";

/**
 * 5.0.0 renamed the hull argo_mpuv_1t from "Argo MPUV Tractor" to "Argo MPUV".
 * RSI still titles it "MPUV Tractor" (pledge item, HangarXplor ship_code
 * ARGO_Mpuv_Tractor, store page /pledge/ships/argo/MPUV-Tractor). The three
 * MPUV hulls must each still resolve to their own row.
 */
function makeMap(): VehicleMap {
  const slugToID = new Map<string, number>();
  const nameToSlug = new Map<string, string>();
  const compactToSlug = new Map<string, string>();
  // The names and slugs production serves on 5.0.0-live.
  const ships = [
    { id: 1, slug: "argo-mpuv-1t", name: "Argo MPUV" },
    { id: 2, slug: "argo-mpuv", name: "Argo MPUV Cargo" },
    { id: 3, slug: "argo-mpuv-transport", name: "Argo MPUV Personnel" },
  ];
  // Same indexing as preloadVehicleMap.
  for (const s of ships) {
    slugToID.set(s.slug, s.id);
    for (const name of [s.name, stripManufacturer(s.name)]) {
      nameToSlug.set(name.toLowerCase(), s.slug);
      nameToSlug.set(foldDiacritics(name).toLowerCase(), s.slug);
    }
    compactToSlug.set(compactSlug(s.slug), s.slug);
  }
  return { slugToID, nameToSlug, compactToSlug };
}

/** The candidate list the hangar-sync route builds for a pledge Ship item. */
function matchPledgeItem(title: string, mfr: string): string | null {
  const nameSlug = slugFromName(title);
  const codeSlug = slugFromShipCode(`${mfr}_${title.replace(/\s+/g, "_")}`);
  const candidates = [
    codeSlug, nameSlug, compactSlug(codeSlug), compactSlug(nameSlug),
    `${mfr.toLowerCase()}-${nameSlug}`, `${mfr.toLowerCase()}${compactSlug(nameSlug)}`,
  ];
  return findVehicleSlugLocal(makeMap(), candidates, title);
}

/** The candidate list the HangarXplor import builds for an entry. */
function matchHangarXplor(shipCode: string, name: string): string | null {
  const codeSlug = slugFromShipCode(shipCode);
  const nameSlug = slugFromName(name);
  const candidates = [codeSlug, nameSlug, "", compactSlug(codeSlug), compactSlug(nameSlug)];
  return findVehicleSlugLocal(makeMap(), candidates, name);
}

/** The candidate list the hangar-sync route builds for a buy-back ship. */
function matchBuyback(pledgeName: string): string | null {
  const shipName = parseBuybackShipName(pledgeName);
  const nameSlug = slugFromName(shipName);
  const candidates = [nameSlug, nameSlug, compactSlug(nameSlug), compactSlug(nameSlug)];
  return findVehicleSlugLocal(makeMap(), candidates, shipName);
}

describe("fleet-import — MPUV hulls after the 5.0.0 rename of the Tractor", () => {
  it("matches the pledge item 'MPUV Tractor' to argo-mpuv-1t", () => {
    expect(matchPledgeItem("MPUV Tractor", "ARGO")).toBe("argo-mpuv-1t");
  });

  it("matches the HangarXplor entry ARGO_Mpuv_Tractor to argo-mpuv-1t", () => {
    expect(matchHangarXplor("ARGO_Mpuv_Tractor", "MPUV Tractor")).toBe("argo-mpuv-1t");
  });

  it("matches a bought-back 'Standalone Ship - MPUV Tractor' to argo-mpuv-1t", () => {
    expect(matchBuyback("Standalone Ship - MPUV Tractor")).toBe("argo-mpuv-1t");
  });

  it("keeps 'MPUV Cargo' on argo-mpuv", () => {
    expect(matchPledgeItem("MPUV Cargo", "ARGO")).toBe("argo-mpuv");
    expect(matchHangarXplor("ARGO_Mpuv_Cargo", "MPUV Cargo")).toBe("argo-mpuv");
  });

  it("keeps 'MPUV Personnel' on argo-mpuv-transport", () => {
    expect(matchPledgeItem("MPUV Personnel", "ARGO")).toBe("argo-mpuv-transport");
    expect(matchHangarXplor("ARGO_Mpuv_Personnel", "MPUV Personnel")).toBe("argo-mpuv-transport");
  });
});
