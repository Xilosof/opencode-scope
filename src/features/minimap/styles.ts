// How a row of the map looks in each style. A style draws one user message and one answer; index.ts does the rest.
import type { RGBA } from "@opentui/core"
import { fit, size } from "../../lib/text.ts"
import type { AnswerRow, Turn } from "../../lib/turns.ts"

export type Palette = { base: RGBA; muted: RGBA; faint: RGBA; error: RGBA; user: RGBA; answer: RGBA }
export type Cell = {
  width: number
  /** Position of the turn in the conversation. */
  index: number
  count: number
  visible: boolean
  hover: boolean
  colors: Palette
  /** Fades a colour towards the background, 0..1. */
  dim: (color: RGBA, strength: number) => RGBA
  put: (text: string, x: number, fg: RGBA, row?: number) => void
}
export type MapStyle = {
  /** Rows of a user message, 1 by default. */
  rows?: number
  /** Overrides the configured width. */
  width?: number
  /** With answers hidden, leave a row between messages for the connecting line. */
  connected?: boolean
  user: (cell: Cell, turn: Turn) => void
  answer: (cell: Cell, row: AnswerRow, userVisible: boolean) => void
}

const isLast = (cell: Cell) => cell.index === cell.count - 1
const textColor = ({ hover, visible, colors }: Cell) => (hover || visible ? colors.base : colors.muted)
const strength = ({ hover, visible }: Cell, idle: number) => (hover || visible ? 1 : idle)
/** Bar length on a log scale, so both "yes" and an essay stay readable. */
const bar = (length: number, max: number) =>
  Math.max(2, Math.min(max, Math.round((Math.log10(Math.max(1, length)) / 3.5) * max)))
const clock = (time?: number) => {
  if (!time) return ""
  const date = new Date(time)
  return [date.getHours(), date.getMinutes()].map((value) => String(value).padStart(2, "0")).join(":")
}

/** "◆ text" from a column on; the styles with text share it. */
function answerText(cell: Cell, { answer, count }: AnswerRow, indent: number) {
  const { put, dim, colors, width } = cell
  const mark = `◆${count ?? ""}`
  put(mark, indent, dim(colors.answer, strength(cell, 0.5)))
  put(fit(` ${answer.text}`, width - indent - size(mark)), indent + size(mark), dim(colors.answer, strength(cell, 0.6)))
}
function answerBar(cell: Cell, { answer, count }: AnswerRow, glyph: string, max: number) {
  const { put, dim, colors } = cell
  const note = count ? ` ${count}` : ""
  const length = bar(answer.length, max - size(note))
  put(glyph.repeat(length), 0, dim(colors.answer, strength(cell, 0.45)))
  if (note) put(note, length, dim(colors.answer, 0.6))
}

export const STYLES: Record<string, MapStyle> = {
  rail: {
    connected: true,
    user(cell, turn) {
      const { put, colors, visible, width } = cell
      put(visible ? "◉" : "●", 0, visible ? colors.user : turn.errors ? colors.error : colors.faint)
      put(fit(` ${turn.text}`, width - 1), 1, textColor(cell))
    },
    answer(cell, row, userVisible) {
      if (!isLast(cell)) cell.put("│", 0, userVisible ? cell.dim(cell.colors.user, 0.6) : cell.colors.faint)
      answerText(cell, row, 2)
    },
  },
  tree: {
    user(cell, turn) {
      const { put, colors, visible, width, index, count } = cell
      const color = visible ? colors.user : colors.faint
      put(count === 1 ? "─" : index === 0 ? "┌" : isLast(cell) ? "└" : "├", 0, color)
      put(visible ? "●" : "○", 1, color)
      put(fit(` ${turn.text}`, width - 2), 2, textColor(cell))
    },
    answer(cell, row) {
      if (!isLast(cell)) cell.put("│", 0, cell.colors.faint)
      answerText(cell, row, 2)
    },
  },
  numbered: {
    user(cell, turn) {
      const { put, colors, visible, width, index, count } = cell
      const digits = String(count).length
      put(String(index + 1).padStart(digits), 0, visible ? colors.user : colors.faint)
      put(fit(` ${turn.text}`, width - digits), digits, textColor(cell))
    },
    answer: (cell, row) => answerText(cell, row, String(cell.count).length + 1),
  },
  cards: {
    rows: 2,
    user(cell, turn) {
      const { put, colors, dim, width } = cell
      const edge = dim(colors.user, cell.visible ? 1 : 0.35)
      put("▎", 0, edge)
      put("▎", 0, edge, 1)
      put(fit(` ${turn.text}`, width - 1), 1, textColor(cell))
      const { tools, errors } = turn
      const meta = [clock(turn.time), tools && `${tools} tools`, errors && `${errors} err`].filter(Boolean).join(" · ")
      put(fit(` ${meta}`, width - 1), 1, errors ? dim(colors.error, 0.7) : colors.faint, 1)
    },
    answer(cell, row, userVisible) {
      cell.put("▎", 0, cell.dim(cell.colors.user, userVisible ? 1 : 0.35))
      answerText(cell, row, 2)
    },
  },
  outline: {
    user(cell, turn) {
      const { put, colors, visible, width } = cell
      put(visible ? "›" : " ", 0, colors.user)
      put(fit(turn.text, width - 2).trimEnd().padStart(width - 1), 1, textColor(cell))
    },
    answer(cell, { answer, count }) {
      const { put, dim, colors, width } = cell
      const mark = `◆${count ?? ""} `
      const text = fit(answer.text, width - size(mark)).trimEnd()
      const start = width - size(text) - size(mark)
      put(mark, start, dim(colors.answer, strength(cell, 0.5)))
      put(text, start + size(mark), dim(colors.answer, strength(cell, 0.6)))
    },
  },
  // The rest have no text. Like a messenger: yours on the right, the agent's on the left.
  bars: {
    user(cell, turn) {
      const length = bar(turn.length, cell.width - 2)
      cell.put("▄".repeat(length), cell.width - length, cell.dim(cell.colors.user, strength(cell, 0.45)))
    },
    answer: (cell, row) => answerBar(cell, row, "▄", cell.width - 2),
  },
  lines: {
    user(cell, turn) {
      cell.put("━".repeat(bar(turn.length, cell.width - 1)), 0, cell.dim(cell.colors.user, strength(cell, 0.45)))
    },
    answer: (cell, row) => answerBar(cell, row, "━", cell.width - 1),
  },
  slim: {
    width: 3,
    user: (cell) => cell.put("▄".repeat(cell.width), 0, cell.dim(cell.colors.user, strength(cell, 0.45))),
    answer: (cell) => cell.put("▄".repeat(cell.width), 0, cell.dim(cell.colors.answer, strength(cell, 0.45))),
  },
}
