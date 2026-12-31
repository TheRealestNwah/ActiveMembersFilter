const test = require("node:test");
const assert = require("node:assert/strict");

const ActiveMembersFilter = require("../ActiveMembersFilter.plugin.js");

test("rows left over from the previous server are not listed", () => {
    const plugin = new ActiveMembersFilter();
    plugin.getStores = () => plugin.stores;
    plugin.stores.selectedGuild = { getGuildId: () => "new" };
    plugin.stores.guildMember = {
        getMemberIds: () => ["1"],
        getMember: (guild, id) => (id === "1" ? { userId: id } : null),
    };
    plugin.resolveRows = () => [{ userId: "1" }, { userId: "2" }];
    const seen = [];
    plugin.activityInfoForUser = (id) => {
        seen.push(id);
        return null;
    };

    plugin.collectActiveMembers();

    assert.deepEqual(seen, ["1"]);
});
