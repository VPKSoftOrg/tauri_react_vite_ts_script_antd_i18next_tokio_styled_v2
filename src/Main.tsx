import * as React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles.css";
import { AntdThemeProvider } from "./context/AntdThemeContext";

createRoot(document.querySelector("#root") as HTMLElement).render(
    <React.StrictMode>
        <AntdThemeProvider>
            <App id="app" />
        </AntdThemeProvider>
    </React.StrictMode>
);
