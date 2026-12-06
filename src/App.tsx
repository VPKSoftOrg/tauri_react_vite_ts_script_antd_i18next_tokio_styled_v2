import { invoke } from "@tauri-apps/api/core";
import { type } from "@tauri-apps/plugin-os";
import { exit } from "@tauri-apps/plugin-process";
import { Button, Drawer, Form, Input } from "antd";
import classNames from "classnames";
import * as React from "react";
import { useState } from "react";
import { styled } from "styled-components";
import reactLogo from "./assets/react.svg";
import "./App.css";
import { StyledTitle } from "./components/app/WindowTitle";
import { AboutPopup } from "./components/popups/AboutPopup";
import { PreferencesPopup } from "./components/popups/PreferencesPopup";
import type { CommonProps } from "./components/Types";
import { useAntdTheme, useAntdToken } from "./context/AntdThemeContext";
import { useWindowStateSaver } from "./hooks/UseWindowStateListener";
import { useTranslate } from "./localization/Localization";
import { AppMenu } from "./menu/AppMenu";
import { AppMenuToolbar } from "./menu/AppMenuToolbar";
import { appMenuItems, type MenuKeys } from "./menu/MenuItems";
import { useNotify } from "./utilities/app/Notify";
import { useSettings } from "./utilities/app/Settings";

type AppProps = CommonProps;
const osType = type();
const mobile = osType === "ios" || osType === "android";

/**
 * Renders the main application component.
 *
 * @return {JSX.Element} The rendered application component.
 */
