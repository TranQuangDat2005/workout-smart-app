use crate::CommandError;
use rusqlite::{params, Connection, Transaction};
use serde::Deserialize;
use serde_json::Value;
use std::collections::{HashMap, HashSet};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Exercise {
    id: String,
    name: String,
    muscle_group: String,
    equipment: String,
    measure_type: String,
    source: Option<String>,
    archived_at: Option<String>,
    media_id: Option<String>,
}

#[derive(Clone, Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct PlannedExercise {
    exercise_id: String,
    sets: i64,
    reps: Option<i64>,
    duration_seconds: Option<i64>,
    rest_seconds: i64,
    #[serde(default)]
    set_targets: Vec<SetTarget>,
}

#[derive(Clone, Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct SetTarget {
    set_number: i64,
    reps: Option<i64>,
    duration_seconds: Option<i64>,
    weight_kg: Option<f64>,
    set_type: String,
}

#[derive(Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct WorkoutDay {
    weekday: i64,
    title: String,
    exercises: Vec<PlannedExercise>,
}

#[derive(Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct WeeklyTemplate {
    id: String,
    name: String,
    days: Vec<WorkoutDay>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct DayException {
    date: String,
    title: String,
    exercises: Vec<PlannedExercise>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Campaign {
    id: String,
    name: String,
    status: String,
    queue_position: i64,
    start_on: String,
    duration_weeks: i64,
    activated_on: Option<String>,
    planned_end_on: Option<String>,
    pause_started_on: Option<String>,
    complete_after_on: Option<String>,
    cancel_after_on: Option<String>,
    snapshot: WeeklyTemplate,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Schedule {
    campaign_queue_version: i64,
    library: Vec<Exercise>,
    default_week: WeeklyTemplate,
    exceptions: Vec<DayException>,
    campaigns: Vec<Campaign>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CompletedSet {
    exercise_id: String,
    set_number: i64,
    reps: Option<i64>,
    duration_seconds: Option<i64>,
    weight_kg: f64,
    rpe: Option<f64>,
    rir: Option<f64>,
    pain_score: Option<f64>,
    completed_at: String,
    set_type: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct WorkoutSession {
    id: String,
    date: String,
    title: String,
    status: String,
    started_at: String,
    ended_at: Option<String>,
    snapshot: Vec<PlannedExercise>,
    sets: Vec<CompletedSet>,
    #[serde(default)]
    execution_order: Vec<String>,
    #[serde(default)]
    skipped_exercise_ids: Vec<String>,
    focused_exercise_id: Option<String>,
    #[serde(default)]
    substitutions: Vec<SessionSubstitution>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SessionSubstitution {
    original_exercise_id: String,
    replacement: PlannedExercise,
    changed_at: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct FoodItem {
    id: String,
    name: String,
    calories: f64,
    protein: f64,
    carbs: f64,
    fat: f64,
    provenance: Option<String>,
    verified: Option<bool>,
    allergens: Option<Vec<String>>,
    dietary_tags: Option<Vec<String>>,
    conversions: Option<Vec<FoodConversion>>,
    archived_at: Option<String>,
}

#[derive(Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct FoodConversion {
    unit: String,
    grams_per_unit: f64,
    label: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MealEntry {
    food_id: String,
    grams: f64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MealLog {
    id: String,
    date: String,
    meal_number: i64,
    entries: Vec<MealEntry>,
    created_at: String,
    status: Option<String>,
    plan_id: Option<String>,
    eaten_at: Option<String>,
    nutrition_snapshot: Option<Value>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct BodyMetric {
    id: String,
    weight_kg: f64,
    body_fat_pct: Option<f64>,
    waist_cm: Option<f64>,
    recorded_at: String,
}

#[derive(Deserialize)]
struct Nutrition {
    foods: Vec<FoodItem>,
    meals: Vec<MealLog>,
    metrics: Vec<BodyMetric>,
    policy: Option<NutritionPolicy>,
}

#[derive(Deserialize)]
struct NutritionPolicy {
    allergens: Vec<String>,
    diet: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PantryItem {
    id: String,
    food_id: String,
    quantity_grams: f64,
    expires_on: Option<String>,
    location: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Pantry {
    items: Vec<PantryItem>,
    consumed_keys: Vec<String>,
    #[serde(default)]
    plans: Vec<PantryPlan>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PantryPlan {
    id: String,
    start_date: String,
    status: String,
    days: Value,
}

fn invalid(message: impl Into<String>) -> CommandError {
    CommandError::typed("domain_projection_invalid", message)
}

fn parse<T: for<'de> Deserialize<'de>>(value: &Value) -> Result<T, CommandError> {
    serde_json::from_value(value.clone()).map_err(|_| invalid("Aggregate domain không hợp lệ"))
}

fn nonempty(value: &str, field: &str) -> Result<(), CommandError> {
    if value.trim().is_empty() {
        Err(invalid(format!("{field} không được để trống")))
    } else {
        Ok(())
    }
}

fn unique<'a>(values: impl Iterator<Item = &'a str>, field: &str) -> Result<(), CommandError> {
    let mut seen = HashSet::new();
    for value in values {
        nonempty(value, field)?;
        if !seen.insert(value) {
            return Err(invalid(format!("{field} bị trùng")));
        }
    }
    Ok(())
}

fn validate_planned(
    item: &PlannedExercise,
    measure_type: Option<&str>,
) -> Result<(), CommandError> {
    if item.sets < 1 || item.sets > 100 || item.rest_seconds < 0 || item.rest_seconds > 3600 {
        return Err(invalid("Target workout ngoài giới hạn"));
    }
    let shape = match measure_type {
        Some("reps") => item.reps.is_some_and(|value| value > 0) && item.duration_seconds.is_none(),
        Some("duration") => {
            item.duration_seconds.is_some_and(|value| value > 0) && item.reps.is_none()
        }
        None => {
            (item.reps.is_some_and(|value| value > 0))
                ^ (item.duration_seconds.is_some_and(|value| value > 0))
        }
        _ => false,
    };
    if !shape {
        return Err(invalid("Kiểu đo và target workout mâu thuẫn"));
    }
    let mut set_numbers = HashSet::new();
    for target in &item.set_targets {
        let target_shape = match measure_type {
            Some("reps") => {
                target.reps.is_some_and(|value| value > 0) && target.duration_seconds.is_none()
            }
            Some("duration") => {
                target.duration_seconds.is_some_and(|value| value > 0) && target.reps.is_none()
            }
            None => {
                target.reps.is_some_and(|value| value > 0)
                    ^ target.duration_seconds.is_some_and(|value| value > 0)
            }
            _ => false,
        };
        if target.set_number < 1
            || target.set_number > item.sets
            || !set_numbers.insert(target.set_number)
            || !target_shape
            || target
                .weight_kg
                .is_some_and(|value| !value.is_finite() || value < 0.0)
            || !matches!(target.set_type.as_str(), "normal" | "warm_up" | "drop_set")
        {
            return Err(invalid("Advanced set target không hợp lệ"));
        }
    }
    Ok(())
}

fn project_schedule(tx: &Transaction<'_>, value: &Value, version: i64) -> Result<(), CommandError> {
    let state: Schedule = parse(value)?;
    unique(
        state.library.iter().map(|item| item.id.as_str()),
        "Exercise ID",
    )?;
    let measures = state
        .library
        .iter()
        .map(|item| (item.id.as_str(), item.measure_type.as_str()))
        .collect::<HashMap<_, _>>();
    if state.default_week.days.len() != 7 || state.campaign_queue_version < 0 {
        return Err(invalid("Lịch tuần hoặc queue version không hợp lệ"));
    }
    tx.execute("DELETE FROM planned_exercise_set_target", [])
        .map_err(|_| CommandError::database())?;
    tx.execute("DELETE FROM planned_exercise", [])
        .map_err(|_| CommandError::database())?;
    tx.execute("DELETE FROM workout_day", [])
        .map_err(|_| CommandError::database())?;
    tx.execute("DELETE FROM weekly_template", [])
        .map_err(|_| CommandError::database())?;
    tx.execute("DELETE FROM day_exception", [])
        .map_err(|_| CommandError::database())?;
    tx.execute("DELETE FROM campaign", [])
        .map_err(|_| CommandError::database())?;
    tx.execute("DELETE FROM exercise", [])
        .map_err(|_| CommandError::database())?;

    for item in &state.library {
        nonempty(&item.name, "Tên bài tập")?;
        if !matches!(item.measure_type.as_str(), "reps" | "duration") {
            return Err(invalid("Measure type không hợp lệ"));
        }
        let inferred = if item.id.contains('-')
            && [
                "push-up",
                "squat",
                "plank",
                "pull-up",
                "dumbbell-row",
                "shoulder-press",
                "walking",
                "jumping-jack",
            ]
            .contains(&item.id.as_str())
        {
            "seed"
        } else {
            "custom"
        };
        let provenance = item.source.as_deref().unwrap_or(inferred);
        if !matches!(provenance, "seed" | "custom" | "legacy") {
            return Err(invalid("Exercise source không hợp lệ"));
        }
        tx.execute("INSERT INTO exercise(id,name,muscle_group,equipment,measure_type,provenance,active,source_record_version,archived_at,media_id) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)", params![item.id,item.name,item.muscle_group,item.equipment,item.measure_type,provenance,i64::from(item.archived_at.is_none()),version,item.archived_at,item.media_id]).map_err(|_| invalid("Exercise projection không hợp lệ"))?;
    }
    tx.execute(
        "INSERT INTO weekly_template(id,name,source_record_version) VALUES(?1,?2,?3)",
        params![state.default_week.id, state.default_week.name, version],
    )
    .map_err(|_| invalid("Template không hợp lệ"))?;
    let mut weekdays = HashSet::new();
    for day in &state.default_week.days {
        if !(0..=6).contains(&day.weekday) || !weekdays.insert(day.weekday) {
            return Err(invalid("Weekday bị thiếu hoặc trùng"));
        }
        tx.execute(
            "INSERT INTO workout_day(template_id,weekday,title) VALUES(?1,?2,?3)",
            params![state.default_week.id, day.weekday, day.title],
        )
        .map_err(|_| invalid("Workout day không hợp lệ"))?;
        for (position, item) in day.exercises.iter().enumerate() {
            let measure = measures
                .get(item.exercise_id.as_str())
                .copied()
                .ok_or_else(|| invalid("Planned exercise thiếu exercise parent"))?;
            validate_planned(item, Some(measure))?;
            tx.execute("INSERT INTO planned_exercise(template_id,weekday,position,exercise_id,target_sets,target_reps,target_duration_seconds,rest_seconds) VALUES(?1,?2,?3,?4,?5,?6,?7,?8)", params![state.default_week.id,day.weekday,position as i64,item.exercise_id,item.sets,item.reps,item.duration_seconds,item.rest_seconds]).map_err(|_| invalid("Planned exercise không hợp lệ"))?;
            for target in &item.set_targets {
                tx.execute("INSERT INTO planned_exercise_set_target(template_id,weekday,exercise_position,set_number,target_reps,target_duration_seconds,target_weight_kg,set_type) VALUES(?1,?2,?3,?4,?5,?6,?7,?8)",params![state.default_week.id,day.weekday,position as i64,target.set_number,target.reps,target.duration_seconds,target.weight_kg,target.set_type]).map_err(|_|invalid("Planned advanced target không hợp lệ"))?;
            }
        }
    }
    unique(
        state.exceptions.iter().map(|item| item.date.as_str()),
        "Exception date",
    )?;
    for item in &state.exceptions {
        for exercise in &item.exercises {
            validate_planned(
                exercise,
                measures.get(exercise.exercise_id.as_str()).copied(),
            )?;
        }
        let encoded = serde_json::to_string(&item.exercises)
            .map_err(|_| invalid("Không thể encode exception"))?;
        tx.execute("INSERT INTO day_exception(local_date,title,exercises_json,source_record_version) VALUES(?1,?2,?3,?4)", params![item.date,item.title,encoded,version]).map_err(|_| invalid("Day exception không hợp lệ"))?;
    }
    unique(
        state.campaigns.iter().map(|item| item.id.as_str()),
        "Campaign ID",
    )?;
    for item in &state.campaigns {
        let snapshot = serde_json::to_string(&item.snapshot)
            .map_err(|_| invalid("Không thể encode Campaign snapshot"))?;
        tx.execute("INSERT INTO campaign(id,name,status,queue_position,start_on,duration_weeks,activated_on,planned_end_on,pause_started_on,complete_after_on,cancel_after_on,snapshot_json,queue_version,source_record_version) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14)", params![item.id,item.name,item.status,item.queue_position,item.start_on,item.duration_weeks,item.activated_on,item.planned_end_on,item.pause_started_on,item.complete_after_on,item.cancel_after_on,snapshot,state.campaign_queue_version,version]).map_err(|_| invalid("Campaign không hợp lệ"))?;
    }
    Ok(())
}

fn project_workouts(tx: &Transaction<'_>, value: &Value, version: i64) -> Result<(), CommandError> {
    let sessions: Vec<WorkoutSession> = parse(value)?;
    unique(sessions.iter().map(|item| item.id.as_str()), "Session ID")?;
    tx.execute("DELETE FROM completed_set", [])
        .map_err(|_| CommandError::database())?;
    tx.execute("DELETE FROM session_exercise_execution", [])
        .map_err(|_| CommandError::database())?;
    tx.execute("DELETE FROM session_exercise_set_target", [])
        .map_err(|_| CommandError::database())?;
    tx.execute("DELETE FROM session_exercise_snapshot", [])
        .map_err(|_| CommandError::database())?;
    tx.execute("DELETE FROM workout_session", [])
        .map_err(|_| CommandError::database())?;
    for session in sessions {
        if !matches!(session.status.as_str(), "active" | "completed") {
            return Err(invalid("Session status không hợp lệ"));
        }
        tx.execute("INSERT INTO workout_session(id,local_date,title,status,started_at_utc,ended_at_utc,source_record_version,focused_slot_id) VALUES(?1,?2,?3,?4,?5,?6,?7,?8)", params![session.id,session.date,session.title,session.status,session.started_at,session.ended_at,version,session.focused_exercise_id]).map_err(|_| invalid("Workout session không hợp lệ"))?;
        let mut snapshot = HashMap::new();
        for (position, item) in session.snapshot.iter().enumerate() {
            validate_planned(item, None)?;
            if snapshot.insert(item.exercise_id.as_str(), item).is_some() {
                return Err(invalid("Session snapshot có exercise trùng"));
            }
            tx.execute("INSERT INTO session_exercise_snapshot(session_id,position,exercise_id,target_sets,target_reps,target_duration_seconds,rest_seconds) VALUES(?1,?2,?3,?4,?5,?6,?7)", params![session.id,position as i64,item.exercise_id,item.sets,item.reps,item.duration_seconds,item.rest_seconds]).map_err(|_| invalid("Session snapshot không hợp lệ"))?;
            for target in &item.set_targets {
                tx.execute("INSERT INTO session_exercise_set_target(session_id,exercise_position,set_number,target_reps,target_duration_seconds,target_weight_kg,set_type) VALUES(?1,?2,?3,?4,?5,?6,?7)",params![session.id,position as i64,target.set_number,target.reps,target.duration_seconds,target.weight_kg,target.set_type]).map_err(|_|invalid("Session advanced target không hợp lệ"))?;
            }
        }
        let order = if session.execution_order.is_empty() {
            session
                .snapshot
                .iter()
                .map(|item| item.exercise_id.clone())
                .collect::<Vec<_>>()
        } else {
            session.execution_order.clone()
        };
        unique(order.iter().map(String::as_str), "Execution slot")?;
        if order.len() != snapshot.len()
            || order
                .iter()
                .any(|slot| !snapshot.contains_key(slot.as_str()))
        {
            return Err(invalid("Execution order phải là hoán vị của snapshot"));
        }
        unique(
            session.skipped_exercise_ids.iter().map(String::as_str),
            "Skipped slot",
        )?;
        if session
            .skipped_exercise_ids
            .iter()
            .any(|slot| !snapshot.contains_key(slot.as_str()))
        {
            return Err(invalid("Skipped exercise thiếu snapshot parent"));
        }
        if session.focused_exercise_id.as_ref().is_some_and(|slot| {
            !snapshot.contains_key(slot.as_str()) || session.skipped_exercise_ids.contains(slot)
        }) {
            return Err(invalid("Focused exercise không hợp lệ"));
        }
        unique(
            session
                .substitutions
                .iter()
                .map(|item| item.original_exercise_id.as_str()),
            "Substitution slot",
        )?;
        let substitutions = session
            .substitutions
            .iter()
            .map(|item| (item.original_exercise_id.as_str(), item))
            .collect::<HashMap<_, _>>();
        let mut effective = HashMap::new();
        for (position, slot_id) in order.iter().enumerate() {
            let original = snapshot[slot_id.as_str()];
            let substitution = substitutions.get(slot_id.as_str()).copied();
            let target = substitution.map_or(original, |item| &item.replacement);
            validate_planned(target, None)?;
            if let Some(item) = substitution {
                if item.replacement.exercise_id == *slot_id
                    || (item.replacement.reps.is_some() != original.reps.is_some())
                {
                    return Err(invalid("Substitution khác kiểu đo hoặc trùng bài gốc"));
                }
            }
            if effective
                .insert(target.exercise_id.as_str(), target)
                .is_some()
            {
                return Err(invalid("Effective exercise trùng trong session"));
            }
            tx.execute(
                "INSERT INTO session_exercise_execution(session_id,slot_exercise_id,position,effective_exercise_id,skipped,target_sets,target_reps,target_duration_seconds,rest_seconds,substituted_at_utc) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",
                params![session.id,slot_id,position as i64,target.exercise_id,i64::from(session.skipped_exercise_ids.contains(slot_id)),target.sets,target.reps,target.duration_seconds,target.rest_seconds,substitution.map(|item| item.changed_at.as_str())],
            ).map_err(|_| invalid("Session execution state không hợp lệ"))?;
        }
        if substitutions
            .keys()
            .any(|slot| !snapshot.contains_key(*slot))
        {
            return Err(invalid("Substitution thiếu snapshot parent"));
        }
        for set in &session.sets {
            let target = effective
                .get(set.exercise_id.as_str())
                .ok_or_else(|| invalid("Completed set thiếu effective exercise parent"))?;
            let skipped = order.iter().any(|slot| {
                session.skipped_exercise_ids.contains(slot)
                    && substitutions
                        .get(slot.as_str())
                        .map_or(slot == &set.exercise_id, |item| {
                            item.replacement.exercise_id == set.exercise_id
                        })
            });
            if skipped {
                return Err(invalid("Completed set thuộc bài đã bỏ qua"));
            }
            if set.set_number < 1
                || set.set_number > target.sets
                || set.weight_kg < 0.0
                || !set.weight_kg.is_finite()
            {
                return Err(invalid("Completed set ngoài giới hạn"));
            }
            validate_planned(
                &PlannedExercise {
                    exercise_id: set.exercise_id.clone(),
                    sets: target.sets,
                    reps: set.reps,
                    duration_seconds: set.duration_seconds,
                    rest_seconds: target.rest_seconds,
                    set_targets: Vec::new(),
                },
                None,
            )?;
            let set_type = set.set_type.as_deref().unwrap_or("normal");
            if !matches!(set_type, "normal" | "warm_up" | "drop_set") {
                return Err(invalid("Completed set type không hợp lệ"));
            }
            tx.execute("INSERT INTO completed_set(session_id,exercise_id,set_number,reps,duration_seconds,weight_kg,rpe,rir,pain_score,completed_at_utc,set_type) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)", params![session.id,set.exercise_id,set.set_number,set.reps,set.duration_seconds,set.weight_kg,set.rpe,set.rir,set.pain_score,set.completed_at,set_type]).map_err(|_| invalid("Completed set không hợp lệ"))?;
        }
    }
    Ok(())
}

fn project_nutrition(
    tx: &Transaction<'_>,
    value: &Value,
    version: i64,
) -> Result<(), CommandError> {
    let state: Nutrition = parse(value)?;
    unique(state.foods.iter().map(|item| item.id.as_str()), "Food ID")?;
    tx.execute("DELETE FROM meal_entry", [])
        .map_err(|_| CommandError::database())?;
    tx.execute("DELETE FROM meal_log", [])
        .map_err(|_| CommandError::database())?;
    tx.execute("DELETE FROM body_metric", [])
        .map_err(|_| CommandError::database())?;
    tx.execute("DELETE FROM nutrition_policy", [])
        .map_err(|_| CommandError::database())?;
    tx.execute("UPDATE food_item SET active=0", [])
        .map_err(|_| CommandError::database())?;
    for item in &state.foods {
        if [item.calories, item.protein, item.carbs, item.fat]
            .iter()
            .any(|value| !value.is_finite() || *value < 0.0)
        {
            return Err(invalid("Nutrition per 100g không hợp lệ"));
        }
        let provenance = item.provenance.as_deref().unwrap_or("legacy");
        if !["seed", "custom", "verified", "legacy", "local"].contains(&provenance) {
            return Err(invalid("Food provenance không hợp lệ"));
        }
        if item.conversions.as_ref().is_some_and(|conversions| {
            conversions.iter().any(|conversion| {
                !["serving", "ml"].contains(&conversion.unit.as_str())
                    || !conversion.grams_per_unit.is_finite()
                    || conversion.grams_per_unit <= 0.0
                    || conversion.label.trim().is_empty()
            })
        }) {
            return Err(invalid("Food conversion không hợp lệ"));
        }
        let allergens = item
            .allergens
            .as_ref()
            .map(serde_json::to_string)
            .transpose()
            .map_err(|_| invalid("Food allergens không hợp lệ"))?;
        let dietary_tags = item
            .dietary_tags
            .as_ref()
            .map(serde_json::to_string)
            .transpose()
            .map_err(|_| invalid("Food diet metadata không hợp lệ"))?;
        let conversions = item
            .conversions
            .as_ref()
            .map(serde_json::to_string)
            .transpose()
            .map_err(|_| invalid("Food conversion không hợp lệ"))?;
        tx.execute("INSERT INTO food_item(id,name,calories_per_100g,protein_per_100g,carbs_per_100g,fat_per_100g,provenance,active,source_record_version,verified,allergens_json,dietary_tags_json,conversions_json,archived_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14) ON CONFLICT(id) DO UPDATE SET name=excluded.name,calories_per_100g=excluded.calories_per_100g,protein_per_100g=excluded.protein_per_100g,carbs_per_100g=excluded.carbs_per_100g,fat_per_100g=excluded.fat_per_100g,provenance=excluded.provenance,active=excluded.active,source_record_version=excluded.source_record_version,verified=excluded.verified,allergens_json=excluded.allergens_json,dietary_tags_json=excluded.dietary_tags_json,conversions_json=excluded.conversions_json,archived_at=excluded.archived_at", params![item.id,item.name,item.calories,item.protein,item.carbs,item.fat,provenance,i64::from(item.archived_at.is_none()),version,i64::from(item.verified.unwrap_or(false)),allergens,dietary_tags,conversions,item.archived_at]).map_err(|_| invalid("Food item không hợp lệ"))?;
    }
    if let Some(policy) = &state.policy {
        if !["omnivore", "vegetarian", "vegan"].contains(&policy.diet.as_str())
            || policy.allergens.iter().any(|item| item.trim().is_empty())
        {
            return Err(invalid("Nutrition policy không hợp lệ"));
        }
        let allergens = serde_json::to_string(&policy.allergens)
            .map_err(|_| invalid("Nutrition policy không hợp lệ"))?;
        tx.execute("INSERT INTO nutrition_policy(singleton_id,allergens_json,diet,source_record_version) VALUES(1,?1,?2,?3)", params![allergens,policy.diet,version]).map_err(|_| invalid("Nutrition policy không hợp lệ"))?;
    }
    unique(
        state.metrics.iter().map(|item| item.id.as_str()),
        "Metric ID",
    )?;
    for item in &state.metrics {
        tx.execute("INSERT INTO body_metric(id,weight_kg,body_fat_pct,waist_cm,recorded_at_utc,source_record_version) VALUES(?1,?2,?3,?4,?5,?6)", params![item.id,item.weight_kg,item.body_fat_pct,item.waist_cm,item.recorded_at,version]).map_err(|_| invalid("Body metric không hợp lệ"))?;
    }
    unique(state.meals.iter().map(|item| item.id.as_str()), "Meal ID")?;
    for meal in &state.meals {
        let status = meal.status.as_deref().unwrap_or("eaten");
        if !["planned", "eaten"].contains(&status)
            || (status == "eaten" && meal.nutrition_snapshot.is_some() != meal.eaten_at.is_some())
        {
            return Err(invalid("Meal lifecycle không hợp lệ"));
        }
        let snapshot = meal
            .nutrition_snapshot
            .as_ref()
            .map(serde_json::to_string)
            .transpose()
            .map_err(|_| invalid("Meal nutrition snapshot không hợp lệ"))?;
        tx.execute("INSERT INTO meal_log(id,local_date,meal_number,created_at_utc,source_record_version,status,plan_id,eaten_at_utc,nutrition_snapshot_json) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)", params![meal.id,meal.date,meal.meal_number,meal.created_at,version,status,meal.plan_id,meal.eaten_at,snapshot]).map_err(|_| invalid("Meal log không hợp lệ"))?;
        for (position, entry) in meal.entries.iter().enumerate() {
            if !entry.grams.is_finite() || entry.grams <= 0.0 {
                return Err(invalid("Meal grams không hợp lệ"));
            }
            tx.execute(
                "INSERT INTO meal_entry(meal_id,position,food_id,grams) VALUES(?1,?2,?3,?4)",
                params![meal.id, position as i64, entry.food_id, entry.grams],
            )
            .map_err(|_| invalid("Meal entry thiếu food parent"))?;
        }
    }
    Ok(())
}

fn project_pantry(tx: &Transaction<'_>, value: &Value, version: i64) -> Result<(), CommandError> {
    let state: Pantry = parse(value)?;
    unique(
        state.items.iter().map(|item| item.id.as_str()),
        "Pantry item ID",
    )?;
    unique(
        state.consumed_keys.iter().map(String::as_str),
        "Consumption key",
    )?;
    tx.execute("DELETE FROM pantry_item", [])
        .map_err(|_| CommandError::database())?;
    tx.execute("DELETE FROM pantry_consumption_key", [])
        .map_err(|_| CommandError::database())?;
    tx.execute("DELETE FROM pantry_meal_plan", [])
        .map_err(|_| CommandError::database())?;
    for item in state.items {
        if !item.quantity_grams.is_finite() || item.quantity_grams <= 0.0 {
            return Err(invalid("Pantry quantity không hợp lệ"));
        }
        tx.execute("INSERT INTO pantry_item(id,food_id,quantity_grams,expires_on,location,source_record_version) VALUES(?1,?2,?3,?4,?5,?6)", params![item.id,item.food_id,item.quantity_grams,item.expires_on,item.location,version]).map_err(|_| invalid("Pantry item thiếu food parent hoặc không hợp lệ"))?;
    }
    for key in state.consumed_keys {
        tx.execute("INSERT INTO pantry_consumption_key(idempotency_key,source_record_version) VALUES(?1,?2)", params![key,version]).map_err(|_| invalid("Consumption key không hợp lệ"))?;
    }
    unique(
        state.plans.iter().map(|plan| plan.id.as_str()),
        "Meal plan ID",
    )?;
    for plan in state.plans {
        if !["planned", "partially_eaten", "completed"].contains(&plan.status.as_str())
            || !plan.days.is_array()
        {
            return Err(invalid("Meal plan không hợp lệ"));
        }
        let days =
            serde_json::to_string(&plan.days).map_err(|_| invalid("Meal plan không hợp lệ"))?;
        tx.execute("INSERT INTO pantry_meal_plan(id,start_date,status,days_json,source_record_version) VALUES(?1,?2,?3,?4,?5)", params![plan.id,plan.start_date,plan.status,days,version]).map_err(|_| invalid("Meal plan không hợp lệ"))?;
    }
    Ok(())
}

pub(crate) fn project(
    tx: &Transaction<'_>,
    key: &str,
    value: &Value,
    version: i64,
) -> Result<(), CommandError> {
    match key {
        "schedule" => project_schedule(tx, value, version),
        "workouts" => project_workouts(tx, value, version),
        "nutrition" => project_nutrition(tx, value, version),
        "pantry" => project_pantry(tx, value, version),
        _ => Err(invalid("Document key không hỗ trợ projection")),
    }
}

pub(crate) fn clear(tx: &Transaction<'_>, key: &str) -> Result<(), CommandError> {
    let statements: &[&str] = match key {
        "schedule" => &[
            "DELETE FROM planned_exercise_set_target",
            "DELETE FROM planned_exercise",
            "DELETE FROM workout_day",
            "DELETE FROM weekly_template",
            "DELETE FROM day_exception",
            "DELETE FROM campaign",
            "DELETE FROM exercise",
        ],
        "workouts" => &[
            "DELETE FROM completed_set",
            "DELETE FROM session_exercise_execution",
            "DELETE FROM session_exercise_set_target",
            "DELETE FROM session_exercise_snapshot",
            "DELETE FROM workout_session",
        ],
        "nutrition" => &[
            "DELETE FROM meal_entry",
            "DELETE FROM meal_log",
            "DELETE FROM body_metric",
            "DELETE FROM nutrition_policy",
            "UPDATE food_item SET active=0",
        ],
        "pantry" => &[
            "DELETE FROM pantry_item",
            "DELETE FROM pantry_consumption_key",
            "DELETE FROM pantry_meal_plan",
        ],
        _ => return Err(invalid("Document key không hỗ trợ projection")),
    };
    for statement in statements {
        tx.execute(statement, [])
            .map_err(|_| CommandError::database())?;
    }
    Ok(())
}

pub(crate) fn rebuild(connection: &mut Connection) -> Result<(), CommandError> {
    let documents = {
        let mut statement = connection
            .prepare("SELECT key,record_version,payload_json FROM app_document")
            .map_err(|_| CommandError::database())?;
        let rows = statement
            .query_map([], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, i64>(1)?,
                    row.get::<_, String>(2)?,
                ))
            })
            .map_err(|_| CommandError::database())?
            .collect::<rusqlite::Result<Vec<_>>>()
            .map_err(|_| CommandError::database())?;
        rows
    };
    let order = ["schedule", "nutrition", "workouts", "pantry"];
    let tx = connection
        .transaction()
        .map_err(|_| CommandError::database())?;
    for key in order {
        if let Some((_, version, raw)) = documents.iter().find(|(document, _, _)| document == key) {
            let value = serde_json::from_str(raw)
                .map_err(|_| invalid("Aggregate đã lưu không phải JSON hợp lệ"))?;
            project(&tx, key, &value, *version)?;
        }
    }
    tx.commit().map_err(|_| CommandError::database())
}

#[cfg(test)]
pub(crate) fn schedule_fixture(marker: &str) -> Value {
    let days = (0..7)
        .map(|weekday| {
            serde_json::json!({
                "weekday": weekday,
                "title": format!("Ngày {weekday}"),
                "exercises": if weekday == 1 {
                    vec![serde_json::json!({
                        "exerciseId":"push-up","sets":3,"reps":10,"restSeconds":60,
                        "setTargets":[{"setNumber":1,"reps":8,"weightKg":5,"setType":"warm_up"}]
                    })]
                } else {
                    Vec::new()
                }
            })
        })
        .collect::<Vec<_>>();
    serde_json::json!({
        "schemaVersion":2,
        "campaignQueueVersion":0,
        "marker":marker,
        "library":[{"id":"push-up","name":"Chống đẩy","muscleGroup":"Ngực","equipment":"Trọng lượng cơ thể","measureType":"reps"}],
        "defaultWeek":{"id":"default-week","name":"Lịch tuần mặc định","days":days},
        "exceptions":[],
        "campaigns":[]
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{documents, migrations, Database};
    use rusqlite::Connection;

    fn save(db: &Database, key: &str, payload: Value) -> Result<(), CommandError> {
        documents::save(
            &db.0,
            documents::DocumentInput {
                key: key.into(),
                schema_version: 1,
                payload,
            },
        )?;
        Ok(())
    }

    fn count(db: &Database, table: &str) -> i64 {
        db.0.lock()
            .unwrap()
            .query_row(&format!("SELECT COUNT(*) FROM {table}"), [], |row| {
                row.get(0)
            })
            .unwrap()
    }

    fn nutrition_fixture() -> Value {
        serde_json::json!({
            "foods":[{"id":"rice","name":"Cơm","calories":130,"protein":2.7,"carbs":28.2,"fat":0.3,"provenance":"custom","verified":true,"allergens":[],"dietaryTags":["vegetarian","vegan"],"conversions":[{"unit":"serving","gramsPerUnit":150,"label":"bát"}]}],
            "metrics":[{"id":"metric-1","weightKg":70,"bodyFatPct":18,"waistCm":80,"recordedAt":"2026-11-21T00:00:00Z"}],
            "meals":[{"id":"meal-1","date":"2026-11-21","mealNumber":1,"createdAt":"2026-11-21T01:00:00Z","status":"eaten","planId":"plan-1","eatenAt":"2026-11-21T01:10:00Z","nutritionSnapshot":{"calories":195,"protein":4.05,"carbs":42.3,"fat":0.45},"entries":[{"foodId":"rice","grams":150}]}],
            "policy":{"allergens":["peanut"],"diet":"vegan"}
        })
    }

    fn workouts_fixture() -> Value {
        serde_json::json!([{
            "id":"session-1","date":"2026-11-21","title":"Buổi thử","status":"completed",
            "startedAt":"2026-11-21T01:00:00Z","endedAt":"2026-11-21T02:00:00Z",
            "snapshot":[{"exerciseId":"push-up","sets":3,"reps":10,"restSeconds":60,"setTargets":[{"setNumber":1,"reps":8,"weightKg":5,"setType":"warm_up"}]}],
            "sets":[{"exerciseId":"push-up","setNumber":1,"reps":12,"weightKg":0,"rpe":7,"rir":3,"painScore":0,"completedAt":"2026-11-21T01:10:00Z","setType":"warm_up"}]
        }])
    }

    fn pantry_fixture() -> Value {
        serde_json::json!({
            "items":[{"id":"pantry-1","foodId":"rice","quantityGrams":500,"expiresOn":"2026-12-01","location":"Bếp"}],
            "consumedKeys":["consume-1"],
            "plans":[{"id":"plan-1","startDate":"2026-11-21","status":"partially_eaten","days":[]}]
        })
    }

    #[test]
    fn projects_all_four_aggregates_into_relational_tables() {
        let dir = tempfile::tempdir().unwrap();
        let db = Database::open(&dir.path().join("projection.db")).unwrap();
        save(&db, "schedule", schedule_fixture("all-domains")).unwrap();
        save(&db, "nutrition", nutrition_fixture()).unwrap();
        save(&db, "workouts", workouts_fixture()).unwrap();
        save(&db, "pantry", pantry_fixture()).unwrap();

        assert_eq!(count(&db, "exercise"), 1);
        assert_eq!(count(&db, "workout_day"), 7);
        assert_eq!(count(&db, "planned_exercise"), 1);
        assert_eq!(count(&db, "planned_exercise_set_target"), 1);
        assert_eq!(count(&db, "workout_session"), 1);
        assert_eq!(count(&db, "session_exercise_snapshot"), 1);
        assert_eq!(count(&db, "session_exercise_set_target"), 1);
        assert_eq!(count(&db, "session_exercise_execution"), 1);
        assert_eq!(count(&db, "completed_set"), 1);
        assert_eq!(count(&db, "food_item"), 1);
        assert_eq!(count(&db, "body_metric"), 1);
        assert_eq!(count(&db, "meal_entry"), 1);
        assert_eq!(count(&db, "pantry_item"), 1);
        assert_eq!(count(&db, "pantry_consumption_key"), 1);
        assert_eq!(count(&db, "nutrition_policy"), 1);
        assert_eq!(count(&db, "pantry_meal_plan"), 1);
        let advanced: (String, String, String) = db.0.lock().unwrap().query_row(
            "SELECT p.set_type,s.set_type,c.set_type FROM planned_exercise_set_target p JOIN session_exercise_set_target s ON s.set_number=p.set_number JOIN completed_set c ON c.set_number=p.set_number",
            [],
            |row| Ok((row.get(0)?,row.get(1)?,row.get(2)?)),
        ).unwrap();
        assert_eq!(
            advanced,
            ("warm_up".into(), "warm_up".into(), "warm_up".into())
        );
        let lifecycle: (String, String, i64, String) = db.0.lock().unwrap().query_row(
            "SELECT f.provenance,m.status,f.verified,p.diet FROM food_item f JOIN meal_log m ON m.id='meal-1' JOIN nutrition_policy p ON p.singleton_id=1 WHERE f.id='rice'",
            [],
            |row| Ok((row.get(0)?,row.get(1)?,row.get(2)?,row.get(3)?)),
        ).unwrap();
        assert_eq!(
            lifecycle,
            ("custom".into(), "eaten".into(), 1, "vegan".into())
        );
        assert_eq!(documents::pending_outbox_count(&db.0), 4);
    }

    #[test]
    fn invalid_projection_rolls_back_document_projection_and_outbox() {
        let dir = tempfile::tempdir().unwrap();
        let db = Database::open(&dir.path().join("rollback.db")).unwrap();
        let original = schedule_fixture("original");
        save(&db, "schedule", original.clone()).unwrap();
        let mut invalid = schedule_fixture("invalid");
        let duplicate = invalid["library"][0].clone();
        invalid["library"].as_array_mut().unwrap().push(duplicate);

        assert_eq!(
            save(&db, "schedule", invalid).unwrap_err().code,
            "domain_projection_invalid"
        );
        assert_eq!(count(&db, "exercise"), 1);
        assert_eq!(documents::pending_outbox_count(&db.0), 1);
        assert_eq!(
            documents::get(&db.0, "schedule").unwrap().unwrap().payload,
            original
        );
    }

    #[test]
    fn opening_version_five_database_migrates_and_rebuilds_projection_idempotently() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("upgrade.db");
        let mut connection = Connection::open(&path).unwrap();
        connection
            .pragma_update(None, "foreign_keys", "ON")
            .unwrap();
        migrations::run_registry(&mut connection, &migrations::REGISTRY[..5]).unwrap();
        let payload = serde_json::to_string(&schedule_fixture("legacy-document")).unwrap();
        connection
            .execute(
                "INSERT INTO app_document(key,schema_version,payload_json) VALUES('schedule',2,?1)",
                [payload],
            )
            .unwrap();
        drop(connection);

        let first = Database::open(&path).unwrap();
        assert_eq!(count(&first, "exercise"), 1);
        drop(first);
        let reopened = Database::open(&path).unwrap();
        assert_eq!(count(&reopened, "exercise"), 1);
        assert_eq!(count(&reopened, "workout_day"), 7);
    }

    #[test]
    fn projects_campaign_exception_and_duration_set_then_supports_transactional_clear() {
        let dir = tempfile::tempdir().unwrap();
        let db = Database::open(&dir.path().join("branches.db")).unwrap();
        let mut schedule = schedule_fixture("branches");
        schedule["library"].as_array_mut().unwrap().push(serde_json::json!({
            "id":"plank","name":"Plank","muscleGroup":"Bụng","equipment":"Không","measureType":"duration"
        }));
        schedule["library"][1]["source"] = serde_json::json!("custom");
        schedule["library"][1]["archivedAt"] = serde_json::json!("2026-11-21T12:00:00Z");
        schedule["library"][1]["mediaId"] = serde_json::json!("media-demo");
        schedule["exceptions"] = serde_json::json!([{
            "date":"2026-11-22","title":"Ngoại lệ","exercises":[{"exerciseId":"plank","sets":1,"durationSeconds":45,"restSeconds":30}]
        }]);
        schedule["campaigns"] = serde_json::json!([{
            "id":"campaign-1","name":"Khởi động","status":"queued","queuePosition":1,
            "startOn":"2026-11-23","durationWeeks":2,"snapshot":schedule["defaultWeek"].clone()
        }]);
        schedule["campaignQueueVersion"] = serde_json::json!(1);
        save(&db, "schedule", schedule).unwrap();
        assert_eq!(count(&db, "exercise"), 2);
        assert_eq!(count(&db, "day_exception"), 1);
        assert_eq!(count(&db, "campaign"), 1);
        let exercise_state: (String, i64, String, String) =
            db.0.lock()
                .unwrap()
                .query_row(
                    "SELECT provenance,active,archived_at,media_id FROM exercise WHERE id='plank'",
                    [],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
                )
                .unwrap();
        assert_eq!(
            exercise_state,
            (
                "custom".into(),
                0,
                "2026-11-21T12:00:00Z".into(),
                "media-demo".into()
            )
        );

        let duration = serde_json::json!([{
            "id":"duration-session","date":"2026-11-22","title":"Cardio","status":"active",
            "startedAt":"2026-11-22T01:00:00Z",
            "snapshot":[{"exerciseId":"plank","sets":1,"durationSeconds":45,"restSeconds":30}],
            "executionOrder":["plank"],"skippedExerciseIds":[],"focusedExerciseId":"plank",
            "substitutions":[{"originalExerciseId":"plank","replacement":{"exerciseId":"hollow","sets":1,"durationSeconds":45,"restSeconds":30},"changedAt":"2026-11-22T00:59:00Z"}],
            "sets":[{"exerciseId":"hollow","setNumber":1,"durationSeconds":50,"weightKg":0,"completedAt":"2026-11-22T01:01:00Z"}]
        }]);
        save(&db, "workouts", duration).unwrap();
        assert_eq!(count(&db, "completed_set"), 1);
        let execution: (String, String, i64) = db.0.lock().unwrap().query_row(
            "SELECT slot_exercise_id,effective_exercise_id,skipped FROM session_exercise_execution WHERE session_id='duration-session'",
            [],
            |row| Ok((row.get(0)?,row.get(1)?,row.get(2)?)),
        ).unwrap();
        assert_eq!(execution, ("plank".into(), "hollow".into(), 0));

        let mut connection = db.0.lock().unwrap();
        let tx = connection.transaction().unwrap();
        clear(&tx, "workouts").unwrap();
        tx.commit().unwrap();
        drop(connection);
        assert_eq!(count(&db, "workout_session"), 0);
    }

    #[test]
    fn rejects_measure_conflict_negative_nutrition_and_missing_pantry_parent() {
        let dir = tempfile::tempdir().unwrap();
        let db = Database::open(&dir.path().join("invalid-branches.db")).unwrap();
        let mut schedule = schedule_fixture("measure-conflict");
        schedule["defaultWeek"]["days"][1]["exercises"][0]["durationSeconds"] =
            serde_json::json!(30);
        assert_eq!(
            save(&db, "schedule", schedule).unwrap_err().code,
            "domain_projection_invalid"
        );

        let mut nutrition = nutrition_fixture();
        nutrition["foods"][0]["calories"] = serde_json::json!(-1);
        assert_eq!(
            save(&db, "nutrition", nutrition).unwrap_err().code,
            "domain_projection_invalid"
        );

        save(&db, "nutrition", nutrition_fixture()).unwrap();
        let pantry = serde_json::json!({
            "items":[{"id":"missing-parent","foodId":"unknown","quantityGrams":10,"location":"Bếp"}],
            "consumedKeys":[]
        });
        assert_eq!(
            save(&db, "pantry", pantry).unwrap_err().code,
            "domain_projection_invalid"
        );
        assert_eq!(count(&db, "pantry_item"), 0);

        let mut workout = workouts_fixture();
        workout[0]["executionOrder"] = serde_json::json!(["unknown"]);
        assert_eq!(
            save(&db, "workouts", workout).unwrap_err().code,
            "domain_projection_invalid"
        );
        assert_eq!(count(&db, "workout_session"), 0);
    }

    #[test]
    fn batch_nutrition_and_pantry_rolls_back_together() {
        let dir = tempfile::tempdir().unwrap();
        let db = Database::open(&dir.path().join("meal-confirm.db")).unwrap();
        let original = nutrition_fixture();
        save(&db, "nutrition", original.clone()).unwrap();
        let mut changed = original.clone();
        changed["meals"][0]["id"] = serde_json::json!("meal-confirmed");
        let invalid_pantry = serde_json::json!({
            "items":[{"id":"bad","foodId":"missing","quantityGrams":10,"location":"Bếp"}],
            "consumedKeys":["confirm-1"],
            "plans":[]
        });

        let error = documents::save_many(
            &db.0,
            vec![
                documents::DocumentInput {
                    key: "nutrition".into(),
                    schema_version: 2,
                    payload: changed,
                },
                documents::DocumentInput {
                    key: "pantry".into(),
                    schema_version: 2,
                    payload: invalid_pantry,
                },
            ],
        )
        .unwrap_err();

        assert_eq!(error.code, "domain_projection_invalid");
        assert_eq!(
            documents::get(&db.0, "nutrition").unwrap().unwrap().payload,
            original
        );
        assert_eq!(count(&db, "meal_log"), 1);
        assert_eq!(count(&db, "pantry_item"), 0);
        assert_eq!(documents::pending_outbox_count(&db.0), 1);
    }
}
