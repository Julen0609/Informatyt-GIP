-- Migration : Sécurisation de la concurrence pour Magic Tickets et Magic Interventions
-- Date : 2026-11-10
-- Résout le bug SQLSTATE 23505 (duplicate key value violates unique constraint "temp_client_stats_processing_pkey")

CREATE OR REPLACE FUNCTION recalculate_fifo_for_client(p_client_id UUID)
RETURNS void
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_inter          RECORD;
    v_ticket_row     RECORD;
    v_day            RECORD;
    v_curr_state     JSONB;
    v_pending        NUMERIC(10,2);
    v_mr             INTEGER;
    v_prev_pending   NUMERIC(10,2);
    v_prev_mr        INTEGER;
    v_to_alloc       INTEGER;
    v_used           INTEGER;
    v_rem            INTEGER;
    i                INTEGER;
    v_state_item     JSONB;
    v_debt           INTEGER;
    v_ticket_mr      INTEGER;
    v_prorata        NUMERIC(10,2);
    v_latest_ticket_id UUID;
    
    -- Pour le calcul en RAM des deltas dettes/débiteurs
    v_curr_debt      INTEGER;
    v_prev_debt      INTEGER := 0;
    v_curr_indebted  INTEGER;
    v_prev_indebted  INTEGER := 0;
    v_delta_dette    INTEGER;
    v_delta_debiteurs INTEGER;
