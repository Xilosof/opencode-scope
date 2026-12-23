export const size = (text: string) => Array.from(text).length
export const oneLine = (text: string) => text.replace(/\s+/g, " ").trim()

/** Cuts to `width` characters, ending in "…" when something was dropped. */
export const cut = (text: string, width: number) =>
  size(text) <= width
    ? text
    : Array.from(text)
        .slice(0, Math.max(0, width - 1))
        .join("") + "…"

/** Like `cut`, and pads short text with spaces. */
export const fit = (text: string, width: number) => {
  const short = cut(text, width)
  return short + " ".repeat(Math.max(0, width - size(short)))
}

export function duration(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ${String(seconds % 60).padStart(2, "0")}s`
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`
}

/** For single calls, where fractions of a second matter. */
export function preciseDuration(ms: number) {
  if (!Number.isFinite(ms) || ms < 0) return ""
  if (ms < 1000) return `${Math.round(ms)}ms`
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`
  return duration(ms)
}

export function ago(time: number, now = Date.now()) {
  const minutes = Math.floor((now - time) / 60_000)
  if (minutes < 1) return "now"
  if (minutes < 60) return `${minutes}m`
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}h`
  return `${Math.floor(minutes / 60 / 24)}d`
}

export const compact = (value: number) =>
  value >= 1e6 ? `${(value / 1e6).toFixed(1)}M` : value >= 1000 ? `${(value / 1000).toFixed(1)}K` : String(value)

/** Like `compact` without the fraction, for tight places. */
export const rounded = (value: number) =>
  value >= 999_500 ? `${+(value / 1e6).toFixed(1)}M` : value >= 1000 ? `${Math.round(value / 1000)}K` : String(value)
