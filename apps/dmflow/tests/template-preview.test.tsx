import { describe, expect, it } from "vitest";
import { templatePreviewGraph } from "../frontend/components/flow-editor/template-preview";
import { FLOW_TEMPLATES } from "../frontend/lib/flow-templates";
import { fromDefinition, toDefinition } from "../frontend/lib/flow-definition";
describe("preview de templates", () => {
 it.each(FLOW_TEMPLATES)("visualiza todos os blocos de $name sem alterar o modelo", template => {
  const before = JSON.stringify(template.definition);
  const graph = templatePreviewGraph(template.definition);
  expect(graph.nodes.map(node => node.id)).toEqual(template.definition.nodes.map(node => node.id));
  expect(graph.nodes.some(node => node.id === template.definition.start)).toBe(true);
  expect(JSON.stringify(template.definition)).toBe(before);
  const graphEditor = fromDefinition(template.definition);
  expect(toDefinition(graphEditor.nodes, graphEditor.edges)).toEqual(template.definition);
 });
 it("mostra todos os caminhos sem alterar a definição", () => {
  const definition = {start:"a",nodes:[{id:"a",type:"buttons",position:{x:50,y:60},options:[{label:"Quero",next:"b"}],next:"c"},{id:"b",type:"condition",thenNext:"c",elseNext:"d"},{id:"c",type:"capture",invalidNext:"d",errorNext:"d",successNext:"d"},{id:"d",type:"end"}]};
  const original=JSON.stringify(definition);
  const graph=templatePreviewGraph(definition);
  expect(graph.nodes).toHaveLength(4);
  expect(graph.nodes[0].position).toEqual({x:50,y:60});
  expect(graph.edges.map(edge=>[edge.source,edge.target,edge.label])).toEqual(expect.arrayContaining([["a","b","Quero"],["a","c",""],["b","c","Sim"],["b","d","N\u00e3o"],["c","d","Resposta inv\u00e1lida"],["c","d","Erro"],["c","d","Sucesso"]]));
  expect(JSON.stringify(definition)).toBe(original);
 });
});
