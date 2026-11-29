/**
 * Stops Vite dev servers of this project that were left running.
 *
 * `npm run tauri dev` starts Vite through `beforeDevCommand` and stops it when the app window is
 * closed or the command is interrupted with Ctrl+C. Vite is left running when the Tauri CLI itself
 * is killed (e.g. by ending its node process or closing its terminal), and the VS Code
 * "Tauri Development Debug" launch keeps its `ui:dev` task running unless the task is stopped.
 * A leftover Vite makes the next start fail with "Found another Vite dev process for this project".
 *
 * Only node processes running this project's `node_modules/vite/bin/vite.js` are stopped.
 *
 * Usage:
 *   npm run stop-dev
 */
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const windows = process.platform === "win32";

/** Normalizes a path or command line for comparison: forward slashes, no doubled separators, lower case on Windows. */
const normalize = text => {
    const slashes = text.replaceAll("\\", "/").replaceAll(/\/{2,}/g, "/");
    return windows ? slashes.toLowerCase() : slashes;
};

/**
 * Lists the running processes with their command lines.
 * @returns {{ pid: number, commandLine: string }[]}
 */
const listProcesses = () => {
    if (windows) {
        const script =
            "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | " +
            "Select-Object ProcessId, CommandLine | ConvertTo-Json -Compress";
        const output = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], {
            encoding: "utf8",
        }).trim();
        if (output.length === 0) {
            return [];
        }
        const parsed = JSON.parse(output);
        return (Array.isArray(parsed) ? parsed : [parsed]).map(p => ({
            pid: p.ProcessId,
            commandLine: p.CommandLine ?? "",
        }));
    }
    return execFileSync("ps", ["-eo", "pid=,args="], { encoding: "utf8" })
        .split("\n")
        .map(line => /^\s*(\d+)\s+(.*)$/.exec(line))
        .filter(match => match !== null)
        .map(match => ({ pid: Number(match[1]), commandLine: match[2] }));
};

/**
 * Stops a process and, on Windows, the processes it started.
 * @param {number} pid The process id.
 */
const stopProcess = pid => {
    if (windows) {
        execFileSync("taskkill.exe", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
    } else {
        process.kill(pid, "SIGTERM");
    }
};

const viteScript = `${normalize(root)}/node_modules/vite/bin/vite.js`;

const leftovers = listProcesses().filter(p => {
    // The npm shim runs Vite as node_modules/.bin/../vite/bin/vite.js; resolve the "..".
    const commandLine = normalize(p.commandLine).replaceAll("/node_modules/.bin/../", "/node_modules/");
    return p.pid !== process.pid && commandLine.includes(viteScript);
});

if (leftovers.length === 0) {
    console.log("No Vite dev server of this project is running.");
} else {
    for (const { pid } of leftovers) {
        try {
            stopProcess(pid);
            console.log(`Stopped the Vite dev server (PID ${pid}).`);
        } catch (error) {
            console.error(`Failed to stop the Vite dev server (PID ${pid}): ${error.message}`);
            process.exitCode = 1;
        }
    }
}
