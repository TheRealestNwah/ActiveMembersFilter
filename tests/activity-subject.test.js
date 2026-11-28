const test = require("node:test");
const assert = require("node:assert/strict");

const ActiveMembersFilter = require("../ActiveMembersFilter.plugin.js");

test("YouTube Music listening shows the artist", () => {
    const plugin = new ActiveMembersFilter();
    const a = { type: 2, name: "YouTube Music", details: "Panda (Official Video)", state: "Joyner Lucas" };
    assert.equal(plugin.activitySubject(a), "Joyner Lucas");
});

test("YouTube Music without an artist falls back to the track", () => {
    const plugin = new ActiveMembersFilter();
    assert.equal(plugin.activitySubject({ type: 2, name: "YouTube Music", details: "Panda", state: "  " }), "Panda");
    assert.equal(plugin.activitySubject({ type: 2, name: "YouTube Music" }), "YouTube Music");
});

test("Spotify listening still shows the track", () => {
    const plugin = new ActiveMembersFilter();
    const a = { type: 2, name: "Spotify", details: "Panda", state: "Joyner Lucas" };
    assert.equal(plugin.activitySubject(a), "Panda");
});

test("activity label uses the YouTube Music artist from PresenceStore", () => {
    const plugin = new ActiveMembersFilter();
    plugin.getStores = () => ({
        presence: {
            getActivities: () => [{ type: 2, name: "YouTube Music", details: "Panda", state: "Joyner Lucas" }],
        },
    });
    assert.equal(plugin.activityInfoForUser("1").label, "Listening to Joyner Lucas");
});
