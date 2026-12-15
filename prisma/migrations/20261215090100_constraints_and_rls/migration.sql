-- FinPilot: data validation, row-level security and role grants.
--
-- Runs as the schema owner (finpilot_owner). The web app connects as
-- finpilot_app, a role with no ownership, no BYPASSRLS and only DML grants on
-- the six application tables. Every request runs inside a transaction that
-- first executes:
--
--     SELECT set_config('app.current_user_id', '<uuid>', true);
--
-- and every policy below compares user_id against that value. A transaction
-- that never sets the value sees and changes nothing.

-- ---------------------------------------------------------------------------
-- 1. Identity helper
-- ---------------------------------------------------------------------------

CREATE FUNCTION app_current_user_id() RETURNS uuid
  LANGUAGE sql STABLE
  AS $$ SELECT NULLIF(current_setting('app.current_user_id', true), '')::uuid $$;

COMMENT ON FUNCTION app_current_user_id() IS
  'User id set by the application for the current transaction (NULL when unset).';

-- ---------------------------------------------------------------------------
-- 2. Data validation (CHECK constraints)
-- ---------------------------------------------------------------------------

ALTER TABLE users
  ADD CONSTRAINT users_email_format CHECK (email = lower(email) AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  ADD CONSTRAINT users_name_not_blank CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  ADD CONSTRAINT users_currency_code CHECK (currency ~ '^[A-Z]{3}$');

ALTER TABLE sessions
  ADD CONSTRAINT sessions_id_is_sha256 CHECK (id ~ '^[0-9a-f]{64}$'),
  ADD CONSTRAINT sessions_expiry_after_creation CHECK (expires_at > created_at);

ALTER TABLE accounts
  ADD CONSTRAINT accounts_name_not_blank CHECK (length(btrim(name)) BETWEEN 1 AND 60),
  ADD CONSTRAINT accounts_color_hex CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
  ADD CONSTRAINT accounts_opening_balance_range CHECK (opening_balance BETWEEN -1000000000 AND 1000000000);

ALTER TABLE categories
  ADD CONSTRAINT categories_name_not_blank CHECK (length(btrim(name)) BETWEEN 1 AND 40),
  ADD CONSTRAINT categories_color_hex CHECK (color ~ '^#[0-9A-Fa-f]{6}$');

ALTER TABLE transfers
  ADD CONSTRAINT transfers_amount_positive CHECK (amount > 0 AND amount <= 100000000),
  ADD CONSTRAINT transfers_distinct_accounts CHECK (from_account_id <> to_account_id),
  ADD CONSTRAINT transfers_description_not_blank CHECK (length(btrim(description)) BETWEEN 1 AND 160),
  ADD CONSTRAINT transfers_date_range CHECK (date >= DATE '2000-01-01');

ALTER TABLE transactions
  ADD CONSTRAINT transactions_amount_positive CHECK (amount > 0 AND amount <= 100000000),
  ADD CONSTRAINT transactions_description_not_blank CHECK (length(btrim(description)) BETWEEN 1 AND 160),
  ADD CONSTRAINT transactions_date_range CHECK (date >= DATE '2000-01-01'),
  -- Transfer legs carry a transfer_id and no category; every other type needs
  -- a category and must not be linked to a transfer.
  ADD CONSTRAINT transactions_shape CHECK (
    (type IN ('TRANSFER_OUT', 'TRANSFER_IN') AND transfer_id IS NOT NULL AND category_id IS NULL)
    OR
    (type IN ('INCOME', 'EXPENSE', 'REFUND') AND transfer_id IS NULL AND category_id IS NOT NULL)
  );

-- A transfer has exactly one outgoing and one incoming leg.
CREATE UNIQUE INDEX transactions_one_leg_per_direction
  ON transactions (transfer_id, type) WHERE transfer_id IS NOT NULL;

-- Income must use an income category; expenses and refunds an expense
-- category (a refund reduces spending in the category it came from).
CREATE FUNCTION transactions_check_category_kind() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
DECLARE
  v_kind "CategoryKind";
BEGIN
  IF NEW.category_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT kind INTO v_kind FROM categories WHERE id = NEW.category_id AND user_id = NEW.user_id;

  IF v_kind IS NULL THEN
    RAISE EXCEPTION 'category % does not belong to this user', NEW.category_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  IF NEW.type = 'INCOME' AND v_kind <> 'INCOME' THEN
    RAISE EXCEPTION 'income transactions require an income category'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.type IN ('EXPENSE', 'REFUND') AND v_kind <> 'EXPENSE' THEN
    RAISE EXCEPTION '% transactions require an expense category', lower(NEW.type::text)
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER transactions_category_kind
  BEFORE INSERT OR UPDATE OF category_id, type ON transactions
  FOR EACH ROW EXECUTE FUNCTION transactions_check_category_kind();

-- A category cannot switch kind while transactions still use it.
CREATE FUNCTION categories_lock_kind_when_used() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
BEGIN
  IF NEW.kind <> OLD.kind AND EXISTS (SELECT 1 FROM transactions WHERE category_id = OLD.id) THEN
    RAISE EXCEPTION 'cannot change the kind of a category that has transactions'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER categories_kind_locked
  BEFORE UPDATE OF kind ON categories
  FOR EACH ROW EXECUTE FUNCTION categories_lock_kind_when_used();

-- ---------------------------------------------------------------------------
-- 3. Row-level security
-- ---------------------------------------------------------------------------
-- Financial tables use FORCE so that even the table owner is subject to the
-- policies. users and sessions are not forced: the two SECURITY DEFINER
-- functions in section 4 run as the owner and must be able to resolve an
-- email or a session token before any user id is known.

ALTER TABLE users        ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions     ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounts     ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories   ENABLE ROW LEVEL SECURITY;
ALTER TABLE transfers    ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;

ALTER TABLE accounts     FORCE ROW LEVEL SECURITY;
ALTER TABLE categories   FORCE ROW LEVEL SECURITY;
ALTER TABLE transfers    FORCE ROW LEVEL SECURITY;
ALTER TABLE transactions FORCE ROW LEVEL SECURITY;

CREATE POLICY users_self ON users
  FOR ALL
  USING (id = app_current_user_id())
  WITH CHECK (id = app_current_user_id());

CREATE POLICY sessions_owner ON sessions
  FOR ALL
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id());

