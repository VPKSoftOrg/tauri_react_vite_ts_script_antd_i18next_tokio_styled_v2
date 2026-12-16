// Turns a fresh copy of this template into an application: fills in the names, version, URLs and
// updater settings, and removes the parts that only concern the template itself.
//
// Run `npm run init-template` to be asked for the values, or `npm run init-template -- --help`.
//
// Every change is computed in memory first, so invalid input or an unexpected file leaves the
// project untouched. Only built-in Node modules are used, so `npm install` isn't needed first.

import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";

const TEMPLATE_PACKAGE = "tauri_template";
const TEMPLATE_TITLE = "TauriTemplate";
const root = path.join(import.meta.dirname, "..");

const HELP = `Turns this template into your application.

Usage: npm run init-template -- [options]

Missing values are asked for when run in a terminal.

Required:
  --appName <name>             The display name, e.g. "My New App"
  --copyright <holder>         Your name or your company's name
  --shortDescription <text>    A one-line description
  --appUrl <url>               The web site of the application
  --sourceUrl <url>            The source code repository

Optional:
  --initialVersion <x.y.z>     Default: 0.1.0
  --manualDownloadUri <url>    Default: <sourceUrl>/releases/latest
  --packageName <name>         The npm, crate and executable name. Default: from the name, e.g. my_new_app
  --identifier <id>            The unique reverse-domain identifier, e.g. com.company.mynewapp.
                               Default: from appUrl. Don't change it after the first release: the
                               settings folder depends on it.
  --updaterPubkey <key>        The public key printed by "npm run tauri signer generate".
                               Automatic updates stay off without it.
  --updaterEndpoint <url>      Default: <sourceUrl>/releases/latest/download/latest.json
  --keepDemo                   Keep the demo page and its "greet" command
  --dry-run                    Show what would change without changing anything
  --help                       Show this help
`;

/** An error to show to the user without a stack trace. */
class InputError extends Error {}

const fail = message => {
    throw new InputError(message);
};

// ---------------------------------------------------------------------------------------------
// Default values
// ---------------------------------------------------------------------------------------------

/** "My NewApp 2" -> "my_new_app_2"; empty if the name has no Latin letters or digits. */
const toPackageName = appName =>
    (
        appName
            .normalize("NFKD")
            .replaceAll(/\p{M}/gu, "")
            .match(/[A-Z]?[a-z]+|[0-9]+|[A-Z]+(?![a-z])/g) ?? []
    )
        .join("_")
        .toLowerCase();

/** "https://www.company.com" + "my_app" -> "com.company.myapp". Includes the owner on GitHub and the like. */
const toIdentifier = (appUrl, packageName) => {
    const url = new URL(appUrl);
    const parts = url.hostname
        .replace(/^www\./, "")
        .split(".")
        .reverse();
    const owner = url.pathname.split("/")[1];
    if (["github.com", "gitlab.com", "bitbucket.org", "codeberg.org"].includes(url.hostname) && owner) {
        parts.push(owner.toLowerCase());
    }
    return [...parts, packageName.replaceAll("_", "")].join(".");
};

const underSource = (sourceUrl, suffix) => `${sourceUrl.replace(/\/+$/, "").replace(/\.git$/, "")}/${suffix}`;

// ---------------------------------------------------------------------------------------------
// Validation. Each function returns an error message or undefined.
// ---------------------------------------------------------------------------------------------

const checkText = value => (/\p{Cc}/u.test(value) ? "must be a single line without control characters" : undefined);

const checkAppName = value =>
    checkText(value) ??
    (/[<>:"/\\|?*]/.test(value) || value.endsWith(".")
        ? 'is used as a file name, so it can\'t contain < > : " / \\ | ? * or end with a dot'
        : undefined);

const checkVersion = value =>
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*)?$/.test(value)
        ? undefined
        : "must be a version like 0.1.0";

const checkUrl = value => {
    const url = URL.canParse(value) ? new URL(value) : undefined;
    return (url?.protocol === "https:" || url?.protocol === "http:") && !/\s/.test(value)
        ? undefined
        : "must be a full http(s) address, e.g. https://www.example.com";
};

const checkEndpoint = value =>
    checkUrl(value) ?? (value.startsWith("https://") ? undefined : "must use https; the updater rejects http");

