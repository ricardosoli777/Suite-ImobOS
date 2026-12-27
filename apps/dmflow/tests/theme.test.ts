import { describe, expect, it } from "vitest";
import { resolveTheme, themeBootstrap } from "../frontend/lib/theme";
import { runInNewContext } from "node:vm";
describe("tema do painel", () => {
  it("preferência explícita prevalece sobre sistema", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
  it("sistema acompanha a aparência do dispositivo", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });
  it.each([["dark", false, true], ["light", true, false], ["system", true, true], [null, false, false]])("aplica preferência %s na inicialização", (stored, system, dark) => {
    let applied: unknown; const style = { colorScheme: "" };
    runInNewContext(themeBootstrap, { localStorage: { getItem: () => stored }, matchMedia: () => ({ matches: system }), document: { documentElement: { classList: { toggle: (_: string, value: boolean) => { applied = value; } }, style } } });
    expect(applied).toBe(dark);
    expect(style.colorScheme).toBe(dark ? "dark" : "light");
  });
});
