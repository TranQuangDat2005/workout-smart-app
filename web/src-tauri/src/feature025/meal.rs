use std::collections::BTreeMap;
use std::sync::Mutex;

use rusqlite::{params, Connection, OptionalExtension, Transaction};
use serde::{Deserialize, Serialize};
use serde_json::json;
use sha2::{Digest, Sha256};

use super::food::{
    AllergenState, Diet, DietaryTag, FoodKind, FoodReferenceDraft, FoodReferenceVersion,
    NutritionFields, Portion, UnitConversion, Verification,
};
use super::macro_target::{self, Totals};
use crate::CommandError;

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct MutationEnvelope {
    operation_id: String,
    idempotency_key: String,
    payload_version: i64,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct NutritionPolicyInput {
    diet: String,
    blocked_allergens: Vec<String>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct PlannedComponentInput {
    component_id: Option<String>,
    food_id: String,
    planned_mg: String,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct SaveMealInput {
    plan_id: Option<String>,
    plan_expected_revision: Option<i64>,
    meal_id: Option<String>,
    meal_expected_revision: Option<i64>,
    local_date: String,
    timezone: String,
    label: String,
    sort_order: i64,
    components: Vec<PlannedComponentInput>,
    policy: NutritionPolicyInput,
    mutation: MutationEnvelope,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct ActualComponentInput {
    component_id: Option<String>,
    planned_component_id: Option<String>,
    food_id: String,
    actual_mg: String,
    source: String,
    classification: String,
    note: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct RecordConsumptionInput {
    stream_id: String,
    meal_id: Option<String>,
    local_date: String,
    timezone: String,
    event_type: String,
    replaces_event_id: Option<String>,
    components: Vec<ActualComponentInput>,
    note: Option<String>,
    mutation: MutationEnvelope,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct SetMealStateInput {
    meal_id: String,
    expected_revision: i64,
    to_state: String,
    mutation: MutationEnvelope,
}

#[derive(Debug, Clone, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ComponentView {
    component_id: String,
    food_id: String,
    food_version: i64,
    food_name: String,
    planned_mg: String,
    protein_mg: String,
    carb_mg: String,
    fat_mg: String,
    energy_mcal: String,
}

#[derive(Debug, Clone, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct MealView {
    meal_id: String,
    label: String,
    sort_order: i64,
    state: String,
    revision: i64,
    components: Vec<ComponentView>,
}

#[derive(Debug, Clone, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PlanView {
    plan_id: String,
    local_date: String,
    timezone: String,
    state: String,
    revision: i64,
    meals: Vec<MealView>,
}

#[derive(Debug, Clone, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct SummaryView {
    local_date: String,
    target_energy_mcal: String,
    planned_energy_mcal: String,
    eaten_energy_mcal: String,
    remaining_energy_mcal: String,
    over_energy_mcal: String,
    forecast_energy_mcal: String,
    protein_mg: String,
    carb_mg: String,
    fat_mg: String,
}

#[derive(Debug, Clone, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DailyWorkspace {
    local_date: String,
    plan: Option<PlanView>,
    target: Option<macro_target::TargetRevision>,
    summary: SummaryView,
}

#[derive(Debug, Clone, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ConsumptionResult {
    event_id: String,
    stream_id: String,
    sequence: i64,
    event_type: String,
    local_date: String,
    summary: SummaryView,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct HistoryComponent {
    planned_component_id: Option<String>,
    food_id: String,
    food_name: String,
    actual_mg: String,
    source: String,
    classification: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ConsumptionHistory {
    event_id: String,
    stream_id: String,
    sequence: i64,
    meal_id: Option<String>,
    event_type: String,
    replaces_event_id: Option<String>,
    effective: bool,
    components: Vec<HistoryComponent>,
}

fn valid_date(value: &str) -> bool {
    let bytes = value.as_bytes();
    bytes.len() == 10
        && bytes[4] == b'-'
        && bytes[7] == b'-'
        && bytes
            .iter()
            .enumerate()
            .all(|(i, b)| matches!(i, 4 | 7) || b.is_ascii_digit())
}

fn text(value: &str, field: &str) -> Result<(), CommandError> {
    if value.trim().is_empty() || value.chars().any(char::is_control) {
        Err(CommandError::validation(format!("{field} không hợp lệ")))
    } else {
        Ok(())
    }
}

fn positive(value: &str, field: &str) -> Result<i64, CommandError> {
    if !value.bytes().all(|byte| byte.is_ascii_digit()) || value.starts_with('0') {
        return Err(CommandError::validation(format!("{field} không hợp lệ")));
    }
    value
        .parse::<i64>()
        .ok()
        .filter(|value| *value > 0)
        .ok_or_else(|| CommandError::validation(format!("{field} không hợp lệ")))
}

fn validate_mutation(mutation: &MutationEnvelope) -> Result<(), CommandError> {
    text(&mutation.operation_id, "Operation ID")?;
    text(&mutation.idempotency_key, "Idempotency key")?;
    if mutation.payload_version != 1 {
        return Err(CommandError::typed(
            "unsupported_payload",
            "Phiên bản mutation chưa hỗ trợ",
        ));
    }
    Ok(())
}

fn hash<T: Serialize>(input: &T) -> Result<String, CommandError> {
    Ok(format!(
        "{:x}",
        Sha256::digest(serde_json::to_vec(input).map_err(|_| CommandError::database())?)
    ))
}

fn diet(value: &str) -> Result<Diet, CommandError> {
    match value {
        "omnivore" => Ok(Diet::Omnivore),
        "vegetarian" => Ok(Diet::Vegetarian),
        "vegan" => Ok(Diet::Vegan),
        _ => Err(CommandError::validation("Chế độ ăn không hợp lệ")),
    }
}

fn verification(value: &str) -> Result<Verification, CommandError> {
    match value {
        "verified" => Ok(Verification::Verified),
        "unverified" => Ok(Verification::Unverified),
        "needs_input" => Ok(Verification::NeedsInput),
        _ => Err(CommandError::database()),
    }
}

fn load_food(
    tx: &Transaction<'_>,
    food_id: &str,
    requested_version: Option<i64>,
) -> Result<FoodReferenceVersion, CommandError> {
    let row = tx.query_row(
        "SELECT v.version,v.name,v.base_mg,v.raw_p_mg,v.raw_c_mg,v.raw_f_mg,v.raw_energy_mcal,
         v.provenance,v.verification,v.food_kind,v.allergen_state,v.allergen_json,v.dietary_json
         FROM f025_food f JOIN f025_food_version v ON v.food_id=f.id
         WHERE f.id=?1 AND f.archived_at IS NULL AND v.version=COALESCE(?2,(SELECT MAX(version) FROM f025_food_version WHERE food_id=f.id))",
        params![food_id,requested_version], |row| Ok((row.get::<_,i64>(0)?,row.get::<_,String>(1)?,row.get::<_,i64>(2)?,row.get::<_,Option<i64>>(3)?,row.get::<_,Option<i64>>(4)?,row.get::<_,Option<i64>>(5)?,row.get::<_,Option<i64>>(6)?,row.get::<_,String>(7)?,row.get::<_,String>(8)?,row.get::<_,String>(9)?,row.get::<_,String>(10)?,row.get::<_,String>(11)?,row.get::<_,String>(12)?)),
    ).optional().map_err(|_| CommandError::database())?
        .ok_or_else(|| CommandError::typed("not_found","FoodReference không tồn tại"))?;
    let conversions = tx.prepare("SELECT unit_code,mg_per_unit,verification FROM f025_unit_conversion WHERE food_id=?1 AND food_version=?2 ORDER BY unit_code")
        .map_err(|_|CommandError::database())?.query_map(params![food_id,row.0],|r|Ok(UnitConversion{unit_code:match r.get::<_,String>(0)?.as_str(){"serving"=>super::food::ConversionUnit::Serving,"ml"=>super::food::ConversionUnit::Ml,_=>return Err(rusqlite::Error::InvalidQuery)},mg_per_unit:r.get(1)?,verification:match r.get::<_,String>(2)?.as_str(){"verified"=>Verification::Verified,"unverified"=>Verification::Unverified,_=>Verification::NeedsInput}}))
        .map_err(|_|CommandError::database())?.collect::<rusqlite::Result<Vec<_>>>().map_err(|_|CommandError::database())?;
    let tags: Vec<String> = serde_json::from_str(&row.12).map_err(|_| CommandError::database())?;
    let allergens: Vec<String> =
        serde_json::from_str(&row.11).map_err(|_| CommandError::database())?;
    FoodReferenceVersion::new(
        food_id.to_owned(),
        row.0,
        FoodReferenceDraft {
            name: row.1,
            base_mg: row.2,
            nutrition: NutritionFields {
                protein_mg: row.3,
                carb_mg: row.4,
                fat_mg: row.5,
                energy_mcal: row.6,
            },
            provenance: row.7,
            verification: verification(&row.8)?,
            kind: if row.9 == "composite" {
                FoodKind::Composite
            } else {
                FoodKind::Single
            },
            allergen_state: match row.10.as_str() {
                "verified" => AllergenState::Verified,
                "needs_input" => AllergenState::NeedsInput,
                _ => AllergenState::Unknown,
            },
            allergens: Some(allergens),
            dietary_tags: Some(
                tags.into_iter()
                    .filter_map(|tag| match tag.as_str() {
                        "vegetarian" => Some(DietaryTag::Vegetarian),
                        "vegan" => Some(DietaryTag::Vegan),
                        _ => None,
                    })
                    .collect(),
            ),
            conversions,
        },
    )
    .map_err(|error| CommandError::validation(format!("FoodReference không hợp lệ: {error:?}")))
}

fn receipt<T: for<'de> Deserialize<'de>>(
    tx: &Transaction<'_>,
    key: &str,
    payload_hash: &str,
) -> Result<Option<T>, CommandError> {
    let found = tx
        .query_row(
            "SELECT payload_hash,result_json FROM f025_mutation_receipt WHERE idempotency_key=?1",
            [key],
            |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
        )
        .optional()
        .map_err(|_| CommandError::database())?;
    match found {
        Some((existing, result)) if existing == payload_hash => serde_json::from_str(&result)
            .map(Some)
            .map_err(|_| CommandError::database()),
        Some(_) => Err(CommandError::typed(
            "idempotency_conflict",
            "Idempotency key đã dùng với payload khác",
        )),
        None => Ok(None),
    }
}

fn save_receipt<T: Serialize>(
    tx: &Transaction<'_>,
    mutation: &MutationEnvelope,
    kind: &str,
    payload_hash: &str,
    result: &T,
) -> Result<(), CommandError> {
    tx.execute("INSERT INTO f025_mutation_receipt(idempotency_key,operation_id,operation_type,payload_hash,result_json) VALUES(?1,?2,?3,?4,?5)",params![mutation.idempotency_key,mutation.operation_id,kind,payload_hash,serde_json::to_string(result).map_err(|_|CommandError::database())?]).map_err(|_|CommandError::database())?;
    Ok(())
}

pub(crate) fn save_meal(
    connection: &Mutex<Connection>,
    input: SaveMealInput,
) -> Result<PlanView, CommandError> {
    validate_mutation(&input.mutation)?;
    if !valid_date(&input.local_date) {
        return Err(CommandError::validation("Ngày plan không hợp lệ"));
    }
    text(&input.timezone, "Múi giờ")?;
    text(&input.label, "Tên bữa")?;
    if input.sort_order < 0 || input.components.is_empty() {
        return Err(CommandError::validation("Bữa ăn phải có thành phần"));
    }
    let payload_hash = hash(&input)?;
    let mut connection = connection.lock().map_err(|_| CommandError::database())?;
    let tx = connection
        .transaction()
        .map_err(|_| CommandError::database())?;
    if let Some(result) = receipt::<PlanView>(&tx, &input.mutation.idempotency_key, &payload_hash)?
    {
        return Ok(result);
    }
    let existing_plan = tx
        .query_row(
            "SELECT id,revision FROM f025_daily_plan WHERE profile_id='local' AND local_date=?1",
            [&input.local_date],
            |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?)),
        )
        .optional()
        .map_err(|_| CommandError::database())?;
    let (plan_id, plan_revision) = match existing_plan {
        Some((id, rev)) => {
            if input.plan_id.as_deref().is_some_and(|v| v != id)
                || input.plan_expected_revision != Some(rev)
            {
                return Err(CommandError::typed(
                    "revision_conflict",
                    "Daily plan đã thay đổi",
                ));
            }
            tx.execute("UPDATE f025_daily_plan SET revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=?1 AND revision=?2",params![id,rev]).map_err(|_|CommandError::database())?;
            (id, rev + 1)
        }
        None => {
            if input.plan_expected_revision.is_some() {
                return Err(CommandError::typed(
                    "revision_conflict",
                    "Daily plan chưa tồn tại",
                ));
            }
            let id = input
                .plan_id
                .clone()
                .unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
            tx.execute("INSERT INTO f025_daily_plan(id,profile_id,local_date,timezone,state) VALUES(?1,'local',?2,?3,'Active')",params![id,input.local_date,input.timezone]).map_err(|_|CommandError::database())?;
            (id, 1)
        }
    };
    let meal_id = input
        .meal_id
        .clone()
        .unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
    let existing_meal = tx
        .query_row(
            "SELECT revision FROM f025_planned_meal WHERE id=?1 AND plan_id=?2",
            params![meal_id, plan_id],
            |r| r.get::<_, i64>(0),
        )
        .optional()
        .map_err(|_| CommandError::database())?;
    let meal_revision = match existing_meal {
        Some(rev) => {
            if input.meal_expected_revision != Some(rev) {
                return Err(CommandError::typed(
                    "revision_conflict",
                    "Bữa ăn đã thay đổi",
                ));
            }
            let used=tx.query_row("SELECT EXISTS(SELECT 1 FROM f025_eaten_component WHERE planned_component_id IN (SELECT id FROM f025_planned_component WHERE meal_id=?1))",[&meal_id],|r|r.get::<_,bool>(0)).map_err(|_|CommandError::database())?;
            if used {
                return Err(CommandError::typed(
                    "policy_violation",
                    "Không sửa trực tiếp bữa đã ghi ăn",
                ));
            }
            tx.execute(
                "DELETE FROM f025_planned_component WHERE meal_id=?1",
                [&meal_id],
            )
            .map_err(|_| CommandError::database())?;
            tx.execute("UPDATE f025_planned_meal SET label=?2,sort_order=?3,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=?1",params![meal_id,input.label,input.sort_order]).map_err(|_|CommandError::database())?;
            rev + 1
        }
        None => {
            if input.meal_expected_revision.is_some() {
                return Err(CommandError::typed(
                    "revision_conflict",
                    "Bữa ăn chưa tồn tại",
                ));
            }
            tx.execute(
                "INSERT INTO f025_planned_meal(id,plan_id,label,sort_order) VALUES(?1,?2,?3,?4)",
                params![meal_id, plan_id, input.label, input.sort_order],
            )
            .map_err(|_| CommandError::database())?;
            1
        }
    };
    for component in &input.components {
        let mass = positive(&component.planned_mg, "Khẩu phần")?;
        let food = load_food(&tx, &component.food_id, None)?;
        food.check_policy(diet(&input.policy.diet)?, &input.policy.blocked_allergens)
            .map_err(|error| {
                CommandError::typed(
                    if matches!(error, super::food::FoodError::NeedsInput(_)) {
                        "needs_input"
                    } else {
                        "policy_violation"
                    },
                    format!("Không thể dùng thực phẩm: {error:?}"),
                )
            })?;
        let snapshot = food
            .snapshot_portion(food.draft().kind, Portion::MassMg(mass))
            .map_err(|error| {
                CommandError::typed(
                    "needs_input",
                    format!("Không thể tính khẩu phần: {error:?}"),
                )
            })?;
        tx.execute("INSERT INTO f025_planned_component(id,meal_id,food_id,food_version,planned_mg,p_mg,c_mg,f_mg,energy_mcal) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)",params![component.component_id.clone().unwrap_or_else(||uuid::Uuid::new_v4().to_string()),meal_id,snapshot.food_id,snapshot.food_version,snapshot.portion_mg,snapshot.nutrition.protein_mg,snapshot.nutrition.carb_mg,snapshot.nutrition.fat_mg,snapshot.nutrition.energy_mcal]).map_err(|_|CommandError::database())?;
    }
    rebuild_summary(&tx, &input.local_date)?;
    let result = load_plan(&tx, &plan_id)?.ok_or_else(CommandError::database)?;
    let payload = serde_json::to_value(&result).map_err(|_| CommandError::database())?;
    crate::sync::repository::enqueue_entity(
        &tx,
        "f025_plan",
        &plan_id,
        plan_revision,
        "upsert",
        Some(&payload),
    )?;
    save_receipt(&tx, &input.mutation, "meal_save", &payload_hash, &result)?;
    tx.commit().map_err(|_| CommandError::database())?;
    let _ = meal_revision;
    Ok(result)
}