const RESERVED_NAMES = new Set(
    (
        "abstract as async await become box break const continue crate do dyn else enum extern false final fn for " +
        "gen if impl in let loop macro match mod move mut override priv pub ref return self static struct super " +
        "trait true try type typeof unsafe unsized use virtual where while yield " +
        "alloc build con aux core deps examples incremental nul prn proc_macro std test node_modules " +
        `tauri_app_lib ${TEMPLATE_PACKAGE}`
    ).split(" ")
);

const checkPackageName = value => {
    if (!/^[a-z][a-z0-9_]{0,63}$/.test(value)) {
        return "must start with a letter a-z and contain only a-z, 0-9 and _";
    }
    if (RESERVED_NAMES.has(value) || read("Cargo.lock").includes(`\nname = "${value}"\n`)) {
        return "is reserved or the name of a library this project uses";
    }
    return undefined;
};

const checkIdentifier = value => {
    const parts = value.split(".");
    if (parts.length < 2 || !parts.every(part => /^[A-Za-z][A-Za-z0-9-]*$/.test(part))) {
        return "must look like com.company.myapp: parts separated by dots, each starting with a letter";
    }
    return parts.at(-1).toLowerCase() === "app" ? 'can\'t end with ".app", which macOS uses for applications' : undefined;
};

const checkPubkey = value => {
    if (!Buffer.from(value, "base64").toString("utf8").startsWith("untrusted comment: minisign public key")) {
        return 'must be the public key printed by "npm run tauri signer generate"';
    }
    return value === JSON.parse(read("src-tauri/tauri.conf.json")).plugins.updater.pubkey
        ? "is the key of the template; create your own"
        : undefined;
};

/**
 * The values to collect, in the order they are asked. `fallback` gets the values collected so far.
 * Optional values may be left empty.
 */
const VALUES = [
    { name: "appName", question: "Application name", check: checkAppName },
    { name: "copyright", question: "Copyright holder (you or your company)", check: checkText },
    { name: "shortDescription", question: "One-line description", check: checkText },
    { name: "initialVersion", question: "Version", check: checkVersion, fallback: () => "0.1.0" },
    { name: "appUrl", question: "Web site of the application", check: checkUrl },
    { name: "sourceUrl", question: "Source code repository URL", check: checkUrl },
    {
        name: "manualDownloadUri",
        question: "Manual download page",
        check: checkUrl,
        fallback: v => underSource(v.sourceUrl, "releases/latest"),
    },
    {
        name: "packageName",
        question: "Package and executable name",
        check: checkPackageName,
        fallback: v => toPackageName(v.appName),
    },
    {
        name: "identifier",
        question: "Application identifier (can't be changed after the first release)",
        check: checkIdentifier,
        fallback: v => toIdentifier(v.appUrl, v.packageName),
    },
    {
        name: "updaterPubkey",
        question: "Updater public key (empty = automatic updates off)",
        check: checkPubkey,
        optional: true,
    },
    {
        name: "updaterEndpoint",
        question: "Updater endpoint",
        check: checkEndpoint,
        skip: v => v.updaterPubkey === "",
        fallback: v => underSource(v.sourceUrl, "releases/latest/download/latest.json"),
    },
];

