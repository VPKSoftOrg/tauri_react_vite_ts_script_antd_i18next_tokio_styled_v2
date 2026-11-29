/*
MIT License

Copyright (c) 2024 Petteri Kautonen

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/

import { invoke } from "@tauri-apps/api/core";
import * as React from "react";
import type { Locales } from "../../localization/Localization";

/**
 * The software settings returned by the Tauri app.
 */
export type Settings = {
    /** The current application locale used by the i18next library. */
    locale: Locales;
    /** A value indicating whether the plugin-window-state should be used to remember the previous window state. */
    save_window_state: boolean;
    /** A value indicating whether to use dark mode with the application. */
    dark_mode: boolean;
    /** A value indicating whether a load error occurred. */
    error: boolean;
    /** An error message if one occurred. */
    error_message: string;
};

/**
 * The default settings. These match the `AppConfig::default` values of the Tauri backend.
 */
const defaultSettings: Settings = {
    locale: "en",
    save_window_state: false,
    dark_mode: false,
    error: false,
    error_message: "",
};

/**
 * Removes the settings cache older versions kept in the WebView's local storage.
 * The cache shadowed the settings file: it was read instead of the file whenever it existed,
 * and the development and release builds each had their own copy while sharing the file.
 */
const removeLegacySettingsCache = () => {
    try {
        globalThis.localStorage.removeItem("settings");
    } catch {
        // The local storage is not available; nothing to clean up.
    }
};

/**
 * Loads the application settings from the settings file.
 * @returns {Promise<Settings>} A promise to the application settings.
 */
const loadSettings = async () => {
    removeLegacySettingsCache();
    return (await invoke("load_settings")) as Settings;
};

/**
 * Saves the application settings into the settings file.
 * @param {Settings} settings The application settings to save into a file.
 * @returns {Promise<void>} A promise to save the application settings.
 * @throws {Error} If the backend reports that the settings could not be saved.
 */
const saveSettings = async (settings: Settings) => {
    const saved = (await invoke("save_settings", { config: settings })) as boolean;
    if (!saved) {
        throw new Error("Failed to save the settings file.");
    }
};

/**
 * Custom hook that retrieves and manages application settings.
 *
 * @param {function} onErrorCallback - Callback function to notify of any errors.
 * @param {function} onSettingsSavedCallback - Callback function to notify when the settings are saved.
 * @return {array} An array containing the current settings, a boolean indicating if the settings are loaded, a function to update the settings, and a function to reload the settings.
 */
const useSettings = (
    onSettingsSavedCallback?: (setting: Settings) => void,
    onErrorCallback?: (error: Error | string | unknown) => void
): [Settings | null, boolean, (settings: Settings) => Promise<void>, () => Promise<Settings | null>] => {
    const [currentSettings, setCurrentSettings] = React.useState<Settings | null>(null);

    const reloadSettings = React.useCallback(async (): Promise<Settings | null> => {
        try {
            const settings = await loadSettings();
            if (settings.error) {
                // Report the error, but keep the application usable with the default
                // values the backend returns along with the error.
                onErrorCallback?.(new Error(settings.error_message));
                const fallback: Settings = { ...settings, error: false, error_message: "" };
                setCurrentSettings(fallback);
                return fallback;
            }
            setCurrentSettings(settings);
            return settings;
        } catch (error) {
            // The backend call failed; fall back to the defaults so the application stays usable.
            onErrorCallback?.(error);
            setCurrentSettings(defaultSettings);
            return defaultSettings;
        }
    }, [onErrorCallback]);

    const settingsLoaded = React.useMemo(() => {
        return currentSettings !== null;
    }, [currentSettings]);

    const updateSettings = React.useCallback(
        async (settings: Settings) => {
            try {
                await saveSettings(settings);
                setCurrentSettings(settings);
                onSettingsSavedCallback?.(settings);
            } catch (error) {
                onErrorCallback?.(error);
            }
        },
        [onErrorCallback, onSettingsSavedCallback]
    );

    React.useEffect(() => {
        void reloadSettings();
    }, [reloadSettings]);

    return [currentSettings, settingsLoaded, updateSettings, reloadSettings];
};

export { useSettings };
