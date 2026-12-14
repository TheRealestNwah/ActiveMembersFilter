const test = require("node:test");
const assert = require("node:assert/strict");

const ActiveMembersFilter = require("../ActiveMembersFilter.plugin.js");

test("status colours match Discord's status indicator", () => {
    const colors = new ActiveMembersFilter().statusColors();
    assert.deepEqual(colors, {
        online: "#45a366",
        idle: "#ffc04e",
        dnd: "#da3e44",
        streaming: "#9147ff",
        offline: "#84858d",
    });
});

test("activity icons follow Discord's type-to-icon mapping", () => {
    const icons = new ActiveMembersFilter().activityTypeIcons();
    assert.equal(icons[3], icons[1], "watching and streaming share the TV icon");
    assert.equal(icons[5], icons[0], "competing and playing share the controller");
    assert.notEqual(icons[2], icons[0]);
    assert.equal(icons[4], undefined, "custom status has no icon");
});

test("themed status colours fall back to null without a Discord status dot", () => {
    const plugin = new ActiveMembersFilter();
    const saved = global.document;
    global.document = { querySelectorAll: () => [] };
    try {
        assert.equal(plugin.themedStatusColors(), null);
    } finally {
        global.document = saved;
    }
});
