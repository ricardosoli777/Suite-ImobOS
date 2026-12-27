export type RouterRule = { field?: string; dataType: "text" | "number" | "field" | "tag"; operator: string; value?: unknown; caseSensitive?: boolean };
export type RouterRoute = { id: string; name: string; mode: "and" | "or"; conditions: RouterRule[]; next?: string };
export type RouterConfig = { routes: RouterRoute[]; defaultNext?: string };
export const routerOperators = {
  text: ["equals", "not_equals", "contains", "not_contains"],
  number: ["equals", "not_equals", "gt", "lt", "gte", "lte"],
  field: ["empty", "not_empty"], tag: ["has_tag", "not_has_tag"],
} as const;
const empty = (v: unknown) => v == null || (typeof v === "string" && v.trim() === "");
export function routerNumber(v: unknown): number | undefined {
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
  if (typeof v !== "string" || !/^[+-]?\d+(\.\d+)?$/.test(v.trim())) return undefined;
  const n = Number(v.trim()); return Number.isFinite(n) ? n : undefined;
}
export function matchesTypedRule(rule: RouterRule, attributes: Record<string, unknown>, tags: string[]): boolean {
  const actual = attributes[rule.field ?? ""];
  if (rule.dataType === "field") return rule.operator === "empty" ? empty(actual) : !empty(actual);
  if (rule.dataType === "tag") return rule.operator === "has_tag" ? tags.includes(String(rule.value)) : !tags.includes(String(rule.value));
  if (empty(actual)) return false;
  let a: string | number, b: string | number;
  if (rule.dataType === "number") {
    const x = routerNumber(actual), y = routerNumber(rule.value); if (x === undefined || y === undefined) return false;
    a = x; b = y;
  } else {
    if (typeof actual !== "string" || typeof rule.value !== "string") return false;
    const normalize = (v: string) => { const n = v.normalize("NFC").trim(); return rule.caseSensitive ? n : n.toLowerCase(); };
    a = normalize(actual); b = normalize(rule.value);
  }
  switch (rule.operator) {
    case "equals": return a === b;
    case "not_equals": return a !== b;
    case "contains": return String(a).includes(String(b));
    case "not_contains": return !String(a).includes(String(b));
    case "gt": return a > b;
    case "lt": return a < b;
    case "gte": return a >= b;
    case "lte": return a <= b;
    default: return false;
  }
}
export function routerIssues(value: unknown): string[] {
  const n = value as RouterConfig;
  if (!n || !Array.isArray(n.routes) || !n.routes.length || n.routes.length > 20) return ["Configure de 1 a 20 rotas."];
  const issues: string[] = [], ids = new Set<string>();
  if (typeof n.defaultNext !== "string" || !n.defaultNext.trim()) issues.push("Conecte a saída padrão.");
  for (const route of n.routes) {
    if (!route || typeof route.id !== "string" || !route.id || route.id === "default" || ids.has(route.id)) { issues.push("IDs de rota inválidos ou repetidos."); continue; }
    ids.add(route.id);
    if (typeof route.name !== "string" || !route.name.trim()) issues.push("Dê um nome à rota.");
    if (typeof route.next !== "string" || !route.next) issues.push(`${route.name}: conecte o destino.`);
    if (!["and", "or"].includes(route.mode)) issues.push(`${route.name}: escolha E/OU.`);
    if (!Array.isArray(route.conditions) || !route.conditions.length || route.conditions.length > 20) { issues.push(`${route.name}: configure de 1 a 20 condições.`); continue; }
    for (const rule of route.conditions) {
      if (!rule || !Object.prototype.hasOwnProperty.call(routerOperators, rule.dataType) || !(routerOperators[rule.dataType] as readonly string[]).includes(rule.operator)) { issues.push(`${route.name}: operador incompatível.`); continue; }
      if (rule.dataType !== "tag" && (typeof rule.field !== "string" || !rule.field.trim())) issues.push(`${route.name}: informe o campo.`);
      if (rule.dataType === "number" && routerNumber(rule.value) === undefined) issues.push(`${route.name}: informe um número válido.`);
      if ((rule.dataType === "text" || rule.dataType === "tag") && (typeof rule.value !== "string" || !rule.value.trim())) issues.push(`${route.name}: informe o valor.`);
      if (rule.caseSensitive !== undefined && typeof rule.caseSensitive !== "boolean") issues.push(`${route.name}: caseSensitive inválido.`);
    }
  }
  return issues;
}
export function selectRoute(node: RouterConfig, attributes: Record<string, unknown>, tags: string[]) {
  const route = node.routes.find(route => {
    const matches = route.conditions.map(rule => matchesTypedRule(rule, attributes, tags));
    return route.mode === "or" ? matches.some(Boolean) : matches.every(Boolean);
  });
  return { nextNodeId: route?.next ?? node.defaultNext ?? null, selectedRouteId: route?.id ?? "default" };
}
