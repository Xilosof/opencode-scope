// Turns OpenCode's messages into tool-call items. Pure: no terminal, no OpenCode imports.
import { kindOf, type Kind } from "./icons.ts"

export type Status = "active" | "done" | "error"
export type Item = {
  key: string
  kind: Kind
  status: Status
  name: string
  detail: string
  started?: number
  ended?: number
  error?: string
}
export type Part = { message: any; part: any; id: string }

export const canonical = (name: string) =>
  name === "bash" ? "shell" : name === "task" ? "subagent" : name === "apply_patch" ? "patch" : name

/** The part of a call's input worth showing: the command, file, pattern or address. */
export function detailOf(input: unknown): string {
  if (typeof input === "string") return input
  if (!input || typeof input !== "object") return ""
  const record = input as Record<string, unknown>
  const text = (value: unknown) => (typeof value === "string" && value.trim() ? value : undefined)
  for (const key of ["command", "filePath", "file_path", "path", "pattern", "url", "query", "description", "prompt"]) {
    const value = text(record[key])
    if (value) return value
  }
  return Object.values(record).map(text).find(Boolean) ?? ""
}

/** Calls made from inside an `execute` script. */
export function nestedCalls(part: any): { tool: string; status: string; input?: unknown }[] {
  const calls = part.state?.status === "streaming" ? undefined : part.state?.metadata?.toolCalls
  if (!Array.isArray(calls)) return []
  return calls.filter(
    (call: any) =>
      typeof call?.tool === "string" && ["running", "completed", "error", "interrupted"].includes(call.status),
  )
}

export const reasoningText = (part: any) => String(part.text ?? "").replace("[REDACTED]", "").trim()

export function isActive({ message, part }: Pick<Part, "message" | "part">, closed = false) {
  if (part.type === "reasoning")
    return !closed && part.time?.completed === undefined && message.time?.completed === undefined
  return part.state?.status === "streaming" || part.state?.status === "running"
}

const statusOf = (status: string | undefined): Status =>
  status === "streaming" || status === "running" ? "active" : status === "error" ? "error" : "done"

/** One item per tool call and thought, in order. An `execute` call is replaced by the calls its script made. */
export function itemsOf(parts: readonly Part[]): Item[] {
  return parts.flatMap((entry): Item[] => {
    const { part, id } = entry
    if (part.type === "reasoning") {
      const text = reasoningText(part)
      if (!text) return []
      return [
        {
          key: id,
          kind: "think",
          status: isActive(entry) ? "active" : "done",
          name: "thinking",
          detail: text.split("\n")[0].replace(/^[#*\s]+|[*\s]+$/g, ""),
          started: part.time?.created,
          ended: part.time?.completed,
        },
      ]
    }
    const nested = canonical(part.name) === "execute" ? nestedCalls(part) : []
    if (nested.length > 0)
      return nested.map((call, index) => ({
        key: `${id}#${index}`,
        kind: kindOf(call.tool),
        status: statusOf(call.status),
        name: canonical(call.tool),
        detail: detailOf(call.input),
      }))
    const state = part.state ?? {}
    return [
      {
        key: id,
        kind: kindOf(part.name),
        status: statusOf(state.status),
        name: canonical(part.name),
        detail: detailOf(state.input),
        started: part.time?.ran ?? part.time?.created,
        ended: part.time?.completed,
        error: state.status === "error" ? String(state.error?.message ?? state.error?.type ?? "") : undefined,
      },
    ]
  })
}

/** Items of a whole session, or only of the answer to the latest user message. */
export function sessionItems(messages: readonly any[], lastTurn = false): Item[] {
  const from = lastTurn ? messages.findLastIndex((message) => message.type === "user") + 1 : 0
  return itemsOf(
    messages
      .slice(from)
      .filter((message) => message.type === "assistant")
      .flatMap((message) =>
        (message.content ?? [])
          .map((part: any, index: number) => ({ message, part, id: `${message.id}:${part.id ?? index}` }))
          .filter(({ part }: Part) => part.type === "tool" || part.type === "reasoning"),
      ),
  )
}
