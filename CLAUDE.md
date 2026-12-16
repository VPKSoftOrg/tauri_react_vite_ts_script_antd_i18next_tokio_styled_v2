# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

<!-- template-only:start -->
@AGENTS.md

<!-- template-only:end -->
A GitHub template for Tauri v2 apps (desktop and mobile): React 19 + Vite + TypeScript + antd 6 + styled-components + i18next frontend in `src/`, Rust/Tokio backend in `src-tauri/`.

## Commands

- `npm run tauri dev`: run the app (starts Vite on port 1420 itself). Stop it by closing the window or with Ctrl+C; killing the Tauri CLI process orphans Vite and the next start fails with "Found another Vite dev process for this project". `npm run stop-dev` cleans that up.
- `npm run build`: type check (`tsc`) and build the frontend into `dist/`. `npx tsc --noEmit` only type checks.
- `npm run lint` / `npm run lint-fix`: Biome lint, format and import sorting.
- `npm run test-release`: release build without installers (no signing key needed). `npm run release` also bundles.
- `./run-ci-checks.ps1 -SkipInstall -NoBundle`: run the CI workflow steps locally. The workflows themselves only run on manual dispatch.
- `cargo test`: the only tests are Rust unit tests; there is no frontend test runner. Single test: `cargo test -p tauri_template --lib relaunch::tests::watcher_arguments_are_read`.

If `npm run lint` fails with "Found a nested root configuration", a git worktree under `.claude/worktrees/` has its own `biome.json`. Use `npx biome check src` (or `npx biome check --write src`) instead; don't run the `biome migrate` it suggests.

## Architecture

### Settings

Settings live in one `config.json` in the app config directory, accessed only through the `load_settings` / `save_settings` commands. Don't cache them in local storage (an earlier cache shadowed the file).

Adding a setting touches all of these:
- `AppConfig` in `src-tauri/src/config.rs`: the field, `Default` and `AppConfig::error`. `#[serde(default)]` lets older config files load.
- The `Settings` type and `defaultSettings` in `src/utilities/app/Settings.ts`. Names are snake_case on both sides and the defaults must match the Rust ones.
- `PreferencesPopup.tsx` for the UI, and `src/localization/*/` for its label.

Load failures don't reject: the backend returns defaults with `error` / `error_message` set, and `useSettings` reports the error and continues with the defaults. These two fields are never persisted.

`App.tsx` owns the settings and applies locale, theme and window state from them. The preferences popup previews dark mode immediately; closing it reloads the settings from the file to undo an unsaved preview.

### Backend

- `lib.rs` has two separate `tauri::Builder` chains, mobile and desktop (only desktop has the window-state plugin). Register commands and plugins in both.
- Using a new plugin API or window function from the frontend also needs a permission in `src-tauri/capabilities/` (`default.json` or `plugins/<name>/`).

### Window handling

The native title bar is disabled (`decorations: false`); `WindowTitle.tsx` draws it on desktop.

- Its close button calls `destroy()`, which skips the close-requested event, so `App.tsx` saves the window state in `onClose` first.
- Never listen to `WINDOW_CLOSE_REQUESTED` in JavaScript: it makes Tauri block native closing (Alt+F4, taskbar).
- The window-state plugin's automatic restore is off (`skip_initial_state`); the frontend restores once at startup if `save_window_state` is set.

### Updater

`useTauriUpdater` (used by `AboutPopup`) checks, downloads, then installs as separate steps. On Windows, installing exits the app immediately, so nothing after `update.install()` runs. Instead, `schedule_relaunch_after_update` starts a copy of the executable from the temp directory in watcher mode, which waits for the installer and starts the new version (`src-tauri/src/relaunch.rs`). `main.rs` must therefore check `run_watcher_if_requested()` before starting Tauri. Other platforms relaunch from the frontend.

### Menu and toolbar

`MenuItems.tsx` (menu) and `ToolbarItems.tsx` (toolbar) define the items. Both use the `MenuKeys` type, and their clicks all go to the `onMenuItemClick` switch in `App.tsx`. On mobile the menu is shown in a drawer.

