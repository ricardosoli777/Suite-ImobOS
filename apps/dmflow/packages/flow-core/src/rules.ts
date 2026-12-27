import { matchesTypedRule, type RouterRule } from "./router";
type Rule = { field?: string; operator?: string; value?: unknown; equals?: unknown; dataType?: RouterRule["dataType"]; caseSensitive?: boolean };
export function matchesRule(rule: Rule, attributes: Record<string, unknown>, tags: string[]): boolean {
  if (rule.dataType) return matchesTypedRule(rule as RouterRule, attributes, tags);
  const actual = attributes[rule.field ?? ""];
  const rawExpected = rule.value ?? rule.equals;
  const expected = typeof actual === "number" && typeof rawExpected === "string" && rawExpected.trim() !== "" && Number.isFinite(Number(rawExpected)) ? Number(rawExpected) : rawExpected;
  switch (rule.operator ?? "equals") {
    case "contains": return String(actual ?? "").toLocaleLowerCase().includes(String(expected ?? "").toLocaleLowerCase());
    case "empty": return actual === null || actual === undefined || String(actual).trim() === "";
    case "has_tag": return tags.includes(String(expected ?? rule.field ?? ""));
    case "gt": case "lt": case "gte": case "lte": {
      if (actual === null || actual === undefined || String(actual).trim() === "") return false;
      const a = Number(actual), b = Number(expected);
      if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
      return rule.operator === "gt" ? a > b : rule.operator === "lt" ? a < b : rule.operator === "gte" ? a >= b : a <= b;
    }
    case "not_equals": return actual !== expected;
    default: return actual === expected;
  }
}
export function validateCapture(input: string, kind = "text", options: string[] = []): { valid: boolean; value: string | number } {
  const text = input.trim();
  if (kind === "text") return { valid: true, value: input };
  if (!text) return { valid: false, value: text };
  if (kind === "email") return { valid: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text), value: text.toLowerCase() };
  if (kind === "phone") { const digits = text.replace(/[+\s().-]/g, ""); return { valid: /^\d{8,15}$/.test(digits), value: (text.startsWith("+") ? "+" : "") + digits }; }
  if (kind === "number" || kind === "currency") {
    const cleaned = text.replace(/^R\$\s*/, "").replace(/\s/g, "");
    const normalized = cleaned.includes(",") ? cleaned.replace(/\./g, "").replace(",", ".") : cleaned;
    const value = Number(normalized);
    return { valid: /^[-+]?\d+(\.\d+)?$/.test(normalized) && Number.isFinite(value), value };
  }
  if (kind === "date") {
    const parts = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
    const iso = parts ? `${parts[3]}-${parts[2]}-${parts[1]}` : text;
    const date = new Date(`${iso}T00:00:00Z`);
    return { valid: /^\d{4}-\d{2}-\d{2}$/.test(iso) && Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso, value: iso };
  }
  if (kind === "options") { const selected = options.find((option) => option.toLocaleLowerCase() === text.toLocaleLowerCase()); return { valid: selected !== undefined, value: selected ?? text }; }
  return { valid: false, value: text };
}
