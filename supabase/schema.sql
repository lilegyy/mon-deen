-- Modèle de données de démonstration Mon Deen.
-- Ne configure aucun compte, accès distant ou mécanisme de synchronisation.
-- À examiner avant toute utilisation avec des données personnelles.
BEGIN;

CREATE SCHEMA IF NOT EXISTS mon_deen;

CREATE TABLE mon_deen.profiles (
    user_id UUID PRIMARY KEY,
    display_name TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE mon_deen.prayer_records (
    user_id UUID NOT NULL REFERENCES mon_deen.profiles(user_id),
    prayer_date DATE NOT NULL,
    prayer_name TEXT NOT NULL CHECK (
        prayer_name IN ('fajr', 'dhuhr', 'asr', 'maghrib', 'isha')
    ),
    status TEXT NOT NULL CHECK (status IN ('done', 'owed', 'repaid', 'exempt')),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ,
    revision BIGINT NOT NULL DEFAULT 1 CHECK (revision > 0),
    PRIMARY KEY (user_id, prayer_date, prayer_name)
);

CREATE TABLE mon_deen.fasting_records (
    user_id UUID NOT NULL REFERENCES mon_deen.profiles(user_id),
    fast_date DATE NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('planned', 'done', 'notDone')),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ,
    revision BIGINT NOT NULL DEFAULT 1 CHECK (revision > 0),
    PRIMARY KEY (user_id, fast_date)
);

CREATE TABLE mon_deen.user_settings (
    user_id UUID PRIMARY KEY REFERENCES mon_deen.profiles(user_id),
    school TEXT NOT NULL DEFAULT 'hanafi'
        CHECK (school IN ('hanafi', 'maliki', 'shafii', 'hanbali')),
    latitude DOUBLE PRECISION NOT NULL DEFAULT 48.8566
        CHECK (latitude BETWEEN -90 AND 90),
    longitude DOUBLE PRECISION NOT NULL DEFAULT 2.3522
        CHECK (longitude BETWEEN -180 AND 180),
    time_zone TEXT NOT NULL DEFAULT 'Europe/Paris',
    fajr_angle NUMERIC NOT NULL DEFAULT 15 CHECK (fajr_angle BETWEEN 1 AND 30),
    fasting_angle NUMERIC NOT NULL DEFAULT 18 CHECK (fasting_angle BETWEEN 1 AND 30),
    isha_angle NUMERIC NOT NULL DEFAULT 18 CHECK (isha_angle BETWEEN 1 AND 30),
    isha_end_angle NUMERIC NOT NULL DEFAULT 15 CHECK (isha_end_angle BETWEEN 1 AND 30),
    asr_shadow INTEGER NOT NULL DEFAULT 2 CHECK (asr_shadow IN (1, 2)),
    dhuhr_offset INTEGER NOT NULL DEFAULT 1 CHECK (dhuhr_offset BETWEEN 0 AND 30),
    maghrib_offset INTEGER NOT NULL DEFAULT 0 CHECK (maghrib_offset BETWEEN 0 AND 30),
    isha_preferred_fraction NUMERIC NOT NULL DEFAULT 0.5
        CHECK (isha_preferred_fraction BETWEEN 0 AND 1),
    hijri_calendar TEXT NOT NULL DEFAULT 'umalqura'
        CHECK (hijri_calendar IN ('umalqura', 'civil')),
    hijri_offset INTEGER NOT NULL DEFAULT 0 CHECK (hijri_offset BETWEEN -2 AND 2),
    reminders_enabled BOOLEAN NOT NULL DEFAULT false,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    revision BIGINT NOT NULL DEFAULT 1 CHECK (revision > 0)
);

CREATE FUNCTION mon_deen.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at := clock_timestamp();
    RETURN NEW;
END;
$$;

CREATE FUNCTION mon_deen.bump_revision()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at := clock_timestamp();
    NEW.revision := OLD.revision + 1;
    RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_updated BEFORE UPDATE ON mon_deen.profiles
    FOR EACH ROW EXECUTE FUNCTION mon_deen.touch_updated_at();
CREATE TRIGGER prayers_updated BEFORE UPDATE ON mon_deen.prayer_records
    FOR EACH ROW EXECUTE FUNCTION mon_deen.bump_revision();
CREATE TRIGGER fasting_updated BEFORE UPDATE ON mon_deen.fasting_records
    FOR EACH ROW EXECUTE FUNCTION mon_deen.bump_revision();
CREATE TRIGGER settings_updated BEFORE UPDATE ON mon_deen.user_settings
    FOR EACH ROW EXECUTE FUNCTION mon_deen.bump_revision();

COMMIT;
