/** @jsxImportSource @opentui/solid */
// The side panel: blocks inside OpenCode's own panel, and the same panel where OpenCode shows none.
import { Portal } from "@opentui/solid"
import { createMemo, createSignal, onCleanup, Show, type JSX } from "solid-js"
import type { App, Feature } from "../../app.ts"
import { hex } from "../../lib/color.ts"
import { COLOR } from "../../lib/icons.ts"
import { findSessionPane } from "../../lib/screen.ts"
import { cut } from "../../lib/text.ts"
import { BackgroundBlock } from "./background.tsx"
import { ContextBlock } from "./context.tsx"
import { colors, Line, PANEL, WIDTH } from "./parts.tsx"
import { RecentSessions } from "./recent.tsx"
import { SubagentsBlock } from "./subagents.tsx"

// Same rule as OpenCode's panel: it needs more than 120 columns beside the tabs.
const PANEL_FROM = 120

/** Blocks at the top of OpenCode's panel, through its official slot. */
export const panelBlocks: Feature = (app) => {
  const { context } = app
  let blocks: any
  onCleanup(
    context.ui.slot({
      prepend: "sidebar.content",
      render: (props) => (
        <box ref={(node: any) => (blocks = node)} gap={1} width={WIDTH}>
          <Blocks app={app} sessionID={props.sessionID} />
        </box>
      ),
    }),
  )

  // Our context block replaces OpenCode's text-only one. A plugin cannot switch off a built-in block, so hide its node.
  let hidden: any
  const showBuiltin = () => {
    if (hidden && !hidden.isDestroyed) hidden.visible = true
    hidden = undefined
  }
  app.onFrame("context bar", () => {
    if (!app.get("context")) return showBuiltin()
    if (hidden && !hidden.isDestroyed) return
    hidden = undefined
    if (!blocks || blocks.isDestroyed) return
    const isBuiltin = (node: any): boolean => {
      const title = node.getChildren?.()[0]
      return title?.plainText === "Context" && !within(node, blocks)
    }
    const search = (node: any, depth: number): any => {
      for (const child of node?.getChildren?.() ?? []) {
        if (child === blocks) continue
        if (isBuiltin(child)) return child
        const found = depth > 0 && search(child, depth - 1)
        if (found) return found
      }
    }
    const builtin = search(blocks.parent, 2) ?? search(blocks.parent?.parent, 2)
    if (!builtin) return
    builtin.visible = false
    hidden = builtin
  })
  onCleanup(showBuiltin)
}

const within = (node: any, ancestor: any) => {
  for (let at = node; at; at = at.parent) if (at === ancestor) return true
  return false
}

function Blocks(props: { app: App; sessionID: string; current?: string }) {
  const { app } = props
  // Context belongs to the open session, the other two to the whole family.
  return (
    <>
      <Show when={app.get("context")}>
        <ContextBlock app={app} sessionID={props.current ?? props.sessionID} />
      </Show>
      <Show when={app.get("subagents")}>
        <SubagentsBlock app={app} sessionID={props.sessionID} current={props.current} />
      </Show>
      <Show when={app.get("background")}>
        <BackgroundBlock app={app} sessionID={props.sessionID} />
      </Show>
    </>
  )
}

/** A panel of our own in subagent sessions and on the start screen, where OpenCode has none and offers no slot. */
export const extraPanels: Feature = (app) => {
  const { context, renderer } = app
  const { router } = context.ui
  const [host, setHost] = createSignal<any>()
  let anchor: any // an invisible node in the "app" slot, to find the screen's row from
  let container: any

  const findHost = () => {
    const route = router.current()
    if (route.type === "home" && app.get("homePanel")) {
      const column = anchor?.parent
      const line = column?.parent
      const ours = container && !container.isDestroyed && container.parent === line ? PANEL : 0
      return line && column.width + ours > PANEL_FROM ? line : undefined
    }
    if (route.type !== "session" || !app.get("childPanel") || !context.data.session.get(route.sessionID)?.parentID) return
    const pane = findSessionPane(renderer)
    const line = pane?.parent
    if (!line || line.width <= PANEL_FROM) return
    // A terminal or the diff viewer may already be open on the right.
    const taken = line
      .getChildren()
      .some(
        (node: any) =>
          node !== pane && node !== container && node.visible && node._positionType !== "absolute" && node.width > 0,
      )
    return taken ? undefined : line
  }
  app.onFrame("extra panel", () => {
    const line = findHost()
    setHost(line?.isDestroyed ? undefined : line)
  })

  function ChildSession() {
    const color = colors(app)
    const sessionID = createMemo((last: string) => {
      const route = router.current()
      return route.type === "session" ? route.sessionID : last
    }, "")
    const parent = createMemo(() => context.data.session.get(context.data.session.get(sessionID())?.parentID ?? ""))
    return (
      <>
        <Show when={parent()}>
          {(session) => (
            <Line
              cells={[
                ["‹ ", hex(COLOR.agent)],
                [cut(session().title ?? "main session", WIDTH - 2), color.base()],
              ]}
              onMouseUp={() => router.navigate({ type: "session", sessionID: session().id })}
            />
          )}
        </Show>
        <Blocks app={app} sessionID={context.data.session.root(sessionID())} current={sessionID()} />
      </>
    )
  }

  function Panel(props: { children: JSX.Element }) {
    const { theme } = context
    return (
      <box
        width={PANEL}
        // Exactly as tall as the screen: extra content scrolls instead of stretching the panel.
        flexGrow={1}
        flexShrink={1}
        flexBasis={0}
        minHeight={0}
        paddingTop={1}
        paddingBottom={1}
        paddingLeft={2}
        paddingRight={2}
        backgroundColor={theme.background.raised.base}
      >
        <scrollbox
          flexGrow={1}
          minHeight={0}
          horizontalScrollbarOptions={{ visible: false }}
          verticalScrollbarOptions={{
            position: "absolute",
            right: 0,
            top: 0,
            width: 1,
            height: "100%",
            trackOptions: { backgroundColor: theme.background.raised.base, foregroundColor: theme.scrollbar.base },
          }}
        >
          <box gap={1} width={WIDTH} flexShrink={0}>
            {props.children}
          </box>
        </scrollbox>
      </box>
    )
  }

  onCleanup(
    context.ui.slot({
      append: "app",
      render: () => (
        <>
          <box ref={(node: any) => (anchor = node)} position="absolute" width={0} height={0} />
          <Show when={host()} keyed>
            {(line) => (
              <Portal
                mount={line}
                ref={(node: any) => {
                  container = node
                  node.flexShrink = 0
                  node.minHeight = 0
                }}
              >
                <Panel>
                  <Show when={router.current().type === "home"} fallback={<ChildSession />}>
                    <RecentSessions app={app} />
                  </Show>
                </Panel>
              </Portal>
            )}
          </Show>
        </>
      ),
    }),
  )
}
