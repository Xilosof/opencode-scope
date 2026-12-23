# opencode-scope

**English** · [Русский](README.ru.md)

See what the agent is doing. A plugin for the [OpenCode](https://opencode.ai) terminal UI that turns “+ 6 commands, 1 edit” into live icons, and adds a clickable map of the conversation, cards for running subagents and a breakdown of what fills the context.

![Four subagents at work](docs/demo.gif)

## Install

```sh
opencode plugin add git+https://github.com/Xilosof/opencode-scope.git
```

Restart OpenCode. On the first start it asks one question about icons. Type `/scope` for settings.

- **OpenCode** 2.6 or newer. Tested with 2.6.6 and 2.6.7 in Windows Terminal. It should work on macOS and Linux, but nobody has tried yet: please [report](https://github.com/Xilosof/opencode-scope/issues) how it goes.
- **Icons** need a [Nerd Font](https://www.nerdfonts.com) in your terminal. Take a variant without “Mono” in its name, such as *JetBrainsMono Nerd Font*: in the Mono variants the icons are tiny. Without a Nerd Font, choose plain symbols. [How to install one](#install-the-font).
- **Width.** The side panel appears when more than 120 columns remain beside the tabs, the same rule OpenCode uses.

### Install the font

The font only changes how the icons look. The terminal draws them, so the plugin cannot bring its own.

1. Get the font.
   - **Windows:** download *JetBrainsMono* from [nerdfonts.com](https://www.nerdfonts.com/font-downloads) and unpack it. Select the files `JetBrainsMonoNerdFont-Regular`, `-Bold`, `-Italic` and `-BoldItalic`, right-click and choose **Install**. Skip the files with `NerdFontMono` in the name.
   - **macOS:** `brew install --cask font-jetbrains-mono-nerd-font`
   - **Linux:** unpack the same download into `~/.local/share/fonts` and run `fc-cache -f`.
2. Choose *JetBrainsMono Nerd Font* in your terminal's settings. In Windows Terminal: **Settings → your profile → Appearance → Font face**.
3. Close all terminal windows and open the terminal again.
4. In OpenCode, type `/scope` and set **Icons** to **Nerd Font**.

## What you get

| | |
| --- | --- |
| **Activity strip** | An icon for every tool call, in order. The running one pulses, a failed one is red. Hover for the command, file or error and the time it took. |
| **Minimap** | Your messages and the agent's answers beside the chat. Click to glide there. Ten styles. |
| **Context bar** | How full the context is, what fills it, and where OpenCode will compact it. Click for the full list. |
| **Subagents** | A live card per running subagent: its tool calls, what it does right now and how full its context is. Click to open it. |
| **Background jobs** | Running commands with a timer, then their exit code. |
| **Side panel everywhere** | Also inside subagent sessions, with a way back, and on the start screen, with recent sessions. |
| **Working tabs** | Vertical tabs show each busy session's tool calls. Turn them on with `"tabs": { "mode": "on", "layout": "vertical" }` in `cli.json`. |
| **Smooth wheel** | The mouse wheel glides row by row instead of jumping three rows. |
| **Adaptive layout** | Off by default. Wide window: tabs left, panel right. Narrow: tabs on top, no panel. It rewrites `tabs.layout` and `session.sidebar` in your `cli.json`, which all open windows share. |

## Settings

`/scope` opens the menu. Changes apply at once and are remembered.

![Settings menu](docs/settings.png)

`/minimap` and `/minimap-agent` switch the minimap's style and its answers without the menu.

You can also set your own defaults in `~/.config/opencode/cli.json`. The keys are listed in [`src/settings.ts`](src/settings.ts). A choice made in the menu wins over them.

```json
{
  "plugins": [
    {
      "package": "git+https://github.com/Xilosof/opencode-scope.git",
      "options": { "icons": "nerd", "minimapStyle": "tree" }
    }
  ]
}
```

## Good to know

OpenCode has official slots for the side panel, but none for the chat, the minimap or the tabs. Those features read OpenCode's screen and node tree, so an update can break them. A feature that keeps failing turns itself off and says so, and the rest keep working. If that happens, switch it off in `/scope` and [open an issue](https://github.com/Xilosof/opencode-scope/issues).

The plugin sends nothing anywhere. It talks only to your own OpenCode server.

**Remove:** `opencode plugin remove git+https://github.com/Xilosof/opencode-scope.git`

## Development

```sh
git clone https://github.com/Xilosof/opencode-scope.git
cd opencode-scope
npm install --ignore-scripts
npm run check   # types and tests
```

To run your copy, put its absolute path into `plugins` in `cli.json` instead of the Git address. OpenCode reloads the plugin when you save a file. There is no build step.

- `src/tui.tsx` starts the features and registers the commands.
- `src/settings.ts` is the single list of settings. The menu is built from it.
- `src/features/` has one file or folder per feature.
- `src/lib/` holds the shared parts. Everything that depends on OpenCode's internals is in `screen.ts`, `mouse.ts` and `runs.ts`.

## License

[MIT](LICENSE)
