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

import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import * as React from "react";
import { useTranslate } from "../localization/Localization";

/** A value indicating whether the application should update it self. `null` value indicates an unresolved status, `undefined` indicates an error status. */
type ShouldUpdate = boolean | null | undefined;

type UpdateManifest = {
    version: string;
    date: string | undefined;
    body: string | undefined;
};

/** The Tauri update manifest data. `null` value indicates an unresolved status, `undefined` indicates an error status. */
type Manifest = UpdateManifest | undefined | null;
/** Re-check the the application updates. */
type ReCheck = () => void;
/** Updates the app and relaunches the app afterwards. */
type UpdatePromise = () => Promise<void>;

/**
 * A result data for the {@link useTauriUpdater} hook.
 */
type TauriUpdaterResult = [
    shouldUpdate: ShouldUpdate,
    manifest: Manifest,
    reCheck: ReCheck,
    update: UpdatePromise,
    checkError: boolean,
    errorMessage: string,
];

/**
 * A custom hook for Tauri updater check. See: https://v2.tauri.app/plugin/updater/.
 * @param {boolean} passive A value indicating whether the hook should be in stale state. E.g. not do anything unless requested.
 * @returns {TauriUpdaterResult} With the status data and necessary callbacks.
 */
const useTauriUpdater = (passive: boolean, retryCount: number = 5): TauriUpdaterResult => {
    const [shouldUpdate, setShouldUpdate] = React.useState<boolean | null | undefined>(null);
    const [manifest, setManifest] = React.useState<UpdateManifest | undefined | null>(null);
    const [checkError, setCheckError] = React.useState(false);
    const [errorMessage, setErrorMessage] = React.useState("");

    // The pending update. Kept in a ref: it is a native resource handle, not render state.
    const pendingUpdate = React.useRef<Update | null>(null);

    const { translate } = useTranslate();

    const shouldRetry = React.useRef<boolean>(false);
    const retries = React.useRef(0);
    const checking = React.useRef(false);

    // Releases the native resource of the previously found update.
    const releasePendingUpdate = React.useCallback(() => {
        const previous = pendingUpdate.current;
        pendingUpdate.current = null;
        if (previous !== null) {
            void previous.close().catch(() => undefined);
        }
    }, []);

    // An internal call back to check for updates.
    const checkUpdateInternal = React.useCallback(() => {
        // Do not start overlapping checks.
        if (checking.current) {
            return;
        }
        checking.current = true;

        check()
            .then((updateResult: Update | null) => {
                releasePendingUpdate();
                const available = updateResult !== null && updateResult.available;
                pendingUpdate.current = available ? updateResult : null;
                if (updateResult !== null && !available) {
                    void updateResult.close().catch(() => undefined);
                }

                setShouldUpdate(available);
                setManifest(
                    available
                        ? {
                              version: updateResult.version,
                              date: updateResult.date,
                              body: updateResult.body,
                          }
                        : null
                );
                setCheckError(false);
                retries.current = 0;
                setErrorMessage("");
                shouldRetry.current = false;
            })
            .catch(error => {
                // eslint-disable-next-line unicorn/no-useless-undefined
                setShouldUpdate(undefined);
                // eslint-disable-next-line unicorn/no-useless-undefined
                setManifest(undefined);
                setCheckError(true);
                retries.current++;
                shouldRetry.current = retries.current < retryCount;
                setErrorMessage(
                    translate("updateCheckFailed", "Update check failed with message '{{error}}'.", {
                        error: String(error),
                    })
                );
            })
            .finally(() => {
                checking.current = false;
            });
    }, [releasePendingUpdate, retryCount, translate]);

    const checkUpdateExternal = React.useCallback(() => {
        retries.current = 0;
        shouldRetry.current = true;
        checkUpdateInternal();
    }, [checkUpdateInternal]);

    // Check for updates once when the hook becomes active.
    React.useEffect(() => {
        if (!passive) {
            retries.current = 0;
            shouldRetry.current = false;
            checkUpdateInternal();
        }
    }, [checkUpdateInternal, passive]);

    // Retry failed checks periodically while the hook is active.
    React.useEffect(() => {
        if (passive) {
            return;
        }

        const interval = setInterval(() => {
            if (shouldRetry.current && retries.current < retryCount) {
                checkUpdateInternal();
            }
        }, 5_000);

        return () => clearInterval(interval);
    }, [checkUpdateInternal, passive, retryCount]);

    // Release the native update resource on unmount.
    React.useEffect(() => releasePendingUpdate, [releasePendingUpdate]);

    const updateCallback = React.useCallback(async () => {
        const update = pendingUpdate.current;
        if (update === null) {
            throw new Error("No update is available to install.");
        }
        await update.downloadAndInstall();
        await relaunch();
    }, []);

    return [shouldUpdate, manifest, checkUpdateExternal, updateCallback, checkError, errorMessage];
};

export type { TauriUpdaterResult };
export { useTauriUpdater };