fn load_plan(connection: &Connection, plan_id: &str) -> Result<Option<PlanView>, CommandError> {
    let plan = connection
        .query_row(
            "SELECT id,local_date,timezone,state,revision FROM f025_daily_plan WHERE id=?1",
            [plan_id],
            |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, String>(2)?,
                    r.get::<_, String>(3)?,
                    r.get::<_, i64>(4)?,
                ))
            },
        )
        .optional()
        .map_err(|_| CommandError::database())?;
    let Some((id, date, timezone, state, revision)) = plan else {
        return Ok(None);
    };
    let mut stmt=connection.prepare("SELECT id,label,sort_order,state,revision FROM f025_planned_meal WHERE plan_id=?1 ORDER BY sort_order,id").map_err(|_|CommandError::database())?;
    let rows = stmt
        .query_map([&id], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, i64>(2)?,
                r.get::<_, String>(3)?,
                r.get::<_, i64>(4)?,
            ))
        })
        .map_err(|_| CommandError::database())?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|_| CommandError::database())?;
    let mut meals = Vec::new();
    for (meal_id, label, sort_order, meal_state, meal_revision) in rows {
        let components=connection.prepare("SELECT c.id,c.food_id,c.food_version,v.name,c.planned_mg,c.p_mg,c.c_mg,c.f_mg,c.energy_mcal FROM f025_planned_component c JOIN f025_food_version v ON v.food_id=c.food_id AND v.version=c.food_version WHERE c.meal_id=?1 ORDER BY c.id").map_err(|_|CommandError::database())?.query_map([&meal_id],|r|Ok(ComponentView{component_id:r.get(0)?,food_id:r.get(1)?,food_version:r.get(2)?,food_name:r.get(3)?,planned_mg:r.get::<_,i64>(4)?.to_string(),protein_mg:r.get::<_,i64>(5)?.to_string(),carb_mg:r.get::<_,i64>(6)?.to_string(),fat_mg:r.get::<_,i64>(7)?.to_string(),energy_mcal:r.get::<_,i64>(8)?.to_string()})).map_err(|_|CommandError::database())?.collect::<rusqlite::Result<Vec<_>>>().map_err(|_|CommandError::database())?;
        meals.push(MealView {
            meal_id,
            label,
            sort_order,
            state: meal_state,
            revision: meal_revision,
            components,
        });
    }
    Ok(Some(PlanView {
        plan_id: id,
        local_date: date,
        timezone,
        state,
        revision,
        meals,
    }))
}

