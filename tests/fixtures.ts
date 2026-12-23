export const tool = (id: string, name: string, status = "completed", extra: object = {}) => ({
  type: "tool",
  id,
  name,
  state: { status, input: {}, ...extra },
  time: { created: 100, completed: 900 },
})
export const text = (value: string) => ({ type: "text", text: value })
export const thought = (value: string, completed: number | undefined = 5) => ({
  type: "reasoning",
  text: value,
  time: { created: 1, completed },
})
export const user = (id: string, value: string) => ({ id, type: "user", text: value, time: { created: 1 } })
export const agent = (id: string, ...content: object[]) => ({ id, type: "assistant", time: { completed: 1 }, content })
