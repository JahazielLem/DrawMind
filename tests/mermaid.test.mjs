import assert from "node:assert/strict";
import test from "node:test";
import { mermaidToSpec, specToMermaid } from "@drawmind/core";

test("Mermaid round trip preserves labels, connections and direction", () => {
  const diagram = mermaidToSpec(`flowchart LR
  A[Browser] --> B[API]
  B --> C[SQLite]`);
  for (const spec of [diagram, mermaidToSpec(specToMermaid(diagram))]) {
    assert.equal(spec.direction, "LR");
    assert.deepEqual(spec.nodes.map(n => n.label), ["Browser", "API", "SQLite"]);
    assert.deepEqual(spec.edges.map(e => [e.from, e.to]), [["A", "B"], ["B", "C"]]);
  }
});
