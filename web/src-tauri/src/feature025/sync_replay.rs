use rusqlite::{params, Transaction};
use serde_json::Value;

use crate::CommandError;

const TYPES: [&str; 6] = [
    "f025_food",
    "f025_pantry",
    "f025_target",
    "f025_plan",
    "f025_meal",
    "f025_consumption",
];

pub(crate) fn validates(entity_type: &str, operation: &str, value: Option<&Value>) -> bool {
    TYPES.contains(&entity_type) && operation == "upsert" && value.is_some_and(Value::is_object)
}

fn field<'a>(value: &'a Value, name: &str) -> Result<&'a Value, CommandError> {
    value
        .get(name)
        .ok_or_else(|| CommandError::typed("sync_invalid_payload", format!("Thiếu {name}")))
}

fn string(value: &Value, name: &str) -> Result<String, CommandError> {
    field(value, name)?
        .as_str()
        .map(str::to_owned)
        .ok_or_else(|| CommandError::typed("sync_invalid_payload", format!("{name} không hợp lệ")))
}

fn integer(value: &Value, name: &str) -> Result<i64, CommandError> {
    field(value, name)?
        .as_i64()
        .or_else(|| field(value, name).ok()?.as_str()?.parse().ok())
        .ok_or_else(|| CommandError::typed("sync_invalid_payload", format!("{name} không hợp lệ")))
}

fn optional_string(value: &Value, name: &str) -> Result<Option<String>, CommandError> {
    match value.get(name) {
        None | Some(Value::Null) => Ok(None),
        Some(Value::String(text)) => Ok(Some(text.clone())),
        _ => Err(CommandError::typed(
            "sync_invalid_payload",
            format!("{name} không hợp lệ"),
        )),
    }
}

fn json(value: Option<&Value>, fallback: &str) -> Result<String, CommandError> {
    serde_json::to_string(value.unwrap_or(&Value::String(fallback.into())))
        .map_err(|_| CommandError::database())
}

pub(crate) fn apply(
    tx: &Transaction<'_>,
    entity_type: &str,
    value: &Value,
) -> Result<(), CommandError> {
    match entity_type {
        "f025_food" => food(tx, value),
        "f025_pantry" => pantry(tx, value),
        "f025_target" => target(tx, value),
        "f025_plan" => plan(tx, value),
        "f025_meal" => meal(tx, value),
        "f025_consumption" => consumption(tx, value),
        _ => Err(CommandError::typed(
            "sync_invalid_payload",
            "Entity Feature 025 không hợp lệ",
        )),
    }
}