BEGIN
    -- 0. Verrou transactionnel exclusif par client pour empêcher les collisions lors d'écritures simultanées (ex: Ticket + Intervention sur la même intervention)
    PERFORM pg_advisory_xact_lock(hashtext(p_client_id::text));

    -- Nettoyage des statistiques de travail temporaires pour ce client
    DELETE FROM temp_client_stats_processing WHERE client_id = p_client_id;

    -- A. Reset d'expiration des magic_tickets dépassés (minutes_restantes = 0)
    UPDATE magic_tickets 
    SET minutes_restantes = 0 
    WHERE client_id = p_client_id 
      AND date_expiration <= NOW() 
      AND minutes_restantes > 0;

    -- B. Nettoyage des usages de magic_tickets liés à ce client et reset minutes
    DELETE FROM intervention_ticket_usage 
    WHERE intervention_id IN (SELECT id FROM magic_interventions WHERE client_id = p_client_id);
    
    UPDATE magic_tickets 
    SET minutes_restantes = minutes_achetees 
    WHERE client_id = p_client_id 
      AND (date_expiration IS NULL OR date_expiration > NOW());

    -- C. Reconstruction du FIFO Physique (intervention_ticket_usage)
    -- Exclure les interventions offertes (est_offerte = TRUE) pour ne pas consommer les tickets
    FOR v_inter IN (
        SELECT id, duree_minutes, date_inter 
        FROM magic_interventions 
        WHERE client_id = p_client_id 
          AND est_offerte IS NOT TRUE 
        ORDER BY date_inter ASC
    ) LOOP
        v_to_alloc := v_inter.duree_minutes;
        FOR v_ticket_row IN (
            SELECT id, minutes_restantes 
            FROM magic_tickets 
            WHERE client_id = p_client_id 
              AND minutes_restantes > 0 
              AND (date_expiration IS NULL OR date_expiration > v_inter.date_inter)
            ORDER BY date_achat ASC
        ) LOOP
            EXIT WHEN v_to_alloc <= 0;
            v_used := LEAST(v_to_alloc, v_ticket_row.minutes_restantes);
            INSERT INTO intervention_ticket_usage (intervention_id, ticket_id, minutes_utilisees) 
            VALUES (v_inter.id, v_ticket_row.id, v_used);
            UPDATE magic_tickets SET minutes_restantes = minutes_restantes - v_used WHERE id = v_ticket_row.id;
            v_to_alloc := v_to_alloc - v_used;
        END LOOP;
    END LOOP;

    -- D. Préparation de la table de travail persistante en RAM
    -- 1. Achats de tickets avec clause ON CONFLICT pour robustesse maximale
    INSERT INTO temp_client_stats_processing (client_id, date_stat, ca_genere, ca_normal, ca_trsh, minutes_achetees)
    SELECT
        p_client_id,
        (date_achat AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Paris')::DATE,
        SUM(prix),
        SUM(CASE WHEN is_trsh IS NOT TRUE THEN prix ELSE 0 END),
        SUM(CASE WHEN is_trsh IS TRUE THEN prix ELSE 0 END),
        SUM(minutes_achetees)
    FROM magic_tickets
    WHERE client_id = p_client_id
    GROUP BY (date_achat AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Paris')::DATE
    ON CONFLICT (client_id, date_stat) DO UPDATE SET
        ca_genere        = EXCLUDED.ca_genere,
        ca_normal        = EXCLUDED.ca_normal,
        ca_trsh          = EXCLUDED.ca_trsh,
        minutes_achetees = EXCLUDED.minutes_achetees;

    -- 2. Consommation (Interventions - offertes ou non, comptabilisées dans les minutes produites)
    INSERT INTO temp_client_stats_processing (client_id, date_stat, minutes_consommees, interventions_count)
    SELECT
        p_client_id,
        (date_inter AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Paris')::DATE,
        SUM(duree_minutes),
        COUNT(*)
    FROM magic_interventions
    WHERE client_id = p_client_id
    GROUP BY (date_inter AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Paris')::DATE
    ON CONFLICT (client_id, date_stat) DO UPDATE SET
        minutes_consommees  = EXCLUDED.minutes_consommees,
        interventions_count = EXCLUDED.interventions_count;

    -- 3. Jalons d'expiration
    INSERT INTO temp_client_stats_processing (client_id, date_stat)
    SELECT
        p_client_id,
        (date_expiration AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Paris')::DATE
    FROM magic_tickets
    WHERE client_id = p_client_id 
      AND date_expiration IS NOT NULL 
      AND (date_expiration AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Paris')::DATE <= CURRENT_DATE
    ON CONFLICT (client_id, date_stat) DO NOTHING;

    -- E. Simulation du FIFO séquentiel en RAM
    v_curr_state     := '[]'::JSONB;
    v_mr             := 0;
    v_pending        := 0;

    FOR v_day IN (
        SELECT date_stat, ca_genere, ca_normal, ca_trsh, minutes_achetees, minutes_consommees, interventions_count
        FROM temp_client_stats_processing
        WHERE client_id = p_client_id
        ORDER BY date_stat ASC
    ) LOOP
        v_prev_pending := v_pending;
        v_prev_mr := v_mr;

        -- 1. Intégrer les nouveaux tickets achetés à cette date
        FOR v_ticket_row IN (
            SELECT id, minutes_achetees, prix, date_expiration
            FROM magic_tickets
            WHERE client_id = p_client_id 
              AND (date_achat AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Paris')::DATE = v_day.date_stat
            ORDER BY date_achat ASC
        ) LOOP
            v_curr_state := v_curr_state || jsonb_build_object(
                'id', v_ticket_row.id,
                'mr', v_ticket_row.minutes_achetees,
                'exp', (v_ticket_row.date_expiration AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Paris')::DATE
            );
        END LOOP;

        -- 2. Traiter les expirations de tickets à cette date
        IF jsonb_array_length(v_curr_state) > 0 THEN
            FOR i IN 0 .. jsonb_array_length(v_curr_state) - 1 LOOP
                v_state_item := v_curr_state->i;
                IF (v_state_item->>'exp') IS NOT NULL AND (v_state_item->>'exp')::DATE <= v_day.date_stat THEN
                    v_curr_state := jsonb_set(v_curr_state, ARRAY[i::text, 'mr'], '0'::jsonb);
                END IF;
            END LOOP;
        END IF;

        -- 3. Consommation séquentielle des minutes de cette date
        v_to_alloc := v_day.minutes_consommees;
        IF v_to_alloc > 0 AND jsonb_array_length(v_curr_state) > 0 THEN
            FOR i IN 0 .. jsonb_array_length(v_curr_state) - 1 LOOP
                EXIT WHEN v_to_alloc <= 0;
                v_state_item := v_curr_state->i;
                v_rem := (v_state_item->>'mr')::INTEGER;
                IF v_rem > 0 THEN
                    v_used := LEAST(v_to_alloc, v_rem);
                    v_curr_state := jsonb_set(v_curr_state, ARRAY[i::text, 'mr'], to_jsonb(v_rem - v_used));
                    v_to_alloc := v_to_alloc - v_used;
                END IF;
            END LOOP;
        END IF;

        -- Solde net cumulé
        v_mr := v_mr + v_day.minutes_achetees - v_day.minutes_consommees;

        -- 4. Valorisation financière du stock restant
        v_pending := 0;
        IF jsonb_array_length(v_curr_state) > 0 THEN
            FOR i IN 0 .. jsonb_array_length(v_curr_state) - 1 LOOP
                v_state_item := v_curr_state->i;
                v_rem := (v_state_item->>'mr')::INTEGER;
                IF v_rem > 0 THEN
                    SELECT (v_rem::numeric * (prix / minutes_achetees::numeric))
                    INTO v_used
                    FROM magic_tickets
                    WHERE id = (v_state_item->>'id')::uuid;
                    v_pending := v_pending + COALESCE(v_used, 0);
                END IF;
            END LOOP;
        END IF;

        -- 5. Deltas dette/débiteurs
        v_curr_debt := ABS(LEAST(v_mr, 0));
        v_curr_indebted := CASE WHEN v_mr < 0 THEN 1 ELSE 0 END;
        v_delta_dette := v_curr_debt - v_prev_debt;
        v_delta_debiteurs := v_curr_indebted - v_prev_indebted;

        UPDATE temp_client_stats_processing SET
            pending_total     = ROUND(COALESCE(v_pending - v_prev_pending, 0), 2),
            minutes_restantes = COALESCE(v_mr - v_prev_mr, 0),
            ticket_states     = v_curr_state,
            delta_dette       = v_delta_dette,
            delta_debiteurs   = v_delta_debiteurs
        WHERE client_id = p_client_id AND date_stat = v_day.date_stat;

        v_prev_debt := v_curr_debt;
        v_prev_indebted := v_curr_indebted;
    END LOOP;

    -- F. Mise à jour de magic_dashboard_entreprise_stats
    INSERT INTO magic_dashboard_entreprise_stats (
        date_stat,
        ca_total,
        ca_normal,
        ca_trsh,
        minutes_consommees,
        interventions_count,
        pending_total,
        minutes_restantes,
        total_dette_minutes,
        nb_clients_endettes
    )
    WITH old_client_stats AS (
        SELECT
            date_stat,
            ca_genere,
            ca_normal,
            ca_trsh,
            minutes_consommees,
            interventions_count,
            pending_total,
            minutes_restantes,
            ABS(LEAST(cum_minutes, 0)) - ABS(LEAST(COALESCE(LAG(cum_minutes) OVER (ORDER BY date_stat ASC), 0), 0)) AS delta_dette,
            (CASE WHEN cum_minutes < 0 THEN 1 ELSE 0 END) - (CASE WHEN COALESCE(LAG(cum_minutes) OVER (ORDER BY date_stat ASC), 0) < 0 THEN 1 ELSE 0 END) AS delta_debiteurs
        FROM (
            SELECT
                date_stat,
                ca_genere,
                ca_normal,
                ca_trsh,
                minutes_consommees,
                interventions_count,
                pending_total,
                minutes_restantes,
                SUM(minutes_restantes) OVER (ORDER BY date_stat ASC) AS cum_minutes
            FROM magic_dashboard_client_stats
            WHERE client_id = p_client_id
        ) sub
    )
    SELECT
        COALESCE(t.date_stat, o.date_stat) AS date_stat,
        COALESCE(t.ca_genere, 0) - COALESCE(o.ca_genere, 0),
        COALESCE(t.ca_normal, 0) - COALESCE(o.ca_normal, 0),
        COALESCE(t.ca_trsh, 0) - COALESCE(o.ca_trsh, 0),
        COALESCE(t.minutes_consommees, 0) - COALESCE(o.minutes_consommees, 0),
        COALESCE(t.interventions_count, 0) - COALESCE(o.interventions_count, 0),
        COALESCE(t.pending_total, 0) - COALESCE(o.pending_total, 0),
        COALESCE(t.minutes_restantes, 0) - COALESCE(o.minutes_restantes, 0),
        COALESCE(t.delta_dette, 0) - COALESCE(o.delta_dette, 0),
        COALESCE(t.delta_debiteurs, 0) - COALESCE(o.delta_debiteurs, 0)
    FROM temp_client_stats_processing t
    FULL OUTER JOIN old_client_stats o ON o.date_stat = t.date_stat
    WHERE (t.client_id IS NULL OR t.client_id = p_client_id) AND (
          COALESCE(t.ca_genere, 0) != COALESCE(o.ca_genere, 0)
       OR COALESCE(t.ca_normal, 0) != COALESCE(o.ca_normal, 0)
       OR COALESCE(t.ca_trsh, 0) != COALESCE(o.ca_trsh, 0)
       OR COALESCE(t.minutes_consommees, 0) != COALESCE(o.minutes_consommees, 0)
       OR COALESCE(t.interventions_count, 0) != COALESCE(o.interventions_count, 0)
       OR COALESCE(t.pending_total, 0) != COALESCE(o.pending_total, 0)
       OR COALESCE(t.minutes_restantes, 0) != COALESCE(o.minutes_restantes, 0)
       OR COALESCE(t.delta_dette, 0) != COALESCE(o.delta_dette, 0)
       OR COALESCE(t.delta_debiteurs, 0) != COALESCE(o.delta_debiteurs, 0)
    )
    ON CONFLICT (date_stat) DO UPDATE SET
        ca_total = COALESCE(magic_dashboard_entreprise_stats.ca_total, 0) + EXCLUDED.ca_total,
        ca_normal = COALESCE(magic_dashboard_entreprise_stats.ca_normal, 0) + EXCLUDED.ca_normal,
        ca_trsh = COALESCE(magic_dashboard_entreprise_stats.ca_trsh, 0) + EXCLUDED.ca_trsh,
        minutes_consommees = COALESCE(magic_dashboard_entreprise_stats.minutes_consommees, 0) + EXCLUDED.minutes_consommees,
        interventions_count = COALESCE(magic_dashboard_entreprise_stats.interventions_count, 0) + EXCLUDED.interventions_count,
        pending_total = COALESCE(magic_dashboard_entreprise_stats.pending_total, 0) + EXCLUDED.pending_total,
        minutes_restantes = COALESCE(magic_dashboard_entreprise_stats.minutes_restantes, 0) + EXCLUDED.minutes_restantes,
        total_dette_minutes = COALESCE(magic_dashboard_entreprise_stats.total_dette_minutes, 0) + EXCLUDED.total_dette_minutes,
        nb_clients_endettes = COALESCE(magic_dashboard_entreprise_stats.nb_clients_endettes, 0) + EXCLUDED.nb_clients_endettes;

    -- G. Synchronisation vers magic_dashboard_client_stats
    DELETE FROM magic_dashboard_client_stats dcs
    WHERE dcs.client_id = p_client_id
      AND NOT EXISTS (
          SELECT 1 FROM temp_client_stats_processing tcs 
          WHERE tcs.client_id = p_client_id AND tcs.date_stat = dcs.date_stat
      );

    INSERT INTO magic_dashboard_client_stats (
        client_id, 
        date_stat, 
        ca_genere, 
        ca_normal, 
        ca_trsh, 
        minutes_achetees, 
        minutes_consommees, 
        interventions_count, 
        pending_total, 
        minutes_restantes, 
        ticket_states
    )
    SELECT
        p_client_id,
        tcs.date_stat,
        tcs.ca_genere,
        tcs.ca_normal,
        tcs.ca_trsh,
        tcs.minutes_achetees,
        tcs.minutes_consommees,
        tcs.interventions_count,
        tcs.pending_total,
        tcs.minutes_restantes,
        tcs.ticket_states
    FROM temp_client_stats_processing tcs
    WHERE tcs.client_id = p_client_id
    ON CONFLICT (client_id, date_stat) DO UPDATE SET
        ca_genere = EXCLUDED.ca_genere,
        ca_normal = EXCLUDED.ca_normal,
        ca_trsh = EXCLUDED.ca_trsh,
        minutes_achetees = EXCLUDED.minutes_achetees,
        minutes_consommees = EXCLUDED.minutes_consommees,
        interventions_count = EXCLUDED.interventions_count,
        pending_total = EXCLUDED.pending_total,
        minutes_restantes = EXCLUDED.minutes_restantes,
        ticket_states = EXCLUDED.ticket_states
    WHERE magic_dashboard_client_stats.ca_genere IS DISTINCT FROM EXCLUDED.ca_genere
       OR magic_dashboard_client_stats.ca_normal IS DISTINCT FROM EXCLUDED.ca_normal
       OR magic_dashboard_client_stats.ca_trsh IS DISTINCT FROM EXCLUDED.ca_trsh
       OR magic_dashboard_client_stats.minutes_achetees IS DISTINCT FROM EXCLUDED.minutes_achetees
       OR magic_dashboard_client_stats.minutes_consommees IS DISTINCT FROM EXCLUDED.minutes_consommees
       OR magic_dashboard_client_stats.interventions_count IS DISTINCT FROM EXCLUDED.interventions_count
       OR magic_dashboard_client_stats.pending_total IS DISTINCT FROM EXCLUDED.pending_total
       OR magic_dashboard_client_stats.minutes_restantes IS DISTINCT FROM EXCLUDED.minutes_restantes
       OR magic_dashboard_client_stats.ticket_states IS DISTINCT FROM EXCLUDED.ticket_states;

    -- H. Mettre à jour les totaux résumés du client dans la table clients
    UPDATE clients SET 
        total_minutes_achetees = COALESCE((SELECT SUM(minutes_achetees) FROM magic_tickets WHERE client_id = p_client_id), 0),
        total_minutes_consommees = COALESCE((SELECT SUM(duree_minutes) FROM magic_interventions WHERE client_id = p_client_id), 0),
        ca_total = COALESCE((SELECT SUM(prix) FROM magic_tickets WHERE client_id = p_client_id), 0),
        nombre_interventions = COALESCE((SELECT COUNT(*) FROM magic_interventions WHERE client_id = p_client_id), 0),
        solde_restant_minutes = COALESCE((SELECT SUM(minutes_restantes) FROM magic_dashboard_client_stats WHERE client_id = p_client_id), 0)
    WHERE id = p_client_id;
END;
$$ LANGUAGE plpgsql;
