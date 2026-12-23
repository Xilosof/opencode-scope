// Icons and colours for tool calls. The colours are Tokyo Night's.

export type Kind = "shell" | "read" | "search" | "edit" | "web" | "agent" | "todo" | "think" | "tool"
export type IconSet = { glyph: Record<Kind, string>; spinner: readonly string[] }

export const COLOR: Record<Kind, string> = {
  shell: "#7dcfff",
  read: "#9ece6a",
  search: "#e0af68",
  edit: "#ff9e64",
  web: "#bb9af7",
  agent: "#2ac3de",
  todo: "#73daca",
  think: "#ff79c6",
  tool: "#c0caf5",
}
export const ERROR_COLOR = "#f7768e"
export const USER_COLOR = "#7aa2f7"
export const ANSWER_COLOR = "#bb9af7"

const code = String.fromCodePoint

/** Nerd Fonts v3 code points. In a non-Mono Nerd Font they are about two cells wide, so each needs a blank after it. */
const NERD: IconSet = {
  glyph: {
    shell: code(0xf489), // oct-terminal
    read: code(0xf15c), // fa-file_text
    search: code(0xf002), // fa-search
    edit: code(0xf040), // fa-pencil
    web: code(0xf0ac), // fa-globe
    agent: code(0xf06a9), // md-robot
    todo: code(0xf45e), // oct-checklist
    think: code(0xf09d1), // md-brain
    tool: code(0xf0ad), // fa-wrench
  },
  spinner: Array.from({ length: 8 }, (_, index) => code(0xf0a9e + index)), // md-circle_slice_1..8
}

/** Single-width symbols that ordinary monospace fonts carry. */
const PLAIN: IconSet = {
  glyph: { shell: "$", read: "≡", search: "◎", edit: "✎", web: "⊕", agent: "◆", todo: "✓", think: "∴", tool: "●" },
  spinner: ["◐", "◓", "◑", "◒"],
}

export const iconSet = (name: string) => (name === "nerd" ? NERD : PLAIN)

export function kindOf(tool: string): Kind {
  switch (tool) {
    case "bash":
    case "shell":
      return "shell"
    case "read":
      return "read"
    case "grep":
    case "glob":
    case "list":
    case "ls":
      return "search"
    case "edit":
    case "write":
    case "patch":
    case "apply_patch":
    case "multiedit":
      return "edit"
    case "webfetch":
    case "websearch":
    case "codesearch":
      return "web"
    case "task":
    case "subagent":
      return "agent"
    case "todowrite":
    case "todoread":
      return "todo"
    default:
      return "tool"
  }
}