fn food(tx: &Transaction<'_>, value: &Value) -> Result<(), CommandError> {
    let id = string(value, "foodId")?;
    let revision = integer(value, "revision")?;
    let archived = value
        .get("archived")
        .and_then(Value::as_bool)
        .unwrap_or(false);
    tx.execute("INSERT INTO f025_food(id,profile_id,archived_at,revision) VALUES(?1,'local',CASE WHEN ?3 THEN CURRENT_TIMESTAMP END,?2) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,archived_at=excluded.archived_at WHERE excluded.revision>f025_food.revision",params![id,revision,archived]).map_err(|_|CommandError::database())?;
    if value.get("name").is_none() {
        return Ok(());
    }
    let version = integer(value, "version")?;
    if tx
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM f025_food_version WHERE food_id=?1 AND version=?2)",
            params![id, version],
            |row| row.get::<_, bool>(0),
        )
        .map_err(|_| CommandError::database())?
    {
        return Ok(());
    }
    let nutrition = field(value, "nutrition")?;
    let per100 = field(value, "nutritionPer100g")?;
    let opt = |parent: &Value, name: &str| -> Result<Option<i64>, CommandError> {
        match parent.get(name) {
            None | Some(Value::Null) => Ok(None),
            Some(Value::String(v)) => v.parse().map(Some).map_err(|_| {
                CommandError::typed("sync_invalid_payload", format!("{name} không hợp lệ"))
            }),
            Some(Value::Number(v)) => v.as_i64().map(Some).ok_or_else(|| {
                CommandError::typed("sync_invalid_payload", format!("{name} không hợp lệ"))
            }),
            _ => Err(CommandError::typed(
                "sync_invalid_payload",
                format!("{name} không hợp lệ"),
            )),
        }
    };
    let allergens = json(value.get("allergens"), "[]")?;
    let dietary = json(value.get("dietaryTags"), "[]")?;
    tx.execute("INSERT OR IGNORE INTO f025_food_version(food_id,version,name,base_mg,raw_p_mg,raw_c_mg,raw_f_mg,raw_energy_mcal,p100_mg,c100_mg,f100_mg,energy100_mcal,allergen_state,allergen_json,provenance,verification,food_kind,dietary_json) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18)",params![id,version,string(value,"name")?,integer(value,"baseMg")?,opt(nutrition,"proteinMg")?,opt(nutrition,"carbMg")?,opt(nutrition,"fatMg")?,opt(nutrition,"energyMcal")?,opt(per100,"proteinMg")?,opt(per100,"carbMg")?,opt(per100,"fatMg")?,opt(per100,"energyMcal")?,string(value,"allergenState")?,allergens,string(value,"provenance")?,string(value,"verification")?,string(value,"kind")?,dietary]).map_err(|_|CommandError::database())?;
    if let Some(conversions) = value.get("conversions").and_then(Value::as_array) {
        for conversion in conversions {
            tx.execute("INSERT OR IGNORE INTO f025_unit_conversion(food_id,food_version,unit_code,mg_per_unit,verification) VALUES(?1,?2,?3,?4,?5)",params![id,version,string(conversion,"unitCode")?,integer(conversion,"mgPerUnit")?,string(conversion,"verification")?]).map_err(|_|CommandError::database())?;
        }
    }
    Ok(())
}

fn pantry(tx: &Transaction<'_>, value: &Value) -> Result<(), CommandError> {
    let id = string(value, "itemId")?;
    let meta = serde_json::to_string(
        &serde_json::json!({"expiresOn":value.get("expiresOn"),"location":value.get("location")}),
    )
    .map_err(|_| CommandError::database())?;
    tx.execute("INSERT INTO f025_pantry_item(id,profile_id,food_id,stock_mg,revision,legacy_meta_json) VALUES(?1,'local',?2,?3,?4,?5) ON CONFLICT(id) DO UPDATE SET stock_mg=excluded.stock_mg,revision=excluded.revision,legacy_meta_json=excluded.legacy_meta_json,updated_at=CURRENT_TIMESTAMP WHERE excluded.revision>f025_pantry_item.revision",params![id,string(value,"foodId")?,integer(value,"stockMg")?,integer(value,"revision")?,meta]).map_err(|_|CommandError::database())?;
    Ok(())
}

fn target(tx: &Transaction<'_>, value: &Value) -> Result<(), CommandError> {
    if tx
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM f025_target_revision WHERE id=?1)",
            [string(value, "id")?],
            |row| row.get::<_, bool>(0),
        )
        .map_err(|_| CommandError::database())?
    {
        return Ok(());
    }
    tx.execute("INSERT OR IGNORE INTO f025_target_revision(id,profile_id,effective_local_date,timezone,sequence,tdee_mcal,adjustment_mcal,target_mcal,p_bp,c_bp,f_bp,feature024_ref,confirmed_at) VALUES(?1,'local',?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)",params![string(value,"id")?,string(value,"effectiveLocalDate")?,string(value,"timezone")?,integer(value,"sequence")?,integer(value,"tdeeMcal")?,integer(value,"adjustmentMcal")?,integer(value,"targetMcal")?,integer(value,"pBp")?,integer(value,"cBp")?,integer(value,"fBp")?,string(value,"feature024Ref")?,string(value,"confirmedAt")?]).map_err(|_|CommandError::database())?;
    Ok(())
}

