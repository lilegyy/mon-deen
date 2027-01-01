// Synchronisation de la progression (leçons, favoris, quiz, cartes, notes, noms, école, thème).
(function(root) {
    'use strict';
    const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
    const sort = v => isMap(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sort(v[k])])) : v;
    const same = (a, b) => JSON.stringify(sort(a)) === JSON.stringify(sort(b));
    const MAPS = ['completed', 'bookmarks', 'quiz', 'cards', 'notes', 'names'];

    // Fusion à trois versions : ce qui a changé ici depuis le dernier échange l'emporte, sinon la version en ligne.
    function pick(base, local, remote) { return same(local, base) ? remote : local; }

    function merge(base, local, remote) {
        if (!remote) return local;
        const out = { ...remote };
        for (const key of Object.keys(local)) {
            if (!MAPS.includes(key)) { out[key] = pick(base[key], local[key], remote[key] === undefined ? local[key] : remote[key]); continue; }
            const b = base[key] || {}, l = local[key] || {}, r = remote[key] || {};
            out[key] = {};
            for (const id of new Set([...Object.keys(l), ...Object.keys(r)])) {
                // Sans historique commun, une entrée présente d'un seul côté est conservée.
                const value = b[id] === undefined ? (r[id] !== undefined ? r[id] : l[id]) : pick(b[id], l[id], r[id]);
                if (value !== undefined) out[key][id] = value;
            }
        }
        return out;
    }

    function create(client, userId, app, onError) {
        const BASE = 'mon-deen-sync-base:' + userId;
        const table = () => client.schema('mon_deen').from('app_state');
        let active = false, running = false, again = false, timer = null, poll = null;

        const check = result => { if (result.error) throw result.error; return result.data; };
        const readBase = () => { try { return JSON.parse(localStorage.getItem(BASE)) || app.emptyProgress(); } catch { return app.emptyProgress(); } };

        async function cycle() {
            const row = check(await table().select('data,revision').eq('user_id', userId).maybeSingle());
            if (!active) return;
            const base = readBase(), sent = app.getProgress();
            const merged = merge(base, sent, row && row.data);
            if (!row) check(await table().insert({ user_id: userId, data: merged }));
            else if (!same(merged, row.data)) {
                const updated = check(await table().update({ data: merged }).eq('user_id', userId).eq('revision', row.revision).select('revision'));
                if (!updated.length) { again = true; return; } // un autre appareil a écrit entre-temps
            }
            if (!active) return;
            // Garde ce qui a été modifié pendant l'échange.
            const now = app.getProgress(), final = merge(sent, now, merged);
            localStorage.setItem(BASE, JSON.stringify(merged));
            if (!same(final, now)) app.applyProgress(final);
            if (!same(final, merged)) again = true;
        }

        async function flush() {
            if (!active) return;
            if (running) { again = true; return; }
            running = true;
            try { await cycle(); onError(null); }
            catch (error) { again = false; onError(error); }
            finally {
                running = false;
                if (again) { again = false; schedule(); }
            }
        }
        function schedule() { clearTimeout(timer);
            timer = setTimeout(flush, 1500); }

        return {
            start() {
                active = true;
                root.addEventListener('deen-progress-change', schedule);
                root.addEventListener('online', flush);
                poll = setInterval(flush, 30000);
                flush();
            },
            stop() {
                active = false;
                clearTimeout(timer);
                clearInterval(poll);
                root.removeEventListener('deen-progress-change', schedule);
                root.removeEventListener('online', flush);
            },
            flush
        };
    }
    root.DEEN_PROGRESS_SYNC = { create, merge };
})(globalThis);
