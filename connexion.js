// Connexion Supabase et démarrage de la synchronisation des pratiques.
(function() {
    'use strict';
    // À remplir avec les valeurs de ton projet. Jamais de clé « secret » ou « service_role ».
    const URL_PROJET = 'https://cuywowglihiprdmcksbm.supabase.co';
    const CLE_PUBLIQUE = 'sb_publishable_Vy3JOdnks1XZ0EvYlDim5A_T4xuTrJ6';
    const OWNER = 'mon-deen-sync-user';

    const main = document.querySelector('#main');
    const configured = !URL_PROJET.includes('TON-PROJET') && !CLE_PUBLIQUE.startsWith('TA_');
    const client = configured && window.supabase ? window.supabase.createClient(URL_PROJET, CLE_PUBLIQUE) : null;
    let engine = null,
        userId = null,
        email = '',
        message = '';

    const labels = {
        idle: 'Synchronisé.',
        pending: 'Envoi en cours…',
        offline: 'Hors connexion : envoi au retour du réseau.',
        conflict: 'Des versions diffèrent : choisis dans les réglages des horaires.'
    };

    function set(el, text) { if (el && el.textContent !== text) el.textContent = text; }

    function paint() {
        const button = main.querySelector('.account-submit');
        if (!button) return;
        button.disabled = !client;
        if (userId) {
            set(button, 'Se déconnecter');
            set(main.querySelector('.account-form h1'), 'Connecté');
        }
        main.querySelectorAll('.account-switch,.account-field,.email-format-message')
            .forEach(el => { el.hidden = !!userId; });
        set(main.querySelector('.account-disclaimer'), !configured ? 'Synchronisation non configurée.' :
            !client ? 'Connexion indisponible : rouvre l’application avec Internet.' :
            userId ? email + ' · ' + (message || 'Synchronisation…') : message);
    }

    function say(text) { message = text;
        paint(); }

    function stop() { engine ? .stop();
        engine = null;
        userId = null;
        email = ''; }

    function start(user) {
        if (userId === user.id) return;
        stop();
        // La file locale appartient à un seul compte.
        const owner = localStorage.getItem(OWNER);
        if (owner && owner !== user.id) {
            say('Cet appareil est déjà lié à un autre compte.');
            client.auth.signOut();
            return;
        }
        localStorage.setItem(OWNER, user.id);
        userId = user.id;
        email = user.email || '';
        const transport = window.DEEN_SUPABASE_TRANSPORT.createSupabaseTransport(client, { userId });
        engine = window.DEEN_SYNC.createSync(window.DEEN_PRACTICE_STORE, transport, {
            onStatus: (status, error) => say(status === 'error' ? 'Erreur : ' + error.message : labels[status])
        });
        engine.start();
        paint();
    }

    async function submit() {
        if (userId) { stop();
            message = '';
            await client.auth.signOut();
            location.reload(); return; }
        const mail = main.querySelector('#account-email').value.trim();
        const password = main.querySelector('input[type="password"]').value;
        const signup = main.querySelector('[data-account-mode="signup"]').getAttribute('aria-pressed') === 'true';
        if (!mail || password.length < 8) { say('Saisis ton e-mail et un mot de passe de 8 caractères minimum.'); return; }
        say('Patiente…');
        const { data, error } = signup
            ?
            await client.auth.signUp({ email: mail, password }) :
            await client.auth.signInWithPassword({ email: mail, password });
        if (error) say(error.message);
        else if (!data.session) say('Confirme ton e-mail, puis connecte-toi ici.');
    }

    main.addEventListener('click', e => { if (client && e.target.closest('.account-submit')) submit().catch(err => say(err.message)); });
    new MutationObserver(paint).observe(main, { childList: true, subtree: true });
    client ? .auth.onAuthStateChange((event, session) => {
        // Différé : évite d’appeler Supabase depuis son propre rappel.
        setTimeout(() => { if (session) start(session.user);
            else { stop();
                paint(); } }, 0);
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) engine ? .flush(); });
    paint();
})();