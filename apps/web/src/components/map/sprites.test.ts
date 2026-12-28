import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const pub = path.resolve(__dirname, "../../../public");

describe("offline sprites", () => {
  it("are all listed in the service worker", () => {
    const listed = [...readFileSync(path.join(pub, "sw.js"), "utf8").matchAll(/"\/sprites\/([^"]+)"/g)].map((m) => m[1]);
    expect(listed.sort()).toEqual(readdirSync(path.join(pub, "sprites")).sort());
  });
});
