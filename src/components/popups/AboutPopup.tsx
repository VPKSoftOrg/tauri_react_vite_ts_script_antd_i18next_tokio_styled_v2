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

import { DownloadOutlined, ReloadOutlined } from "@ant-design/icons";
import { getName, getVersion } from "@tauri-apps/api/app";
import { open } from "@tauri-apps/plugin-shell";
import { Button, Modal, Progress, Spin, Tooltip } from "antd";
import classNames from "classnames";
import * as React from "react";
import { styled } from "styled-components";
import { useTauriUpdater } from "../../hooks/UseTauriUpdater";
import { useTranslate } from "../../localization/Localization";
import { appUrl, copyrightHolder, copyrightYear, manualDownloadUrl, sourceUrl } from "../../utilities/app/AppInfo";
import { GithubLogo, LogoImage } from "../../utilities/app/Images";
import { useNotify } from "../../utilities/app/Notify";
import type { CommonProps } from "../Types";

/**
 * The props for the {@link AboutPopup} component.
 */
type AboutPopupProps = {
    /** A value indicating whether this popup is visible. */
    visible: boolean;
    /** Occurs when the popup has been closed. */
    onClose: () => void;
    /** A  text color for highlighted text. */
    textColor: string;
} & CommonProps;

/**
 * A popup showing the application version, license and updates.
 * @param param0 The component props: {@link AboutPopupProps}.
 * @returns A component.
 */
let AboutPopup = ({ className, id, visible, onClose }: AboutPopupProps) => {
    const { translate } = useTranslate();
    const [contextHolder, notification] = useNotify();

    const [appVersion, setAppVersion] = React.useState("");
    const [appName, setAppName] = React.useState("");

    const [shouldUpdate, manifest, reCheck, download, install, progress, error, errorMessage] = useTauriUpdater(
        !visible
    );
    const busy = progress.phase !== "idle";

    // Get the application name and current version.
    React.useEffect(() => {
        const versionPromise = getVersion();
        const appNamePromise = getName();
        void Promise.all([versionPromise, appNamePromise]).then(([v, n]) => {
            setAppName(n);
            setAppVersion(v);
        });
    }, []);

    // Open the application web site when the corresponding component is clicked.
    const openAppUrl = React.useCallback(() => {
        void open(appUrl);
    }, []);

    // Open the source code repository when the corresponding component is clicked.
    const openGitHubUrl = React.useCallback(() => {
        void open(sourceUrl);
    }, []);

    // Open the manual download page.
    const manualDownloadClick = React.useCallback(() => {
        void open(manualDownloadUrl);
    }, []);

    // Report a failure instead of leaving the promise unhandled.
    const notifyUpdateError = React.useCallback(
        (updateError: unknown) => {
            notification("error", updateError instanceof Error ? updateError.message : String(updateError), 5);
        },
        [notification]
    );

    // Download the update; installing it is a separate step the user confirms.
    const downloadClick = React.useCallback(() => {
        void download().catch(notifyUpdateError);
    }, [download, notifyUpdateError]);

    // Install the downloaded update; the app closes and starts again with the new version.
    const installClick = React.useCallback(() => {
        void install().catch(notifyUpdateError);
    }, [install, notifyUpdateError]);

    const percent =
        progress.total !== undefined && progress.total > 0
            ? Math.min(100, Math.floor((progress.downloaded * 100) / progress.total))
            : undefined;

    React.useEffect(() => {
        if (error) {
            notification("error", errorMessage, 5);
        }
    }, [error, errorMessage, notification]);

    return (
        <Modal
            title={translate("about")}
            onOk={onClose}
            open={visible}
            width={700}
            footer={null}
            onCancel={onClose}
            centered
        >
            {contextHolder}
            <div
                id={id}
                className={classNames("AboutPopup", className)}
            >
                <div className="Popup-versionText">{`${appName}, ${translate("copyright")} © ${copyrightYear} ${copyrightHolder}, v.${appVersion}`}</div>
                <div className="Popup-licenseText">{translate("license")}</div>
                <div className="Popup-licenseContent">
                    {`MIT License

Copyright (c) ${copyrightYear} ${copyrightHolder}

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
SOFTWARE."
                `}
                </div>
                <div className="LogoImages">
                    <img
                        src={LogoImage}
                        className="LogoImage"
                        onClick={openAppUrl}
                    />

                    <img
                        src={GithubLogo}
                        className="LogoImage"
                        onClick={openGitHubUrl}
                    />
                </div>
                <div className="Popup-UpdateNotify">
                    {shouldUpdate ? (
                        <div className={classNames("Popup-UpdateNotify-text", "Popup-UpdateNotify-text-updates")}>
                            {translate("newVersionAvailable")}
                        </div>
                    ) : (
                        <div className="Popup-UpdateNotify-text">{translate("versionUpToDate")}</div>
                    )}

                    <div className="Popup-UpdateNotify-text">{`v.${manifest?.version ?? appVersion}`}</div>
                    <div>
                        <Tooltip title={translate("buttonRefresh")}>
                            <Button
                                className="Popup-UpdateNotify-button"
                                icon={<ReloadOutlined />}
                                onClick={reCheck}
                                disabled={busy}
                            ></Button>
                        </Tooltip>
                        <Button
                            className="Popup-UpdateNotify-button"
                            type={shouldUpdate ? "primary" : "default"}
                            icon={<DownloadOutlined />}
                            onClick={downloadClick}
                            loading={progress.phase === "downloading"}
                            disabled={!shouldUpdate || (busy && progress.phase !== "downloading")}
                        >
                            {translate("updateButton")}
                        </Button>
                        <Button
                            className="Popup-UpdateNotify-button"
                            onClick={manualDownloadClick}
                        >
                            {translate("manualDownload")}
                        </Button>
                    </div>
                </div>
                {progress.phase === "downloading" && (
                    <div className="Popup-UpdateProgress">
                        <div>
                            {translate("updateDownloading", undefined, {
                                downloaded:
                                    progress.total === undefined
                                        ? formatMegabytes(progress.downloaded)
                                        : `${formatMegabytes(progress.downloaded)} / ${formatMegabytes(progress.total)}`,
                            })}
                        </div>
                        <Progress
                            percent={percent ?? 0}
                            status="active"
                            showInfo={percent !== undefined}
                        />
                    </div>
                )}
                {progress.phase === "downloaded" && (
                    <div className="Popup-UpdateReady">
                        <div className="Popup-UpdateNotify-text">{translate("updateReadyToInstall")}</div>
                        <Button
                            type="primary"
                            onClick={installClick}
                        >
                            {translate("installAndRestart")}
                        </Button>
                    </div>
                )}
                {progress.phase === "installing" && (
                    <div className="Popup-UpdateReady">
                        <Spin size="small" />
                        <div className="Popup-UpdateNotify-text">{translate("updateInstalling")}</div>
                    </div>
                )}
                {error && <div className="VersionCheckError-text">{errorMessage}</div>}
                <div className="Popup-ButtonRow">
                    <Button onClick={onClose}>{translate("ok")}</Button>
                </div>
            </div>
        </Modal>
    );
};

