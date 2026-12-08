import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

// SECURITY.md accepts GHSA-2756-j7rr-9464 (unzipper Zip Slip, via exceljs)
// only because nothing here uses exceljs's stream reader, the one part of
// exceljs that unzips with unzipper. If this test fails, that acceptance no
// longer holds: update exceljs / unzipper instead of using the stream reader.
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx|js|mjs)$/.test(name) ? [path] : [];
  });
}

describe("exceljs stream reader", () => {
  it("is not used anywhere in the app", () => {
    const users = ["app", "lib", "components", "scripts"]
      .flatMap((dir) => sourceFiles(join(process.cwd(), dir)))
      .filter((file) => /stream\.xlsx|WorkbookReader|from ["']unzipper["']|require\(["']unzipper["']\)/.test(readFileSync(file, "utf8")));
    expect(users).toEqual([]);
  });
});
