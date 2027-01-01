-- Données entièrement fictives pour une base de démonstration.
-- À utiliser après schema.sql dans une base de test vide.
BEGIN;

INSERT INTO mon_deen.profiles (user_id, display_name) VALUES
    ('11111111-1111-4111-8111-111111111111', 'Profil démo A'),
    ('22222222-2222-4222-8222-222222222222', 'Profil démo B')
ON CONFLICT DO NOTHING;

INSERT INTO mon_deen.user_settings (user_id, school, asr_shadow) VALUES
    ('11111111-1111-4111-8111-111111111111', 'hanafi', 2),
    ('22222222-2222-4222-8222-222222222222', 'shafii', 1)
ON CONFLICT DO NOTHING;

INSERT INTO mon_deen.prayer_records
    (user_id, prayer_date, prayer_name, status) VALUES
    ('11111111-1111-4111-8111-111111111111', '2026-12-22', 'fajr', 'repaid'),
    ('11111111-1111-4111-8111-111111111111', '2026-12-22', 'dhuhr', 'done'),
    ('11111111-1111-4111-8111-111111111111', '2026-12-23', 'asr', 'owed'),
    ('22222222-2222-4222-8222-222222222222', '2026-12-22', 'fajr', 'done'),
    ('22222222-2222-4222-8222-222222222222', '2026-12-23', 'isha', 'exempt')
ON CONFLICT DO NOTHING;

INSERT INTO mon_deen.fasting_records (user_id, fast_date, status) VALUES
    ('11111111-1111-4111-8111-111111111111', '2026-12-22', 'done'),
    ('11111111-1111-4111-8111-111111111111', '2026-12-23', 'planned'),
    ('22222222-2222-4222-8222-222222222222', '2026-12-24', 'notDone')
ON CONFLICT DO NOTHING;

COMMIT;
