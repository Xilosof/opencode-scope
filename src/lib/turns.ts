// The conversation as the minimap sees it: each user message with the agent's answers. Pure.
import { oneLine } from "./text.ts"

/**
 * text: first line of the answer. message, part: where it is in OpenCode's data.
 * step: its place among the turn's agent messages that have text. OpenCode's "next message" command stops only there.
 */
export type Answer = { text: string; length: number; message: string; part: number; step: number }
export type Turn = {
  id: string
  text: string
  length: number
  time?: number
  tools: number
  errors: number
  answers: Answer[]
}
export type AnswerMode = "all" | "last" | "count" | "off"
/** count is set only when it should be shown. */
export type AnswerRow = { answer: Answer; count?: number }

const firstLine = (text: string) =>
  text
    .split("\n")
    .map((line) => line.replace(/^[\s#>*\-`]+/, "").replace(/[*`]/g, "").trim())
    .find(Boolean)

export function turnsOf(messages: readonly any[]): Turn[] {
  const turns: Turn[] = []
  let steps = 0
  for (const message of messages) {
    const text = String(message.text ?? "").trim()
    if (message.type === "user" && text) {
      steps = 0
      turns.push({
        id: message.id,
        text: oneLine(text.split("\n")[0]),
        length: text.length,
        time: message.time?.created,
        tools: 0,
        errors: 0,
        answers: [],
      })
      continue
    }
    const turn = turns.at(-1)
    if (!turn || message.type !== "assistant") continue
    const parts: any[] = message.content ?? []
    const texts = parts.filter((part) => part.type === "text")
    texts.forEach((part, index) => {
      const line = firstLine(String(part.text ?? ""))
      if (!line) return
      const length = String(part.text).trim().length
      turn.answers.push({ text: line, length, message: message.id, part: index, step: steps })
    })
    if (texts.some((part) => String(part.text ?? "").trim())) steps++
    for (const part of parts) {
      if (part.type !== "tool") continue
      turn.tools++
      if (part.state?.status === "error") turn.errors++
    }
  }
  return turns
}

export function answerRows({ answers }: Turn, mode: AnswerMode): AnswerRow[] {
  const last = answers.at(-1)
  if (mode === "off" || !last) return []
  if (mode === "all") return answers.map((answer) => ({ answer }))
  return [{ answer: last, count: mode === "count" && answers.length > 1 ? answers.length : undefined }]
}

/** The commands that walk to a message when its row is not on hand: from the latest user message, step by step. */
export function walkTo(index: number, turnCount: number, answer?: Answer): string[] {
  const back = Math.max(0, turnCount - 1 - index)
  return [
    "session.messages_last_user",
    ...Array<string>(back).fill("session.message.user.previous"),
    ...Array<string>(answer ? answer.step + 1 : 0).fill("session.message.next"),
  ]
}
