#!/bin/sh
set -e

# ==============================================================================
# HMS PostgreSQL Initialization Script: Least-Privilege Application Roles
# Executed automatically by the official PostgreSQL image on initial container boot
# (only when the data volume is empty; on an existing database run
# backend/prisma/setup_roles.sql instead).
#
# Two roles, matching backend/prisma/setup_roles.sql:
#   app_user            NOLOGIN. The role the backend switches to by name
#                       (SET LOCAL ROLE app_user in prisma.service.ts and the
#                       preflight isolation guard). Always created.
#   POSTGRES_APP_USER   LOGIN role for DATABASE_URL (default hms_app). Created only
#                       when POSTGRES_APP_PASSWORD is set; it is a member of
#                       app_user so it can SET ROLE to it.
#
# Names and the password reach SQL as psql variables (:"var" / :'var'), so psql
# quotes them: quotes or other special characters cannot break out of a statement.
# ==============================================================================

RLS_ROLE="app_user"
LOGIN_ROLE="${POSTGRES_APP_USER:-hms_app}"
LOGIN_PASS="${POSTGRES_APP_PASSWORD}"
APP_DB="${POSTGRES_DB:-inbox_health_hms}"

# Grants and default privileges for one role; reads psql variable :role.
GRANTS_SQL=$(cat <<'EOSQL'
    -- Explicitly revoke DDL capabilities on public schema
    REVOKE ALL ON SCHEMA public FROM :"role";
    REVOKE CREATE ON SCHEMA public FROM :"role";

    -- Grant database connection and schema usage
    GRANT CONNECT ON DATABASE :"app_db" TO :"role";
    GRANT USAGE ON SCHEMA public TO :"role";

    -- Strictly necessary DML privileges, sequences for ID generation, routine execution
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO :"role";
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO :"role";
    GRANT EXECUTE ON ALL ROUTINES IN SCHEMA public TO :"role";

    -- Objects the migration owner (POSTGRES_USER) creates later also grant least-privilege DML
    ALTER DEFAULT PRIVILEGES FOR ROLE :"owner" IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO :"role";
    ALTER DEFAULT PRIVILEGES FOR ROLE :"owner" IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO :"role";
    ALTER DEFAULT PRIVILEGES FOR ROLE :"owner" IN SCHEMA public GRANT EXECUTE ON ROUTINES TO :"role";
EOSQL
)

run_psql() {
    psql -v ON_ERROR_STOP=1 --no-psqlrc --username "$POSTGRES_USER" --dbname "$APP_DB" \
        -v app_db="$APP_DB" -v owner="$POSTGRES_USER" "$@"
}

echo "[HMS Postgres Init] Initializing RLS runtime role '${RLS_ROLE}' on database '${APP_DB}'..."
{
    cat <<'EOSQL'
    SELECT format('CREATE ROLE %I WITH NOLOGIN NOSUPERUSER NOINHERIT NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS', :'role')
    WHERE NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = :'role') \gexec
EOSQL
    printf '%s\n' "$GRANTS_SQL"
} | run_psql -v role="$RLS_ROLE"

if [ -z "$LOGIN_PASS" ]; then
    echo "[HMS Postgres Init] No POSTGRES_APP_PASSWORD specified; skipping login role '${LOGIN_ROLE}'."
    exit 0
fi
if [ "${#LOGIN_PASS}" -lt 16 ]; then
    echo "[HMS Postgres Init] POSTGRES_APP_PASSWORD must be at least 16 characters." >&2
    exit 1
fi

echo "[HMS Postgres Init] Initializing least-privilege login role '${LOGIN_ROLE}' on database '${APP_DB}'..."
{
    cat <<'EOSQL'
    SELECT format('CREATE ROLE %I WITH NOLOGIN NOSUPERUSER NOINHERIT NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS', :'role')
    WHERE NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = :'role') \gexec

    ALTER ROLE :"role" WITH LOGIN PASSWORD :'role_pass'
        NOSUPERUSER NOINHERIT NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
EOSQL
    printf '%s\n' "$GRANTS_SQL"
    if [ "$LOGIN_ROLE" != "$RLS_ROLE" ]; then
        # Lets the login role SET ROLE app_user (the preflight isolation guard checks this).
        printf '%s\n' "    GRANT :\"rls_role\" TO :\"role\";"
    fi
} | run_psql -v role="$LOGIN_ROLE" -v role_pass="$LOGIN_PASS" -v rls_role="$RLS_ROLE"

echo "[HMS Postgres Init] Successfully initialized roles '${RLS_ROLE}' and '${LOGIN_ROLE}' on '${APP_DB}'."
