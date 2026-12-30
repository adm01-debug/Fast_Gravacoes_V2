import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import i18n, { aplicarIdiomaNoHtml } from "@/i18n";

const raiz = join(process.cwd(), "src");

describe("idioma do documento acompanha a interface (A.18.89)", () => {
  it("aplica o idioma pedido no <html>", () => {
    aplicarIdiomaNoHtml("en-US");
    expect(document.documentElement.lang).toBe("en-US");
  });

  it("acompanha a troca de idioma do i18n", async () => {
    await i18n.changeLanguage("es-ES");
    expect(document.documentElement.lang).toBe("es-ES");

    await i18n.changeLanguage("pt-BR");
    expect(document.documentElement.lang).toBe("pt-BR");
  });
});

describe("movimento reduzido e foco visivel (A.18.56 / A.18.113)", () => {
  it("AppProviders desliga animacao quando o sistema pede menos movimento", () => {
    const fonte = readFileSync(join(raiz, "providers/AppProviders.tsx"), "utf8");
    expect(fonte).toContain('reducedMotion="user"');
    expect(fonte).toMatch(/<MotionConfig[^>]*reducedMotion="user"/);
  });

  it("o CSS reserva espaco para o cabecalho fixo ao rolar ate um elemento", () => {
    const css = readFileSync(join(raiz, "index.css"), "utf8");
    expect(css).toMatch(/scroll-padding-top:\s*\d/);
  });
});