/** Collects the values from the command line and, in a terminal, by asking for the missing ones. */
const collectValues = async given => {
    const prompt = process.stdin.isTTY
        ? createInterface({ input: process.stdin, output: process.stdout })
        : undefined;
    // Without this, Ctrl+C or Ctrl+D would leave the question pending and Node would exit with a warning.
    prompt?.on("close", () => {
        if (!finished) {
            console.error("\nCancelled; nothing was changed.");
            process.exit(1);
        }
    });
    let finished = false;

    const values = {};
    const errors = [];
    for (const { name, question, check, fallback, optional, skip } of VALUES) {
        if (skip?.(values)) {
            if (given[name] !== undefined) {
                errors.push(`--${name} needs --updaterPubkey.`);
            }
            values[name] = "";
            continue;
        }

        let value = given[name]?.trim();
        // A default can depend on an earlier value that is missing or invalid; that one is reported instead.
        const suggested = value === undefined && errors.length === 0 ? (fallback?.(values) ?? "") : "";
        const problemOf = v => (v === "" ? (optional ? undefined : "is required") : check(v));

        if (value === undefined && prompt) {
            const usable = suggested !== "" && problemOf(suggested) === undefined;
            for (;;) {
                const answer = (await prompt.question(`${question}${usable ? ` [${suggested}]` : ""}: `)).trim();
                value = answer === "" && usable ? suggested : answer;
                const problem = problemOf(value);
                if (problem === undefined) {
                    break;
                }
                console.log(`  The value ${problem}.`);
            }
        } else {
            if (value === undefined && fallback && errors.length > 0) {
                continue;
            }
            const isDefault = value === undefined;
            value ??= suggested;
            const problem = problemOf(value);
            if (problem !== undefined) {
                const shown = value === "" ? "" : ` (${isDefault ? "default " : ""}"${value}")`;
                errors.push(`--${name}${shown} ${problem}.`);
            }
        }
        values[name] = value;
    }
    finished = true;
    prompt?.close();

    if (errors.length > 0) {
        fail(`${errors.join("\n")}\n\nRun "npm run init-template -- --help" for the options.`);
    }
    return values;
};

// ---------------------------------------------------------------------------------------------
// Changes. Files are edited in `edited` and written only after everything has succeeded.
// ---------------------------------------------------------------------------------------------

/** New file contents by path; `null` removes the file. */
const edited = new Map();

const read = file => edited.get(file) ?? readFileSync(path.join(root, file), "utf8").replaceAll("\r\n", "\n");

/** Replaces `search`, which must occur exactly `count` times. The replacement is always literal. */
const replace = (file, search, replacement, count = 1) => {
    const parts = read(file).split(search);
    if (parts.length !== count + 1) {
        fail(`Expected ${count} × ${JSON.stringify(search)} in ${file}, found ${parts.length - 1}.`);
    }
    edited.set(file, parts.join(replacement));
};

const remove = file => {
    if (!existsSync(path.join(root, file))) {
        fail(`${file} was not found.`);
    }
    edited.set(file, null);
};

const editJson = (file, indent, change) => {
    const json = JSON.parse(read(file));
    change(json);
    edited.set(file, `${JSON.stringify(json, null, indent)}\n`);
};

/** Replaces the values of existing keys in the [package] section of Cargo.toml. */
const editCargoPackage = (file, entries) => {
    const text = read(file);
    const end = text.indexOf("\n[", 1);
    let section = text.slice(0, end);
    for (const [key, value] of Object.entries(entries)) {
        const line = new RegExp(`^${key} = .*$`, "m");
        if (!section.startsWith("[package]") || !line.test(section)) {
            fail(`"${key}" was not found in the [package] section of ${file}.`);
        }
        // JSON strings and arrays of strings are valid TOML.
        section = section.replace(line, () => `${key} = ${JSON.stringify(value)}`);
    }
    edited.set(file, section + text.slice(end));
};

/** Renames the application's entry in Cargo.lock and moves it to its alphabetical place, as Cargo expects. */
const editCargoLock = (file, packageName, version) => {
    const separator = "\n[[package]]\n";
    const [header, ...packages] = `${read(file).trimEnd()}\n`.split(separator);
    const nameOf = entry => /^name = "(.*)"$/m.exec(entry)?.[1] ?? "";
    const index = packages.findIndex(entry => nameOf(entry) === TEMPLATE_PACKAGE);
    if (index < 0) {
        fail(`The package ${TEMPLATE_PACKAGE} was not found in ${file}.`);
    }
    const [own] = packages.splice(index, 1);
    const renamed = own
        .replace(/^name = .*$/m, () => `name = "${packageName}"`)
        .replace(/^version = .*$/m, () => `version = "${version}"`);
    const next = packages.findIndex(entry => nameOf(entry) > packageName);
    packages.splice(next < 0 ? packages.length : next, 0, renamed);
    edited.set(file, [header, ...packages].join(separator));
};

/** A TypeScript string literal with the quotes Biome prefers. */
const tsString = value => {
    const escaped = value.replaceAll("\\", "\\\\");
    const doubles = value.split('"').length;
    const singles = value.split("'").length;
    return doubles > singles ? `'${escaped.replaceAll("'", "\\'")}'` : `"${escaped.replaceAll('"', '\\"')}"`;
};