fn summary_row(connection: &Connection, date: &str) -> Result<SummaryView, CommandError> {
    connection.query_row("SELECT local_date,target_energy_mcal,planned_energy_mcal,eaten_energy_mcal,remaining_energy_mcal,over_energy_mcal,forecast_energy_mcal,p_mg,c_mg,f_mg FROM f025_daily_summary WHERE profile_id='local' AND local_date=?1",[date],|r|Ok(SummaryView{local_date:r.get(0)?,target_energy_mcal:r.get::<_,i64>(1)?.to_string(),planned_energy_mcal:r.get::<_,i64>(2)?.to_string(),eaten_energy_mcal:r.get::<_,i64>(3)?.to_string(),remaining_energy_mcal:r.get::<_,i64>(4)?.to_string(),over_energy_mcal:r.get::<_,i64>(5)?.to_string(),forecast_energy_mcal:r.get::<_,i64>(6)?.to_string(),protein_mg:r.get::<_,i64>(7)?.to_string(),carb_mg:r.get::<_,i64>(8)?.to_string(),fat_mg:r.get::<_,i64>(9)?.to_string()})).optional().map_err(|_|CommandError::database())?.map_or_else(||Ok(SummaryView{local_date:date.into(),target_energy_mcal:"0".into(),planned_energy_mcal:"0".into(),eaten_energy_mcal:"0".into(),remaining_energy_mcal:"0".into(),over_energy_mcal:"0".into(),forecast_energy_mcal:"0".into(),protein_mg:"0".into(),carb_mg:"0".into(),fat_mg:"0".into()}),Ok)
}

