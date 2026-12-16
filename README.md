# Tauri + React + Vite + Typescript + antd + i18next + Tokio + Styled Components

This template should help get you started developing with [Tauri](https://tauri.app), [React](https://react.dev), [Vite](https://vitejs.dev), [Typescript](https://www.typescriptlang.org), [antd](https://ant.design), [i18next](https://www.i18next.com), [Styled Components](https://styled-components.com) and [Tokio](https://tokio.rs).

The template is for [Tauri version 2+](https://v2.tauri.app/), for the [Version 1 template here](https://github.com/VPKSoftOrg/tauri_react_vite_ts_script_antd_i18next_tokio_styled_v1).

## Recommended IDE Setup 1

- [VS Code](https://code.visualstudio.com/) + [Tauri](https://marketplace.visualstudio.com/items?itemName=tauri-apps.tauri-vscode) + [rust-analyzer](https://marketplace.visualstudio.com/items?itemName=rust-lang.rust-analyzer)

## Recommended IDE Setup 2

- [RustRover](https://www.jetbrains.com/rust/)

## To use this template
After GitHub *Use this template*, clone your new repository and run in its root folder (needs Node.js, but no `npm install` first):

```
npm run init-template
```

It asks for the application's name, copyright holder, URLs and other values, suggests defaults, and then fills them in everywhere. It also removes the demo page and the parts that only concern the template, including itself. Nothing is changed if a value is invalid.

The values can also be given as options. Add `--dry-run` to only see what would change:

```
npm run init-template -- --appName "My New App" --copyright VPKSoft --shortDescription "An app for something" --appUrl https://www.vpksoft.net --sourceUrl https://github.com/VPKSoft/MyNewApp
```

| Option | Default |
|---|---|
| `--appName`, `--copyright`, `--shortDescription`, `--appUrl`, `--sourceUrl` | Required |
| `--initialVersion` | `0.1.0` |
| `--manualDownloadUri` | `<sourceUrl>/releases/latest` |
| `--packageName` (npm, crate and executable name) | From the name: `my_new_app` |
| `--identifier` (don't change it after the first release) | From `appUrl`: `net.vpksoft.mynewapp` |
| `--updaterPubkey` (from `npm run tauri signer generate`) | None: automatic updates are off |
| `--updaterEndpoint` | `<sourceUrl>/releases/latest/download/latest.json` |
| `--keepDemo` | The demo page is removed |

The script ends with a list of what is left to do, such as replacing the icons and creating the signing key for updates.

## Running in development
* `npm run tauri dev` runs the application (the Vite dev server on port 1420 and Tauri).
* Stop `tauri dev` by closing the application window or with Ctrl+C. Killing the Tauri CLI's node process leaves Vite (and the application) running, and the next start fails with "Found another Vite dev process for this project".
* `npm run stop-dev` stops a leftover Vite dev server of this project. It stops only the node processes running this project's `node_modules/vite/bin/vite.js`.
* The Visual Studio Code "Tauri Development Debug" launch configuration stops its background `ui:dev` Vite task when debugging ends, through the `postDebugTask` `ui:dev:stop`.

## Writing components
The React components in `src/` all follow one layout, so any file reads the same way: imports, then the props type (`ComponentNameProps`), then the component declared with `let ComponentName = (...) => ...`, then `ComponentName = styled(ComponentName)` with its styles, then the other types and helpers, and finally `export { ComponentName };`. A component that isn't styled is declared with `const`. Exports are named, never default, and neither exports nor imports are renamed with `as`. Every component takes a required `id` (from `CommonProps`) and puts it on its root element. [CLAUDE.md](CLAUDE.md#react-components) has the details.

## Debug instructions to RustRover or Visual Studio Code
* [Visual Studio Code](https://github.com/VPKSoftOrg/tauri_react_vite_ts_script_antd_i18next_tokio_styled_v2/wiki/Visual-Studio-Code:-Run-and-Debug)
* [RustRover](https://github.com/VPKSoftOrg/tauri_react_vite_ts_script_antd_i18next_tokio_styled_v2/wiki/RustRover:-Run-and-debug)

## Features
Support for extendable application preferences and a popup for the mentioned purpose:  
![image](https://github.com/VPKSoftOrg/tauri_react_vite_ts_script_antd_i18next_tokio_styled/assets/40712699/0dc7b4e9-401e-4ed5-ab8d-4ac21ec38e6a) ![image](https://github.com/VPKSoftOrg/tauri_react_vite_ts_script_antd_i18next_tokio_styled/assets/40712699/b13b78a1-970e-491e-ac61-b58881bf6d30)




Support for localization which is totally optional.

For backend localization see the [additional readme](./src/localization/rust_i18n_transform/README.md).

The window title bar is custom. E.g. it looks the same with different operation systems:
![image](https://github.com/user-attachments/assets/ccaaabb1-45f1-481c-9a85-386e3bf58b43)

Also with dark mode support:
![image](https://github.com/user-attachments/assets/eb5040c9-b7d4-42a3-ba34-78a15b737ffd)

The application running on mobile:

![image](https://github.com/user-attachments/assets/cde7b644-895c-44e0-9be3-fca852909ccf)
 ![image](https://github.com/user-attachments/assets/3062a9b4-15ec-4285-9bfb-3617abd96a24)
 

The drawer menu on mobile:

![image](https://github.com/user-attachments/assets/22e547a2-a65a-4ff0-a998-cb940990fa67)
 ![image](https://github.com/user-attachments/assets/875cd9fa-01ae-40ef-9152-e67fb93c4a95)






Customizable tool bar and menu with React(antd) components.