fn plan(tx: &Transaction<'_>, value: &Value) -> Result<(), CommandError> {
    let plan_id = string(value, "planId")?;
    tx.execute("INSERT INTO f025_daily_plan(id,profile_id,local_date,timezone,state,revision) VALUES(?1,'local',?2,?3,?4,?5) ON CONFLICT(id) DO UPDATE SET state=excluded.state,revision=excluded.revision,updated_at=CURRENT_TIMESTAMP WHERE excluded.revision>f025_daily_plan.revision",params![plan_id,string(value,"localDate")?,string(value,"timezone")?,string(value,"state")?,integer(value,"revision")?]).map_err(|_|CommandError::database())?;
    for meal in field(value, "meals")?
        .as_array()
        .ok_or_else(|| CommandError::typed("sync_invalid_payload", "meals không hợp lệ"))?
    {
        let meal_id = string(meal, "mealId")?;
        tx.execute("INSERT INTO f025_planned_meal(id,plan_id,label,sort_order,state,revision) VALUES(?1,?2,?3,?4,?5,?6) ON CONFLICT(id) DO UPDATE SET label=excluded.label,sort_order=excluded.sort_order,state=excluded.state,revision=excluded.revision,updated_at=CURRENT_TIMESTAMP WHERE excluded.revision>f025_planned_meal.revision",params![meal_id,plan_id,string(meal,"label")?,integer(meal,"sortOrder")?,string(meal,"state")?,integer(meal,"revision")?]).map_err(|_|CommandError::database())?;
        for component in field(meal, "components")?
            .as_array()
            .ok_or_else(|| CommandError::typed("sync_invalid_payload", "components không hợp lệ"))?
        {
            tx.execute("INSERT OR IGNORE INTO f025_planned_component(id,meal_id,food_id,food_version,planned_mg,p_mg,c_mg,f_mg,energy_mcal) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)",params![string(component,"componentId")?,meal_id,string(component,"foodId")?,integer(component,"foodVersion")?,integer(component,"plannedMg")?,integer(component,"proteinMg")?,integer(component,"carbMg")?,integer(component,"fatMg")?,integer(component,"energyMcal")?]).map_err(|_|CommandError::database())?;
        }
    }
    super::meal::rebuild_summary(tx, &string(value, "localDate")?)?;
    Ok(())
}

fn meal(tx: &Transaction<'_>, value: &Value) -> Result<(), CommandError> {
    let id = string(value, "mealId")?;
    tx.execute("UPDATE f025_planned_meal SET state=?2,revision=?3,updated_at=CURRENT_TIMESTAMP WHERE id=?1 AND revision<?3",params![id,string(value,"state")?,integer(value,"revision")?]).map_err(|_|CommandError::database())?;
    let date:Option<String>=tx.query_row("SELECT p.local_date FROM f025_planned_meal m JOIN f025_daily_plan p ON p.id=m.plan_id WHERE m.id=?1",[id],|row|row.get(0)).ok();
    if let Some(date) = date {
        super::meal::rebuild_summary(tx, &date)?
    }
    Ok(())
}

