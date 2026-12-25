# ActiveMembersFilter

A [BetterDiscord](https://betterdiscord.app/) plugin that adds a toggle to the channel
header. Switch it on and the server member list is replaced by just the people currently
**doing something** — playing a game, listening to Spotify, streaming, or watching along —
still grouped by role, with the groups nobody is active in left out.

Built because the member list in a busy server is mostly people who aren't around, and
scrolling it to find who is actually playing something is tedious.

<p align="center">
  <img src="docs/screenshot.png" alt="The active members panel: members grouped by role, each showing what they are playing, streaming or listening to" width="250">
</p>

> **Built with AI.** Most of this plugin's code was written by Claude, an AI
> model from Anthropic, directed and tested by the maintainer on a live Discord
> client. See [AI disclosure](#ai-disclosure).

## Install

1. Copy `ActiveMembersFilter.plugin.js` into your BetterDiscord plugins folder:
   - Windows: `%APPDATA%\BetterDiscord\plugins`
   - macOS: `~/Library/Application Support/BetterDiscord/plugins`
   - Linux: `~/.config/BetterDiscord/plugins`
2. Enable it in Discord under **Settings → Plugins**.

On Windows you can run `.\install.ps1` from this folder to do step 1 for you.

## Usage

A controller icon is added to the channel header toolbar, alongside Discord's own threads,
pins and member-list icons. Click it to toggle the filter; it turns blue while active, and
dims when no member list is detected. If the toolbar cannot be found, the button falls back
to a floating pill over the member list rather than disappearing.

**Click a member** in the panel to open their profile. **Right-click the toolbar icon** for
an on-screen debug panel reporting which detection strategy won, which Discord stores
resolved, and what the plugin believes about every member. It has a **📋 Copy** button, so
the dump can go into an issue without needing DevTools.

Each member shows a status dot (online, idle, do-not-disturb, streaming) on their avatar,
as the native list does.

**Settings → Plugins → ActiveMembersFilter** has a settings panel: which activity types
count as active, whether to exclude bots and apps, and whether to show friends only. Its
searchable **Excluded apps** checklist lets you choose individual browsers and utilities,
select a whole category, or add an exact activity name of your own. Changes apply immediately.

**Show only while in a game** hides a launcher or emulator that is merely open, and shows it
once its rich presence names a game. Listed by default: RecompLauncher, Quiver Launcher, Cemu,
Dolphin, DuckStation, PCSX2, PPSSPP, RetroArch and RPCS3. Edit the comma-separated list to
change it. A listed app with its Discord presence turned off stays hidden even while its user
plays. Idle text that an app translates (RetroArch, PCSX2 and others in another language) is not
recognised, so those show while idle.

## How it works

### Why it renders its own list

The obvious approach — hide the member rows that aren't active — does not work. Discord's
member list is **virtualized**: only rows near the viewport exist in the DOM at all. Hiding
rows also shortens the scroll content, so Discord never renders the next batch, which
pins the result to whoever happened to be on screen when you toggled it.

So the plugin does not filter Discord's list. It reads the underlying state, builds its own
list, and paints it over the member list as an overlay. An overlay rather than DOM surgery
inside React's tree means there is nothing for React to reconcile away on its next render.

### Where the data comes from

Everything comes from Discord's own Flux stores through `BdApi.Webpack`:

| Store | Used for |
| --- | --- |
| `SelectedGuildStore` | Which server is open |
| `GuildMemberStore` | Member ids, nicknames, role ids, name colour |
| `GuildRoleStore` / `GuildStore` | Role names, hoist flag, position |
| `PresenceStore` | Each member's activities and status |
| `UserStore` | Usernames, avatars, and the bot/system flags |
| `RelationshipStore` | Friend status, for the friends-only setting |

By default, activity types 0/1/2/3/5 (playing, streaming, listening, watching, competing)
count as active and type 4 (custom status) does not, and bots and system accounts — the ones
Discord marks with an `APP` tag — are excluded. All of that is configurable in the settings
panel. A user who cannot be looked up at all is treated as human and kept, so a failed
lookup never silently drops a real person; the friends-only filter follows the same rule.

Discord reports whatever process is running as a "Playing" activity, so a web browser or a
background utility looks the same to the presence system as an actual game. By default the
panel hides two curated, independently-toggled lists matched by name: known browsers
(Chrome, Firefox, Edge, ...) and known utility apps (SteelSeries GameSense's DSX module,
Wallpaper Engine, Lossless Scaling, OBS, ...). Turn either off in the settings panel to see
that category anyway.

Members are grouped by their highest **hoisted** role, ordered by role position, exactly as
Discord groups them — and a group header is only created alongside its members, so an empty
group can never render a stray heading.

For most activities Discord puts the thing itself in `name`, but for streams and for
Spotify `name` is only the platform — a stream carries the game in `state` and the title in
`details`, and Spotify carries the track in `details`. The panel shows the content, so a
stream reads `Streaming HELLDIVERS 2` rather than `Streaming Twitch`, falling back to the
platform when nothing better is set. YouTube Music is the exception: it shows the artist
(`state`) rather than the track, falling back to the track when no artist is set.

Each activity line starts with the same icon Discord's own member list uses for that
activity type: a controller for playing and competing, a music note for listening, a TV
for watching and streaming. Like Discord, it is tinted in the "online" green and is never
the app's own icon. The path data and the status colours (online `#45a366`, idle
`#ffc04e`, do not disturb `#da3e44`, streaming `#9147ff`, offline `#84858d`) are copied
from Discord's client, so they need updating by hand if Discord restyles them.

Themes such as Nordic recolour Discord's status dots with selectors on Discord's own
class names, which never match the panel's dots. So when the panel renders, it clones one
of Discord's real status dots (the account panel always has one) next to the original,
sets each default colour on it and reads back what the theme turns it into. The panel's
dots and activity icons use those colours, falling back to the defaults when no theme
changes them or no Discord status dot is on screen.

Rows also carry the member's **server tag** and **nameplate**, read from the user record
Discord already has loaded: the tag from `primaryGuild` (shown only when the member has
switched it on), the nameplate from `collectibles.nameplate`. The nameplate is drawn the
way Discord draws it in the member list, a tint in the nameplate's palette colour with
the artwork faded in behind the name. Only the still image is used, so animated
nameplates don't play. Neither field is a documented API: if Discord renames them the
row simply goes back to plain, and the debug panel lists `tag=` and `nameplate=` for
each member so that is easy to spot.

When someone plays with a linked console account, Discord tags the activity with a
`platform` (`ps4`, `ps5`, `xbox`), and the panel shows a small icon for it. PC and mobile
show the plain activity icon instead. The marks are the official
PlayStation and Xbox logos, inlined as SVG path data because a BetterDiscord plugin has to
be a single file.

Status indicators reproduce Discord's shapes rather than plain dots: a crescent for idle, a
bar for do-not-disturb, a play triangle for streaming, a ring for offline. Streaming is
taken from the activity type, because Discord reports someone streaming as plain `online`.

User ids scraped from rendered avatars are folded in as a safety net, so the result can
never be worse than the DOM-only approach it replaced.

### Finding roles

Discord has moved guild roles between stores across builds, so the lookup tries
`GuildRoleStore.getRoles` → `GuildStore.getRoles` → `guild.roles`, then falls back to a
per-role getter for builds that expose no enumerable map at all. Reading only one of these
fails silently — no error, just every member collapsing into the ungrouped bucket — so the
debug panel reports which source answered.

### When it updates

The list is rebuilt in response to `PresenceStore` change events, not on a timer. A one
second tick remains, but only to keep the button mounted and the panel positioned; it
reuses the cached sidebar and does no detection work. Detection strategies stop at the
first one that succeeds, so the expensive geometry sweep runs only if every structural
selector fails — or when the debug panel is opened and deliberately asks for the full
scoreboard. A 15 second staleness check acts as a backstop for a missed event.

### Finding the member list

Discord ships obfuscated, hash-suffixed class names that change between builds, so nothing
matches on a literal class name alone. Several strategies are tried in order — `membersWrap`
class → `members_` class → `role="list"` → geometry — and the first that works wins, with
the full scoreboard shown in the debug panel. Candidates must be 150–460px wide, over 200px
tall, and contain at least two avatars.

## Debugging notes

Kept because these cost real time to work out.

**Rows measured 2px tall.** Walking up from an avatar reached the right element, but
`getBoundingClientRect()` reported `h=2` for every row except the one that happened to be
painted. Discord uses `content-visibility: auto` on the member list; a skipped element
reports only its **padding box**, and the row carries 1px of padding top and bottom — hence
exactly 2px. The fix was not to force the property off but to stop measuring rows at all
and match on structure instead.

**`innerText` is layout-aware.** It returns `""` for a subtree the browser has skipped
rendering, so scraping `innerText` saw text on exactly one row — the same painted row.
Both symptoms had one cause. Use `textContent` when reading unpainted DOM.

**Scraped text is the wrong signal entirely.** Matching `"Playing "` against a row's text
breaks on any non-English client, misses members whose activity line Discord never renders,
and produces false positives — a member whose display name simply begins with "Playing"
matches. `PresenceStore` has none of these problems and is language-independent.

**Don't gate your debug UI behind the thing you're debugging.** An early version only
created the button *after* the member list was found, so when detection failed there was no
button — and the debug panel it opened was the only way to find out why. The button now
mounts unconditionally and reports its own state.

**`layerContainer` is always present and full-screen.** A "is a modal covering the app?"
check measured that container's own rect. Since Discord keeps it mounted permanently as a
full-viewport overlay, any child at all — a tooltip, a hover card — made it look like a
fullscreen modal, and the button was hidden a tick after being created. Measure the
*children*, not the container.

**Diagnostics are not free.** The strategy scoreboards were built by running every
strategy on every pass, which meant a `querySelectorAll("div")` sweep plus a
`getBoundingClientRect()` on every div in the document, once a second, forever — a forced
layout for information nothing was reading. Gathering diagnostics and doing the work are
different jobs; the full sweep now happens only when the debug panel asks for it.

**A timer alone makes startup feel slow.** The plugin used to notice the channel header
and member list only on its 1-second timer, and moving the button from the floating
fallback into the toolbar was throttled to every 2 seconds, so after a Ctrl+R the button
could take a few seconds to land. It now also listens to BetterDiscord's `observer()` hook
(every DOM change, coalesced to at most one pass per 100 ms) and re-checks for the toolbar
every 250 ms, so it shows up as soon as Discord paints the header.

**Switching channels throws the button away.** Discord re-renders the channel header on
every channel switch, removing the button along with the old toolbar, and the member list
is briefly absent too. The plugin used to build a fresh button (floating, if the new
toolbar wasn't there yet), hide it while the member list was missing, and lose the toggle
highlight, so the icon flickered. It now puts the same button node back into the new
toolbar and leaves the button and panel as they were while the view settles. Putting it back
has to happen inside the `observer()` call itself: MutationObserver callbacks run before
the browser paints, but the throttled tick runs up to 100 ms later, which is long enough
for a frame without the button to reach the screen.

**Hiding under a layer made it late coming back.** While Discord settings or a full-screen
modal was open, the button was hidden, and after the layer closed it only reappeared on a
later pass; a long settings visit also dropped it to the floating pill, which then had to
move back into the toolbar. Discord's layer already covers anything in its own toolbar, so
the button now stays put underneath, exactly as Custom Presence's does, and only the panel
and floating pill, which sit above the page, step aside. A button that lost its toolbar
along with the member list waits for the view to come back rather than floating.

**A profile is a layer too.** Opening someone's profile puts a full-screen backdrop in
`layerContainer`, which counted as "covered", so the panel stepped aside and Discord's own
member list showed through the backdrop until the profile closed. The panel now paints one
z-index below Discord's layer container (read at runtime, falling back to 1002), so a
profile, popout or tooltip covers it naturally, and it only hides when the app itself
collapses, as it does for settings.

**Stores can arrive late.** On a cold start some of Discord's stores may not exist yet when
the plugin starts. Looking them up only once left the panel without presence data for the
whole session; missing stores are now retried with a growing delay (0.5 s up to 30 s).

## Known issues

- **Bounded by what Discord has loaded.** Discord fetches guild member lists lazily, so
  `GuildMemberStore` only knows the members the client has actually received. In a large
  server the panel shows the active people among those, not all of them. Nothing
  client-side can enumerate a 10,000-member guild that was never fetched.
- **Only the server member list.** The Friends tab and DM list are not touched.
- **No right-click menu on panel members.** Clicking opens the profile; Discord's own
  context menu (mention, message, roles) is not reproduced.

## AI disclosure

This plugin was written with substantial help from AI. The code was largely generated by
[Claude](https://www.anthropic.com/claude) (Anthropic) through Claude Code, working from
my direction, bug reports and testing on a live Discord client. I decided what it should
do, tested every change, and chose what shipped, but most of the code itself — and much of
this README — was written by the AI rather than by hand.

## Support

Everything on my GitHub is free of charge and open source. If you find it
useful and want to leave a tip or buy me a coffee, you can do that at
[ko-fi.com/morrowheat23](https://ko-fi.com/morrowheat23). It's appreciated,
never expected.

## License

MIT — see [LICENSE](LICENSE).