fn effective_target_tx(
    tx: &Transaction<'_>,
    date: &str,
) -> Result<Option<(i64, i64, i64, i64)>, CommandError> {
    tx.query_row("SELECT target_mcal,p_bp,c_bp,f_bp FROM f025_target_revision WHERE profile_id='local' AND effective_local_date<=?1 ORDER BY effective_local_date DESC,sequence DESC LIMIT 1",[date],|r|Ok((r.get(0)?,r.get(1)?,r.get(2)?,r.get(3)?))).optional().map_err(|_|CommandError::database())
}

pub(crate) fn rebuild_summary(tx: &Transaction<'_>, date: &str) -> Result<(), CommandError> {
    let eaten=tx.query_row("SELECT COALESCE(SUM(energy_mcal),0),COALESCE(SUM(p_mg),0),COALESCE(SUM(c_mg),0),COALESCE(SUM(f_mg),0) FROM f025_eaten_record WHERE profile_id='local' AND local_date=?1 AND status='active'",[date],|r|Ok(Totals{energy_mcal:r.get(0)?,protein_mg:r.get(1)?,carb_mg:r.get(2)?,fat_mg:r.get(3)?})).map_err(|_|CommandError::database())?;
    let mut planned = Totals {
        energy_mcal: 0,
        protein_mg: 0,
        carb_mg: 0,
        fat_mg: 0,
    };
    let mut statement=tx.prepare("SELECT c.id,c.planned_mg,c.energy_mcal,c.p_mg,c.c_mg,c.f_mg FROM f025_planned_component c JOIN f025_planned_meal m ON m.id=c.meal_id JOIN f025_daily_plan p ON p.id=m.plan_id WHERE p.local_date=?1 AND m.state='Planned'").map_err(|_|CommandError::database())?;
    let components = statement
        .query_map([date], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, i64>(1)?,
                r.get::<_, i64>(2)?,
                r.get::<_, i64>(3)?,
                r.get::<_, i64>(4)?,
                r.get::<_, i64>(5)?,
            ))
        })
        .map_err(|_| CommandError::database())?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|_| CommandError::database())?;
    drop(statement);
    for (id, mass, energy, p, c, f) in components {
        let(allocation,replaced)=tx.query_row("SELECT COALESCE(SUM(CASE WHEN ec.classification IN ('matched','partial') THEN ec.actual_mg ELSE 0 END),0),COALESCE(MAX(CASE WHEN ec.classification='replacement' THEN 1 ELSE 0 END),0) FROM f025_eaten_component ec JOIN f025_eaten_record er ON er.effective_event_id=ec.event_id WHERE ec.planned_component_id=?1 AND er.status='active'",[id],|r|Ok((r.get::<_,i64>(0)?,r.get::<_,i64>(1)?))).map_err(|_|CommandError::database())?;
        let remaining = if replaced == 1 {
            0
        } else {
            mass.saturating_sub(allocation).max(0)
        };
        let scale = |value: i64| -> Result<i64, CommandError> {
            i64::try_from(i128::from(value) * i128::from(remaining) / i128::from(mass))
                .map_err(|_| CommandError::validation("Planned total vượt giới hạn"))
        };
        planned.energy_mcal += scale(energy)?;
        planned.protein_mg += scale(p)?;
        planned.carb_mg += scale(c)?;
        planned.fat_mg += scale(f)?;
    }
    let target = if let Some((energy, p, c, f)) = effective_target_tx(tx, date)? {
        Totals {
            energy_mcal: energy,
            protein_mg: energy * p / 10000 / 4,
            carb_mg: energy * c / 10000 / 4,
            fat_mg: energy * f / 10000 / 9,
        }
    } else {
        Totals {
            energy_mcal: 0,
            protein_mg: 0,
            carb_mg: 0,
            fat_mg: 0,
        }
    };
    let progress = macro_target::progress(target, planned, eaten)?;
    tx.execute("INSERT INTO f025_daily_summary(profile_id,local_date,target_energy_mcal,planned_energy_mcal,eaten_energy_mcal,remaining_energy_mcal,over_energy_mcal,forecast_energy_mcal,p_mg,c_mg,f_mg) VALUES('local',?1,?2,?3,?4,?5,?6,?7,?8,?9,?10) ON CONFLICT(profile_id,local_date) DO UPDATE SET target_energy_mcal=excluded.target_energy_mcal,planned_energy_mcal=excluded.planned_energy_mcal,eaten_energy_mcal=excluded.eaten_energy_mcal,remaining_energy_mcal=excluded.remaining_energy_mcal,over_energy_mcal=excluded.over_energy_mcal,forecast_energy_mcal=excluded.forecast_energy_mcal,p_mg=excluded.p_mg,c_mg=excluded.c_mg,f_mg=excluded.f_mg,updated_at=CURRENT_TIMESTAMP",params![date,target.energy_mcal,planned.energy_mcal,eaten.energy_mcal,progress.remaining.energy_mcal,progress.over.energy_mcal,progress.forecast.energy_mcal,eaten.protein_mg,eaten.carb_mg,eaten.fat_mg]).map_err(|_|CommandError::database())?;
    Ok(())
}

pub(crate) fn daily(
    connection: &Mutex<Connection>,
    date: &str,
) -> Result<DailyWorkspace, CommandError> {
    if !valid_date(date) {
        return Err(CommandError::validation("Ngày không hợp lệ"));
    }
    let (plan, summary) = {
        let guard = connection.lock().map_err(|_| CommandError::database())?;
        let plan_id = guard
            .query_row(
                "SELECT id FROM f025_daily_plan WHERE profile_id='local' AND local_date=?1",
                [date],
                |r| r.get::<_, String>(0),
            )
            .optional()
            .map_err(|_| CommandError::database())?;
        let plan = plan_id
            .as_deref()
            .map(|id| load_plan(&guard, id))
            .transpose()?
            .flatten();
        (plan, summary_row(&guard, date)?)
    };
    let target = macro_target::effective(connection, date)?;
    Ok(DailyWorkspace {
        local_date: date.into(),
        plan,
        target,
        summary,
    })
}

pub(crate) fn period(
    connection: &Mutex<Connection>,
    from: &str,
    to: &str,
) -> Result<Vec<SummaryView>, CommandError> {
    if !valid_date(from) || !valid_date(to) || from > to {
        return Err(CommandError::validation("Khoảng ngày không hợp lệ"));
    }
    let guard = connection.lock().map_err(|_| CommandError::database())?;
    let mut stmt=guard.prepare("SELECT local_date FROM f025_daily_summary WHERE profile_id='local' AND local_date BETWEEN ?1 AND ?2 ORDER BY local_date").map_err(|_|CommandError::database())?;
    let dates = stmt
        .query_map(params![from, to], |r| r.get::<_, String>(0))
        .map_err(|_| CommandError::database())?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|_| CommandError::database())?;
    dates
        .into_iter()
        .map(|date| summary_row(&guard, &date))
        .collect()
}

