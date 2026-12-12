mod m001_profile;
mod m002_profile_calorie_strategy;
mod m003_domain_documents;
mod m004_assistant;
mod m005_sync_protocol;
mod m006_domain_relational_projection;
mod m007_exercise_media;
mod m008_workout_execution_state;
mod m009_nutrition_meal_lifecycle;
mod m010_v1_import_metadata;
mod m011_advanced_set_snapshots;
mod m012_sync_ack_lifecycle;
mod m013_llm_provider_registry;
mod m014_assistant_threads;
mod m015_feature025_foundation;
mod m016_feature025_events;
mod m017_feature025_projections;

use rusqlite::{params, Connection};

const MIGRATION_TABLE: &str = "
    CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
";

#[derive(Clone, Copy)]
pub(crate) struct Migration {
    pub(crate) version: i64,
    pub(crate) name: &'static str,
    pub(crate) sql: &'static str,
}

pub(crate) const REGISTRY: &[Migration] = &[
    Migration {
        version: 1,
        name: "profile",
        sql: m001_profile::SQL,
    },
    Migration {
        version: 2,
        name: "profile_calorie_strategy",
        sql: m002_profile_calorie_strategy::SQL,
    },
    Migration {
        version: 3,
        name: "domain_documents_sync_outbox",
        sql: m003_domain_documents::SQL,
    },
    Migration {
        version: 4,
        name: "assistant",
        sql: m004_assistant::SQL,
    },
    Migration {
        version: 5,
        name: "sync_protocol",
        sql: m005_sync_protocol::SQL,
    },
    Migration {
        version: 6,
        name: "domain_relational_projection",
        sql: m006_domain_relational_projection::SQL,
    },
    Migration {
        version: 7,
        name: "exercise_media",
        sql: m007_exercise_media::SQL,
    },
    Migration {
        version: 8,
        name: "workout_execution_state",
        sql: m008_workout_execution_state::SQL,
    },
    Migration {
        version: 9,
        name: "nutrition_meal_lifecycle",
        sql: m009_nutrition_meal_lifecycle::SQL,
    },
    Migration {
        version: 10,
        name: "v1_import_metadata",
        sql: m010_v1_import_metadata::SQL,
    },
    Migration {
        version: 11,
        name: "advanced_set_snapshots",
        sql: m011_advanced_set_snapshots::SQL,
    },
    Migration {
        version: 12,
        name: "sync_ack_lifecycle",
        sql: m012_sync_ack_lifecycle::SQL,
    },
    Migration {
        version: 13,
        name: "llm_provider_registry",
        sql: m013_llm_provider_registry::SQL,
    },
    Migration {
        version: 14,
        name: "assistant_threads",
        sql: m014_assistant_threads::SQL,
    },
    Migration {
        version: 15,
        name: "feature025_foundation",
        sql: m015_feature025_foundation::SQL,
    },
    Migration {
        version: 16,
        name: "feature025_events",
        sql: m016_feature025_events::SQL,
    },
    Migration {
        version: 17,
        name: "feature025_projections",
        sql: m017_feature025_projections::SQL,
    },
];

pub(crate) fn run(connection: &mut Connection) -> rusqlite::Result<()> {
    run_registry(connection, REGISTRY)
}