CREATE POLICY accounts_owner ON accounts
  FOR ALL
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id());

CREATE POLICY categories_owner ON categories
  FOR ALL
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id());

CREATE POLICY transfers_owner ON transfers
  FOR ALL
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id());

CREATE POLICY transactions_owner ON transactions
  FOR ALL
  USING (user_id = app_current_user_id())
  WITH CHECK (user_id = app_current_user_id());

-- ---------------------------------------------------------------------------
-- 4. Pre-authentication helpers
-- ---------------------------------------------------------------------------
-- Login and session lookup happen before the app knows who the user is. These
-- functions expose exactly one narrow answer each and nothing else.

CREATE FUNCTION auth_find_user_by_email(p_email text)
  RETURNS TABLE (user_id uuid, password_hash text)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$ SELECT u.id, u.password_hash::text FROM users u WHERE u.email = lower(btrim(p_email)) $$;

CREATE FUNCTION auth_email_exists(p_email text)
  RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$ SELECT EXISTS (SELECT 1 FROM users u WHERE u.email = lower(btrim(p_email))) $$;

CREATE FUNCTION auth_session_user(p_session_id text)
  RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$ SELECT s.user_id FROM sessions s WHERE s.id = p_session_id AND s.expires_at > now() $$;

CREATE FUNCTION auth_purge_expired_sessions()
  RETURNS integer
  LANGUAGE sql VOLATILE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$ WITH d AS (DELETE FROM sessions WHERE expires_at <= now() RETURNING 1) SELECT count(*)::int FROM d $$;

REVOKE ALL ON FUNCTION auth_find_user_by_email(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION auth_email_exists(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION auth_session_user(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION auth_purge_expired_sessions() FROM PUBLIC;

-- ---------------------------------------------------------------------------
-- 5. Grants for the restricted application role
-- ---------------------------------------------------------------------------

GRANT USAGE ON SCHEMA public TO finpilot_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON users, sessions, accounts, categories, transfers, transactions TO finpilot_app;
GRANT EXECUTE ON FUNCTION app_current_user_id() TO finpilot_app;
GRANT EXECUTE ON FUNCTION auth_find_user_by_email(text) TO finpilot_app;
GRANT EXECUTE ON FUNCTION auth_email_exists(text) TO finpilot_app;
GRANT EXECUTE ON FUNCTION auth_session_user(text) TO finpilot_app;
GRANT EXECUTE ON FUNCTION auth_purge_expired_sessions() TO finpilot_app;
