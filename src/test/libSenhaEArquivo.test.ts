import { describe, expect, it } from "vitest";
import { PASSWORD_MIN_LENGTH, newPasswordSchema } from "@/lib/passwordPolicy";
import { validateFileMagicBytes } from "@/lib/file-validation";

describe("newPasswordSchema", () => {
  const schema = newPasswordSchema();

  it("aceita senha que cumpre todos os requisitos", () => {
    expect(schema.safeParse("SenhaForte1").success).toBe(true);
  });

  it("reprova senha curta, sem maiuscula, sem minuscula ou sem numero", () => {
    expect(schema.safeParse("Ab1").success).toBe(false);
    expect(schema.safeParse("senhaforte1").success).toBe(false);
    expect(schema.safeParse("SENHAFORTE1").success).toBe(false);
    expect(schema.safeParse("SenhaForte").success).toBe(false);
  });

  it("mantem o piso em 8 caracteres e aceita exatamente o minimo", () => {
    expect(PASSWORD_MIN_LENGTH).toBe(8);
    expect(schema.safeParse("Abcdef12").success).toBe(true);
    expect(schema.safeParse("Abcdef1").success).toBe(false);
  });

  it("traduz a mensagem quando recebe uma funcao de traducao", () => {
    const t = ((key: string) => `t:${key}`) as unknown as Parameters<typeof newPasswordSchema>[0];
    const result = newPasswordSchema(t).safeParse("curta");
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0].message).toBe("t:auth.passwordMinLength");
  });
});

describe("validateFileMagicBytes", () => {
  const png = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  ]);

  it("aceita um PNG real quando o tipo esta na lista", async () => {
    const file = new File([png], "foto.png", { type: "image/png" });
    await expect(validateFileMagicBytes(file)).resolves.toEqual({ isValid: true });
  });

  it("reprova arquivo cujo conteudo nao e imagem, mesmo declarando image/png", async () => {
    const file = new File(["isto nao e imagem"], "falso.png", { type: "image/png" });
    const result = await validateFileMagicBytes(file);
    expect(result.isValid).toBe(false);
    expect(result.error).toContain("Não foi possível determinar o tipo real");
  });

  it("reprova tipo real fora da lista permitida", async () => {
    const file = new File([png], "foto.png", { type: "image/png" });
    const result = await validateFileMagicBytes(file, ["image/jpeg"]);
    expect(result.isValid).toBe(false);
    expect(result.error).toContain("image/png");
  });
});
