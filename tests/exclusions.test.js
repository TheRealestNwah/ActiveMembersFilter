const test = require("node:test");
const assert = require("node:assert/strict");

const ActiveMembersFilter = require("../ActiveMembersFilter.plugin.js");

const loadWith = (saved) => {
    global.window = { BdApi: { Data: { load: () => saved } } };
    const plugin = new ActiveMembersFilter();
    plugin.loadSettings();
    return plugin;
};

test("safe browser and utility defaults are excluded", () => {
    const plugin = new ActiveMembersFilter();
    assert.equal(plugin.isHiddenKnownApp({ type: 0, name: "Firefox" }), true);
    assert.equal(plugin.isHiddenKnownApp({ type: 0, name: "Borderless Gaming" }), true);
    assert.equal(plugin.isHiddenKnownApp({ type: 0, name: "Everything" }), false);
});

test("selection and custom exclusions use case-insensitive exact names", () => {
    const plugin = new ActiveMembersFilter();
    plugin.settings.excludedApps = ["Firefox"];
    plugin.settings.customExcludedApps = ["My Background App"];

    assert.equal(plugin.isHiddenKnownApp({ type: 0, name: "firefox" }), true);
    assert.equal(plugin.isHiddenKnownApp({ type: 0, name: "MY BACKGROUND APP" }), true);
    assert.equal(plugin.isHiddenKnownApp({ type: 0, name: "Firefox Nightly" }), false);
    assert.equal(plugin.isHiddenKnownApp({ type: 1, name: "Firefox" }), false);
});

test("version 1.3 category choices migrate to individual selections", () => {
    const plugin = loadWith({ hideKnownBrowsers: false, hideKnownUtilityApps: true });

    assert.equal(plugin.isHiddenKnownApp({ type: 0, name: "Chrome" }), false);
    assert.equal(plugin.isHiddenKnownApp({ type: 0, name: "Wallpaper Engine" }), true);
    assert.equal("hideKnownBrowsers" in plugin.settings, false);
    assert.equal("hideKnownUtilityApps" in plugin.settings, false);
});

test("version 1.2 combined choice migrates without enabling exclusions", () => {
    const plugin = loadWith({ hideKnownApps: false });

    assert.deepEqual(plugin.settings.excludedApps, []);
    assert.equal(plugin.isHiddenKnownApp({ type: 0, name: "Chrome" }), false);
    assert.equal("hideKnownApps" in plugin.settings, false);
});

test("observer coalesces a burst of DOM mutations into one tick", async () => {
    const plugin = new ActiveMembersFilter();
    let ticks = 0;
    plugin.tick = () => ticks++;
    for (let i = 0; i < 50; i++) plugin.observer({ target: null });
    await new Promise((r) => setTimeout(r, plugin.observerThrottleMs + 50));
    assert.equal(ticks, 1);
});

test("observer ignores mutations inside the plugin's own elements", async () => {
    const plugin = new ActiveMembersFilter();
    let ticks = 0;
    plugin.tick = () => ticks++;
    plugin.observer({ target: { closest: () => ({}) } });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(ticks, 0);
});

const fakeButton = () => {
    const classes = new Set();
    return {
        style: {},
        offsetWidth: 0,
        classList: {
            add: (c) => classes.add(c),
            remove: (c) => classes.delete(c),
            toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)),
            has: (c) => classes.has(c),
        },
    };
};

test("a button Discord removed from the toolbar waits for the next toolbar instead of floating", () => {
    const plugin = new ActiveMembersFilter();
    const floated = [];
    global.document = { body: { appendChild: (el) => floated.push(el) } };
    plugin.button = fakeButton();
    plugin.buttonHome = "toolbar";
    plugin.findToolbar = () => null;

    assert.equal(plugin.placeButton(), false);
    assert.equal(floated.length, 0);

    const inserted = [];
    plugin.findToolbar = () => ({ firstChild: null, insertBefore: (el) => inserted.push(el) });
    assert.equal(plugin.placeButton(), true);
    assert.deepEqual(inserted, [plugin.button]);
    assert.equal(plugin.buttonHome, "toolbar");
});

