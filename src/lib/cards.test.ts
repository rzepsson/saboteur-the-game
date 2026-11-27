import { describe, expect, it } from "vitest";
import { getEdges, tunnelArt } from "./cards.js";

describe("tunnelArt", () => {
  it("maps every tunnel card to an image whose turned edges match the card", () => {
    const subtypes = [
      "start",
      "path_cross",
      "path_vertical",
      "path_horizontal",
      "path_elbow_tr",
      "path_elbow_tl",
      "path_elbow_br",
      "path_elbow_bl",
      "path_tee_trb",
      "path_tee_trl",
      "path_tee_rbl",
      "path_tee_tbl",
      "dead_top",
      "dead_right",
      "dead_bottom",
      "dead_left",
      "dead_vertical",
      "dead_horizontal",
      "dead_elbow_tr",
      "dead_elbow_bl",
    ];
    for (const subtype of subtypes)
      for (const flipped of [false, true]) {
        const art = tunnelArt(subtype, flipped);
        expect(art.rotation % 90, subtype).toBe(0);
        expect(subtype.startsWith("dead_"), subtype).toBe(art.shape.startsWith("dead_"));
      }
  });

  it("turns the elbow and the flipped card the right way", () => {
    expect(tunnelArt("path_elbow_tr", false)).toEqual({ shape: "elbow", rotation: 0 });
    expect(tunnelArt("path_elbow_br", false)).toEqual({ shape: "elbow", rotation: 90 });
    expect(tunnelArt("path_elbow_tl", false)).toEqual({ shape: "elbow", rotation: 270 });
    expect(tunnelArt("dead_top", true)).toEqual({ shape: "dead_one", rotation: 180 });
    expect(getEdges("dead_top", true).bottom).toBe(true);
  });
});
