use super::{engine, key_store::MemorySyncKeyStore};
use crate::{documents, projection, Database};

fn save(db: &Database, key: &str, schema_version: i64, payload: serde_json::Value) {
    documents::save(
        &db.0,
        documents::DocumentInput {
            key: key.into(),
            schema_version,
            payload,
        },
    )
    .unwrap();
}

fn count(db: &Database, table: &str) -> i64 {
    db.0.lock()
        .unwrap()
        .query_row(&format!("SELECT COUNT(*) FROM {table}"), [], |row| {
            row.get(0)
        })
        .unwrap()
}

#[test]
fn all_synchronized_domains_converge_into_relational_repositories() {
    let folder = tempfile::tempdir().unwrap();
    let databases = tempfile::tempdir().unwrap();
    let source = Database::open(&databases.path().join("source.db")).unwrap();
    let target = Database::open(&databases.path().join("target.db")).unwrap();
    let source_keys = MemorySyncKeyStore::new();
    let target_keys = MemorySyncKeyStore::new();

    engine::configure(
        &source,
        &source_keys,
        folder.path(),
        &source.1,
        "correct horse battery staple",
    )
    .unwrap();
    use super::key_store::SyncKeyStore;
    target_keys
        .set(source_keys.get().unwrap().unwrap())
        .unwrap();
    engine::configure(
        &target,
        &target_keys,
        folder.path(),
        &target.1,
        "correct horse battery staple",
    )
    .unwrap();

    save(
        &source,
        "schedule",
        2,
        projection::schedule_fixture("all-domains"),
    );
    save(
        &source,
        "nutrition",
        1,
        serde_json::json!({
            "foods":[{"id":"rice","name":"Cơm","calories":130,"protein":2.7,"carbs":28.2,"fat":0.3,"provenance":"custom","verified":true,"allergens":[],"dietaryTags":["vegan"],"conversions":[]}],
            "metrics":[{"id":"metric-sync","weightKg":70,"recordedAt":"2026-11-22T00:00:00Z"}],
            "meals":[{"id":"meal-sync","date":"2026-11-22","mealNumber":1,"createdAt":"2026-11-22T01:00:00Z","status":"eaten","eatenAt":"2026-11-22T01:05:00Z","nutritionSnapshot":{"calories":130,"protein":2.7,"carbs":28.2,"fat":0.3},"entries":[{"foodId":"rice","grams":100}]}],
            "policy":{"allergens":[],"diet":"vegan"}
        }),
    );
    save(
        &source,
        "workouts",
        1,
        serde_json::json!([{
            "id":"session-sync","date":"2026-11-22","title":"Sync","status":"completed",
            "startedAt":"2026-11-22T01:00:00Z","endedAt":"2026-11-22T02:00:00Z",
            "snapshot":[{"exerciseId":"push-up","sets":1,"reps":10,"restSeconds":60}],
            "sets":[{"exerciseId":"push-up","setNumber":1,"reps":10,"weightKg":0,"completedAt":"2026-11-22T01:10:00Z"}]
        }]),
    );
    save(
        &source,
        "pantry",
        1,
        serde_json::json!({
            "items":[{"id":"pantry-sync","foodId":"rice","quantityGrams":500,"location":"Bếp"}],
            "consumedKeys":[],"plans":[]
        }),
    );

    engine::sync_once(&source, &source_keys).unwrap();
    engine::sync_once(&target, &target_keys).unwrap();
    engine::sync_once(&target, &target_keys).unwrap();

    for key in ["schedule", "nutrition", "workouts", "pantry"] {
        assert_eq!(
            documents::get(&target.0, key).unwrap().unwrap().payload,
            documents::get(&source.0, key).unwrap().unwrap().payload
        );
    }
    for table in [
        "exercise",
        "planned_exercise",
        "food_item",
        "body_metric",
        "meal_log",
        "workout_session",
        "completed_set",
        "pantry_item",
    ] {
        assert!(count(&target, table) > 0, "missing projection in {table}");
    }
    assert_eq!(count(&target, "sync_applied_changes"), 4);
    assert_eq!(count(&target, "sync_outbox"), 1);
}