test("the active highlight comes back once the member list is found again", () => {
    const plugin = new ActiveMembersFilter();
    plugin.button = fakeButton();
    plugin.active = true;
    plugin.sidebar = null;
    plugin.updateButtonLabel();
    assert.equal(plugin.button.classList.has("amf-active"), false);
    plugin.sidebar = {};
    plugin.updateButtonLabel();
    assert.equal(plugin.button.classList.has("amf-active"), true);
});

test("observer puts a removed toolbar button back immediately, not on the next tick", () => {
    const plugin = new ActiveMembersFilter();
    plugin.tick = () => {};
    plugin.button = { ...fakeButton(), isConnected: false };
    plugin.buttonHome = "toolbar";
    const inserted = [];
    plugin.findToolbar = () => ({ firstChild: null, insertBefore: (el) => inserted.push(el) });
    plugin.observer({ target: null, addedNodes: [{}] });
    assert.deepEqual(inserted, [plugin.button]);
    clearTimeout(plugin._observerTimer);
});

test("stores missing at start are looked up again later", () => {
    const Stores = {};
    global.window = { BdApi: { Webpack: { Stores } } };
    const plugin = new ActiveMembersFilter();
    plugin.log = () => {};

    assert.equal(plugin.getStores().presence, null);
    assert.equal(plugin.stores.resolved, false);

    const listeners = [];
    Stores.PresenceStore = { addChangeListener: (fn) => listeners.push(fn) };
    for (const name of ["RelationshipStore", "UserStore", "GuildMemberStore", "GuildStore", "GuildRoleStore", "SelectedGuildStore", "ApplicationStore"]) {
        Stores[name] = {};
    }
    plugin._storeRetryAt = 0; // skip the back-off wait
    assert.equal(plugin.subscribeToPresence(), true);
    assert.equal(plugin.stores.presence, Stores.PresenceStore);
    assert.equal(plugin.stores.resolved, true);
    assert.equal(listeners.length, 1);
});

test("store retries back off instead of scanning every pass", () => {
    let scans = 0;
    global.window = { BdApi: { Webpack: { getModule: () => (scans++, null) } } };
    const plugin = new ActiveMembersFilter();
    plugin.log = () => {};
    plugin.getStores();
    const first = scans;
    plugin.getStores();
    assert.equal(scans, first);
});

test("hoisted roles that share a name stay separate groups", () => {
    const plugin = new ActiveMembersFilter();
    const roles = {
        a: { id: "a", name: "Online", hoist: true, position: 5 },
        b: { id: "b", name: "Online", hoist: true, position: 2 },
    };
    const lookup = (id) => roles[id] || null;
    const first = plugin.groupFromMember({ roles: ["a"] }, lookup);
    const second = plugin.groupFromMember({ roles: ["b"] }, lookup);
    const none = plugin.groupFromMember({ roles: [] }, lookup);
    assert.equal(new Set([first.key, second.key, none.key]).size, 3);
});

test("closing Discord settings needs no tick: a covered app leaves the toolbar button shown", () => {
    const plugin = new ActiveMembersFilter();
    plugin.subscribeToPresence = () => {};
    global.document = { body: { contains: () => true } };
    plugin.button = { ...fakeButton(), style: { display: "flex" } };
    plugin.buttonHome = "toolbar";
    plugin.panel = { style: { display: "block" } };
    plugin.isAppCovered = () => true;
    plugin.isAppCollapsed = () => true;
    plugin.resolveSidebar = () => assert.fail("covered app should not be searched");
    plugin.tick();
    assert.equal(plugin.lastError, null);
    assert.equal(plugin.button.style.display, "flex");
    assert.equal(plugin.panel.style.display, "none");
});

