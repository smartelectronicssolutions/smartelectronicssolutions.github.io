// wakeword.js - ONE hands-free wake word for every chat app (console.html + apps/online/onlinechat.html), 2026-12-10.
// The wake word is whatever name the assistant has right now (bot settings name, the instance name, ...), so a rename
// needs no code change. The on/off switch is one device setting shared by both apps (same origin = same localStorage).
// With it on, only speech that STARTS with the name ("Nova, what's next?", "hey Nova ...") is sent, minus the name.
// Commands the caller marks (stop / pause / mute for N / cancel) still pass without the name, so voice can always stop it.

export const WAKE_KEY = 'dc-hf-wake';

export function isWakeOn() { try { return localStorage.getItem(WAKE_KEY) !== 'off'; } catch (_) { return true; } }
export function setWakeOn(on) { try { localStorage.setItem(WAKE_KEY, on ? 'on' : 'off'); } catch (_) {} }

// letters, digits, spaces, ' and - only (drops emoji prefixes like "🌸 Nova")
export function cleanName(raw) { return String(raw || '').replace(/[^\p{L}\p{N} '-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40); }

function wordPat(w) {
    if (/^droplet$/i.test(w)) return 'drop[\\s-]?lets?';   // whisper writes "drop let" / "droplets"
    return w.replace(/'/g, "'?").replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "(?:'?s)?";   // "Nova's" / "Novas" too
}

const cache = new Map();
export function wakeRegex(name) {
    const n = cleanName(name); if (!n) return null;
    if (cache.has(n)) return cache.get(n);
    const words = n.split(/[\s-]+/).filter(Boolean);
    const full = words.map(wordPat).join('[\\s-]*');
    const alts = words.length > 1 ? '(?:' + full + '|' + wordPat(words[0]) + ')' : full;   // "Nova Lee" or just "Nova"
    const re = new RegExp('^\\s*(?:(?:hey|hi|ok|okay)[\\s,.!]+)?' + alts + '(?![\\p{L}\\p{N}])[\\s,.:;!?-]*', 'iu');
    cache.set(n, re);
    return re;
}

// text after the wake word, or null when the text does not start with it
export function matchWakeWord(text, name) {
    const re = wakeRegex(name); const s = String(text || '');
    const m = re && s.match(re);
    return m ? s.slice(m[0].length).trim() : null;
}

// The gate both apps call before their own command handling.
//   opts.isCmd(text)   -> true for a voice command that must work without the wake word
//   opts.isNoise(text) -> true when the words after the wake word are empty / noise
//   opts.always        -> require the wake word whatever the device setting says (console, L 2026-12-15: wake word is the only mode)
// Returns { ok: true, text } (send/handle this text) or { ok: false, why: 'nowake' | 'empty' } (drop it, keep listening).
export function wakeFilter(text, name, opts = {}) {
    const s = String(text || '').trim();
    if ((!opts.always && !isWakeOn()) || !cleanName(name)) return { ok: true, text: s };
    const rest = matchWakeWord(s, name);
    if (rest === null) return (opts.isCmd && opts.isCmd(s)) ? { ok: true, text: s } : { ok: false, why: 'nowake' };
    if (!rest || (opts.isNoise && opts.isNoise(rest))) return { ok: false, why: 'empty' };
    return { ok: true, text: rest.charAt(0).toUpperCase() + rest.slice(1) };
}
