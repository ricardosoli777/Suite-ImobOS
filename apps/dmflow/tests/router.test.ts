import { describe, expect, it } from "vitest";
import { selectRoute, routerIssues } from "../packages/flow-core/src/router";
const route = (id: string, value: unknown, next = id) => ({ id, name: id, mode: "and" as const, conditions: [{ field: "interest", dataType: "text" as const, operator: "equals", value }], next });
const router = { routes: [route("x", "X"), route("y", "Y"), route("z", "Z")], defaultNext: "fallback" };
describe("router contrato e regras", () => {
  it.each(["x", "y", "z"])("seleciona %s sem diferenciar maiúsculas", value => expect(selectRoute(router, { interest: ` ${value} ` }, [])).toEqual({ nextNodeId: value, selectedRouteId: value }));
  it("ausente/vazio não corresponde, inclusive negações", () => {
    expect(selectRoute(router, {}, []).selectedRouteId).toBe("default");
    expect(selectRoute({ routes: [{ ...route("x", "X"), conditions: [{ field: "a", dataType: "text", operator: "not_equals", value: "x" }] }], defaultNext: "end" }, { a: null }, []).selectedRouteId).toBe("default");
  });
  it("primeira rota vence", () => expect(selectRoute({ ...router, routes: [route("first", "X"), route("second", "X")] }, { interest: "X" }, []).nextNodeId).toBe("first"));
  it("E/OU e números inválidos", () => {
    const conditions = [{ field: "budget", dataType: "number" as const, operator: "gte", value: 10 }, { dataType: "tag" as const, operator: "has_tag", value: "VIP" }];
    expect(selectRoute({ routes: [{ id: "r", name: "r", mode: "and", conditions, next: "yes" }], defaultNext: "no" }, { budget: "12" }, ["VIP"]).nextNodeId).toBe("yes");
    expect(selectRoute({ routes: [{ id: "r", name: "r", mode: "and", conditions, next: "yes" }], defaultNext: "no" }, { budget: true }, ["VIP"]).nextNodeId).toBe("no");
    expect(selectRoute({ routes: [{ id: "r", name: "r", mode: "or", conditions, next: "yes" }], defaultNext: "no" }, { budget: "invalid" }, ["VIP"]).nextNodeId).toBe("yes");
  });
  it("rejeita rota sem conexão e operadores/tipos incompatíveis", () => {
    expect(routerIssues({ routes: [route("x", "X", "")], defaultNext: "" })).not.toEqual([]);
    expect(routerIssues({ routes: [{ ...route("x", "X"), conditions: [{ field: "interest", dataType: "number", operator: "contains", value: "X" }] }], defaultNext: "end" })).not.toEqual([]);
    expect(routerIssues({ routes: [route("x", "X"), route("x", "Y")], defaultNext: "end" })).not.toEqual([]);
  });
});
