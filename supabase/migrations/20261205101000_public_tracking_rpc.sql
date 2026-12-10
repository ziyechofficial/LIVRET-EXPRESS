-- ============================================================================
-- Migration 0010 : Code de suivi public non séquentiel et fonction RPC
-- sécurisée pour la consultation anonyme (/suivi/[code])
-- ============================================================================

-- Génère un code de suivi aléatoire cryptographique non séquentiel
-- Format : LE-XXXX-XXXX-XXXX (alphabet alphanumérique sans caractères ambigus)
CREATE OR REPLACE FUNCTION public.generate_public_tracking_code()
RETURNS text
LANGUAGE plpgsql
VOLATILE
AS $$
DECLARE
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea := gen_random_bytes(12);
  v_raw text := '';
  v_i integer;
  v_idx integer;
BEGIN
  FOR v_i IN 0..11 LOOP
    v_idx := (get_byte(v_bytes, v_i) % length(v_alphabet)) + 1;
    v_raw := v_raw || substr(v_alphabet, v_idx, 1);
  END LOOP;

  RETURN 'LE-' || substr(v_raw, 1, 4) || '-' || substr(v_raw, 5, 4) || '-' || substr(v_raw, 9, 4);
END;
$$;

ALTER TABLE public.orders
  ALTER COLUMN tracking_code SET DEFAULT public.generate_public_tracking_code();

-- Empêche les codes de suivi séquentiels faciles à deviner ou les UUID bruts
ALTER TABLE public.orders
  ADD CONSTRAINT orders_tracking_code_format_check
  CHECK (tracking_code ~ '^LE-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$');

-- Fonction RPC publique strictement limitée aux informations publiques de suivi :
-- n'expose jamais auth/profiles, clients, téléphones, repères exacts, montants COD,
-- notes internes, comptabilité ni photos de preuve.
CREATE OR REPLACE FUNCTION public.get_public_parcel_tracking(p_tracking_code text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code text;
  v_order RECORD;
  v_events jsonb;
BEGIN
  v_code := upper(trim(COALESCE(p_tracking_code, '')));

  IF v_code !~ '^LE-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$' THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  SELECT
    o.id,
    o.tracking_code,
    o.status,
    o.created_at,
    o.updated_at,
    gz.region AS zone_region,
    gz.city AS zone_city,
    gz.district AS zone_district
  INTO v_order
  FROM public.orders o
  JOIN public.geo_zones gz ON gz.id = o.zone_id
  WHERE o.tracking_code = v_code;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'status', de.status,
        'created_at', de.created_at
      )
      ORDER BY de.created_at ASC
    ),
    '[]'::jsonb
  )
  INTO v_events
  FROM public.delivery_events de
  WHERE de.order_id = v_order.id;

  RETURN jsonb_build_object(
    'found', true,
    'tracking_code', v_order.tracking_code,
    'status', v_order.status,
    'created_at', v_order.created_at,
    'updated_at', v_order.updated_at,
    'destination', jsonb_build_object(
      'region', v_order.zone_region,
      'city', v_order.zone_city,
      'district', v_order.zone_district
    ),
    'events', v_events
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_parcel_tracking(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_parcel_tracking(text) TO anon, authenticated;
