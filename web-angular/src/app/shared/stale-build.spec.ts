import { describe, expect, it } from "vitest";

import { isStaleBuildError } from "./stale-build";

describe("isStaleBuildError", () => {
  it("reconnaît un fichier disparu après une mise en ligne, et rien d'autre", () => {
    expect(isStaleBuildError(new TypeError("Failed to fetch dynamically imported module: /chunk-A.js"))).toBe(true);
    expect(isStaleBuildError(new TypeError("Importing a module script failed."))).toBe(true);
    expect(isStaleBuildError(new Error("session"))).toBe(false);
  });
});