const appInfo = entries =>
    `// The application details shown in the user interface.\n\n${entries
        .map(([name, comment, value]) => {
            const line = `export const ${name} = ${tsString(value)};`;
            const wrapped = [...line].length > 120 ? line.replace(" = ", " =\n    ") : line;
            return `/** ${comment} */\n${wrapped}\n`;
        })
        .join("")}`;

const escapeHtml = value => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const readme = v => `# ${v.appName}

${v.shortDescription}

## Development

- \`npm install\` installs the dependencies.
- \`npm run tauri dev\` runs the application. Stop it by closing the window or with Ctrl+C.
- \`npm run stop-dev\` stops a Vite dev server left running.
- \`npm run lint\` checks the code; \`npm run lint-fix\` fixes what it can.
- \`npm run test-release\` makes a release build without installers.
- \`npm run release\` makes a release build with installers.${
    v.updaterPubkey === ""
        ? ""
        : " It signs the update, so `TAURI_SIGNING_PRIVATE_KEY`\n  (and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`) must be set."
}
`;

const applyChanges = (v, keepDemo) => {
    const year = String(new Date().getFullYear());

    editJson("package.json", 4, json => {
        json.name = v.packageName;
        json.version = v.initialVersion;
        delete json.scripts["init-template"];
        delete json.scripts["test-init-template"];
    });
    editJson("package-lock.json", 4, json => {
        for (const entry of [json, json.packages[""]]) {
            entry.name = v.packageName;
            entry.version = v.initialVersion;
        }
    });

    editCargoPackage("src-tauri/Cargo.toml", {
        name: v.packageName,
        version: v.initialVersion,
        description: v.shortDescription,
        authors: [v.copyright],
    });
    editCargoLock("Cargo.lock", v.packageName, v.initialVersion);
    editCargoLock("src-tauri/Cargo.lock", v.packageName, v.initialVersion);

    editJson("src-tauri/tauri.conf.json", 2, json => {
        json.productName = v.appName;
        json.version = v.initialVersion;
        json.identifier = v.identifier;
        json.app.windows[0].title = v.appName;
        // The template's key must never stay: the application would trust updates signed by someone else.
        json.plugins.updater.pubkey = v.updaterPubkey;
        json.plugins.updater.endpoints = v.updaterPubkey === "" ? [] : [v.updaterEndpoint];
        if (v.updaterPubkey !== "") {
            json.bundle.createUpdaterArtifacts = true;
        }
    });

    edited.set(
        "src/utilities/app/AppInfo.ts",
        appInfo([
            ["appTitle", "The application name shown on the window title bar.", v.appName],
            ["copyrightHolder", "The copyright holder shown in the about dialog.", v.copyright],
            ["copyrightYear", "The copyright year shown in the about dialog.", year],
            ["appUrl", "The web site of the application.", v.appUrl],
            ["sourceUrl", "The source code repository of the application.", v.sourceUrl],
            ["manualDownloadUrl", "The page where the application can be downloaded manually.", v.manualDownloadUri],
        ])
    );

    replace("index.html", `<title>${TEMPLATE_TITLE}</title>`, `<title>${escapeHtml(v.appName)}</title>`);
    // The holder goes into a snippet inside a JSON string, where $ } and \ are special.
    const snippetHolder = JSON.stringify(v.copyright.replaceAll(/[\\$}]/g, match => `\\${match}`)).slice(1, -1);
    replace(".vscode/tauri.code-snippets", "#COPYRIGHT#", snippetHolder);

    // The MIT license requires keeping the template's copyright notice, so add a line after it.
    const templateNotice = /^Copyright \(c\) .*$/m.exec(read("LICENSE"))?.[0] ?? fail("LICENSE has no copyright line.");
    replace("LICENSE", templateNotice, `${templateNotice}\nCopyright (c) ${year} ${v.copyright}`);

    edited.set("README.md", readme(v));

    // The agent instructions: drop what is about the template and its GitHub repository.
    const claude = read("CLAUDE.md").replaceAll(
        /<!-- template-only:start -->\n[\s\S]*?<!-- template-only:end -->\n/g,
        ""
    );
    edited.set("CLAUDE.md", claude.replaceAll(TEMPLATE_PACKAGE, v.packageName));
    replace("CLAUDE.md", "A GitHub template for Tauri v2 apps (desktop and mobile):", "A Tauri v2 app (desktop and mobile):");
    remove("AGENTS.md");

    if (!keepDemo) {
        replace("src/App.tsx", 'import { GreetingDemo } from "./components/app/GreetingDemo";\n', "");
        replace("src/App.tsx", '<GreetingDemo id="greeting-demo" />', "<h1>{appTitle}</h1>");
        replace("index.html", '    <link rel="icon" type="image/svg+xml" href="/vite.svg" />\n', "");
        const lib = read("src-tauri/src/lib.rs");
        const command = /\/\/ Learn more about Tauri commands[^\n]*\n#\[tauri::command\]\nfn greet\([\s\S]*?\n\}\n\n/;
        edited.set("src-tauri/src/lib.rs", command.test(lib) ? lib.replace(command, "") : fail("greet was not found in lib.rs."));
        replace("src-tauri/src/lib.rs", "                greet,\n", "", 2);
        remove("src/components/app/GreetingDemo.tsx");
        remove("src/assets/react.svg");
        remove("public/vite.svg");
        remove("public/tauri.svg");
    }

    remove(".github/workflows/template-init-test.yml");
    remove("scripts/init-template.test.mjs");
    remove("scripts/init-template.mjs");
};

const nextSteps = v => `
Next steps:
  1. Review the changes with "git diff", run "npm install" and start the app with "npm run tauri dev".
  2. Replace the icons: "npm run tauri icon path/to/icon.png" for the app and installers, and the
     images in src/img for the title bar and the about dialog.
  3. Check LICENSE and the license text in AboutPopup.tsx if you don't use the MIT license.
  4. For the release workflow, create a "Release" environment in the GitHub repository${
      v.updaterPubkey === ""
          ? "."
          : ` with the
     secrets TAURI_SIGNING_PRIVATE_KEY and TAURI_SIGNING_PRIVATE_KEY_PASSWORD. "npm run release"
     needs them as environment variables too.`
  }
