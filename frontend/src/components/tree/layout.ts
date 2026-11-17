import dagre from "@dagrejs/dagre"
import type { Edge, Node } from "@xyflow/react"

import type { PersonNode } from "@/lib/types"

export const CARD_WIDTH = 230
export const CARD_HEIGHT = 76

export type PersonFlowNode = Node<{ person: PersonNode }, "person">
export type UnionFlowNode = Node<Record<string, never>, "union">
export type FlowNode = PersonFlowNode | UnionFlowNode

const unionId = (a: string, b: string) => `union:${[a, b].sort().join("|")}`

/**
 * Lay out people top-to-bottom by generation.
 *
 * Couples (two parents of a child, or spouses) meet at a small "union" junction placed
 * below them, and their children hang off that junction. Children with a single known
 * parent connect directly to that parent.
 */
export function layoutTree(people: PersonNode[]): { nodes: FlowNode[]; edges: Edge[] } {
  const byId = new Map(people.map((p) => [p.id, p]))
  const g = new dagre.graphlib.Graph()
  g.setGraph({ rankdir: "TB", nodesep: 36, ranksep: 56, marginx: 24, marginy: 24 })
  g.setDefaultEdgeLabel(() => ({}))

  for (const p of people) g.setNode(p.id, { width: CARD_WIDTH, height: CARD_HEIGHT })

  const unions = new Map<string, [string, string]>()
  const ensureUnion = (a: string, b: string) => {
    const id = unionId(a, b)
    if (!unions.has(id)) {
      unions.set(id, [a, b])
      g.setNode(id, { width: 8, height: 8 })
      g.setEdge(a, id, { weight: 2 })
      g.setEdge(b, id, { weight: 2 })
    }
    return id
  }

  const edges: Edge[] = []
  const edgeStyle = { stroke: "var(--tree-edge)", strokeWidth: 1.5 }

  for (const p of people) {
    for (const s of p.spouse_ids) if (byId.has(s) && p.id < s) ensureUnion(p.id, s)
  }
  for (const child of people) {
    const parents = child.parent_ids.filter((id) => byId.has(id))
    if (parents.length === 2) {
      const u = ensureUnion(parents[0], parents[1])
      g.setEdge(u, child.id, { weight: 1 })
      edges.push({ id: `${u}->${child.id}`, source: u, target: child.id, type: "smoothstep", style: edgeStyle })
    } else if (parents.length === 1) {
      g.setEdge(parents[0], child.id, { weight: 1 })
      edges.push({
        id: `${parents[0]}->${child.id}`,
        source: parents[0],
        target: child.id,
        type: "smoothstep",
        style: edgeStyle,
      })
    }
  }
  for (const [id, [a, b]] of unions) {
    const married = byId.get(a)?.spouse_ids.includes(b)
    const style = married ? edgeStyle : { ...edgeStyle, strokeDasharray: "4 4" }
    edges.push({ id: `${a}->${id}`, source: a, target: id, type: "smoothstep", style })
    edges.push({ id: `${b}->${id}`, source: b, target: id, type: "smoothstep", style })
  }

  dagre.layout(g)

  const nodes: FlowNode[] = people.map((p) => {
    const { x, y } = g.node(p.id)
    return {
      id: p.id,
      type: "person",
      position: { x: x - CARD_WIDTH / 2, y: y - CARD_HEIGHT / 2 },
      data: { person: p },
    }
  })
  for (const id of unions.keys()) {
    const { x, y } = g.node(id)
    nodes.push({ id, type: "union", position: { x: x - 4, y: y - 4 }, data: {}, selectable: false })
  }
  return { nodes, edges }
}
