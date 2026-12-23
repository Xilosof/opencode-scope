// A shrunken picture of the whole transcript: "braille" draws every line as dots, "marks" one symbol per few lines.
// An estimate of the layout, for looks only. Nothing here is clickable.
import type { RGBA } from "@opentui/core"
import { hex, mix } from "../../lib/color.ts"
import type { Buffer, Rect } from "../../lib/screen.ts"

type Kind = "gap" | "text" | "think" | "tool" | "edit" | "error" | "user"
type Line = { fill: number; kind: Kind }

const COLOR: Record<Exclude<Kind, "gap">, string> = {
  text: "#a9b1d6",
  think: "#ff79c6",
  tool: "#7dcfff",
  edit: "#ff9e64",
  error: "#f7768e",
  user: "#7aa2f7",
}
// Several lines share a cell; the most important one gives it its colour.
const RANK: Kind[] = ["gap", "text", "think", "tool", "edit", "error", "user"]
const higher = (a: Kind, b: Kind) => (RANK.indexOf(a) >= RANK.indexOf(b) ? a : b)
const EDITS = ["edit", "write", "patch", "apply_patch"]
const GAP: Line = { fill: 0, kind: "gap" }
const LINES_PER_ROW = 4 // the height of a braille cell in dots
const DOTS = [
  [0x01, 0x02, 0x04, 0x40],
  [0x08, 0x10, 0x20, 0x80],
]

const wrap = (text: string, width: number, kind: Kind): Line[] =>
  text.split("\n").flatMap((raw): Line[] => {
    const { length } = raw.trimEnd()
    if (length === 0) return [GAP]
    return Array.from({ length: Math.ceil(length / width) }, (_, i) => ({ fill: Math.min(1, length / width - i), kind }))
  })

function linesOf(messages: readonly any[], width: number): Line[] {
  return messages.flatMap((message): Line[] => {
    if (message.type === "user" && String(message.text ?? "").trim())
      return [GAP, ...wrap(String(message.text), width - 4, "user"), GAP]
    if (message.type !== "assistant") return []
    return (message.content ?? []).flatMap((part: any): Line[] => {
      if (part.type === "tool") {
        const kind = part.state?.status === "error" ? "error" : EDITS.includes(part.name) ? "edit" : "tool"
        return [{ fill: 0.25, kind }]
      }
      if (!String(part.text ?? "").trim()) return []
      return part.type === "text" ? [...wrap(String(part.text), width, "text"), GAP] : [{ fill: 0.3, kind: "think" }]
    })
  })
}

function squeeze(lines: Line[], count: number): Line[] {
  if (lines.length <= count) return lines
  return Array.from({ length: count }, (_, i) => {
    const from = Math.floor((i * lines.length) / count)
    const to = Math.max(from + 1, Math.floor(((i + 1) * lines.length) / count))
    return lines
      .slice(from, to)
      .reduce((a, b) => ({ fill: Math.max(a.fill, b.fill), kind: higher(a.kind, b.kind) }))
  })
}

export function paintOverview(input: {
  buffer: Buffer
  area: Rect
  messages: readonly any[]
  textWidth: number
  scroll: any
  dots: boolean
  colors: { bg: RGBA; base: RGBA; faint: RGBA }
}) {
  const { buffer, area, messages, textWidth, scroll, dots, colors } = input
  const lines = squeeze(linesOf(messages, textWidth), area.height * LINES_PER_ROW)
  const total = Math.max(1, scroll.scrollHeight)
  const from = scroll.scrollTop / total
  const to = (scroll.scrollTop + scroll.viewport.height) / total
  const seen = mix(colors.bg, colors.base, 0.08)
  for (let row = 0; row * LINES_PER_ROW < lines.length; row++) {
    const group = lines.slice(row * LINES_PER_ROW, (row + 1) * LINES_PER_ROW)
    const at = (row * LINES_PER_ROW + LINES_PER_ROW / 2) / lines.length
    const back = at >= from && at <= to ? seen : colors.bg
    const paint = (char: string, col: number, kind: Kind) => {
      const fg = kind === "gap" ? colors.faint : kind === "text" ? mix(colors.bg, hex(COLOR.text), 0.55) : hex(COLOR[kind])
      buffer.drawText(char, area.x + col, area.y + row, fg, back)
    }
    if (!dots) {
      const kind = group.map((line) => line.kind).reduce(higher)
      paint(kind === "user" ? "▌" : kind === "error" ? "▖" : "│", 0, kind)
      continue
    }
    for (let col = 0; col < area.width; col++) {
      let bits = 0
      let kind: Kind = "gap"
      group.forEach((line, dy) => {
        const length = line.kind === "gap" ? 0 : Math.max(1, Math.round(line.fill * area.width * 2))
        for (const dx of [0, 1]) {
          if (col * 2 + dx >= length) continue
          bits |= DOTS[dx][dy]
          kind = higher(kind, line.kind)
        }
      })
      paint(bits ? String.fromCharCode(0x2800 + bits) : " ", col, kind)
    }
  }
}
