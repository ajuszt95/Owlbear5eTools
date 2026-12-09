import { render5etoolsPlainText } from "./renderer";

/**
 * Dice+ trims `rollAs` to 40 characters before displaying it, so we trim it
 * first — what we send is what the table sees.
 */
export const ROLL_AS_MAX_LENGTH = 40;

/**
 * Builds the `rollAs` value for a `dice-plus/roll-request`: the name Dice+
 * prints beside the player's own ("Goblin 1 · Theo") in its results panel,
 * history, stats and Discord webhook.
 *
 * Candidates are tried in order and the first one that survives cleaning wins,
 * so callers pass most-specific first. The on-map token name normally leads
 * because it is what the GM is looking at, and numbered siblings ("Goblin 1",
 * "Goblin 2") stay distinguishable in Dice+ history; the stat block name is
 * the fallback for un-renamed imports.
 *
 * Cleaning strips 5e.tools markup (stat block names can arrive as
 * `{@i goblin boss}`), collapses whitespace and caps the length.
 *
 * Dice+ treats this as display only — `playerId`, `playerName`, the player's
 * colour and their dice stats stay theirs — and versions that predate the
 * field ignore it, so nothing here needs a capability check.
 */
export function rollAsName(...candidates: Array<string | undefined | null>): string | undefined {
    for (const candidate of candidates) {
        if (typeof candidate !== "string") continue;
        const cleaned = render5etoolsPlainText(candidate).replace(/\s+/g, " ").trim();
        if (!cleaned) continue;
        return cleaned.length > ROLL_AS_MAX_LENGTH
            ? cleaned.slice(0, ROLL_AS_MAX_LENGTH).trim()
            : cleaned;
    }
    return undefined;
}
