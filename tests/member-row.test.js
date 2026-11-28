const test = require("node:test");
const assert = require("node:assert/strict");

const ActiveMembersFilter = require("../ActiveMembersFilter.plugin.js");

test("server tag is read from primaryGuild when the user has it switched on", () => {
    const plugin = new ActiveMembersFilter();
    const user = { primaryGuild: { identityEnabled: true, identityGuildId: "123", tag: "THPS", badge: "abc" } };
    assert.deepEqual(plugin.serverTagFor(user), {
        tag: "THPS",
        badgeUrl: "https://cdn.discordapp.com/clan-badges/123/abc.png?size=16",
    });
});

test("server tag also reads Discord's raw snake_case shape", () => {
    const plugin = new ActiveMembersFilter();
    const user = { primary_guild: { identity_enabled: true, identity_guild_id: "9", tag: "GOTH" } };
    assert.deepEqual(plugin.serverTagFor(user), { tag: "GOTH", badgeUrl: null });
});

test("no server tag when it is switched off, empty or missing", () => {
    const plugin = new ActiveMembersFilter();
    assert.equal(plugin.serverTagFor({ primaryGuild: { identityEnabled: false, tag: "THPS" } }), null);
    assert.equal(plugin.serverTagFor({ primaryGuild: { identityEnabled: true, tag: " " } }), null);
    assert.equal(plugin.serverTagFor({}), null);
    assert.equal(plugin.serverTagFor(null), null);
});

test("nameplate uses the shop's static image and the palette colour", () => {
    const plugin = new ActiveMembersFilter();
    const user = { collectibles: { nameplate: { skuId: "555", palette: "violet", asset: "nameplates/x/" } } };
    assert.deepEqual(plugin.nameplateFor(user), {
        imageUrl: "https://cdn.discordapp.com/media/v1/collectibles-shop/555/static",
        colors: { dark: "#730BC8", light: "#972FED" },
    });
});

test("nameplate falls back to the asset path and tolerates an unknown palette", () => {
    const plugin = new ActiveMembersFilter();
    const user = { collectibles: { nameplate: { asset: "nameplates/koi/", palette: "mystery" } } };
    assert.deepEqual(plugin.nameplateFor(user), {
        imageUrl: "https://cdn.discordapp.com/assets/collectibles/nameplates/koi/static.png",
        colors: null,
    });
});

test("no nameplate when none is equipped", () => {
    const plugin = new ActiveMembersFilter();
    assert.equal(plugin.nameplateFor({ collectibles: {} }), null);
    assert.equal(plugin.nameplateFor({ collectibles: { nameplate: {} } }), null);
    assert.equal(plugin.nameplateFor({}), null);
});

test("every counted activity type has an icon", () => {
    const plugin = new ActiveMembersFilter();
    const icons = plugin.activityTypeIcons();
    for (const type of [0, 1, 2, 3, 5]) assert.ok(icons[type]?.path, `type ${type}`);
    assert.equal(icons[4], undefined);
});
