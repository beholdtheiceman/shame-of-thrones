import { describe, expect, it } from "vitest";
import { readView } from "./startView";

describe("readView", () => {
  it("reads a saved view and ignores anything odd", () => {
    expect(readView('{"center":[35.8,-78.6],"zoom":15}')).toEqual({ center: [35.8, -78.6], zoom: 15 });
    for (const bad of [null, "", "{", "[]", '{"center":[900,0],"zoom":15}', '{"center":["a","b"],"zoom":15}', '{"center":[1,2]}']) {
      expect(readView(bad)).toBeNull();
    }
  });
});
