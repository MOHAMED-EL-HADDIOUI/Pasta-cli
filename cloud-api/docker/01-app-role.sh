#!/bin/sh
# Creates the least-privilege application role on first init (empty data dir).
# The superuser (POSTGRES_USER) is for migrations/admin only; the app connects
# as pasta_app with SELECT/INSERT/UPDATE/DELETE only.
set -eu

psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" <<'EOSQL'
\getenv app_password POSTGRES_APP_PASSWORD
\getenv database_name POSTGRES_DB

SELECT format('CREATE ROLE pasta_app LOGIN PASSWORD %L', :'app_password')
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'pasta_app')
\gexec

GRANT CONNECT ON DATABASE :"database_name" TO pasta_app;
GRANT USAGE ON SCHEMA public TO pasta_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO pasta_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO pasta_app;
EOSQL
