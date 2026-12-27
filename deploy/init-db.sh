#!/bin/sh
(
set -eu
psql -v ON_ERROR_STOP=1 --username postgres --dbname workoutsmart <<'SQL'
\getenv app_password APP_PASSWORD
CREATE ROLE workout LOGIN PASSWORD :'app_password';
GRANT USAGE, CREATE ON SCHEMA public TO workout;
SQL

)
