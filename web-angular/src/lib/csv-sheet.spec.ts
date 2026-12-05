import { describe, expect, it } from "vitest";

import { csvToRows } from "./csv-sheet";

describe("csvToRows", () => {
  it("garde les textes, convertit les nombres et ne touche pas aux codes à zéro initial", () => {
    expect(csvToRows('\uFEFFA;B;C\r\n"x;y";12,5;007\r\n')).toEqual([
      ["A", "B", "C"],
      ["x;y", 12.5, "007"],
    ]);
  });
});
