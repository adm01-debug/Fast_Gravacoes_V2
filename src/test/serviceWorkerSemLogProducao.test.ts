import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("service worker de produção (A.19.34)", () => {
  it("não deixa console.log no sw.js publicado", () => {
    const sw = readFileSync(resolve(process.cwd(), "public/sw.js"), "utf8");
    expect(sw).not.toMatch(/\bconsole\.log\s*\(/);
  });
});