${
    v.updaterPubkey === ""
        ? `
WARNING: automatic updates are OFF, and the about dialog reports a failed update check. To turn them on:
  - Create a key with "npm run tauri signer generate -- -w <file outside the project>".
  - In src-tauri/tauri.conf.json, set plugins.updater.pubkey to the public key, plugins.updater.endpoints
    to the address of your latest.json, and bundle.createUpdaterArtifacts to true.
`
        : ""
}`;

const OPTIONS = {
    ...Object.fromEntries(VALUES.map(({ name }) => [name, { type: "string" }])),
    keepDemo: { type: "boolean", default: false },
    "dry-run": { type: "boolean", default: false },
    help: { type: "boolean", default: false },
};

const main = async () => {
    let options;
    try {
        options = parseArgs({ options: OPTIONS }).values;
    } catch (error) {
        fail(`${error.message}\n\nRun "npm run init-template -- --help" for the options.`);
    }
    if (options.help) {
        console.log(HELP);
        return;
    }
    if (JSON.parse(read("package.json")).name !== TEMPLATE_PACKAGE) {
        fail("This project has already been initialized.");
    }

    const values = await collectValues(options);
    applyChanges(values, options.keepDemo);

    console.log(`\n${options["dry-run"] ? "Dry run, nothing is changed. The values:" : "The values:"}`);
    for (const { name } of VALUES) {
        console.log(`  ${name.padEnd(18)} ${values[name] || "-"}`);
    }
    console.log(`\n${options["dry-run"] ? "Would change:" : "Changed:"}`);
    for (const [file, content] of edited) {
        if (!options["dry-run"]) {
            if (content === null) {
                rmSync(path.join(root, file));
            } else {
                writeFileSync(path.join(root, file), content);
            }
        }
        console.log(`  ${content === null ? "remove" : "edit  "} ${file}`);
    }
    console.log(nextSteps(values));
};

try {
    await main();
} catch (error) {
    console.error(error instanceof InputError ? `Error: ${error.message}` : error);
    process.exitCode = 1;
}
