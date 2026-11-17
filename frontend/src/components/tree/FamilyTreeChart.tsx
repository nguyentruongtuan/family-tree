import "@xyflow/react/dist/style.css"

import {
  Background,
  Controls,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type NodeProps,
} from "@xyflow/react"
import {
  Camera,
  Link2,
  MailPlus,
  MoreHorizontal,
  Pencil,
  Trash2,
  UserPlus,
  Users,
  ArrowUpFromLine,
  ArrowDownToLine,
} from "lucide-react"
import { createContext, useContext, useEffect, useMemo } from "react"
import { useNavigate } from "react-router-dom"

import { PersonAvatar } from "@/components/PersonAvatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { PersonNode } from "@/lib/types"
import { cn } from "@/lib/utils"

import { CARD_HEIGHT, CARD_WIDTH, layoutTree, type PersonFlowNode } from "./layout"

export type NodeAction = "edit" | "add-parent" | "add-child" | "add-spouse" | "photo" | "invite" | "delete"

interface ChartContext {
  editable: boolean
  onAction?: (action: NodeAction, person: PersonNode) => void
  onSelect?: (person: PersonNode) => void
}

const Ctx = createContext<ChartContext>({ editable: false })

const hiddenHandle = "!size-1 !min-w-0 !min-h-0 !border-0 !bg-transparent"

function PersonCard({ data }: NodeProps<PersonFlowNode>) {
  const { person } = data
  const { editable, onAction, onSelect } = useContext(Ctx)
  const navigate = useNavigate()
  const linked = person.linked_user

  const open = () => {
    // A person linked to a user account opens that user's profile.
    if (linked) navigate(`/users/${linked.id}`)
    else onSelect?.(person)
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={open}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && open()}
      style={{ width: CARD_WIDTH, height: CARD_HEIGHT }}
      className={cn(
        "group relative flex cursor-pointer items-center gap-3 rounded-xl border bg-card px-3 text-left shadow-sm transition-shadow hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        linked && "border-primary/40",
      )}
    >
      <Handle type="target" position={Position.Top} className={hiddenHandle} isConnectable={false} />
      <PersonAvatar name={person.name} url={person.avatar_url} className="size-12 shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="line-clamp-2 text-sm font-medium leading-tight break-words" title={person.name}>
          {person.name}
        </div>
        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
          {person.age != null && <span>{person.age} yrs</span>}
          {linked && (
            <Badge variant="secondary" className="h-4 gap-0.5 px-1 text-[10px]">
              <Link2 className="size-2.5" /> Member
            </Badge>
          )}
          {!linked && person.pending_invite_email && (
            <Badge variant="outline" className="h-4 px-1 text-[10px]">
              Invited
            </Badge>
          )}
        </div>
      </div>
      {editable && onAction && (
        <div className="nodrag nopan" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="ghost" size="icon-xs" aria-label={`Actions for ${person.name}`}>
                  <MoreHorizontal />
                </Button>
              }
            />
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem onClick={() => onAction("edit", person)}>
                <Pencil /> Edit details
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onAction("photo", person)}>
                <Camera /> Upload photo
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => onAction("add-parent", person)} disabled={person.parent_ids.length >= 2}>
                <ArrowUpFromLine /> Add parent
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onAction("add-spouse", person)}>
                <Users /> Add spouse
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onAction("add-child", person)}>
                <ArrowDownToLine /> Add child
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => onAction("invite", person)} disabled={Boolean(linked)}>
                {linked ? <UserPlus /> : <MailPlus />} {linked ? "Linked to a user" : "Invite as member"}
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={() => onAction("delete", person)}>
                <Trash2 /> Remove
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
      <Handle type="source" position={Position.Bottom} className={hiddenHandle} isConnectable={false} />
    </div>
  )
}

function UnionDot() {
  return (
    <div className="size-2 rounded-full bg-[var(--tree-edge)]">
      <Handle type="target" position={Position.Top} className={hiddenHandle} isConnectable={false} />
      <Handle type="source" position={Position.Bottom} className={hiddenHandle} isConnectable={false} />
    </div>
  )
}

const nodeTypes = { person: PersonCard, union: UnionDot }

function Chart({ people }: { people: PersonNode[] }) {
  const { nodes, edges } = useMemo(() => layoutTree(people), [people])
  const { fitView } = useReactFlow()
  const shapeKey = nodes.length

  // Re-fit when people are added or removed, not on every edit.
  useEffect(() => {
    const t = setTimeout(() => fitView({ padding: 0.2, maxZoom: 1.1, duration: 200 }), 30)
    return () => clearTimeout(t)
  }, [shapeKey, fitView])

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      fitView
      fitViewOptions={{ padding: 0.2, maxZoom: 1.1 }}
      minZoom={0.15}
      maxZoom={2}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable={false}
      proOptions={{ hideAttribution: true }}
    >
      <Background gap={24} size={1} />
      <Controls showInteractive={false} />
    </ReactFlow>
  )
}

export function FamilyTreeChart({
  people,
  editable = false,
  onAction,
  onSelect,
  className,
}: {
  people: PersonNode[]
  editable?: boolean
  onAction?: (action: NodeAction, person: PersonNode) => void
  onSelect?: (person: PersonNode) => void
  className?: string
}) {
  const ctx = useMemo(() => ({ editable, onAction, onSelect }), [editable, onAction, onSelect])
  return (
    <div className={cn("family-tree h-full w-full", className)}>
      <Ctx.Provider value={ctx}>
        <ReactFlowProvider>
          <Chart people={people} />
        </ReactFlowProvider>
      </Ctx.Provider>
    </div>
  )
}