const App = ({ className }: AppProps) => {
    const [greetMsg, setGreetMsg] = useState("");
    const [name, setName] = useState("");
    const [aboutPopupVisible, setAboutPopupVisible] = React.useState(false);
    const [preferencesVisible, setPreferencesVisible] = React.useState(false);
    const [notificationContext, notification] = useNotify();

    // Report settings load/save failures to the user.
    const onSettingsError = React.useCallback(
        (error: Error | string | unknown) => {
            notification("error", error instanceof Error ? error : String(error), 10);
        },
        [notification]
    );

    const [settings, settingsLoaded, updateSettings, reloadSettings] = useSettings(undefined, onSettingsError);
    const [drawerVisible, setDrawerVisible] = React.useState(false);
    const { token } = useAntdToken();
    const { setStateSaverEnabled, restoreState, saveWindowState } = useWindowStateSaver(10_000);
    const { setTheme, updateBackround } = useAntdTheme();
    const [previewDarkMode, setPreviewDarkMode] = React.useState<boolean | null>(null);

    const windowStateRestored = React.useRef(false);

    React.useEffect(() => {
        if (settingsLoaded && settings !== null) {
            setStateSaverEnabled(settings.save_window_state);
            // Restore the saved window state only once on startup and only if the user wants it.
            // Restoring again on every settings change would make the window jump.
            if (!windowStateRestored.current) {
                windowStateRestored.current = true;
                if (settings.save_window_state) {
                    restoreState();
                }
            }
        }
    }, [restoreState, settingsLoaded, settings, setStateSaverEnabled]);

    const { translate, setLocale } = useTranslate();

    React.useEffect(() => {
        if (settings && setTheme) {
            void setLocale(settings.locale);
            setTheme(settings.dark_mode ? "dark" : "light");
        }
    }, [setLocale, setTheme, settings]);

    const greet = React.useCallback(async () => {
        // Learn more about Tauri commands at https://tauri.app/v1/guides/features/command
        if (name.trim().length > 0) {
            setGreetMsg(await invoke("greet", { name }));
        }
    }, [name]);

    React.useEffect(() => {
        void greet();
    }, [greet]);

    // The title bar closes the window with destroy(), which skips the close-requested event the window-state
    // plugin uses to record the final state (e.g. maximized), and on exit the destroyed window is gone. Save it first.
    const onClose = React.useCallback(async () => {
        await saveWindowState();
        return false;
    }, [saveWindowState]);

    const aboutPopupClose = React.useCallback(() => {
        setAboutPopupVisible(false);
    }, []);

    const onFinish = React.useCallback(async (e: { greetName: string }) => {
        setName(e.greetName);
    }, []);

    const menuItems = React.useMemo(() => {
        return appMenuItems(translate);
    }, [translate]);

    const onMenuItemClick = React.useCallback((key: unknown) => {
        const keyValue = key as MenuKeys;
        switch (keyValue) {
            case "exitMenu": {
                void exit(0);
                break;
            }
            case "aboutMenu": {
                setAboutPopupVisible(true);
                break;
            }
            case "preferencesMenu": {
                setPreferencesVisible(true);
                break;
            }
            case "menuDrawer": {
                setDrawerVisible(f => !f);
                break;
            }
            default: {
                break;
            }
        }
    }, []);

    const onPreferencesClose = React.useCallback(() => {
        setPreferencesVisible(false);
        void reloadSettings().then(reloaded => {
            setPreviewDarkMode(null);
            // Use the reloaded settings; the `settings` captured by this callback may be stale.
            if (reloaded !== null) {
                setTheme?.(reloaded.dark_mode ? "dark" : "light");
            }
        });
    }, [reloadSettings, setTheme]);

    // This effect occurs when the theme token has been changed and updates the
    // root and body element colors to match to the new theme.
    React.useEffect(() => {
        updateBackround?.(token);
    }, [token, updateBackround]);

    const toggleDarkMode = React.useCallback(
        (antdTheme: "light" | "dark") => {
            setTheme?.(antdTheme);
            setPreviewDarkMode(antdTheme === "dark");
        },
        [setTheme]
    );

    // Close the drawer when the user clicks outside of it
    const onCloseDrawer = React.useCallback(() => {
        setDrawerVisible(false);
    }, []);

    if (!settingsLoaded || settings === null) {
        return (
            <>
                {notificationContext}
                <div>Loading...</div>
            </>
        );
    }

    return (
        <>
            {notificationContext}
            {!mobile && (
                <StyledTitle //
                    title="TauriTemplate"
                    onClose={onClose}
                    darkMode={previewDarkMode ?? settings.dark_mode ?? false}
                    maximizeTitle={translate("maximize")}
                    minimizeTitle={translate("minimize")}
                    closeTitle={translate("close")}
                />
            )}
            <AppMenuToolbar //
                mobile={mobile}
                menuItems={menuItems}
                onItemClick={onMenuItemClick}
                darkMode={previewDarkMode ?? settings.dark_mode ?? false}
            />
            <div //
                className={classNames(App.name, className)}
            >
                <h1>Welcome to Tauri!</h1>

                <div className="row">
                    <a href="https://vitejs.dev" target="_blank" rel="noreferrer">
                        <img src="/vite.svg" className="logo vite" alt="Vite logo" />
                    </a>
                    <a href="https://tauri.app" target="_blank" rel="noreferrer">
                        <img src="/tauri.svg" className="logo tauri" alt="Tauri logo" />
                    </a>
                    <a href="https://reactjs.org" target="_blank" rel="noreferrer">
                        <img src={reactLogo} className="logo react" alt="React logo" />
                    </a>
                </div>

                <div className="row">
                    <p>Click on the Tauri, Vite, and React logos to learn more.</p>
                </div>

                <Form className="row" onFinish={onFinish}>
                    <Form.Item
                        name="greetName"
                        rules={[
                            {
                                required: true,
                                message: translate("enterNameHolder"),
                            },
                        ]}
                    >
                        <Input id="greet-input" />
                    </Form.Item>
                    <Form.Item
                        wrapperCol={{
                            offset: 8,
                            span: 16,
                        }}
                    >
                        <Button type="primary" htmlType="submit">
                            Submit
                        </Button>
                    </Form.Item>
                </Form>

                <div className="row">
                    <p>{greetMsg}</p>
                </div>
            </div>
            <AboutPopup //
                visible={aboutPopupVisible}
                onClose={aboutPopupClose}
                textColor="white"
            />
            {updateSettings && (
                <PreferencesPopup //
                    visible={preferencesVisible}
                    onClose={onPreferencesClose}
                    updateSettings={updateSettings}
                    settings={settings}
                    translate={translate}
                    toggleDarkMode={toggleDarkMode}
                />
            )}
            <Drawer //
                onClose={onCloseDrawer}
                open={drawerVisible}
                size="70%"
                closable={false}
            >
                <AppMenu //
                    className="AppMenu"
                    mode="inline"
                    items={menuItems}
                    onItemClick={onMenuItemClick}
                    darkMode={true}
                />
            </Drawer>
        </>
    );
};

const SyledApp = styled(App)`
    height: 100%;
    width: 100%;
    display: contents;
    .AppMenu {
        overflow: hidden;
    }
`;

export { SyledApp as App };