pub(crate) fn history(
    connection: &Mutex<Connection>,
    local_date: &str,
) -> Result<Vec<ConsumptionHistory>, CommandError> {
    if !valid_date(local_date) {
        return Err(CommandError::validation("Ngày không hợp lệ"));
    }
    let guard = connection.lock().map_err(|_| CommandError::database())?;
    let mut statement = guard
        .prepare(
            "SELECT e.id,e.stream_id,e.sequence,e.meal_id,e.event_type,e.replaces_event_id,
                    CASE WHEN r.effective_event_id=e.id THEN 1 ELSE 0 END
             FROM f025_consumption_event e
             LEFT JOIN f025_eaten_record r ON r.stream_id=e.stream_id
             WHERE e.local_date=?1 ORDER BY e.created_at,e.stream_id,e.sequence",
        )
        .map_err(|_| CommandError::database())?;
    let events = statement
        .query_map([local_date], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, i64>(2)?,
                row.get::<_, Option<String>>(3)?,
                row.get::<_, String>(4)?,
                row.get::<_, Option<String>>(5)?,
                row.get::<_, bool>(6)?,
            ))
        })
        .map_err(|_| CommandError::database())?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|_| CommandError::database())?;
    events
        .into_iter()
        .map(
            |(event_id, stream_id, sequence, meal_id, event_type, replaces_event_id, effective)| {
                let mut components = guard
                .prepare(
                    "SELECT planned_component_id,food_id,food_name,actual_mg,source,classification
                     FROM f025_eaten_component WHERE event_id=?1 ORDER BY id",
                )
                .map_err(|_| CommandError::database())?;
                let components = components
                    .query_map([&event_id], |row| {
                        Ok(HistoryComponent {
                            planned_component_id: row.get(0)?,
                            food_id: row.get(1)?,
                            food_name: row.get(2)?,
                            actual_mg: row.get::<_, i64>(3)?.to_string(),
                            source: row.get(4)?,
                            classification: row.get(5)?,
                        })
                    })
                    .map_err(|_| CommandError::database())?
                    .collect::<rusqlite::Result<Vec<_>>>()
                    .map_err(|_| CommandError::database())?;
                Ok(ConsumptionHistory {
                    event_id,
                    stream_id,
                    sequence,
                    meal_id,
                    event_type,
                    replaces_event_id,
                    effective,
                    components,
                })
            },
        )
        .collect()
}

fn validate_actual(component: &ActualComponentInput) -> Result<(), CommandError> {
    text(&component.food_id, "FoodReference")?;
    positive(&component.actual_mg, "Khẩu phần thực tế")?;
    if !matches!(component.source.as_str(), "Pantry" | "External" | "Other") {
        return Err(CommandError::validation("Nguồn món ăn không hợp lệ"));
    }
    if !matches!(
        component.classification.as_str(),
        "matched" | "partial" | "replacement" | "additional" | "unplanned"
    ) {
        return Err(CommandError::validation("Phân loại actual không hợp lệ"));
    }
    if matches!(
        component.classification.as_str(),
        "matched" | "partial" | "replacement"
    ) && component.planned_component_id.is_none()
    {
        return Err(CommandError::validation("Actual cần planned component"));
    }
    Ok(())
}

