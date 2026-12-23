// Every user-facing setting: the menu, the defaults and the validation all come from this list.
// No runtime imports here, so tests can load the file without a terminal.

export type Choice = { value: string | number | boolean; label: string }
export type Setting = {
  key: string
  section: string
  title: string
  description: string
  choices: readonly Choice[]
  default: Choice["value"]
  /** Has no effect while this boolean setting is off; the menu greys it out. */
  needs?: string
}

const ON_OFF = [
  { value: true, label: "On" },
  { value: false, label: "Off" },
] as const

export const SETTINGS = [
  {
    key: "icons",
    section: "General",
    title: "Icons",
    description: "Nerd Font icons need a Nerd Font in your terminal. Plain symbols work with any font.",
    choices: [
      { value: "nerd", label: "Nerd Font" },
      { value: "plain", label: "Plain symbols" },
    ],
    default: "plain",
  },
  {
    key: "animations",
    section: "General",
    title: "Animations",
    description: "Pulsing, flashes and gliding. Off keeps the same information, without motion.",
    choices: ON_OFF,
    default: true,
  },
  {
    key: "strip",
    section: "Chat",
    title: "Activity strip",
    description: "Replaces the “+ 6 commands, 1 edit” line with an icon for every tool call, in order.",
    choices: ON_OFF,
    default: true,
  },
  {
    key: "stripEntrance",
    section: "Chat",
    title: "New icons",
    description: "How a new icon appears in the strip.",
    choices: [
      { value: "pop", label: "Pop in place" },
      { value: "fly", label: "Fly in" },
    ],
    default: "pop",
    needs: "strip",
  },
  {
    key: "stripTooltip",
    section: "Chat",
    title: "Tooltip",
    description: "Hover an icon to see the command, file or error, and how long the call took.",
    choices: ON_OFF,
    default: true,
    needs: "strip",
  },
  {
    key: "smoothScroll",
    section: "Chat",
    title: "Smooth wheel",
    description: "The mouse wheel glides row by row instead of jumping three rows at once.",
    choices: ON_OFF,
    default: true,
  },
  {
    key: "scrollGlide",
    section: "Chat",
    title: "Wheel feel",
    description: "How long the wheel movement keeps gliding. The distance does not change.",
    choices: [
      { value: 30, label: "Snappy" },
      { value: 60, label: "Balanced" },
      { value: 120, label: "Soft" },
    ],
    default: 60,
    needs: "smoothScroll",
  },
  {
    key: "minimap",
    section: "Minimap",
    title: "Minimap",
    description: "A map of the conversation beside the text. Click a row to jump there.",
    choices: ON_OFF,
    default: true,
  },
  {
    key: "minimapStyle",
    section: "Minimap",
    title: "Style",
    description: "The last two are a non-clickable overview of the whole transcript.",
    choices: [
      { value: "rail", label: "Rail" },
      { value: "tree", label: "Tree" },
      { value: "numbered", label: "Numbered" },
      { value: "cards", label: "Cards" },
      { value: "outline", label: "Outline" },
      { value: "bars", label: "Bars" },
      { value: "lines", label: "Lines" },
      { value: "slim", label: "Slim" },
      { value: "braille", label: "Overview, dots" },
      { value: "marks", label: "Overview, marks" },
    ],
    default: "rail",
    needs: "minimap",
  },
  {
    key: "minimapAnswers",
    section: "Minimap",
    title: "Agent answers",
    description: "What to show below each of your messages.",
    choices: [
      { value: "all", label: "Every answer" },
      { value: "last", label: "Last answer" },
      { value: "count", label: "Last + count" },
      { value: "off", label: "Hidden" },
    ],
    default: "all",
    needs: "minimap",
  },
  {
    key: "minimapWidth",
    section: "Minimap",
    title: "Width",
    description: "Columns for styles with text. The map hides when the chat would get narrower than 60 columns.",
    choices: [14, 18, 24, 30].map((value) => ({ value, label: `${value} columns` })),
    default: 18,
    needs: "minimap",
  },
  {
    key: "context",
    section: "Side panel",
    title: "Context bar",
    description: "How full the context is, and what fills it. Click the block for the full list.",
    choices: ON_OFF,
    default: true,
  },
  {
    key: "subagents",
    section: "Side panel",
    title: "Subagents",
    description: "A live card for each running subagent and a short list of finished ones. Click to open.",
    choices: ON_OFF,
    default: true,
  },
  {
    key: "subagentCards",
    section: "Side panel",
    title: "Card size",
    description: "Compact cards drop the line with the current action. Auto switches above three running subagents.",
    choices: [
      { value: "auto", label: "Auto" },
      { value: "full", label: "Full" },
      { value: "compact", label: "Compact" },
    ],
    default: "auto",
    needs: "subagents",
  },
  {
    key: "background",
    section: "Side panel",
    title: "Background jobs",
    description: "Running background commands with a timer, then the exit code for a minute.",
    choices: ON_OFF,
    default: true,
  },
  {
    key: "childPanel",
    section: "Side panel",
    title: "Panel in subagents",
    description: "OpenCode hides the side panel inside a subagent session. This one stays, with a way back.",
    choices: ON_OFF,
    default: true,
  },
  {
    key: "homePanel",
    section: "Side panel",
    title: "Panel on home",
    description: "Recent sessions on the start screen, so the layout does not jump when a chat begins.",
    choices: ON_OFF,
    default: true,
  },
  {
    key: "tabs",
    section: "Tabs and layout",
    title: "Working tabs",
    description: "Vertical tabs show the running session's tool calls instead of its folder.",
    choices: ON_OFF,
    default: true,
  },
  {
    key: "adaptiveLayout",
    section: "Tabs and layout",
    title: "Adaptive layout",
    description:
      "Wide window: tabs left, side panel right. Narrow: tabs on top, no panel. Rewrites tabs.layout and session.sidebar in your cli.json.",
    choices: ON_OFF,
    default: false,
  },
] as const satisfies readonly Setting[]

export type SettingKey = (typeof SETTINGS)[number]["key"]
type Entry<Key extends SettingKey> = Extract<(typeof SETTINGS)[number], { key: Key }>
type Widen<Value> = Value extends boolean ? boolean : Value
export type SettingValue<Key extends SettingKey> = Widen<Entry<Key>["choices"][number]["value"]>
export type Stored = Partial<Record<SettingKey, Choice["value"]>>

const byKey = new Map<string, Setting>(SETTINGS.map((setting) => [setting.key, setting]))
const valid = (setting: Setting, value: unknown) => setting.choices.some((choice) => choice.value === value)

/** The saved choice wins, then the plugin's options in cli.json, then the default. Unknown values are ignored. */
export function resolve<Key extends SettingKey>(key: Key, stored: Stored, options: Record<string, unknown> = {}) {
  const setting = byKey.get(key)!
  const value = [stored[key], options[key]].find((candidate) => valid(setting, candidate)) ?? setting.default
  return value as SettingValue<Key>
}

/** The choice after or before the current one, wrapping around. */
export function step(key: SettingKey, current: unknown, direction: 1 | -1) {
  const { choices } = byKey.get(key)!
  const index = Math.max(0, choices.findIndex((choice) => choice.value === current))
  return choices[(index + direction + choices.length) % choices.length].value
}

export const labelOf = (key: SettingKey, value: unknown) =>
  byKey.get(key)!.choices.find((choice) => choice.value === value)?.label ?? String(value)