fn consumption(tx: &Transaction<'_>, value: &Value) -> Result<(), CommandError> {
    let id = string(value, "eventId")?;
    if tx
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM f025_consumption_event WHERE id=?1)",
            [&id],
            |row| row.get::<_, bool>(0),
        )
        .map_err(|_| CommandError::database())?
    {
        return Ok(());
    }
    tx.execute("INSERT OR IGNORE INTO f025_consumption_event(id,profile_id,stream_id,sequence,operation_id,local_date,timezone,meal_id,event_type,replaces_event_id,note) VALUES(?1,'local',?2,?3,?4,?5,?6,?7,?8,?9,?10)",params![id,string(value,"streamId")?,integer(value,"sequence")?,string(value,"operationId")?,string(value,"localDate")?,string(value,"timezone")?,optional_string(value,"mealId")?,string(value,"eventType")?,optional_string(value,"replacesEventId")?,optional_string(value,"note")?]).map_err(|_|CommandError::database())?;
    for component in field(value, "components")?
        .as_array()
        .ok_or_else(|| CommandError::typed("sync_invalid_payload", "components không hợp lệ"))?
    {
        tx.execute("INSERT OR IGNORE INTO f025_eaten_component(id,event_id,planned_component_id,food_id,food_version,food_name,actual_mg,p_mg,c_mg,f_mg,energy_mcal,source,classification,note) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14)",params![string(component,"componentId")?,id,optional_string(component,"plannedComponentId")?,string(component,"foodId")?,integer(component,"foodVersion")?,string(component,"foodName")?,integer(component,"actualMg")?,integer(component,"proteinMg")?,integer(component,"carbMg")?,integer(component,"fatMg")?,integer(component,"energyMcal")?,string(component,"source")?,string(component,"classification")?,optional_string(component,"note")?]).map_err(|_|CommandError::database())?;
    }
    tx.execute("INSERT INTO f025_eaten_record(stream_id,profile_id,local_date,meal_id,effective_event_id,status,energy_mcal,p_mg,c_mg,f_mg) VALUES(?1,'local',?2,?3,?4,?5,?6,?7,?8,?9) ON CONFLICT(stream_id) DO UPDATE SET effective_event_id=excluded.effective_event_id,status=excluded.status,energy_mcal=excluded.energy_mcal,p_mg=excluded.p_mg,c_mg=excluded.c_mg,f_mg=excluded.f_mg,updated_at=CURRENT_TIMESTAMP",params![string(value,"streamId")?,string(value,"localDate")?,optional_string(value,"mealId")?,id,string(value,"status")?,integer(value,"energyMcal")?,integer(value,"proteinMg")?,integer(value,"carbMg")?,integer(value,"fatMg")?]).map_err(|_|CommandError::database())?;
    super::meal::rebuild_summary(tx, &string(value, "localDate")?)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::migrations;
    use rusqlite::Connection;
    use serde_json::json;

    use crate::sync::{repository, ChangePayload, Hlc};

    #[test]
    fn relational_entities_replay_idempotently_and_rebuild_summary() {
        let mut connection = Connection::open_in_memory().unwrap();
        connection
            .pragma_update(None, "foreign_keys", "ON")
            .unwrap();
        migrations::run(&mut connection).unwrap();
        let food = json!({"foodId":"food","revision":1,"version":1,"archived":false,"name":"Gạo","baseMg":"100000","nutrition":{"proteinMg":"10000","carbMg":"20000","fatMg":"3000","energyMcal":"150000"},"nutritionPer100g":{"proteinMg":"10000","carbMg":"20000","fatMg":"3000","energyMcal":"150000"},"provenance":"label","verification":"verified","kind":"single","allergenState":"verified","allergens":[],"dietaryTags":[],"conversions":[{"unitCode":"serving","mgPerUnit":"150000","verification":"verified"}]});
        let pantry = json!({"itemId":"item","foodId":"food","stockMg":"300000","revision":1,"expiresOn":null,"location":"Nhà"});
        let target = json!({"id":"target","effectiveLocalDate":"2026-11-23","timezone":"Asia/Ho_Chi_Minh","sequence":1,"tdeeMcal":"2000000","adjustmentMcal":"0","targetMcal":"2000000","pBp":3000,"cBp":4000,"fBp":3000,"feature024Ref":"profile:test","confirmedAt":"2026-11-23T00:00:00Z"});
        let plan = json!({"planId":"plan","localDate":"2026-11-23","timezone":"Asia/Ho_Chi_Minh","state":"Active","revision":1,"meals":[{"mealId":"meal","label":"Sáng","sortOrder":0,"state":"Planned","revision":1,"components":[{"componentId":"planned","foodId":"food","foodVersion":1,"foodName":"Gạo","plannedMg":"100000","proteinMg":"10000","carbMg":"20000","fatMg":"3000","energyMcal":"150000"}]}]});
        let meal = json!({"mealId":"meal","label":"Sáng","sortOrder":0,"state":"Completed","revision":2,"components":[]});
        let consumed = json!({"eventId":"event","streamId":"stream","sequence":1,"operationId":"remote-operation","localDate":"2026-11-23","timezone":"Asia/Ho_Chi_Minh","mealId":"meal","eventType":"Recorded","replacesEventId":null,"note":null,"status":"active","energyMcal":"75000","proteinMg":"5000","carbMg":"10000","fatMg":"1500","components":[{"componentId":"actual","plannedComponentId":"planned","foodId":"food","foodVersion":1,"foodName":"Gạo","actualMg":"50000","proteinMg":"5000","carbMg":"10000","fatMg":"1500","energyMcal":"75000","source":"External","classification":"partial","note":null}]});
        for _ in 0..2 {
            let transaction = connection.transaction().unwrap();
            for (kind, value) in [
                ("f025_food", &food),
                ("f025_pantry", &pantry),
                ("f025_target", &target),
                ("f025_plan", &plan),
                ("f025_meal", &meal),
                ("f025_consumption", &consumed),
            ] {
                apply(&transaction, kind, value)
                    .unwrap_or_else(|error| panic!("{kind}: {error:?}"));
            }
            transaction.commit().unwrap();
        }
        assert_eq!(
            connection
                .query_row("SELECT COUNT(*) FROM f025_consumption_event", [], |row| row
                    .get::<_, i64>(0))
                .unwrap(),
            1
        );
        assert_eq!(connection.query_row("SELECT eaten_energy_mcal FROM f025_daily_summary WHERE local_date='2026-11-23'", [], |row| row.get::<_, i64>(0)).unwrap(), 75_000);
        assert_eq!(connection.query_row("SELECT planned_energy_mcal FROM f025_daily_summary WHERE local_date='2026-11-23'", [], |row| row.get::<_, i64>(0)).unwrap(), 0);
        assert_eq!(
            connection
                .query_row("SELECT COUNT(*) FROM f025_unit_conversion", [], |row| row
                    .get::<_, i64>(
                    0
                ))
                .unwrap(),
            1
        );
    }

    #[test]
    fn repository_deduplicates_feature_change_and_checkpoints_it() {
        let mut connection = Connection::open_in_memory().unwrap();
        connection
            .pragma_update(None, "foreign_keys", "ON")
            .unwrap();
        migrations::run(&mut connection).unwrap();
        let payload = ChangePayload {
            schema_version: 1,
            entity_type: "f025_food".into(),
            entity_id: "food".into(),
            operation: "upsert".into(),
            record_version: 1,
            hlc: Hlc {
                physical_ms: 10,
                counter: 0,
            },
            value: Some(
                json!({"foodId":"food","revision":1,"version":1,"archived":false,"name":"Gạo","baseMg":"100000","nutrition":{"proteinMg":"10000","carbMg":"20000","fatMg":"3000","energyMcal":"150000"},"nutritionPer100g":{"proteinMg":"10000","carbMg":"20000","fatMg":"3000","energyMcal":"150000"},"provenance":"label","verification":"verified","kind":"single","allergenState":"verified","allergens":[],"dietaryTags":[],"conversions":[]}),
            ),
        };
        let device = "00000000-0000-4000-8000-000000000025";
        assert_eq!(
            repository::apply(&mut connection, device, 1, "change", "set", &payload).unwrap(),
            "applied"
        );
        assert_eq!(
            repository::apply(&mut connection, device, 1, "change", "set", &payload).unwrap(),
            "duplicate"
        );
        assert_eq!(repository::checkpoint(&connection, device).unwrap(), 1);
        assert_eq!(
            connection
                .query_row("SELECT COUNT(*) FROM f025_food_version", [], |row| row
                    .get::<_, i64>(0))
                .unwrap(),
            1
        );
    }

    #[test]
    fn rejects_unknown_or_incomplete_feature_payloads() {
        let mut connection = Connection::open_in_memory().unwrap();
        connection
            .pragma_update(None, "foreign_keys", "ON")
            .unwrap();
        migrations::run(&mut connection).unwrap();
        let tx = connection.transaction().unwrap();
        assert!(validates("f025_food", "upsert", Some(&json!({}))));
        assert!(!validates("f025_food", "delete", None));
        assert_eq!(
            apply(&tx, "unknown", &json!({})).unwrap_err().code,
            "sync_invalid_payload"
        );
        assert_eq!(
            apply(&tx, "f025_food", &json!({"foodId":1}))
                .unwrap_err()
                .code,
            "sync_invalid_payload"
        );
        assert_eq!(
            apply(&tx, "f025_pantry", &json!({"itemId":"item"}))
                .unwrap_err()
                .code,
            "sync_invalid_payload"
        );
    }
}