pub(crate) fn record(
    connection: &Mutex<Connection>,
    input: RecordConsumptionInput,
) -> Result<ConsumptionResult, CommandError> {
    validate_mutation(&input.mutation)?;
    text(&input.stream_id, "Consumption stream")?;
    text(&input.timezone, "Múi giờ")?;
    if !valid_date(&input.local_date) {
        return Err(CommandError::validation("Ngày ghi ăn không hợp lệ"));
    }
    if !matches!(
        input.event_type.as_str(),
        "Recorded" | "Corrected" | "Reversed"
    ) {
        return Err(CommandError::validation(
            "Loại consumption event không hợp lệ",
        ));
    }
    if input.event_type == "Recorded" && input.replaces_event_id.is_some()
        || input.event_type != "Recorded" && input.replaces_event_id.is_none()
    {
        return Err(CommandError::validation(
            "Liên kết event thay thế không hợp lệ",
        ));
    }
    if input.event_type == "Reversed" && !input.components.is_empty()
        || input.event_type != "Reversed" && input.components.is_empty()
    {
        return Err(CommandError::validation("Thành phần actual không hợp lệ"));
    }
    for component in &input.components {
        validate_actual(component)?;
    }
    let payload_hash = hash(&input)?;
    let mut guard = connection.lock().map_err(|_| CommandError::database())?;
    let tx = guard.transaction().map_err(|_| CommandError::database())?;
    if let Some(result) =
        receipt::<ConsumptionResult>(&tx, &input.mutation.idempotency_key, &payload_hash)?
    {
        return Ok(result);
    }
    if let Some(meal_id) = &input.meal_id {
        let date=tx.query_row("SELECT p.local_date FROM f025_planned_meal m JOIN f025_daily_plan p ON p.id=m.plan_id WHERE m.id=?1",[meal_id],|r|r.get::<_,String>(0)).optional().map_err(|_|CommandError::database())?.ok_or_else(||CommandError::typed("not_found","Không tìm thấy bữa ăn"))?;
        if date != input.local_date {
            return Err(CommandError::validation("Bữa ăn không thuộc ngày đã chọn"));
        }
    }
    let current = tx
        .query_row(
            "SELECT effective_event_id,status FROM f025_eaten_record WHERE stream_id=?1",
            [&input.stream_id],
            |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
        )
        .optional()
        .map_err(|_| CommandError::database())?;
    if input.event_type == "Recorded" && current.is_some() {
        return Err(CommandError::typed(
            "revision_conflict",
            "Consumption stream đã tồn tại",
        ));
    }
    if input.event_type != "Recorded"
        && current.as_ref().map(|v| v.0.as_str()) != input.replaces_event_id.as_deref()
    {
        return Err(CommandError::typed(
            "revision_conflict",
            "Consumption event không còn hiệu lực",
        ));
    }
    let sequence = tx
        .query_row(
            "SELECT COALESCE(MAX(sequence),0)+1 FROM f025_consumption_event WHERE stream_id=?1",
            [&input.stream_id],
            |r| r.get::<_, i64>(0),
        )
        .map_err(|_| CommandError::database())?;
    let event_id = uuid::Uuid::new_v4().to_string();
    tx.execute("INSERT INTO f025_consumption_event(id,profile_id,stream_id,sequence,operation_id,local_date,timezone,meal_id,event_type,replaces_event_id,note) VALUES(?1,'local',?2,?3,?4,?5,?6,?7,?8,?9,?10)",params![event_id,input.stream_id,sequence,input.mutation.operation_id,input.local_date,input.timezone,input.meal_id,input.event_type,input.replaces_event_id,input.note]).map_err(|_|CommandError::database())?;
    let mut stock_delta: BTreeMap<String, i64> = BTreeMap::new();
    if let Some(old) = &input.replaces_event_id {
        let mut stmt=tx.prepare("SELECT food_id,actual_mg FROM f025_eaten_component WHERE event_id=?1 AND source='Pantry'").map_err(|_|CommandError::database())?;
        let olds = stmt
            .query_map([old], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?)))
            .map_err(|_| CommandError::database())?
            .collect::<rusqlite::Result<Vec<_>>>()
            .map_err(|_| CommandError::database())?;
        for (food, mass) in olds {
            *stock_delta.entry(food).or_default() += mass;
        }
    }
    let mut totals = Totals {
        energy_mcal: 0,
        protein_mg: 0,
        carb_mg: 0,
        fat_mg: 0,
    };
    for component in &input.components {
        let mass = positive(&component.actual_mg, "Khẩu phần thực tế")?;
        let version = component
            .planned_component_id
            .as_ref()
            .map(|id| {
                tx.query_row(
                    "SELECT food_version FROM f025_planned_component WHERE id=?1 AND food_id=?2",
                    params![id, component.food_id],
                    |r| r.get::<_, i64>(0),
                )
                .optional()
                .map_err(|_| CommandError::database())
            })
            .transpose()?
            .flatten();
        if component.planned_component_id.is_some() && version.is_none() {
            return Err(CommandError::typed(
                "not_found",
                "Planned component không hợp lệ",
            ));
        }
        let food = load_food(&tx, &component.food_id, version)?;
        let snapshot = food
            .snapshot_portion(food.draft().kind, Portion::MassMg(mass))
            .map_err(|error| {
                CommandError::typed("needs_input", format!("Không thể tính actual: {error:?}"))
            })?;
        totals.energy_mcal = totals
            .energy_mcal
            .checked_add(snapshot.nutrition.energy_mcal)
            .ok_or_else(|| CommandError::validation("Tổng actual vượt giới hạn"))?;
        totals.protein_mg += snapshot.nutrition.protein_mg;
        totals.carb_mg += snapshot.nutrition.carb_mg;
        totals.fat_mg += snapshot.nutrition.fat_mg;
        if component.source == "Pantry" {
            *stock_delta.entry(component.food_id.clone()).or_default() -= mass;
        }
        tx.execute("INSERT INTO f025_eaten_component(id,event_id,planned_component_id,food_id,food_version,food_name,actual_mg,p_mg,c_mg,f_mg,energy_mcal,source,classification,note) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14)",params![component.component_id.clone().unwrap_or_else(||uuid::Uuid::new_v4().to_string()),event_id,component.planned_component_id,snapshot.food_id,snapshot.food_version,snapshot.food_name,snapshot.portion_mg,snapshot.nutrition.protein_mg,snapshot.nutrition.carb_mg,snapshot.nutrition.fat_mg,snapshot.nutrition.energy_mcal,component.source,component.classification,component.note]).map_err(|_|CommandError::database())?;
    }
    for (food_id, delta) in stock_delta {
        if delta == 0 {
            continue;
        }
        let(item_id,stock,revision)=tx.query_row("SELECT id,stock_mg,revision FROM f025_pantry_item WHERE profile_id='local' AND food_id=?1",[&food_id],|r|Ok((r.get::<_,String>(0)?,r.get::<_,i64>(1)?,r.get::<_,i64>(2)?))).optional().map_err(|_|CommandError::database())?.ok_or_else(||CommandError::typed("insufficient_stock","Thực phẩm chưa có trong kho"))?;
        let balance = stock
            .checked_add(delta)
            .filter(|value| *value >= 0)
            .ok_or_else(|| CommandError::typed("insufficient_stock", "Không đủ tồn kho"))?;
        tx.execute("UPDATE f025_pantry_item SET stock_mg=?2,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=?1 AND revision=?3",params![item_id,balance,revision]).map_err(|_|CommandError::database())?;
        tx.execute("INSERT INTO f025_pantry_movement(id,pantry_item_id,operation_id,delta_mg,balance_after_mg,reason,consumption_event_id) VALUES(?1,?2,?3,?4,?5,?6,?7)",params![uuid::Uuid::new_v4().to_string(),item_id,input.mutation.operation_id,delta,balance,if input.event_type=="Recorded"{"consumption"}else if input.event_type=="Corrected"{"correction"}else{"reversal"},event_id]).map_err(|_|CommandError::database())?;
        let payload = json!({"itemId":item_id,"foodId":food_id,"stockMg":balance.to_string(),"revision":revision+1});
        crate::sync::repository::enqueue_entity(
            &tx,
            "f025_pantry",
            &item_id,
            revision + 1,
            "upsert",
            Some(&payload),
        )?;
    }
    let status = if input.event_type == "Reversed" {
        "reversed"
    } else {
        "active"
    };
    tx.execute("INSERT INTO f025_eaten_record(stream_id,profile_id,local_date,meal_id,effective_event_id,status,energy_mcal,p_mg,c_mg,f_mg) VALUES(?1,'local',?2,?3,?4,?5,?6,?7,?8,?9) ON CONFLICT(stream_id) DO UPDATE SET effective_event_id=excluded.effective_event_id,status=excluded.status,energy_mcal=excluded.energy_mcal,p_mg=excluded.p_mg,c_mg=excluded.c_mg,f_mg=excluded.f_mg,updated_at=CURRENT_TIMESTAMP",params![input.stream_id,input.local_date,input.meal_id,event_id,status,totals.energy_mcal,totals.protein_mg,totals.carb_mg,totals.fat_mg]).map_err(|_|CommandError::database())?;
    rebuild_summary(&tx, &input.local_date)?;
    let summary = summary_row(&tx, &input.local_date)?;
    let result = ConsumptionResult {
        event_id: event_id.clone(),
        stream_id: input.stream_id.clone(),
        sequence,
        event_type: input.event_type.clone(),
        local_date: input.local_date.clone(),
        summary,
    };
    let components = tx
        .prepare("SELECT id,planned_component_id,food_id,food_version,food_name,actual_mg,p_mg,c_mg,f_mg,energy_mcal,source,classification,note FROM f025_eaten_component WHERE event_id=?1 ORDER BY id")
        .map_err(|_| CommandError::database())?
        .query_map([&event_id], |row| {
            Ok(json!({"componentId":row.get::<_,String>(0)?,"plannedComponentId":row.get::<_,Option<String>>(1)?,"foodId":row.get::<_,String>(2)?,"foodVersion":row.get::<_,i64>(3)?,"foodName":row.get::<_,String>(4)?,"actualMg":row.get::<_,i64>(5)?.to_string(),"proteinMg":row.get::<_,i64>(6)?.to_string(),"carbMg":row.get::<_,i64>(7)?.to_string(),"fatMg":row.get::<_,i64>(8)?.to_string(),"energyMcal":row.get::<_,i64>(9)?.to_string(),"source":row.get::<_,String>(10)?,"classification":row.get::<_,String>(11)?,"note":row.get::<_,Option<String>>(12)?}))
        })
        .map_err(|_| CommandError::database())?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|_| CommandError::database())?;
    let payload = json!({"eventId":event_id,"streamId":input.stream_id,"sequence":sequence,"operationId":input.mutation.operation_id,"localDate":input.local_date,"timezone":input.timezone,"mealId":input.meal_id,"eventType":input.event_type,"replacesEventId":input.replaces_event_id,"note":input.note,"status":status,"energyMcal":totals.energy_mcal.to_string(),"proteinMg":totals.protein_mg.to_string(),"carbMg":totals.carb_mg.to_string(),"fatMg":totals.fat_mg.to_string(),"components":components});
    crate::sync::repository::enqueue_entity(
        &tx,
        "f025_consumption",
        &event_id,
        sequence,
        "upsert",
        Some(&payload),
    )?;
    save_receipt(&tx, &input.mutation, "consumption", &payload_hash, &result)?;
    tx.commit().map_err(|_| CommandError::database())?;
    Ok(result)
}