test("opening a profile modal leaves the panel in place under it", () => {
    const plugin = new ActiveMembersFilter();
    plugin.subscribeToPresence = () => {};
    global.document = { body: { contains: () => true } };
    plugin.button = { ...fakeButton(), style: { display: "flex" } };
    plugin.buttonHome = "toolbar";
    plugin.panel = { style: { display: "block" } };
    plugin.isLayerOpen = () => true;
    plugin.isAppCollapsed = () => false;
    plugin.resolveSidebar = () => assert.fail("covered app should not be searched");
    plugin.tick();
    assert.equal(plugin.lastError, null);
    assert.equal(plugin.panel.style.display, "block");
});

test("the panel paints one below the outermost z-index above the layer container", () => {
    const plugin = new ActiveMembersFilter();
    const body = {};
    const outer = { z: "1500", parentElement: body };
    const inner = { z: "auto", parentElement: outer };
    global.document = { body, documentElement: {}, querySelector: () => inner };
    global.getComputedStyle = (el) => ({ zIndex: el.z });
    assert.equal(plugin.layerZIndex(), 1500);
    global.document.querySelector = () => null;
    assert.equal(plugin.layerZIndex(), 1002);
    delete global.getComputedStyle;
});

test("a toolbar button waits out a long settings visit instead of floating", () => {
    const plugin = new ActiveMembersFilter();
    const floated = [];
    global.document = { body: { appendChild: (el) => floated.push(el) } };
    plugin.button = fakeButton();
    plugin.buttonHome = "toolbar";
    plugin.sidebar = { isConnected: false };
    plugin.findToolbar = () => null;
    plugin._buttonLostAt = Date.now() - plugin.settleGraceMs * 10;
    assert.equal(plugin.placeButton(), false);
    assert.equal(floated.length, 0);
    assert.equal(plugin.buttonHome, "toolbar");
});

test("observer skips the toolbar lookup for mutations that add nothing", () => {
    const plugin = new ActiveMembersFilter();
    plugin.tick = () => {};
    plugin.button = { ...fakeButton(), isConnected: false };
    plugin.buttonHome = "toolbar";
    let lookups = 0;
    plugin.findToolbar = () => (lookups++, null);
    plugin.observer({ target: null, addedNodes: [] });
    assert.equal(lookups, 0);
    clearTimeout(plugin._observerTimer);
});

test("playing-only apps are hidden while idle and shown in a game", () => {
    const plugin = new ActiveMembersFilter();
    const app = (extra) => plugin.isHiddenKnownApp({ type: 0, name: "RecompLauncher", ...extra });

    assert.equal(app(), true);
    assert.equal(app({ details: "In the launcher" }), true);
    assert.equal(app({ details: "Kid Icarus: Uprising", state: "via RecompLauncher" }), false);
    assert.equal(plugin.isHiddenKnownApp({ type: 0, name: "Some Game" }), false);
});

test("saved settings without a playing-only list get the default", () => {
    assert.deepEqual(loadWith({ excludedApps: [] }).settings.playingOnlyApps, new ActiveMembersFilter().settings.playingOnlyApps);
    assert.deepEqual(loadWith({ excludedApps: [], playingOnlyApps: [] }).settings.playingOnlyApps, []);
});

test("each default app's idle presence is hidden", () => {
    const plugin = new ActiveMembersFilter();
    const idle = [
        { name: "Quiver Launcher", state: "In the launcher" },
        { name: "PPSSPP", details: "", state: "In menu" },
        { name: "PCSX2", details: "No Game Running" },
        { name: "DuckStation", details: "No Game Running" },
        { name: "Dolphin", details: "Not in-game" },
        { name: "RetroArch", details: "In-Menu" },
        { name: "RPCS3", details: "Idle" },
        { name: "Cemu", details: "Idling" },
    ];
    for (const a of idle) assert.equal(plugin.isHiddenKnownApp({ type: 0, ...a }), true, a.name);
    assert.equal(plugin.isHiddenKnownApp({ type: 0, name: "Quiver Launcher", details: "Zelda 64" }), false);
    assert.equal(plugin.isHiddenKnownApp({ type: 0, name: "RetroArch", details: "In-Game", state: "Chrono Trigger" }), false);
});
