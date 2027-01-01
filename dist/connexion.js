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
        message = '',
        busy = false,
        toastTimer = null;

    const DELAI_MAX = 15000;

    const labels = {
        idle: 'Synchronisé.',
        pending: 'Envoi en cours…',
        offline: 'Hors connexion : envoi au retour du réseau.',
        conflict: 'Des versions diffèrent : choisis dans les réglages des horaires.'
    };

    function set(el, text) { if (el && el.textContent !== text) el.textContent = text; }

    // Notification en bas à droite.
    function notify(text, isError) {
        let el = document.querySelector('#account-toast');
        if (!el) {
            el = document.createElement('div');
            el.id = 'account-toast';
            document.body.append(el);
        }
        el.setAttribute('role', isError ? 'alert' : 'status');
        el.className = 'account-toast' + (isError ? ' is-error' : '');
        el.textContent = text;
        el.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => { el.hidden = true; }, isError ? 8000 : 4000);
    }

    function fail(text) { say(text);
        notify(text, true); }

    function explain(error) {
        if (navigator.onLine === false) return 'Pas de connexion Internet. Vérifie ton réseau puis réessaie.';
        if (error.code === 'TIMEOUT') return 'Aucune réponse du serveur (paquet perdu ?). Réessaie dans un instant.';
        if (error.name === 'AuthRetryableFetchError' || /fetch|network|load failed/i.test(error.message))
            return 'Serveur injoignable : réseau instable, paquet perdu ou service indisponible.';
        const known = {
            invalid_credentials: 'E-mail ou mot de passe incorrect.',
            email_not_confirmed: 'E-mail pas encore confirmé : clique sur le lien reçu par e-mail.',
            user_already_exists: 'Un compte existe déjà avec cet e-mail. Passe sur « Connexion ».',
            email_exists: 'Un compte existe déjà avec cet e-mail. Passe sur « Connexion ».',
            weak_password: 'Mot de passe trop faible : choisis-en un plus long et plus varié.',
            email_address_invalid: 'Cette adresse e-mail est refusée. Vérifie-la.',
            signup_disabled: 'Les inscriptions sont désactivées sur le serveur.',
            over_request_rate_limit: 'Trop d’essais. Patiente quelques minutes.',
            over_email_send_rate_limit: 'Trop d’e-mails envoyés. Patiente avant de réessayer.'
        };
        return known[error.code] || 'Échec : ' + error.message;
    }

    function withTimeout(promise) {
        let timer;
        const limit = new Promise((_, reject) => {
            timer = setTimeout(() => reject(Object.assign(new Error('Délai dépassé'), { code: 'TIMEOUT' })), DELAI_MAX);
        });
        return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
    }

    function goHome(text) {
        message = '';
        location.hash = '#home';
        notify(text);
    }

    function paint() {
        const button = main.querySelector('.account-submit');
        if (!button) return;
        button.disabled = busy;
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

    function stop() { engine ?.stop();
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
        if (!mail || !main.querySelector('#account-email').validity.valid) { fail('Saisis une adresse e-mail valide.'); return; }
        if (!password) { fail('Saisis ton mot de passe.'); return; }
        if (signup && password.length < 8) { fail('Le mot de passe doit contenir au moins 8 caractères.'); return; }
        if (navigator.onLine === false) { fail(explain({ message: '' })); return; }
        say('Patiente…');
        const { data, error } = await withTimeout(signup ?
            client.auth.signUp({ email: mail, password }) :
            client.auth.signInWithPassword({ email: mail, password }));
        if (error) { fail(explain(error)); return; }
        // Avec la confirmation par e-mail, Supabase masque un compte existant par une liste vide.
        if (signup && data.user?.identities?.length === 0) { fail(explain({ code: 'user_already_exists' })); return; }
        const owner = localStorage.getItem(OWNER);
        if (data.session && owner && owner !== data.user.id) {
            await client.auth.signOut();
            fail('Cet appareil est déjà lié à un autre compte.');
            return;
        }
        if (!signup) goHome('Bonjour !');
        else goHome(data.session ? 'Bienvenue !' : 'Bienvenue ! Confirme ton e-mail avant de te connecter.');
    }

    function trySubmit() {
        if (busy) return;
        if (!client) {
            fail(navigator.onLine === false ? explain({ message: '' }) :
                'Le service de connexion n’a pas pu se charger. Recharge la page.');
            return;
        }
        busy = true;
        paint();
        submit()
            .catch(err => fail(explain(err)))
            .finally(() => { busy = false;
                paint(); });
    }

    main.addEventListener('click', e => {
        if (e.target.closest('[data-account-mode]')) message = '';
        if (e.target.closest('.account-submit')) trySubmit();
    });
    main.addEventListener('keydown', e => {
        if (e.key === 'Enter' && e.target.closest('.account-field input')) { e.preventDefault();
            trySubmit(); }
    });
    new MutationObserver(paint).observe(main, { childList: true, subtree: true });
    client ?.auth.onAuthStateChange((event, session) => {
        // Différé : évite d’appeler Supabase depuis son propre rappel.
        setTimeout(() => { if (session) start(session.user);
            else { stop();
                paint(); } }, 0);
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) engine ?.flush(); });
    paint();
})();