import { describe, it, expect, beforeEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  markOnboardingCompleted,
  restartOnboarding,
  storageKey,
} from "./onboardingStorage";

describe("onboardingStorage (A.19.39)", () => {
  beforeEach(() => localStorage.clear());

  it("marca e reinicia a chave do usuário sem importar react-joyride", () => {
    markOnboardingCompleted("u1");
    expect(localStorage.getItem(storageKey("u1"))).toBe("true");
    const ouvinte = vi.fn();
    window.addEventListener("onboarding:restart", ouvinte);
    restartOnboarding("u1");
    expect(localStorage.getItem(storageKey("u1"))).toBeNull();
    expect(ouvinte).toHaveBeenCalledTimes(1);
    window.removeEventListener("onboarding:restart", ouvinte);
  });

  it("Configurações importa o módulo leve, não o componente com joyride", () => {
    const tab = readFileSync(
      resolve(process.cwd(), "src/components/settings/SettingsGeneralTab.tsx"),
      "utf8",
    );
    expect(tab).toContain("onboarding/onboardingStorage");
    expect(tab).not.toContain("onboarding/SystemOnboarding");
    const leve = readFileSync(
      resolve(process.cwd(), "src/components/onboarding/onboardingStorage.ts"),
      "utf8",
    );
    expect(leve).not.toMatch(/from\s+['"]react-joyride['"]/);
  });
});
