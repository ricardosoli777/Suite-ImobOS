import { describe, expect, it } from "vitest";
import { matchesRule, validateCapture } from "../rules";
describe("capturas tipadas", () => {
  it.each([
    ["email", "teste@exemplo.com", true], ["email", "invalido", false],
    ["phone", "+55 (11) 99999-8888", true], ["phone", "abc123", false],
    ["number", "1200", true], ["number", "abc", false],
    ["currency", "R$ 1.234,56", true], ["currency", "NaN", false],
    ["date", "29/02/2024", true], ["date", "31/02/2024", false],
    ["date", "2026-11-01", true], ["date", "", false],
  ])("%s: %s", (kind, input, valid) => expect(validateCapture(input, kind).valid).toBe(valid));
  it("normaliza moeda e opções", () => {
    expect(validateCapture("R$ 1.234,56", "currency").value).toBe(1234.56);
    expect(validateCapture("sul", "options", ["Norte", "Sul"])).toEqual({ valid: true, value: "Sul" });
    expect(validateCapture("Leste", "options", ["Norte", "Sul"]).valid).toBe(false);
  });
});
describe("operadores", () => {
  it("combina número, texto, ausência e tag sem tratar ausência como zero", () => {
    expect(matchesRule({ field: "budget", operator: "gt", value: 1000 }, { budget: 1500 }, [])).toBe(true);
    expect(matchesRule({ field: "budget", operator: "lt", value: 1000 }, {}, [])).toBe(false);
    expect(matchesRule({ field: "region", operator: "contains", value: "sul" }, { region: "Zona Sul" }, [])).toBe(true);
    expect(matchesRule({ field: "email", operator: "empty" }, {}, [])).toBe(true);
    expect(matchesRule({ operator: "has_tag", value: "vip" }, {}, ["vip"])).toBe(true);
  });
});
