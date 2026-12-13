# Database scripts

PostgreSQL 14+. Scripts run in name order:

- `V001__init_schema.sql`: tables, sync version trigger, indexes
- `V002__reference_data.sql`: currencies, countries, default categories

`docker compose up` runs them automatically on an empty database. On an existing database run only the new ones:

```bash
docker compose exec -T db psql -U finwise -d finwise -v ON_ERROR_STOP=1 < db/migrations/V003__example.sql
```

Every synced table has `version` (from `sync_version_seq`, set by trigger on insert/update) and a `deleted` flag. The app pulls rows whose `version` is above its cursor, so deletes reach other devices.