### Localization

- Strings are in `src/localization/{en,fi}/{ui,messages,settings}.json`. Add each key to both languages. `useTranslate` searches all three files without a namespace prefix, so keys must be unique across them; valid keys are typed from the English files.
- A new language or file must be registered in `Localization.ts` (`localizationResources`, and `currentLocales` for languages).
- Backend localization is optional and not set up; `src/localization/rust_i18n_transform` (a separate npm package) converts the JSON files for the `rust-i18n` crate.

### Theming

`AntdThemeContext` switches the antd algorithm. Colors outside antd's reach (body and root background, the scrollbar CSS variables used by `styles.css`) are set from the theme tokens in `updateBackround`.

## Conventions

- Biome enforces PascalCase file names in `src/`, including hooks (`UseTauriUpdater.tsx`).
- `tsconfig.json` uses the classic JSX runtime (`"jsx": "react"`), so every TSX file must import React.
- App name, copyright and URLs shown in the UI come from `src/utilities/app/AppInfo.ts`.

### React components

Every component file in `src/` has the same layout, in this order:

1. The imports.
2. The props type, named after the component: `type AboutPopupProps = { ... } & CommonProps;`.
3. The component: `let AboutPopup = ({ className, id, ... }: AboutPopupProps) => { ... };`.
4. Its styles, assigned to the same name: ``AboutPopup = styled(AboutPopup)`...`;``.
5. Everything else: other types, constants and helper functions.
6. The exports, last: `export { AboutPopup };` (and `export type { ... };` for types other files import).

- Declare the component with `let` only because it is reassigned with `styled`; a component that isn't styled or otherwise reassigned (such as `AntdThemeProvider`) uses `const`. Generic components (`let AppToolbar = <T,>(...) => ...`) work the same way.
- The helpers in part 5 are declared after the component, so a styled template must not read them when the module loads (`${HEIGHT}px` throws a "Cannot access before initialization" error). Wrap such a value in a function (`${() => HEIGHT}px`). Interpolations that take the props (`${p => ...}`) and default parameter values are read later and are fine.
- Use a literal class name (`classNames("AboutPopup", className)`), not `AboutPopup.name`, which is the styled component's after the reassignment.
- Only named exports, and no aliases: no `export default`, no `export { A as B }`, no `import { A as B }`, no `export { default as X } from "./x.svg"` (import the default and export it by name). Give things the name they are used by instead (`const useAntdToken = theme.useToken;`). Import named members instead of namespaces, except `import * as React from "react"`, which the classic JSX runtime needs.
- `CommonProps` (`src/components/Types.ts`) has a required `id`, so every component gets a kebab-case id where it is used (`id="about-popup"`). The component puts it on its root element, and derives the ids of inner or repeated elements from it (`` `${id}-button-${index}` ``), so ids stay unique in the page.
- An element with more than one prop has each prop on its own line. Biome's formatter does this (`"attributePosition": "multiline"` in `biome.json`), so `npm run lint-fix` fixes it and `npm run lint` reports it. Don't add empty `//` comments to force line breaks.
<!-- template-only:start -->

## Template initialization

`npm run init-template` (`scripts/init-template.mjs`) turns a copy of the template into an app. It edits named fields and exact strings and stops if one is missing, so changes to the files it touches may need a matching change there.

- `npm run test-init-template` runs it on temporary copies of the tracked files; run it after changing any of those files. `template-init-test.yml` also builds a generated app, and unlike the other workflows it runs on every pull request.
- The identity placeholders are `TauriTemplate`, `tauri_template`, version `0.0.0`, `#COPYRIGHT#` (VS Code snippet) and the values in `AppInfo.ts`. Don't add them to new files; use `AppInfo.ts` in the UI.
- The demo page is only `GreetingDemo.tsx`, the `greet` command and their images, so the script can remove it.
- Blocks between `template-only` comments in this file, and AGENTS.md, are removed from generated apps.
<!-- template-only:end -->