pub(crate) fn run_registry(
    connection: &mut Connection,
    registry: &[Migration],
) -> rusqlite::Result<()> {
    if registry
        .windows(2)
        .any(|pair| pair[0].version >= pair[1].version)
    {
        return Err(rusqlite::Error::InvalidQuery);
    }

    let transaction = connection.transaction()?;
    transaction.execute_batch(MIGRATION_TABLE)?;

    for migration in registry {
        let applied = transaction.query_row(
            "SELECT EXISTS(SELECT 1 FROM schema_migrations WHERE version = ?1)",
            [migration.version],
            |row| row.get::<_, bool>(0),
        )?;
        if applied {
            continue;
        }

        transaction.execute_batch(migration.sql)?;
        transaction.execute(
            "INSERT INTO schema_migrations(version, name) VALUES(?1, ?2)",
            params![migration.version, migration.name],
        )?;
    }

    transaction.commit()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn failed_migration_can_be_retried_from_a_clean_transaction() {
        let mut connection = Connection::open_in_memory().unwrap();
        let broken_registry = [
            REGISTRY[0],
            Migration {
                version: 2,
                name: "broken",
                sql: "THIS IS NOT SQL",
            },
        ];

        assert!(run_registry(&mut connection, &broken_registry).is_err());
        let migration_table_exists = connection
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='schema_migrations')",
                [],
                |row| row.get::<_, bool>(0),
            )
            .unwrap();
        assert!(!migration_table_exists);

        run(&mut connection).unwrap();
        let versions = connection
            .prepare("SELECT version FROM schema_migrations ORDER BY version")
            .unwrap()
            .query_map([], |row| row.get::<_, i64>(0))
            .unwrap()
            .collect::<rusqlite::Result<Vec<_>>>()
            .unwrap();
        assert_eq!(versions, (1..=17).collect::<Vec<_>>());
    }

    #[test]
    fn registry_must_be_strictly_ordered() {
        let mut connection = Connection::open_in_memory().unwrap();
        assert!(run_registry(&mut connection, &[REGISTRY[1], REGISTRY[0]]).is_err());
    }

    fn feature025_connection() -> Connection {
        let connection = Connection::open_in_memory().unwrap();
        connection
            .pragma_update(None, "foreign_keys", "ON")
            .unwrap();
        connection
    }

    fn feature025_database() -> Connection {
        let mut connection = feature025_connection();
        run(&mut connection).unwrap();
        connection
    }

    fn assert_constraint(connection: &Connection, sql: &str) {
        let error = connection.execute(sql, []).unwrap_err();
        assert_eq!(
            error.sqlite_error_code(),
            Some(rusqlite::ErrorCode::ConstraintViolation),
            "{sql}: {error}"
        );
    }

    #[test]
    fn feature025_fresh_migration_creates_event_tables_and_one_local_profile() {
        let connection = feature025_database();
        let tables = connection
            .prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name GLOB 'f025_*' ORDER BY name")
            .unwrap()
            .query_map([], |row| row.get::<_, String>(0))
            .unwrap()
            .collect::<rusqlite::Result<Vec<_>>>()
            .unwrap();
        assert_eq!(
            tables,
            [
                "f025_consumption_event",
                "f025_cutover_state",
                "f025_daily_plan",
                "f025_daily_summary",
                "f025_eaten_component",
                "f025_eaten_record",
                "f025_food",
                "f025_food_version",
                "f025_meal_state_event",
                "f025_mutation_receipt",
                "f025_pantry_item",
                "f025_pantry_movement",
                "f025_planned_component",
                "f025_planned_meal",
                "f025_profile",
                "f025_source_map",
                "f025_target_revision",
                "f025_unit_conversion",
            ]
        );
        let profile: String = connection
            .query_row("SELECT id FROM f025_profile", [], |row| row.get(0))
            .unwrap();
        assert_eq!(profile, "local");
        assert_constraint(&connection, "INSERT INTO f025_profile(id) VALUES ('other')");
    }

    #[test]
    fn feature025_upgrade_from_014_preserves_data_and_reruns_safely() {
        let mut connection = feature025_connection();
        run_registry(&mut connection, &REGISTRY[..14]).unwrap();
        connection
            .execute(
                "INSERT INTO assistant_threads(id, title) VALUES ('thread', 'Existing thread')",
                [],
            )
            .unwrap();

        run(&mut connection).unwrap();
        connection
            .execute(
                "INSERT INTO f025_food(id, profile_id) VALUES ('chicken', 'local')",
                [],
            )
            .unwrap();
        run(&mut connection).unwrap();

        let migration_name: String = connection
            .query_row(
                "SELECT name FROM schema_migrations WHERE version = 15",
                [],
                |row| row.get(0),
            )
            .unwrap();
        let title: String = connection
            .query_row(
                "SELECT title FROM assistant_threads WHERE id = 'thread'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        let food: String = connection
            .query_row("SELECT id FROM f025_food", [], |row| row.get(0))
            .unwrap();
        assert_eq!(migration_name, "feature025_foundation");
        assert_eq!(title, "Existing thread");
        assert_eq!(food, "chicken");
    }

    #[test]
    fn feature025_events_are_append_only_and_receipts_are_unique() {
        let connection = feature025_database();
        connection.execute_batch(
            "INSERT INTO f025_food(id,profile_id) VALUES('food','local');
             INSERT INTO f025_food_version(food_id,version,name,base_mg,provenance,verification)
             VALUES('food',1,'Food',100000,'user','needs_input');
             INSERT INTO f025_pantry_item(id,profile_id,food_id,stock_mg)
             VALUES('item','local','food',100000);
             INSERT INTO f025_pantry_movement(id,pantry_item_id,operation_id,delta_mg,balance_after_mg,reason)
             VALUES('move','item','op',100000,100000,'adjustment');
             INSERT INTO f025_mutation_receipt(idempotency_key,operation_id,operation_type,payload_hash,result_json)
             VALUES('key','receipt-op','pantry_adjust','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','{}');",
        ).unwrap();

        for sql in [
            "UPDATE f025_pantry_movement SET delta_mg=1 WHERE id='move'",
            "DELETE FROM f025_pantry_movement WHERE id='move'",
            "INSERT INTO f025_mutation_receipt(idempotency_key,operation_id,operation_type,payload_hash,result_json)
             VALUES('key','other','pantry_adjust','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb','{}')",
        ] {
            assert_constraint(&connection, sql);
        }
    }

    #[test]
    fn feature025_food_versions_are_immutable_and_conversions_reference_the_version() {
        let connection = feature025_database();
        connection
            .execute(
                "INSERT INTO f025_food(id, profile_id) VALUES ('chicken', 'local')",
                [],
            )
            .unwrap();
        assert_constraint(
            &connection,
            "INSERT INTO f025_food_version(food_id, version, name, base_mg, provenance, verification)
             VALUES ('chicken', 1, 'Chicken', 100000, 'user', 'verified')",
        );
        connection
            .execute_batch(
                "INSERT INTO f025_food_version(
                    food_id, version, name, base_mg, provenance, verification,
                    raw_p_mg, raw_c_mg, raw_f_mg, raw_energy_mcal, p100_mg, c100_mg, f100_mg, energy100_mcal
                 ) VALUES ('chicken', 1, 'Chicken', 100000, 'user', 'verified',
                           31000, 0, 3600, 165000, 31000, 0, 3600, 165000);
                 INSERT INTO f025_food_version(food_id, version, name, base_mg, provenance, verification)
                 VALUES ('chicken', 2, 'Chicken draft', 250000, 'user', 'needs_input');
                 INSERT INTO f025_unit_conversion VALUES ('chicken', 1, 'serving', 150000, 'verified');",
            )
            .unwrap();

        for sql in [
            "UPDATE f025_food_version SET name = 'Edited' WHERE food_id = 'chicken' AND version = 2",
            "DELETE FROM f025_food_version WHERE food_id = 'chicken' AND version = 2",
            "INSERT OR REPLACE INTO f025_food_version(food_id, version, name, base_mg, provenance, verification)
             VALUES ('chicken', 2, 'Replaced', 250000, 'user', 'needs_input')",
            "INSERT INTO f025_unit_conversion VALUES ('chicken', 9, 'serving', 1000, 'verified')",
            "INSERT INTO f025_unit_conversion VALUES ('chicken', 2, 'serving', 0, 'verified')",
            "DELETE FROM f025_food WHERE id = 'chicken'",
        ] {
            assert_constraint(&connection, sql);
        }
    }

    #[test]
    fn feature025_pantry_and_plan_enforce_fixed_point_identity_and_state() {
        let connection = feature025_database();
        connection
            .execute_batch(
                "INSERT INTO f025_food(id, profile_id) VALUES ('chicken', 'local');
                 INSERT INTO f025_food_version(food_id, version, name, base_mg, provenance, verification)
                 VALUES ('chicken', 1, 'Chicken', 100000, 'user', 'needs_input');
                 INSERT INTO f025_pantry_item(id, profile_id, food_id, stock_mg)
                 VALUES ('pantry', 'local', 'chicken', 300000);
                 INSERT INTO f025_daily_plan(id, profile_id, local_date, timezone)
                 VALUES ('plan', 'local', '2026-11-23', 'Asia/Ho_Chi_Minh');
                 INSERT INTO f025_planned_meal(id, plan_id, label) VALUES ('meal', 'plan', 'Lunch');
                 INSERT INTO f025_planned_component VALUES ('component', 'meal', 'chicken', 1, 200000, 62000, 0, 7200, 330000);
                 INSERT INTO f025_meal_state_event(id, meal_id, from_state, to_state, operation_id)
                 VALUES ('event', 'meal', 'Planned', 'Completed', 'op');",
            )
            .unwrap();

        for sql in [
            "UPDATE f025_pantry_item SET stock_mg = -1",
            "UPDATE f025_pantry_item SET stock_mg = 1.5",
            "INSERT INTO f025_pantry_item(id, profile_id, food_id) VALUES ('other', 'local', 'chicken')",
            "INSERT INTO f025_daily_plan(id, profile_id, local_date, timezone)
             VALUES ('other', 'local', '2026-11-23', 'America/New_York')",
            "UPDATE f025_planned_component SET planned_mg = 0",
            "UPDATE f025_planned_component SET food_version = 9",
            "INSERT INTO f025_meal_state_event(id, meal_id, from_state, to_state, operation_id)
             VALUES ('bad', 'meal', 'Completed', 'Skipped', 'other-op')",
            "INSERT INTO f025_meal_state_event(id, meal_id, from_state, to_state, operation_id)
             VALUES ('duplicate', 'meal', 'Completed', 'Planned', 'op')",
            "DELETE FROM f025_daily_plan WHERE id = 'plan'",
        ] {
            assert_constraint(&connection, sql);
        }
    }

    #[test]
    fn feature025_target_revisions_validate_macros_and_preserve_history() {
        let connection = feature025_database();
        connection
            .execute_batch(
                "INSERT INTO f025_target_revision VALUES
                    ('first', 'local', '2026-11-23', 'Asia/Ho_Chi_Minh', 1, 2000000, 200000,
                     2200000, 3000, 4000, 3000, 'feature024', '2026-11-23T00:00:00Z'),
                    ('second', 'local', '2026-11-23', 'Asia/Ho_Chi_Minh', 2, 2000000, -100000,
                     1900000, 3000, 4000, 3000, 'feature024', '2026-11-23T01:00:00Z');",
            )
            .unwrap();

        for sql in [
            "INSERT INTO f025_target_revision VALUES
                ('bad', 'local', '2026-11-23', 'UTC', 3, 2000000, 0,
                 2000000, 3000, 4000, 2999, 'feature024', '2026-11-23T02:00:00Z')",
            "INSERT INTO f025_target_revision VALUES
                ('bad', 'local', '2026-11-23', 'UTC', 3, 2000000, 200000,
                 2000000, 3000, 4000, 3000, 'feature024', '2026-11-23T02:00:00Z')",
            "INSERT OR REPLACE INTO f025_target_revision VALUES
                ('replacement', 'local', '2026-11-23', 'UTC', 2, 2000000, 0,
                 2000000, 3000, 4000, 3000, 'feature024', '2026-11-23T02:00:00Z')",
            "UPDATE f025_target_revision SET timezone = 'UTC' WHERE id = 'first'",
            "DELETE FROM f025_target_revision WHERE id = 'first'",
        ] {
            assert_constraint(&connection, sql);
        }
        let latest: i64 = connection
            .query_row(
                "SELECT target_mcal FROM f025_target_revision WHERE profile_id = 'local'
                 ORDER BY effective_local_date DESC, sequence DESC LIMIT 1",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(latest, 1900000);
    }
}
