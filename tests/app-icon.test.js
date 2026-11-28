const test = require("node:test");
const assert = require("node:assert/strict");

const ActiveMembersFilter = require("../ActiveMembersFilter.plugin.js");

const withApps = (apps) => {
    const plugin = new ActiveMembersFilter();
    plugin.getStores = () => ({ application: { getApplication: (id) => apps[id] || null } });
    return plugin;
};

test("app icon comes from the application record's getIconURL", () => {
    const plugin = withApps({ 42: { id: "42", getIconURL: (size) => `https://cdn.discordapp.com/app-icons/42/abc.png?size=${size}` } });
    assert.equal(plugin.appIconUrlFor({ type: 3, application_id: "42" }), "https://cdn.discordapp.com/app-icons/42/abc.png?size=32");
});

test("app icon is built from the icon hash when getIconURL is missing", () => {
    const plugin = withApps({ 7: { id: "7", icon: "hash" } });
    assert.equal(plugin.appIconUrlFor({ type: 0, applicationId: "7" }), "https://cdn.discordapp.com/app-icons/7/hash.png?size=32");
});

test("no app icon without an app id, an app record, an icon or the store", () => {
    const plugin = withApps({ 1: { id: "1", icon: null, getIconURL: () => null } });
    assert.equal(plugin.appIconUrlFor({ type: 0, name: "RecompLauncher" }), null);
    assert.equal(plugin.appIconUrlFor({ type: 3, application_id: "999" }), null);
    assert.equal(plugin.appIconUrlFor({ type: 3, application_id: "1" }), null);

    const storeless = new ActiveMembersFilter();
    storeless.getStores = () => ({});
    assert.equal(storeless.appIconUrlFor({ type: 3, application_id: "1" }), null);
});
