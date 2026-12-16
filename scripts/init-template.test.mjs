// Tests for init-template.mjs: each test runs it on a temporary copy of the tracked files.
// Run with `npm run test-init-template`.

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

const root = path.join(import.meta.dirname, "..");
const trackedFiles = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
    cwd: root,
    encoding: "utf8",
})
    .split("\0")
    .filter(file => file !== "" && existsSync(path.join(root, file)));

const basic = {
    appName: "My New App",
    copyright: "Acme Oy",
    shortDescription: "An app for something",
    appUrl: "https://www.example.com",
    sourceUrl: "https://github.com/Acme/MyNewApp",
};
const pubkey = Buffer.from("untrusted comment: minisign public key: ABC\nRWQ=\n").toString("base64");

/** Copies the template to a temporary folder that is removed after the test. */
const copyTemplate = t => {
    const dir = mkdtempSync(path.join(tmpdir(), "init-template-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    for (const file of trackedFiles) {
        cpSync(path.join(root, file), path.join(dir, file));
    }
    return {
        dir,
        read: file => readFileSync(path.join(dir, file), "utf8"),
        json: file => JSON.parse(readFileSync(path.join(dir, file), "utf8")),
        exists: file => existsSync(path.join(dir, file)),
        // Started from another folder on purpose: the script must not depend on the current one.
        run: (options, ...flags) =>
            spawnSync(
                process.execPath,
                [
                    path.join(dir, "scripts/init-template.mjs"),
                    ...Object.entries(options).map(([name, value]) => `--${name}=${value}`),
                    ...flags,
                ],
                { cwd: tmpdir(), encoding: "utf8", input: "" }
            ),
    };
};

const snapshot = app => trackedFiles.map(file => (app.exists(file) ? app.read(file) : null));

test("fills in the values and the defaults", t => {
    const app = copyTemplate(t);
    const result = app.run(basic);
    assert.equal(result.status, 0, result.stderr);

    assert.equal(app.json("package.json").name, "my_new_app");
    assert.equal(app.json("package.json").version, "0.1.0");
    const conf = app.json("src-tauri/tauri.conf.json");
    assert.equal(conf.productName, "My New App");
    assert.equal(conf.app.windows[0].title, "My New App");
    assert.equal(conf.identifier, "com.example.mynewapp");
    assert.match(app.read("src-tauri/Cargo.toml"), /^authors = \["Acme Oy"\]$/m);
    assert.match(app.read("src/utilities/app/AppInfo.ts"), /"https:\/\/github.com\/Acme\/MyNewApp\/releases\/latest"/);
    assert.match(app.read("LICENSE"), /Petteri Kautonen\nCopyright \(c\) \d{4} Acme Oy\n/);
});

test("changes only the application's own version in the lock files", t => {
    const app = copyTemplate(t);
    const before = app.json("package-lock.json");
    assert.equal(app.run({ ...basic, initialVersion: "1.0.0" }).status, 0);
    const after = app.json("package-lock.json");
    for (const lock of [before, after]) {
        delete lock.name;
        delete lock.version;
        delete lock.packages[""];
    }
    assert.deepEqual(after, before);
    assert.match(app.read("Cargo.lock"), /\nname = "my_new_app"\nversion = "1\.0\.0"\n/);
});

test("leaves no template placeholders or files", t => {
    const app = copyTemplate(t);
    assert.equal(app.run(basic).status, 0);
    const leftover =
        /tauri_?template|#COPYRIGHT#|VPKSoft|YourAccount|YourProject|init-template|template-only|GreetingDemo|AGENTS\.md|\bgreet\b/i;
    const found = trackedFiles
        .filter(file => !/\.(png|ico|icns)$/.test(file) && app.exists(file))
        .filter(file => leftover.test(app.read(file)));
    assert.deepEqual(found, []);
    assert.ok(!app.exists("scripts/init-template.mjs"));
});

test("turns the updater off without a key, and on with one", t => {
    const off = copyTemplate(t);
    const offResult = off.run(basic);
    assert.match(offResult.stdout, /automatic updates are OFF/);
    const offConf = off.json("src-tauri/tauri.conf.json");
    assert.deepEqual([offConf.plugins.updater.pubkey, offConf.plugins.updater.endpoints], ["", []]);

    const on = copyTemplate(t);
    assert.equal(on.run({ ...basic, updaterPubkey: pubkey }).status, 0);
    const onConf = on.json("src-tauri/tauri.conf.json");
    assert.equal(onConf.plugins.updater.pubkey, pubkey);
    assert.deepEqual(onConf.plugins.updater.endpoints, [
        "https://github.com/Acme/MyNewApp/releases/latest/download/latest.json",
    ]);
    assert.equal(onConf.bundle.createUpdaterArtifacts, true);
});

test("keeps special characters as they are", t => {
    const app = copyTemplate(t);
    const result = app.run({
        ...basic,
        appName: "Ääkkönen & Co",
        copyright: `Acme "Best" $& O'y`,
        shortDescription: 'The "best" $1 app \\o/',
        manualDownloadUri: "https://dl.example.com/get",
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(app.json("package.json").name, "aakkonen_co");
    assert.ok(app.read("src-tauri/Cargo.toml").includes('description = "The \\"best\\" $1 app \\\\o/"'));
    assert.ok(app.read("src/utilities/app/AppInfo.ts").includes(`'Acme "Best" $& O\\'y'`));
    assert.ok(app.read("src/utilities/app/AppInfo.ts").includes('"https://dl.example.com/get"'));
    assert.ok(app.read("index.html").includes("<title>Ääkkönen &amp; Co</title>"));
});

test("rejects invalid values without changing anything", t => {
    const app = copyTemplate(t);
    const before = snapshot(app);
    const invalid = {
        initialVersion: "banana",
        appName: "3D Viewer",
        appUrl: "example.com",
        packageName: "serde",
        identifier: "MyNewApp",
        updaterPubkey: "abc",
        updaterEndpoint: "https://example.com/latest.json",
        copyright: "",
        unknownOption: "x",
    };
    for (const [name, value] of Object.entries(invalid)) {
        const result = app.run({ ...basic, [name]: value });
        assert.equal(result.status, 1, `${name}=${value} was accepted`);
        assert.match(result.stderr, /^Error: /, name);
    }
    assert.equal(app.run({ ...basic, appName: "日本" }).status, 1);
    assert.match(app.run({ appName: "x" }).stderr, /--copyright is required/);
    assert.deepEqual(snapshot(app), before);
    // A name that gives no usable package name works when the package name is given.
    assert.equal(app.run({ ...basic, appName: "日本", packageName: "nihon" }).status, 0);
});

test("a dry run changes nothing", t => {
    const app = copyTemplate(t);
    const before = snapshot(app);
    const result = app.run(basic, "--dry-run");
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /edit {3}package\.json/);
    assert.deepEqual(snapshot(app), before);
});

test("keeps the demo page when asked", t => {
    const app = copyTemplate(t);
    assert.equal(app.run(basic, "--keepDemo").status, 0);
    assert.ok(app.exists("src/components/app/GreetingDemo.tsx"));
    assert.match(app.read("src/App.tsx"), /<GreetingDemo id="greeting-demo" \/>/);
});
