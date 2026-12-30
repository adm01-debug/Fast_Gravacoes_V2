import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { secretEquals } from "./secretEquals.ts";

Deno.test("secretEquals: iguais true, diferentes false", () => {
  assertEquals(secretEquals("abc", "abc"), true);
  assertEquals(secretEquals("abc", "abd"), false);
  assertEquals(secretEquals("abc", "abcd"), false);
  assertEquals(secretEquals("", ""), true);
  assertEquals(secretEquals("", "a"), false);
});

Deno.test("secretEquals: nao aceita prefixo nem sufixo do segredo", () => {
  assertEquals(secretEquals("s3cr3t", "s3cr3"), false);
  assertEquals(secretEquals("s3cr3t", "3cr3t"), false);
});