AboutPopup = styled(AboutPopup)`
    display: flex;
    flex-direction: column;
    height: 100%;
    max-height: 500px;
    .Popup-versionText {
        font-weight: bolder;
        margin-bottom: 10px;
    }
    .Popup-licenseText {
        font-weight: bolder;
        margin-bottom: 10px;
    }
    .Popup-licenseContent {
        white-space: pre-wrap;
        overflow: auto;
        font-family: monospace;
    }
    .Popup-UpdateNotify {
        justify-content: space-between;
        display: flex;
        width: 100%;
        flex-direction: row;
        margin-top: 10px;
        margin-bottom: 10px;
    }
    .Popup-UpdateNotify-text {
        align-content: center;
        display: flex;
        flex-wrap: wrap;
        margin-right: 10px;
    }
    .VersionCheckError-text {
        align-content: center;
        display: flex;
        flex-wrap: wrap;
        margin-right: 10px;
        font-weight: bold;
        color: red;
    }
    .Popup-UpdateNotify-button {
        margin-right: 4px;
    }
    .Popup-UpdateProgress {
        margin-bottom: 10px;
    }
    .Popup-UpdateReady {
        display: flex;
        flex-direction: row;
        align-items: center;
        gap: 10px;
        justify-content: space-between;
        margin-bottom: 10px;
    }
    .Popup-UpdateNotify-text-updates {
        color: ${p => p.textColor};
    }
    .Popup-ButtonRow {
        display: flex;
        width: 100%;
        flex-direction: row;
        justify-content: flex-end;
    }
    .LogoImages {
        display: flex;
        flex-direction: row;
        height: 100px;
        justify-content: space-evenly;
    }
    .LogoImage {
        height: 90%;
        // margin-left: 25%;
        margin-top: 10px;
        cursor: pointer;
    }
`;

/** Formats a byte count as megabytes with one decimal. */
const formatMegabytes = (bytes: number) => `${(bytes / 1_048_576).toFixed(1)} MB`;

export { AboutPopup };
