import { describe, expect, it } from "vitest";
import { dealRoles, roleCards } from "./gameData";

describe("dealRoles", () => {
  for (let players = 3; players <= 10; players++) {
    it(`${players} players: one role each, sometimes a saboteur short`, () => {
      const { saboteurs } = roleCards(players);
      const counts = new Set<number>();
      for (let i = 0; i < 200; i++) {
        const roles = dealRoles(players);
        expect(roles).toHaveLength(players);
        counts.add(roles.filter((r) => r === "saboteur").length);
      }
      const byValue = (a: number, b: number) => a - b;
      expect([...counts].sort(byValue)).toEqual([saboteurs - 1, saboteurs].sort(byValue));
    });
  }
});
