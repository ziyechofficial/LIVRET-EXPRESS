-- ============================================================================
-- Seed initial LIVRET EXPRESS
-- Contient uniquement les données de référence clairement établies :
--   1. Les 3 formules d'abonnement mensuelles confirmées (FCFA)
--   2. Les villes et quartiers de départ cités (liste non exhaustive,
--      complétable ensuite par les Administrateurs habilités)
--   3. Les comptes globaux du grand livre (sans données personnelles ni tarifs inventés)
-- ============================================================================

-- 1. Formules d'abonnement mensuelles confirmées
INSERT INTO public.subscription_plans (
  code,
  name,
  monthly_price_xaf,
  max_stores,
  notifications_level,
  allows_integrations,
  allows_inventory,
  allows_multi_warehouse,
  allows_packaging,
  allows_courier_photos,
  is_active
)
VALUES
  ('standard', 'Standard', 7500, 1, 'final_only', false, false, false, false, false, true),
  ('pro', 'PRO', 12500, 3, 'all_movements', true, true, false, false, false, true),
  ('pro_max', 'PRO MAX', 17500, NULL, 'all_movements', true, true, true, true, false, true)
ON CONFLICT (code) DO NOTHING;

-- 2. Zones de départ au Tchad (liste initiale non exhaustive, extensible par Admin)
INSERT INTO public.geo_zones (region, city, district, is_active)
VALUES
  ('N''Djamena', 'N''Djamena', 'Chagoua', true),
  ('N''Djamena', 'N''Djamena', 'Moursal', true),
  ('N''Djamena', 'N''Djamena', 'Farcha', true),
  ('N''Djamena', 'N''Djamena', 'Diguel', true),
  ('N''Djamena', 'N''Djamena', 'Walia', true),
  ('N''Djamena', 'N''Djamena', 'Klemat', true),
  ('N''Djamena', 'N''Djamena', 'Sabangali', true),
  ('N''Djamena', 'N''Djamena', 'Dembé', true),
  ('N''Djamena', 'N''Djamena', 'Gassi', true),
  ('N''Djamena', 'N''Djamena', 'Atrone', true),
  ('N''Djamena', 'N''Djamena', 'Amriguébé', true),
  ('N''Djamena', 'N''Djamena', 'Habbena', true),
  ('N''Djamena', 'N''Djamena', 'Ridina', true),
  -- Provinces prévues pour extension progressive (quartiers à compléter par les Administrateurs)
  ('Logone Occidental', 'Moundou', 'Centre-ville', false),
  ('Ouaddaï', 'Abéché', 'Centre-ville', false),
  ('Moyen-Chari', 'Sarh', 'Centre-ville', false)
ON CONFLICT (region, city, district) DO NOTHING;

-- 3. Comptes généraux du grand livre (comptes système sans titulaire individuel)
INSERT INTO public.ledger_accounts (account_code, account_type, owner_id, warehouse_id, currency)
VALUES
  ('SYS-PLATFORM-SUBSCRIPTIONS', 'platform_subscription_revenue', NULL, NULL, 'XAF'),
  ('SYS-PLATFORM-CONFIRMATION', 'platform_confirmation_revenue', NULL, NULL, 'XAF'),
  ('SYS-PLATFORM-DELIVERY-MARGIN', 'platform_delivery_margin', NULL, NULL, 'XAF'),
  ('SYS-PLATFORM-CASH-CLEARING', 'platform_cash_clearing', NULL, NULL, 'XAF'),
  ('SYS-WAREHOUSE-OPERATING', 'warehouse_operating_revenue', NULL, NULL, 'XAF'),
  ('SYS-DISPUTE-SUSPENSE', 'dispute_suspense', NULL, NULL, 'XAF')
ON CONFLICT (account_code) DO NOTHING;