pub(crate) fn set_meal_state(
    connection: &Mutex<Connection>,
    input: SetMealStateInput,
) -> Result<MealView, CommandError> {
    validate_mutation(&input.mutation)?;
    if !matches!(input.to_state.as_str(), "Completed" | "Skipped" | "Planned") {
        return Err(CommandError::validation("Trạng thái bữa không hợp lệ"));
    }
    let payload_hash = hash(&input)?;
    let mut guard = connection.lock().map_err(|_| CommandError::database())?;
    let tx = guard.transaction().map_err(|_| CommandError::database())?;
    if let Some(result) = receipt::<MealView>(&tx, &input.mutation.idempotency_key, &payload_hash)?
    {
        return Ok(result);
    }
    let (from_state, plan_id) = tx
        .query_row(
            "SELECT m.state,m.plan_id FROM f025_planned_meal m WHERE m.id=?1 AND m.revision=?2",
            params![input.meal_id, input.expected_revision],
            |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
        )
        .optional()
        .map_err(|_| CommandError::database())?
        .ok_or_else(|| CommandError::typed("revision_conflict", "Bữa ăn đã thay đổi"))?;
    if input.to_state == "Skipped" {
        let active=tx.query_row("SELECT EXISTS(SELECT 1 FROM f025_eaten_record WHERE meal_id=?1 AND status='active')",[&input.meal_id],|r|r.get::<_,bool>(0)).map_err(|_|CommandError::database())?;
        if active {
            return Err(CommandError::typed(
                "policy_violation",
                "Không thể bỏ qua bữa đã có ghi nhận ăn",
            ));
        }
    }
    tx.execute("UPDATE f025_planned_meal SET state=?2,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=?1",params![input.meal_id,input.to_state]).map_err(|_|CommandError::database())?;
    tx.execute("INSERT INTO f025_meal_state_event(id,meal_id,from_state,to_state,operation_id) VALUES(?1,?2,?3,?4,?5)",params![uuid::Uuid::new_v4().to_string(),input.meal_id,from_state,input.to_state,input.mutation.operation_id]).map_err(|_|CommandError::database())?;
    let date = tx
        .query_row(
            "SELECT local_date FROM f025_daily_plan WHERE id=?1",
            [&plan_id],
            |r| r.get::<_, String>(0),
        )
        .map_err(|_| CommandError::database())?;
    rebuild_summary(&tx, &date)?;
    let plan = load_plan(&tx, &plan_id)?.ok_or_else(CommandError::database)?;
    let result = plan
        .meals
        .into_iter()
        .find(|meal| meal.meal_id == input.meal_id)
        .ok_or_else(CommandError::database)?;
    let payload = serde_json::to_value(&result).map_err(|_| CommandError::database())?;
    crate::sync::repository::enqueue_entity(
        &tx,
        "f025_meal",
        &input.meal_id,
        result.revision,
        "upsert",
        Some(&payload),
    )?;
    save_receipt(&tx, &input.mutation, "meal_state", &payload_hash, &result)?;
    tx.commit().map_err(|_| CommandError::database())?;
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::migrations;
    fn db() -> Mutex<Connection> {
        let mut c = Connection::open_in_memory().unwrap();
        c.pragma_update(None, "foreign_keys", "ON").unwrap();
        migrations::run(&mut c).unwrap();
        c.execute_batch("INSERT INTO f025_food(id,profile_id)VALUES('food','local');INSERT INTO f025_food_version(food_id,version,name,base_mg,raw_p_mg,raw_c_mg,raw_f_mg,raw_energy_mcal,p100_mg,c100_mg,f100_mg,energy100_mcal,allergen_state,allergen_json,provenance,verification,food_kind,dietary_json)VALUES('food',1,'Gạo',100000,2700,28000,300,130000,2700,28000,300,130000,'verified','[]','label','verified','single','[\"vegetarian\",\"vegan\"]');INSERT INTO f025_pantry_item(id,profile_id,food_id,stock_mg)VALUES('item','local','food',500000);").unwrap();
        Mutex::new(c)
    }
    fn mutation(key: &str) -> MutationEnvelope {
        MutationEnvelope {
            operation_id: format!("op-{key}"),
            idempotency_key: key.into(),
            payload_version: 1,
        }
    }
    fn save_input() -> SaveMealInput {
        SaveMealInput {
            plan_id: Some("plan".into()),
            plan_expected_revision: None,
            meal_id: Some("meal".into()),
            meal_expected_revision: None,
            local_date: "2026-11-23".into(),
            timezone: "Asia/Ho_Chi_Minh".into(),
            label: "Bữa trưa".into(),
            sort_order: 1,
            components: vec![PlannedComponentInput {
                component_id: Some("component".into()),
                food_id: "food".into(),
                planned_mg: "200000".into(),
            }],
            policy: NutritionPolicyInput {
                diet: "vegan".into(),
                blocked_allergens: vec![],
            },
            mutation: mutation("save"),
        }
    }
    fn record_input(
        event_type: &str,
        key: &str,
        replaces: Option<String>,
        mass: &str,
    ) -> RecordConsumptionInput {
        RecordConsumptionInput {
            stream_id: "stream".into(),
            meal_id: Some("meal".into()),
            local_date: "2026-11-23".into(),
            timezone: "Asia/Ho_Chi_Minh".into(),
            event_type: event_type.into(),
            replaces_event_id: replaces,
            components: if event_type == "Reversed" {
                vec![]
            } else {
                vec![ActualComponentInput {
                    component_id: None,
                    planned_component_id: Some("component".into()),
                    food_id: "food".into(),
                    actual_mg: mass.into(),
                    source: "Pantry".into(),
                    classification: if mass == "200000" {
                        "matched".into()
                    } else {
                        "partial".into()
                    },
                    note: None,
                }]
            },
            note: None,
            mutation: mutation(key),
        }
    }
    #[test]
    fn daily_plan_snapshots_verified_food_and_retry_is_idempotent() {
        let db = db();
        let first = save_meal(&db, save_input()).unwrap();
        assert_eq!(first.meals[0].components[0].energy_mcal, "260000");
        assert_eq!(save_meal(&db, save_input()).unwrap(), first);
        let c = db.lock().unwrap();
        assert_eq!(
            c.query_row("SELECT COUNT(*) FROM f025_planned_component", [], |r| r
                .get::<_, i64>(0))
                .unwrap(),
            1
        );
    }
    #[test]
    fn record_correct_reverse_are_atomic_and_restore_pantry() {
        let db = db();
        save_meal(&db, save_input()).unwrap();
        let recorded = record(&db, record_input("Recorded", "eat", None, "150000")).unwrap();
        assert_eq!(recorded.summary.eaten_energy_mcal, "195000");
        assert_eq!(recorded.summary.forecast_energy_mcal, "260000");
        assert_eq!(
            record(&db, record_input("Recorded", "eat", None, "150000")).unwrap(),
            recorded
        );
        let corrected = record(
            &db,
            record_input("Corrected", "correct", Some(recorded.event_id), "100000"),
        )
        .unwrap();
        assert_eq!(corrected.summary.eaten_energy_mcal, "130000");
        assert_eq!(corrected.summary.forecast_energy_mcal, "260000");
        let reversed = record(
            &db,
            record_input("Reversed", "reverse", Some(corrected.event_id), "0"),
        )
        .unwrap();
        assert_eq!(reversed.summary.eaten_energy_mcal, "0");
        let c = db.lock().unwrap();
        assert_eq!(
            c.query_row(
                "SELECT stock_mg FROM f025_pantry_item WHERE id='item'",
                [],
                |r| r.get::<_, i64>(0)
            )
            .unwrap(),
            500000
        );
        assert_eq!(
            c.query_row("SELECT COUNT(*) FROM f025_consumption_event", [], |r| r
                .get::<_, i64>(0))
                .unwrap(),
            3
        );
    }
    #[test]
    fn insufficient_stock_rolls_back_event_projection_and_receipt() {
        let db = db();
        save_meal(&db, save_input()).unwrap();
        let error = record(&db, record_input("Recorded", "too-much", None, "600000")).unwrap_err();
        assert_eq!(error.code, "insufficient_stock");
        let c = db.lock().unwrap();
        assert_eq!(
            c.query_row("SELECT COUNT(*) FROM f025_consumption_event", [], |r| r
                .get::<_, i64>(0))
                .unwrap(),
            0
        );
        assert_eq!(
            c.query_row(
                "SELECT COUNT(*) FROM f025_mutation_receipt WHERE operation_type='consumption'",
                [],
                |r| r.get::<_, i64>(0)
            )
            .unwrap(),
            0
        );
    }
    #[test]
    fn explicit_completed_allows_partial_but_skipped_rejects_active_consumption() {
        let db = db();
        save_meal(&db, save_input()).unwrap();
        let recorded = record(&db, record_input("Recorded", "partial", None, "100000")).unwrap();
        let completed = set_meal_state(
            &db,
            SetMealStateInput {
                meal_id: "meal".into(),
                expected_revision: 1,
                to_state: "Completed".into(),
                mutation: mutation("complete"),
            },
        )
        .unwrap();
        assert_eq!(completed.state, "Completed");
        let _ = recorded;
        let error = set_meal_state(
            &db,
            SetMealStateInput {
                meal_id: "meal".into(),
                expected_revision: 2,
                to_state: "Planned".into(),
                mutation: mutation("reopen"),
            },
        )
        .unwrap();
        assert_eq!(error.state, "Planned");
        assert_eq!(
            set_meal_state(
                &db,
                SetMealStateInput {
                    meal_id: "meal".into(),
                    expected_revision: 3,
                    to_state: "Skipped".into(),
                    mutation: mutation("skip")
                }
            )
            .unwrap_err()
            .code,
            "policy_violation"
        );
    }

    #[test]
    fn daily_period_history_and_unplanned_records_survive_reload_queries() {
        let db = db();
        save_meal(&db, save_input()).unwrap();
        let planned = daily(&db, "2026-11-23").unwrap();
        assert_eq!(planned.plan.unwrap().meals.len(), 1);
        assert_eq!(period(&db, "2026-11-23", "2026-11-23").unwrap().len(), 1);

        let matched = record(&db, record_input("Recorded", "history", None, "100000")).unwrap();
        let events = history(&db, "2026-11-23").unwrap();
        assert_eq!(events.len(), 1);
        assert!(events[0].effective);
        assert_eq!(events[0].components[0].actual_mg, "100000");

        let unplanned = RecordConsumptionInput {
            stream_id: "unplanned".into(),
            meal_id: None,
            local_date: "2026-11-23".into(),
            timezone: "Asia/Ho_Chi_Minh".into(),
            event_type: "Recorded".into(),
            replaces_event_id: None,
            components: vec![ActualComponentInput {
                component_id: Some("outside".into()),
                planned_component_id: None,
                food_id: "food".into(),
                actual_mg: "50000".into(),
                source: "External".into(),
                classification: "unplanned".into(),
                note: Some("ăn bên ngoài".into()),
            }],
            note: Some("không thuộc plan".into()),
            mutation: mutation("unplanned"),
        };
        record(&db, unplanned).unwrap();
        assert_eq!(history(&db, "2026-11-23").unwrap().len(), 2);
        assert_eq!(
            daily(&db, "2026-11-23").unwrap().summary.eaten_energy_mcal,
            "195000"
        );

        record(
            &db,
            record_input("Reversed", "history-reverse", Some(matched.event_id), "0"),
        )
        .unwrap();
        let events_after = history(&db, "2026-11-23").unwrap();
        assert_eq!(events_after.len(), 3);
        assert!(events_after
            .iter()
            .any(|event| event.event_type == "Reversed" && event.effective));
        assert_eq!(period(&db, "2026-11-23", "2026-11-24").unwrap().len(), 1);
        assert_eq!(daily(&db, "bad-date").unwrap_err().code, "validation_error");
        assert_eq!(
            period(&db, "2026-11-24", "2026-11-23").unwrap_err().code,
            "validation_error"
        );
        assert_eq!(
            history(&db, "bad-date").unwrap_err().code,
            "validation_error"
        );
    }

    #[test]
    fn plan_revision_policy_and_consumption_validation_are_typed() {
        let db = db();
        let first = save_meal(&db, save_input()).unwrap();
        let mut revised = save_input();
        revised.plan_expected_revision = Some(first.revision);
        revised.meal_expected_revision = Some(first.meals[0].revision);
        revised.label = "Bữa trưa mới".into();
        revised.mutation = mutation("revise");
        assert_eq!(save_meal(&db, revised).unwrap().revision, 2);

        let mut invalid = record_input("Recorded", "invalid-event", Some("old".into()), "100000");
        assert_eq!(
            record(&db, invalid.clone()).unwrap_err().code,
            "validation_error"
        );
        invalid.event_type = "Unknown".into();
        invalid.replaces_event_id = None;
        assert_eq!(record(&db, invalid).unwrap_err().code, "validation_error");

        let recorded = record(&db, record_input("Recorded", "immutable", None, "100000")).unwrap();
        let mut blocked = save_input();
        blocked.plan_expected_revision = Some(2);
        blocked.meal_expected_revision = Some(2);
        blocked.mutation = mutation("blocked-edit");
        assert_eq!(
            save_meal(&db, blocked).unwrap_err().code,
            "policy_violation"
        );
        assert_eq!(
            record(
                &db,
                record_input("Corrected", "stale", Some("not-current".into()), "100000")
            )
            .unwrap_err()
            .code,
            "revision_conflict"
        );
        let _ = record(
            &db,
            record_input("Reversed", "cleanup", Some(recorded.event_id), "0"),
        )
        .unwrap();
    }
}
