export type RollKind = 'attack' | 'damage' | 'check' | 'save' | 'dc' | 'recharge' | 'other';

export type SaveAbility = "str" | "dex" | "con" | "int" | "wis" | "cha";

export const ABILITY_FULL_NAME: Record<SaveAbility, string> = {
    str: "Strength", dex: "Dexterity", con: "Constitution",
    int: "Intelligence", wis: "Wisdom", cha: "Charisma",
};

const ABILITY_CODE_BY_NAME: Record<string, SaveAbility> = {
    strength: "str", dexterity: "dex", constitution: "con",
    intelligence: "int", wisdom: "wis", charisma: "cha",
};

export type RenderSegment =
    | { type: 'text'; content: string }
    | { type: 'roll'; content: string; formula: string; label: string; kind?: RollKind; save?: { ability: SaveAbility; dc: number } };

/**
 * Renders 5e.tools markup into an array of segments (text or rollable).
 */
export function render5etoolsText(text: string): RenderSegment[] {
    if (!text) return [];

    const segments: RenderSegment[] = [];
    let lastIndex = 0;
    const tagRegex = /{@(\w+)(?:[\s|]([^}]+))?}/gi;
    let match;

    while ((match = tagRegex.exec(text)) !== null) {
        // Add preceding text
        if (match.index > lastIndex) {
            segments.push({ type: 'text', content: text.substring(lastIndex, match.index) });
        }

        const [_, tag, content] = match;
        const parts = (content || "").split('|');
        const rawValue = (parts[0] || "").trim();
        const lowTag = tag.toLowerCase();

        switch (lowTag) {
            case "atk":
            case "atkr": {
                const lowValue = rawValue.toLowerCase();
                let label = "Attack:";
                if (lowValue === "mw") label = "Melee Weapon Attack:";
                else if (lowValue === "rw") label = "Ranged Weapon Attack:";
                else if (lowValue === "ms") label = "Melee Spell Attack:";
                else if (lowValue === "rs") label = "Ranged Spell Attack:";
                else if (lowValue === "mw,rw") label = "Melee or Ranged Weapon Attack:";
                else if (lowValue === "ms,rs") label = "Melee or Ranged Spell Attack:";
                else if (lowValue === "m") label = "Melee Attack Roll:";
                else if (lowValue === "r") label = "Ranged Attack Roll:";
                segments.push({ type: 'text', content: label });
                break;
            }

            case "hit": {
                const hitVal = parseInt(rawValue);
                const display = isNaN(hitVal) ? rawValue : (hitVal >= 0 ? `+${hitVal}` : `${hitVal}`);
                segments.push({ 
                    type: 'roll', 
                    content: display, 
                    formula: `1d20${display}`, 
                    label: "Attack Roll",
                    kind: 'attack',
                });
                break;
            }

            case "dc":
                segments.push({ type: 'text', content: "DC " });
                segments.push({ 
                    type: 'roll', 
                    content: rawValue, 
                    formula: "1d20", 
                    label: `DC ${rawValue} Check`,
                    kind: 'dc',
                });
                break;

            case "sav":
            case "actsave": {
                const attr = rawValue.split(' ')[0].toLowerCase();
                segments.push({ type: 'text', content: `${ABILITY_FULL_NAME[attr as SaveAbility] || rawValue} Saving Throw:` });
                break;
            }

            case "h":
                segments.push({ type: 'text', content: "Hit: " });
                break;

            case "recharge":
                const rechargeDisplay = rawValue ? `(Recharge ${rawValue}\u20136)` : "(Recharge 6)";
                segments.push({ 
                    type: 'roll', 
                    content: rechargeDisplay, 
                    formula: "1d6", 
                    label: "Recharge",
                    kind: 'recharge',
                });
                break;

            case "damage":
            case "scaledice":
            case "scaledamage":
            case "dice":
                segments.push({ 
                    type: 'roll', 
                    content: rawValue, 
                    formula: rawValue, 
                    label: "Roll",
                    kind: 'damage',
                });
                break;

            case "actsavefail": segments.push({ type: 'text', content: "Failure:" }); break;
            case "actsavesuccess": segments.push({ type: 'text', content: "Success:" }); break;
            case "actsavesuccessfail": segments.push({ type: 'text', content: "Failure or Success:" }); break;
            case "actsavefailby": segments.push({ type: 'text', content: "Failure by 5 or more:" }); break;
            case "miss": segments.push({ type: 'text', content: "Miss:" }); break;
            case "d20": segments.push({ type: 'roll', content: rawValue, formula: "1d20", label: "d20", kind: 'other' }); break;

            default:
                segments.push({ type: 'text', content: rawValue || "" });
        }
        lastIndex = tagRegex.lastIndex;
    }

    // Add remaining text
    if (lastIndex < text.length) {
        segments.push({ type: 'text', content: text.substring(lastIndex) });
    }

    // Cleanup double spaces and trim individual segments if they represent text
    return annotateSaveDcs(segments.map(seg => {
        if (seg.type === 'text') {
            return { ...seg, content: seg.content.replace(/  +/g, ' ') };
        }
        return seg;
    }));
}

const SAVE_BEFORE_DC = /(strength|dexterity|constitution|intelligence|wisdom|charisma) saving throws?:\s*dc\s*$/i;
const SAVE_AFTER_DC = /^\s*[.,]?\s*(strength|dexterity|constitution|intelligence|wisdom|charisma)\s+saving throws?\b/i;

/**
 * Marks {@dc} roll segments that display a saving throw forced on others —
 * "{@actSave dex} {@dc 18}" (2024 format, save text before the DC) or
 * "{@dc 18} Dexterity saving throw" (2014 format, save text after) — with the
 * ability and DC, so the stat-block viewer can ask the party to roll instead
 * of rolling a meaningless d20. Plain "DC N check" displays stay untouched.
 */
function annotateSaveDcs(segments: RenderSegment[]): RenderSegment[] {
    return segments.map((seg, i) => {
        if (seg.type !== "roll" || seg.kind !== "dc") return seg;
        // Any finite number is annotated — the request builder validates the
        // 1-40 integer domain and surfaces an error notice for bad homebrew DCs
        // instead of silently rolling a meaningless d20. NaN (e.g. {@dc X} or
        // variable DCs like "{@dc 5} plus the damage taken") stays unannotated.
        const dc = Number(seg.content);
        if (!Number.isFinite(dc)) return seg;

        let before = "";
        for (let j = i - 1; j >= 0; j--) {
            const prev = segments[j];
            if (prev.type !== "text") break;
            before = prev.content + before;
        }
        let after = "";
        for (let j = i + 1; j < segments.length; j++) {
            const next = segments[j];
            if (next.type !== "text") break;
            after += next.content;
        }

        const match = before.match(SAVE_BEFORE_DC) ?? after.match(SAVE_AFTER_DC);
        if (!match) return seg;
        const ability = ABILITY_CODE_BY_NAME[match[1].toLowerCase()];
        if (!ability) return seg;
        return { ...seg, save: { ability, dc } };
    });
}

/**
 * Helper to get just the plain text from 5e.tools markup.
 * Use this for metadata fields that don't need dice roll buttons.
 */
export function render5etoolsPlainText(text: string): string {
    return render5etoolsText(text).map(s => s.content).join("");
}
