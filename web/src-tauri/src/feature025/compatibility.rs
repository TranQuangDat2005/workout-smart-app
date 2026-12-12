//! Stages a V2 document snapshot for migration 015. The caller owns the transaction
//! and must keep the source documents until deferred records have a destination.

use std::collections::{BTreeMap, BTreeSet};

use rusqlite::{params, Transaction};
use serde::{de::DeserializeOwned, Deserialize, Serialize};
use serde_json::{Number, Value};
use sha2::{Digest, Sha256};
use uuid::Uuid;

const BASE_MG: i64 = 100_000;

#[derive(Debug)]
pub(crate) enum BackfillError {
    Database(rusqlite::Error),
    UnsupportedSchema { document: String, version: i64 },
    InvalidDocument { document: String },
    InvalidTimezone,
    ForeignKeysDisabled,
    TargetConflict { table: &'static str, id: String },
}

impl From<rusqlite::Error> for BackfillError {
    fn from(error: rusqlite::Error) -> Self {
        Self::Database(error)
    }
}

impl std::fmt::Display for BackfillError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Database(error) => write!(formatter, "database: {error}"),
            Self::UnsupportedSchema { document, version } => {
                write!(formatter, "unsupported schema {document}/{version}")
            }
            Self::InvalidDocument { document } => write!(formatter, "invalid document {document}"),
            Self::InvalidTimezone => formatter.write_str("invalid timezone"),
            Self::ForeignKeysDisabled => formatter.write_str("foreign keys disabled"),
            Self::TargetConflict { table, id } => write!(formatter, "target conflict {table}/{id}"),
        }
    }
}

impl std::error::Error for BackfillError {}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum DiscrepancyKind {
    NeedsInput,
    InvalidRecord,
    DuplicateIdentity,
    ConflictingPlan,
    DeferredToLaterMigration,
    NoMigration015Destination,
}

#[derive(Debug, PartialEq, Eq)]
pub(crate) struct Discrepancy {
    pub document: &'static str,
    pub path: String,
    pub kind: DiscrepancyKind,
    pub field: &'static str,
}

#[derive(Debug, PartialEq, Eq)]
pub(crate) struct SourceDocument {
    pub key: &'static str,
    pub schema_version: i64,
    pub record_version: i64,
    /// Hash of the exact stored payload bytes.
    pub sha256: String,
}

#[derive(Debug, PartialEq, Eq)]
pub(crate) struct Target {
    pub table: &'static str,
    pub id: String,
}

#[derive(Debug, PartialEq)]
pub(crate) struct SourceRecord {
    pub document: &'static str,
    pub path: String,
    pub sha256: String,
    /// Keeps V2 fields without a 015 column and any record that needs review.
    pub legacy_json: Value,
    pub targets: Vec<Target>,
}

#[derive(Debug, Default, PartialEq)]
pub(crate) struct Reconciliation {
    pub documents: Vec<SourceDocument>,
    pub records: Vec<SourceRecord>,
    pub discrepancies: Vec<Discrepancy>,
}

impl Reconciliation {
    fn capture(&mut self, document: &'static str, path: String, raw: &Value) -> usize {
        let index = self.records.len();
        self.records.push(SourceRecord {
            document,
            path,
            sha256: digest(raw.to_string().as_bytes()),
            legacy_json: raw.clone(),
            targets: Vec::new(),
        });
        index
    }

    fn issue(&mut self, index: usize, kind: DiscrepancyKind, field: &'static str) {
        let record = &self.records[index];
        self.discrepancies.push(Discrepancy {
            document: record.document,
            path: record.path.clone(),
            kind,
            field,
        });
    }

    fn target(&mut self, index: usize, table: &'static str, id: &str) {
        self.records[index].targets.push(Target {
            table,
            id: id.into(),
        });
    }

    fn parse<T: DeserializeOwned>(&mut self, index: usize) -> Option<T> {
        match serde_json::from_value(self.records[index].legacy_json.clone()) {
            Ok(value) => Some(value),
            Err(_) => {
                self.issue(index, DiscrepancyKind::InvalidRecord, "record");
                None
            }
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct Nutrients {
    pub protein_mg: i64,
    pub carb_mg: i64,
    pub fat_mg: i64,
    pub energy_mcal: i64,
}

#[derive(Debug, Default, Deserialize)]
struct LegacyNutrients {
    #[serde(default)]
    protein: Value,
    #[serde(default)]
    carbs: Value,
    #[serde(default)]
    fat: Value,
    #[serde(default)]
    calories: Value,
}

impl LegacyNutrients {
    fn fixed(&self, per_100g: bool) -> Result<Nutrients, &'static str> {
        let read = |value: &Value, field, max| {
            let number = value.as_number().ok_or(field)?;
            scaled(number)
                .filter(|n| !per_100g || *n <= max)
                .ok_or(field)
        };
        Ok(Nutrients {
            protein_mg: read(&self.protein, "protein", BASE_MG)?,
            carb_mg: read(&self.carbs, "carbs", BASE_MG)?,
            fat_mg: read(&self.fat, "fat", BASE_MG)?,
            energy_mcal: read(&self.calories, "calories", 1_000_000)?,
        })
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LegacyFood {
    id: Option<String>,
    name: String,
    #[serde(flatten)]
    nutrients: LegacyNutrients,
    provenance: Option<String>,
    verified: Option<bool>,
    allergens: Option<Vec<String>>,
    archived_at: Option<String>,
    conversions: Option<Vec<Value>>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LegacyConversion {
    unit: String,
    grams_per_unit: Number,
    label: String,
}

#[derive(Debug)]
struct Food {
    id: String,
    name: String,
    archived_at: Option<String>,
    provenance: String,
    verification: &'static str,
    allergens: Option<Vec<String>>,
    nutrients: Option<Nutrients>,
    conversions: Vec<(String, i64)>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LegacyLot {
    id: Option<String>,
    food_id: String,
    quantity_grams: Number,
    expires_on: Option<String>,
    location: String,
    version: Option<i64>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct LotMetadata {
    id: String,
    quantity_grams: Number,
    quantity_mg: i64,
    expires_on: Option<String>,
    location: String,
    version: i64,
}

#[derive(Debug)]
struct PantryStock {
    id: String,
    food_id: String,
    stock_mg: i64,
    revision: i64,
    metadata: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "snake_case")]
enum LogStatus {
    Planned,
    Eaten,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LegacyLog {
    id: Option<String>,
    date: String,
    meal_number: i64,
    created_at: String,
    status: Option<LogStatus>,
    plan_id: Option<String>,
    eaten_at: Option<String>,
    nutrition_snapshot: Option<Value>,
    entries: Vec<LegacyEntry>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LegacyEntry {
    food_id: String,
    grams: Number,
    input_amount: Option<Number>,
    input_unit: Option<String>,
    pantry_item_id: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LegacyPlan {
    id: Option<String>,
    start_date: String,
    status: PlanStatus,
    days: Vec<Value>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "snake_case")]
enum PlanStatus {
    Planned,
    PartiallyEaten,
    Completed,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LegacyProposal {
    id: Option<String>,
    plan_id: Option<String>,
    date: Option<String>,
    meal_number: Option<i64>,
    status: ProposalStatus,
    ingredients: Vec<LegacyEntry>,
    nutrition: Option<Value>,
}

#[derive(Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
enum ProposalStatus {
    Proposed,
    Confirmed,
    NeedsInput,
}

#[derive(Debug, PartialEq, Eq)]
pub(crate) enum LegacyConfirmation {
    NutritionLog,
    PantryProposal,
}

#[derive(Debug, PartialEq)]
pub(crate) struct RecordedPortion {
    pub food_id: String,
    pub grams: Number,
    pub mass_mg: Option<i64>,
    pub input_amount: Option<Number>,
    pub input_unit: Option<String>,
    pub pantry_item_id: Option<String>,
}

/// When both kinds share an ID, NutritionLog is authoritative for the actual
/// snapshot and quantity. PantryProposal carries the original planned estimate
/// and attribution evidence. Migration 016 must never create a consumption
/// event from PantryProposal, even when there is no matching NutritionLog.
#[derive(Debug, PartialEq)]
pub(crate) struct ConfirmedRecord {
    pub kind: LegacyConfirmation,
    pub id: String,
    pub source_record: usize,
    pub date: Option<String>,
    pub meal_number: Option<i64>,
    pub legacy_plan_id: Option<String>,
    pub created_at: Option<String>,
    pub eaten_at: Option<String>,
    pub portions: Vec<RecordedPortion>,
    pub snapshot: Option<Nutrients>,
}

#[derive(Debug)]
struct PendingMeal {
    source: usize,
    id: String,
    date: Option<String>,
    slot: Option<i64>,
    portions: Vec<RecordedPortion>,
    snapshot: Option<Nutrients>,
}

#[derive(Debug)]
struct PlannedComponent {
    id: String,
    food_id: String,
    mass_mg: i64,
    nutrients: Nutrients,
}

#[derive(Debug)]
struct PlannedMeal {
    id: String,
    slot: i64,
    components: Vec<PlannedComponent>,
}

#[derive(Debug)]
struct DailyPlan {
    id: String,
    date: String,
    meals: BTreeMap<String, PlannedMeal>,
}

#[derive(Debug)]
pub(crate) struct BackfillPlan {
    pub report: Reconciliation,
    pub confirmed: Vec<ConfirmedRecord>,
    pub consumed_keys: Vec<String>,
    timezone: Option<String>,
    foods: BTreeMap<String, Food>,
    pantry: Vec<PantryStock>,
    days: BTreeMap<String, DailyPlan>,
}

#[derive(Debug, Default, PartialEq, Eq)]
pub(crate) struct ApplyCounts {
    pub inserted: usize,
    pub unchanged: usize,
}

/// Read a consistent V2 snapshot in the caller's transaction. Supply a verified
/// IANA timezone for legacy planned days, or None to defer their materialization.
/// V2 recorded no per-meal timezone, so this does not assign one to history.
pub(crate) fn read_plan(
    tx: &Transaction<'_>,
    timezone: Option<&str>,
) -> Result<BackfillPlan, BackfillError> {
    if timezone.is_some_and(|zone| !timezone_shape(zone)) {
        return Err(BackfillError::InvalidTimezone);
    }
    let mut plan = BackfillPlan {
        report: Reconciliation::default(),
        confirmed: Vec::new(),
        consumed_keys: Vec::new(),
        timezone: timezone.map(str::to_owned),
        foods: BTreeMap::new(),
        pantry: Vec::new(),
        days: BTreeMap::new(),
    };
    let mut nutrition = None;
    let mut pantry = None;
    let mut stmt = tx.prepare(
        "SELECT key, schema_version, record_version, payload_json
         FROM app_document WHERE key IN ('nutrition', 'pantry') ORDER BY key",
    )?;
    let mut rows = stmt.query([])?;
    while let Some(row) = rows.next()? {
        let key: String = row.get(0)?;
        let version: i64 = row.get(1)?;
        let payload: String = row.get(3)?;
        if !matches!(version, 1 | 2) {
            return Err(BackfillError::UnsupportedSchema {
                document: key,
                version,
            });
        }
        let value: Value = serde_json::from_str(&payload)
            .ok()
            .filter(Value::is_object)
            .ok_or_else(|| BackfillError::InvalidDocument {
                document: key.clone(),
            })?;
        let (document, destination) = if key == "nutrition" {
            ("nutrition", &mut nutrition)
        } else {
            ("pantry", &mut pantry)
        };
        plan.report.documents.push(SourceDocument {
            key: document,
            schema_version: version,
            record_version: row.get(2)?,
            sha256: digest(payload.as_bytes()),
        });
        *destination = Some(value);
    }
    if let Some(nutrition) = &nutrition {
        plan.read_foods(nutrition);
    }
    let mut planned = Vec::new();
    if let Some(nutrition) = &nutrition {
        plan.read_logs(nutrition, &mut planned);
    }
    if let Some(pantry) = &pantry {
        plan.read_pantry(pantry)?;
        plan.read_proposals(pantry, &mut planned);
    }
    plan.stage_plans(planned);
    Ok(plan)
}

pub(crate) fn reconcile(
    connection: &mut rusqlite::Connection,
    timezone: Option<&str>,
) -> Result<(), BackfillError> {
    let mut transaction = connection.transaction()?;
    let plan = read_plan(&transaction, timezone)?;
    plan.apply_015(&mut transaction)?;
    for record in &plan.report.records {
        for target in &record.targets {
            let source_id = if record.targets.len() == 1 {
                record.path.clone()
            } else {
                format!("{}#{}:{}", record.path, target.table, target.id)
            };
            transaction.execute(
                "INSERT OR IGNORE INTO f025_source_map(source_kind,source_id,target_table,target_id,source_hash)
                 VALUES(?1,?2,?3,?4,?5)",
                params![record.document, source_id, target.table, target.id, record.sha256],
            )?;
        }
    }
    let mut hashes = plan
        .report
        .documents
        .iter()
        .map(|document| {
            format!(
                "{}:{}:{}:{}",
                document.key, document.schema_version, document.record_version, document.sha256
            )
        })
        .collect::<Vec<_>>();
    hashes.sort();
    let backfill_hash = digest(hashes.join("|").as_bytes());
    let mode = if plan.report.discrepancies.is_empty() {
        "relational"
    } else {
        "compatibility"
    };
    transaction.execute(
        "UPDATE f025_cutover_state SET mode=?1,backfill_hash=?2,reconciled_at=CURRENT_TIMESTAMP,
         cutover_at=CASE WHEN ?1='relational' THEN COALESCE(cutover_at,CURRENT_TIMESTAMP) ELSE NULL END
         WHERE singleton=1",
        params![mode, backfill_hash],
    )?;
    transaction.commit()?;
    Ok(())
}

fn digest(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}

/// UUIDv8 using the first 16 bytes of SHA-256 over length-prefixed UTF-8
/// fields. Domain tag, entity kind and source identity/path are versioned
/// here. Set UUID version/variant bits after truncating the digest.
fn generated_id(kind: &str, parts: &[&str]) -> String {
    let mut hash = Sha256::new();
    for part in ["workoutsmart/f025/v2-backfill/1", kind]
        .into_iter()
        .chain(parts.iter().copied())
    {
        hash.update((part.len() as u64).to_be_bytes());
        hash.update(part.as_bytes());
    }
    let mut bytes = [0; 16];
    bytes.copy_from_slice(&hash.finalize()[..16]);
    bytes[6] = (bytes[6] & 0x0f) | 0x80;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    Uuid::from_bytes(bytes).to_string()
}

fn stable_id(id: Option<String>, kind: &str, document: &str, path: &str) -> String {
    id.filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| generated_id(kind, &[document, path]))
}

/// Convert non-negative V2 decimal numbers to thousandths with half-up rounding.
/// Use the Number's round-trip decimal spelling instead of binary multiplication.
fn scaled(number: &Number) -> Option<i64> {
    let text = number.to_string();
    let (mantissa, exponent) = match text.split_once(['e', 'E']) {
        Some((mantissa, exponent)) => (mantissa, exponent.parse::<i32>().ok()?),
        None => (text.as_str(), 0),
    };
    let digits: String = mantissa.chars().filter(char::is_ascii_digit).collect();
    if mantissa.starts_with('-') && digits.bytes().any(|digit| digit != b'0') {
        return None;
    }
    let fraction = mantissa
        .split_once('.')
        .map_or(0, |(_, fraction)| fraction.len());
    let point = i32::try_from(digits.len() - fraction)
        .ok()?
        .checked_add(exponent)?
        .checked_add(3)?;
    if point < 0 {
        return Some(0);
    }
    let point = usize::try_from(point).ok()?;
    let mut result = 0_i64;
    for position in 0..point {
        let digit = digits.as_bytes().get(position).copied().unwrap_or(b'0');
        result = result
            .checked_mul(10)?
            .checked_add(i64::from(digit - b'0'))?;
    }
    result.checked_add(i64::from(
        digits.as_bytes().get(point).is_some_and(|n| *n >= b'5'),
    ))
}

fn valid_date(value: &str) -> bool {
    let parts: Vec<_> = value.split('-').collect();
    let [year, month, day] = parts.as_slice() else {
        return false;
    };
    if [year.len(), month.len(), day.len()] != [4, 2, 2]
        || ![year, month, day]
            .iter()
            .all(|part| part.bytes().all(|b| b.is_ascii_digit()))
    {
        return false;
    }
    let (Ok(year), Ok(month), Ok(day)) = (
        year.parse::<u32>(),
        month.parse::<u32>(),
        day.parse::<u32>(),
    ) else {
        return false;
    };
    let max = match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 if year % 4 == 0 && (year % 100 != 0 || year % 400 == 0) => 29,
        2 => 28,
        _ => 0,
    };
    year > 0 && (1..=max).contains(&day)
}

fn timezone_shape(zone: &str) -> bool {
    zone == "UTC"
        || (zone.contains('/')
            && zone.split('/').all(|part| {
                !part.is_empty()
                    && part
                        .bytes()
                        .all(|b| b.is_ascii_alphanumeric() || b"_-+".contains(&b))
            }))
}

fn records(
    report: &mut Reconciliation,
    document: &'static str,
    root: &Value,
    field: &str,
    required: bool,
) -> Vec<usize> {
    match root.get(field) {
        Some(Value::Array(values)) => values
            .iter()
            .enumerate()
            .map(|(i, raw)| report.capture(document, format!("/{field}/{i}"), raw))
            .collect(),
        None if !required => Vec::new(),
        invalid => {
            let index = report.capture(
                document,
                format!("/{field}"),
                invalid.unwrap_or(&Value::Null),
            );
            report.issue(index, DiscrepancyKind::InvalidRecord, "array");
            Vec::new()
        }
    }
}

impl BackfillPlan {
    fn read_foods(&mut self, nutrition: &Value) {
        for index in records(&mut self.report, "nutrition", nutrition, "foods", true) {
            let Some(food) = self.report.parse::<LegacyFood>(index) else {
                continue;
            };
            let path = &self.report.records[index].path;
            let id = stable_id(food.id, "food", "nutrition", path);
            if self.foods.contains_key(&id) {
                self.report
                    .issue(index, DiscrepancyKind::DuplicateIdentity, "id");
                continue;
            }
            if food.name.trim().is_empty() {
                self.report
                    .issue(index, DiscrepancyKind::NeedsInput, "name");
                continue;
            }
            let provenance = food.provenance.unwrap_or_else(|| "legacy".into());
            if !matches!(
                provenance.as_str(),
                "seed" | "custom" | "verified" | "legacy" | "local"
            ) {
                self.report
                    .issue(index, DiscrepancyKind::InvalidRecord, "provenance");
                continue;
            }
            let (nutrients, verification) = match food.nutrients.fixed(true) {
                Ok(nutrients) if food.verified == Some(true) => (Some(nutrients), "verified"),
                Ok(nutrients) => {
                    self.report
                        .issue(index, DiscrepancyKind::NeedsInput, "verified");
                    (Some(nutrients), "unverified")
                }
                Err(field) => {
                    self.report.issue(index, DiscrepancyKind::NeedsInput, field);
                    (None, "needs_input")
                }
            };
            let mut conversions = BTreeMap::new();
            for (position, raw) in food
                .conversions
                .as_deref()
                .unwrap_or(&[])
                .iter()
                .enumerate()
            {
                let path = format!("{}/conversions/{position}", self.report.records[index].path);
                let source = self.report.capture("nutrition", path, raw);
                let Some(conversion) = self.report.parse::<LegacyConversion>(source) else {
                    continue;
                };
                let mass = scaled(&conversion.grams_per_unit).filter(|mass| *mass > 0);
                if let Some(mass) = mass.filter(|_| {
                    matches!(conversion.unit.as_str(), "serving" | "ml")
                        && !conversion.label.trim().is_empty()
                }) {
                    if conversions.contains_key(&conversion.unit) {
                        self.report
                            .issue(source, DiscrepancyKind::DuplicateIdentity, "unit");
                        continue;
                    }
                    self.report.target(
                        source,
                        "f025_unit_conversion",
                        &format!("{id}/1/{}", conversion.unit),
                    );
                    conversions.insert(conversion.unit, mass);
                } else {
                    self.report
                        .issue(source, DiscrepancyKind::NeedsInput, "conversion");
                }
            }
            self.report.target(index, "f025_food", &id);
            self.report
                .target(index, "f025_food_version", &format!("{id}/1"));
            self.foods.insert(
                id.clone(),
                Food {
                    id,
                    name: food.name,
                    archived_at: food.archived_at,
                    provenance,
                    verification,
                    allergens: food.allergens,
                    nutrients,
                    conversions: conversions.into_iter().collect(),
                },
            );
        }
        // Metrics and policy already have their own V2 stores. A policy is not a
        // confirmed target revision and must never become one during backfill.
        for field in ["metrics", "policy"] {
            if let Some(raw) = nutrition
                .get(field)
                .filter(|value| !value.is_null() && !value.as_array().is_some_and(Vec::is_empty))
            {
                let index = self.report.capture("nutrition", format!("/{field}"), raw);
                self.report
                    .issue(index, DiscrepancyKind::NoMigration015Destination, field);
            }
        }
    }

    fn read_pantry(&mut self, pantry: &Value) -> Result<(), BackfillError> {
        let mut ids = BTreeSet::new();
        let mut groups = BTreeMap::<String, Vec<(usize, LotMetadata)>>::new();
        for index in records(&mut self.report, "pantry", pantry, "items", true) {
            let Some(lot) = self.report.parse::<LegacyLot>(index) else {
                continue;
            };
            let id = stable_id(
                lot.id,
                "pantry-lot",
                "pantry",
                &self.report.records[index].path,
            );
            if !ids.insert(id.clone()) {
                self.report
                    .issue(index, DiscrepancyKind::DuplicateIdentity, "id");
                continue;
            }
            if !self.foods.contains_key(&lot.food_id) {
                self.report
                    .issue(index, DiscrepancyKind::NeedsInput, "foodId");
                continue;
            }
            let version = lot.version.unwrap_or(1);
            let Some(mass) = scaled(&lot.quantity_grams).filter(|mass| *mass > 0 && version > 0)
            else {
                self.report.issue(
                    index,
                    DiscrepancyKind::InvalidRecord,
                    "quantityGrams/version",
                );
                continue;
            };
            if lot
                .expires_on
                .as_deref()
                .is_some_and(|date| !valid_date(date))
            {
                self.report
                    .issue(index, DiscrepancyKind::InvalidRecord, "expiresOn");
            }
            groups.entry(lot.food_id).or_default().push((
                index,
                LotMetadata {
                    id,
                    quantity_grams: lot.quantity_grams,
                    quantity_mg: mass,
                    expires_on: lot.expires_on,
                    location: lot.location,
                    version,
                },
            ));
        }
        for (food_id, mut lots) in groups {
            lots.sort_by(|(_, left), (_, right)| left.id.cmp(&right.id));
            let Some((_, first)) = lots.first() else {
                continue;
            };
            let Some(total) = lots
                .iter()
                .try_fold(0_i64, |sum, (_, lot)| sum.checked_add(lot.quantity_mg))
            else {
                for (index, _) in lots {
                    self.report
                        .issue(index, DiscrepancyKind::InvalidRecord, "stock_overflow");
                }
                continue;
            };
            let id = first.id.clone();
            let revision = lots.iter().map(|(_, lot)| lot.version).max().unwrap_or(1);
            let metadata = serde_json::to_string(&BTreeMap::from([(
                "lots",
                lots.iter().map(|(_, lot)| lot).collect::<Vec<_>>(),
            )]))
            .map_err(|_| BackfillError::InvalidDocument {
                document: "pantry".into(),
            })?;
            for (index, _) in lots {
                self.report.target(index, "f025_pantry_item", &id);
            }
            self.pantry.push(PantryStock {
                id,
                food_id,
                stock_mg: total,
                revision,
                metadata,
            });
        }
        let mut keys = BTreeSet::new();
        for index in records(&mut self.report, "pantry", pantry, "consumedKeys", true) {
            if let Some(key) = self.report.parse::<String>(index) {
                if key.trim().is_empty() {
                    self.report
                        .issue(index, DiscrepancyKind::InvalidRecord, "consumedKeys");
                } else if keys.insert(key.clone()) {
                    self.consumed_keys.push(key);
                    self.report.issue(
                        index,
                        DiscrepancyKind::DeferredToLaterMigration,
                        "consumedKeys",
                    );
                } else {
                    self.report
                        .issue(index, DiscrepancyKind::DuplicateIdentity, "consumedKeys");
                }
            }
        }
        Ok(())
    }

    fn portions(&mut self, index: usize, entries: Vec<LegacyEntry>) -> Vec<RecordedPortion> {
        entries
            .into_iter()
            .map(|entry| {
                let mass_mg = scaled(&entry.grams).filter(|mass| *mass > 0);
                if mass_mg.is_none() || entry.food_id.trim().is_empty() {
                    self.report
                        .issue(index, DiscrepancyKind::NeedsInput, "entries.foodId/grams");
                }
                RecordedPortion {
                    food_id: entry.food_id,
                    grams: entry.grams,
                    mass_mg,
                    input_amount: entry.input_amount,
                    input_unit: entry.input_unit,
                    pantry_item_id: entry.pantry_item_id,
                }
            })
            .collect()
    }

    fn snapshot(&mut self, index: usize, raw: Option<Value>, required: bool) -> Option<Nutrients> {
        match raw {
            Some(raw) => match serde_json::from_value::<LegacyNutrients>(raw) {
                Ok(value) => match value.fixed(false) {
                    Ok(fixed) => Some(fixed),
                    Err(field) => {
                        self.report.issue(index, DiscrepancyKind::NeedsInput, field);
                        None
                    }
                },
                Err(_) => {
                    self.report
                        .issue(index, DiscrepancyKind::NeedsInput, "nutritionSnapshot");
                    None
                }
            },
            None => {
                if required {
                    self.report
                        .issue(index, DiscrepancyKind::NeedsInput, "nutritionSnapshot");
                }
                None
            }
        }
    }

    fn read_logs(&mut self, nutrition: &Value, planned: &mut Vec<PendingMeal>) {
        let mut ids = BTreeSet::new();
        for index in records(&mut self.report, "nutrition", nutrition, "meals", true) {
            let Some(log) = self.report.parse::<LegacyLog>(index) else {
                continue;
            };
            let id = stable_id(
                log.id,
                "meal",
                "nutrition",
                &self.report.records[index].path,
            );
            if !ids.insert(id.clone()) {
                self.report
                    .issue(index, DiscrepancyKind::DuplicateIdentity, "id");
                continue;
            }
            let portions = self.portions(index, log.entries);
            // Both the V2 projection and manual food log interpret omitted status as eaten.
            let eaten = !matches!(log.status, Some(LogStatus::Planned));
            let had_snapshot = log.nutrition_snapshot.is_some();
            let snapshot = self.snapshot(index, log.nutrition_snapshot, eaten);
            if eaten {
                self.report.issue(
                    index,
                    DiscrepancyKind::DeferredToLaterMigration,
                    "consumption",
                );
                if !valid_date(&log.date) || log.meal_number <= 0 {
                    self.report
                        .issue(index, DiscrepancyKind::NeedsInput, "date/mealNumber");
                }
                if log.eaten_at.is_none() && had_snapshot {
                    self.report
                        .issue(index, DiscrepancyKind::NeedsInput, "eatenAt");
                }
                self.confirmed.push(ConfirmedRecord {
                    kind: LegacyConfirmation::NutritionLog,
                    id,
                    source_record: index,
                    date: Some(log.date),
                    meal_number: Some(log.meal_number),
                    legacy_plan_id: log.plan_id,
                    created_at: Some(log.created_at),
                    eaten_at: log.eaten_at,
                    portions,
                    snapshot,
                });
            } else if !had_snapshot || snapshot.is_some() {
                planned.push(PendingMeal {
                    source: index,
                    id,
                    date: Some(log.date),
                    slot: Some(log.meal_number),
                    portions,
                    snapshot,
                });
            }
        }
    }

    fn read_proposals(&mut self, pantry: &Value, planned: &mut Vec<PendingMeal>) {
        let mut plan_ids = BTreeSet::new();
        let mut proposal_ids = BTreeSet::new();
        for index in records(&mut self.report, "pantry", pantry, "plans", false) {
            let Some(plan) = self.report.parse::<LegacyPlan>(index) else {
                continue;
            };
            let path = self.report.records[index].path.clone();
            let plan_id = stable_id(plan.id, "multi-day-plan", "pantry", &path);
            if !plan_ids.insert(plan_id.clone()) {
                self.report
                    .issue(index, DiscrepancyKind::DuplicateIdentity, "id");
                continue;
            }
            if !valid_date(&plan.start_date) {
                self.report
                    .issue(index, DiscrepancyKind::InvalidRecord, "startDate");
            }
            if plan.days.is_empty() {
                self.report.issue(
                    index,
                    DiscrepancyKind::NoMigration015Destination,
                    "emptyPlan",
                );
            }
            for (position, raw) in plan.days.iter().enumerate() {
                let path = format!("{path}/days/{position}");
                let source = self.report.capture("pantry", path.clone(), raw);
                let Some(proposal) = self.report.parse::<LegacyProposal>(source) else {
                    continue;
                };
                let id = stable_id(proposal.id, "meal", "pantry", &path);
                if !proposal_ids.insert(id.clone()) {
                    self.report
                        .issue(source, DiscrepancyKind::DuplicateIdentity, "id");
                    continue;
                }
                let conflicting_parent = proposal.plan_id.as_ref().is_some_and(|id| id != &plan_id);
                if conflicting_parent {
                    self.report
                        .issue(source, DiscrepancyKind::ConflictingPlan, "planId");
                }
                let portions = self.portions(source, proposal.ingredients);
                let snapshot = self.snapshot(source, proposal.nutrition, true);
                if proposal.status == ProposalStatus::Confirmed {
                    self.report.issue(
                        source,
                        DiscrepancyKind::DeferredToLaterMigration,
                        "confirmedProposal",
                    );
                    self.confirmed.push(ConfirmedRecord {
                        kind: LegacyConfirmation::PantryProposal,
                        id,
                        source_record: source,
                        date: proposal.date,
                        meal_number: proposal.meal_number,
                        legacy_plan_id: proposal.plan_id.or_else(|| Some(plan_id.clone())),
                        created_at: None,
                        eaten_at: None,
                        portions,
                        snapshot,
                    });
                } else if proposal.status == ProposalStatus::NeedsInput {
                    self.report
                        .issue(source, DiscrepancyKind::NeedsInput, "proposal");
                } else if matches!(plan.status, PlanStatus::Completed) {
                    self.report
                        .issue(source, DiscrepancyKind::ConflictingPlan, "status");
                } else if snapshot.is_some() && !conflicting_parent {
                    planned.push(PendingMeal {
                        source,
                        id,
                        date: proposal.date,
                        slot: proposal.meal_number,
                        portions,
                        snapshot,
                    });
                }
            }
        }
    }

    fn stage_plans(&mut self, planned: Vec<PendingMeal>) {
        let confirmed: BTreeSet<_> = self
            .confirmed
            .iter()
            .map(|record| record.id.as_str())
            .collect();
        let mut by_id = BTreeMap::<String, (String, i64, Vec<(String, i64)>)>::new();
        for meal in planned {
            let source = meal.source;
            if confirmed.contains(meal.id.as_str()) {
                self.report
                    .issue(source, DiscrepancyKind::ConflictingPlan, "confirmedMealId");
                continue;
            }
            let (Some(date), Some(slot)) = (
                meal.date.filter(|date| valid_date(date)),
                meal.slot.filter(|slot| *slot > 0),
            ) else {
                self.report
                    .issue(source, DiscrepancyKind::NeedsInput, "date/mealNumber");
                continue;
            };
            if self.timezone.is_none() {
                self.report
                    .issue(source, DiscrepancyKind::NeedsInput, "timezone");
                continue;
            }
            let mut components = Vec::new();
            for (position, portion) in meal.portions.iter().enumerate() {
                let Some((mass, nutrients)) = self.planned_portion(portion) else {
                    self.report
                        .issue(source, DiscrepancyKind::NeedsInput, "verifiedPortion");
                    break;
                };
                components.push(PlannedComponent {
                    id: generated_id("planned-component", &[&meal.id, &position.to_string()]),
                    food_id: portion.food_id.clone(),
                    mass_mg: mass,
                    nutrients,
                });
            }
            if components.len() != meal.portions.len() {
                continue;
            }
            if components.is_empty() {
                self.report
                    .issue(source, DiscrepancyKind::NeedsInput, "entries");
                continue;
            }
            if meal
                .snapshot
                .is_some_and(|snapshot| !snapshot_matches(snapshot, &components))
            {
                self.report
                    .issue(source, DiscrepancyKind::ConflictingPlan, "nutrition");
                continue;
            }
            let composition = components
                .iter()
                .map(|c| (c.food_id.clone(), c.mass_mg))
                .collect();
            let identity = (date.clone(), slot, composition);
            if let Some(previous) = by_id.get(&meal.id) {
                if previous != &identity {
                    self.report
                        .issue(source, DiscrepancyKind::ConflictingPlan, "id");
                    continue;
                }
            } else {
                by_id.insert(meal.id.clone(), identity);
            }
            let day = self.days.entry(date.clone()).or_insert_with(|| DailyPlan {
                id: generated_id("daily-plan", &["local", &date]),
                date,
                meals: BTreeMap::new(),
            });
            self.report.target(source, "f025_daily_plan", &day.id);
            self.report.target(source, "f025_planned_meal", &meal.id);
            for component in &components {
                self.report
                    .target(source, "f025_planned_component", &component.id);
            }
            day.meals.entry(meal.id.clone()).or_insert(PlannedMeal {
                id: meal.id,
                slot,
                components,
            });
        }
    }

    fn planned_portion(&self, portion: &RecordedPortion) -> Option<(i64, Nutrients)> {
        let food = self
            .foods
            .get(&portion.food_id)
            .filter(|food| food.verification == "verified")?;
        let nutrients = food.nutrients?;
        let mass = portion.mass_mg?;
        let scale = |value: i64| {
            i64::try_from(
                (i128::from(value) * i128::from(mass) + i128::from(BASE_MG / 2))
                    / i128::from(BASE_MG),
            )
            .ok()
        };
        Some((
            mass,
            Nutrients {
                protein_mg: scale(nutrients.protein_mg)?,
                carb_mg: scale(nutrients.carb_mg)?,
                fat_mg: scale(nutrients.fat_mg)?,
                energy_mcal: scale(nutrients.energy_mcal)?,
            },
        ))
    }
}

// V2 accumulates floats before rounding. One fixed-point unit per component
// bounds the rounding difference while keeping materially different plans visible.
fn snapshot_matches(snapshot: Nutrients, components: &[PlannedComponent]) -> bool {
    let fields = |n: Nutrients| [n.protein_mg, n.carb_mg, n.fat_mg, n.energy_mcal];
    let mut totals = [0_i128; 4];
    for component in components {
        for (total, value) in totals.iter_mut().zip(fields(component.nutrients)) {
            *total += i128::from(value);
        }
    }
    totals
        .into_iter()
        .zip(fields(snapshot))
        .all(|(total, value)| (total - i128::from(value)).abs() <= components.len() as i128)
}

impl BackfillPlan {
    /// Apply to the same caller-owned transaction used by read_plan. A
    /// savepoint keeps the staged writes atomic even if the caller handles an
    /// error and commits its other work. The caller alone commits the outer
    /// transaction. Existing identical rows are skipped before any INSERT.
    pub(crate) fn apply_015(&self, tx: &mut Transaction<'_>) -> Result<ApplyCounts, BackfillError> {
        if !tx.query_row("PRAGMA foreign_keys", [], |row| row.get::<_, bool>(0))? {
            return Err(BackfillError::ForeignKeysDisabled);
        }
        let savepoint = tx.savepoint()?;
        let mut counts = ApplyCounts::default();
        for food in self.foods.values() {
            counts.insert(
                &savepoint,
                "f025_food",
                &food.id,
                "SELECT profile_id = 'local' AND archived_at IS ?2 AND revision = 1
                 FROM f025_food WHERE id = ?1",
                "INSERT INTO f025_food(id, profile_id, archived_at) VALUES (?1, 'local', ?2)",
                params![food.id, food.archived_at],
            )?;
            let allergen_state = if food.allergens.is_some() {
                "verified"
            } else {
                "unknown"
            };
            let allergen_json = serde_json::to_string(food.allergens.as_deref().unwrap_or(&[]))
                .map_err(|_| BackfillError::InvalidDocument {
                    document: "nutrition".into(),
                })?;
            let n = food.nutrients;
            counts.insert(
                &savepoint, "f025_food_version", &food.id,
                "SELECT name = ?2 AND base_mg = 100000 AND raw_p_mg IS ?3 AND raw_c_mg IS ?4
                    AND raw_f_mg IS ?5 AND raw_energy_mcal IS ?6 AND p100_mg IS ?3 AND c100_mg IS ?4
                    AND f100_mg IS ?5 AND energy100_mcal IS ?6 AND allergen_state = ?7
                    AND allergen_json = ?8 AND provenance = ?9 AND verification = ?10
                 FROM f025_food_version WHERE food_id = ?1 AND version = 1",
                "INSERT INTO f025_food_version (food_id, version, name, base_mg, raw_p_mg, raw_c_mg,
                    raw_f_mg, raw_energy_mcal, p100_mg, c100_mg, f100_mg, energy100_mcal,
                    allergen_state, allergen_json, provenance, verification)
                 VALUES (?1, 1, ?2, 100000, ?3, ?4, ?5, ?6, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
                params![food.id, food.name, n.map(|n| n.protein_mg), n.map(|n| n.carb_mg),
                    n.map(|n| n.fat_mg), n.map(|n| n.energy_mcal), allergen_state, allergen_json,
                    food.provenance, food.verification],
            )?;
            // The V2 conversion has no independent verification flag.
            // Preserve the factor without promoting it to verified.
            for (unit, mass) in &food.conversions {
                counts.insert(
                    &savepoint, "f025_unit_conversion", &format!("{}/1/{unit}", food.id),
                    "SELECT mg_per_unit = ?3 AND verification = 'unverified' FROM f025_unit_conversion
                     WHERE food_id = ?1 AND food_version = 1 AND unit_code = ?2",
                    "INSERT INTO f025_unit_conversion (food_id, food_version, unit_code, mg_per_unit, verification)
                     VALUES (?1, 1, ?2, ?3, 'unverified')",
                    params![food.id, unit, mass],
                )?;
            }
        }
        for stock in &self.pantry {
            counts.insert(
                &savepoint, "f025_pantry_item", &stock.id,
                "SELECT id = ?1 AND food_id = ?2 AND profile_id = 'local' AND stock_mg = ?3
                    AND revision = ?4 AND legacy_meta_json = ?5
                 FROM f025_pantry_item WHERE id = ?1 OR (profile_id = 'local' AND food_id = ?2)
                 ORDER BY id = ?1 ASC LIMIT 1",
                "INSERT INTO f025_pantry_item (id, profile_id, food_id, stock_mg, revision, legacy_meta_json)
                 VALUES (?1, 'local', ?2, ?3, ?4, ?5)",
                params![stock.id, stock.food_id, stock.stock_mg, stock.revision, stock.metadata],
            )?;
        }
        if let Some(timezone) = &self.timezone {
            for day in self.days.values() {
                counts.insert(
                    &savepoint, "f025_daily_plan", &day.id,
                    "SELECT id = ?1 AND local_date = ?2 AND profile_id = 'local' AND timezone = ?3
                        AND state = 'Active' AND revision = 1
                     FROM f025_daily_plan WHERE id = ?1 OR (profile_id = 'local' AND local_date = ?2)
                     ORDER BY id = ?1 ASC LIMIT 1",
                    "INSERT INTO f025_daily_plan (id, profile_id, local_date, timezone, state)
                     VALUES (?1, 'local', ?2, ?3, 'Active')",
                    params![day.id, day.date, timezone],
                )?;
                for meal in day.meals.values() {
                    let label = format!("Bữa {}", meal.slot);
                    counts.insert(
                        &savepoint,
                        "f025_planned_meal",
                        &meal.id,
                        "SELECT plan_id = ?2 AND label = ?3 AND sort_order = ?4
                            AND state = 'Planned' AND revision = 1
                         FROM f025_planned_meal WHERE id = ?1",
                        "INSERT INTO f025_planned_meal (id, plan_id, label, sort_order)
                         VALUES (?1, ?2, ?3, ?4)",
                        params![meal.id, day.id, label, meal.slot],
                    )?;
                    for c in &meal.components {
                        counts.insert(
                            &savepoint, "f025_planned_component", &c.id,
                            "SELECT meal_id = ?2 AND food_id = ?3 AND food_version = 1
                                AND planned_mg = ?4 AND p_mg = ?5 AND c_mg = ?6 AND f_mg = ?7 AND energy_mcal = ?8
                             FROM f025_planned_component WHERE id = ?1",
                            "INSERT INTO f025_planned_component
                             (id, meal_id, food_id, food_version, planned_mg, p_mg, c_mg, f_mg, energy_mcal)
                             VALUES (?1, ?2, ?3, 1, ?4, ?5, ?6, ?7, ?8)",
                            params![c.id, meal.id, c.food_id, c.mass_mg, c.nutrients.protein_mg,
                                c.nutrients.carb_mg, c.nutrients.fat_mg, c.nutrients.energy_mcal],
                        )?;
                    }
                }
            }
        }
        savepoint.commit()?;
        Ok(counts)
    }
}

impl ApplyCounts {
    fn insert(
        &mut self,
        conn: &rusqlite::Connection,
        table: &'static str,
        id: &str,
        compare: &str,
        insert: &str,
        parameters: &[&dyn rusqlite::ToSql],
    ) -> Result<(), BackfillError> {
        use rusqlite::OptionalExtension;

        match conn
            .query_row(compare, parameters, |row| row.get(0))
            .optional()?
        {
            Some(true) => self.unchanged += 1,
            Some(false) => {
                return Err(BackfillError::TargetConflict {
                    table,
                    id: id.into(),
                })
            }
            None => self.inserted += conn.execute(insert, parameters)?,
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use rusqlite::Connection;
    use serde_json::json;

    const ZONE: Option<&str> = Some("Asia/Ho_Chi_Minh");

    fn database() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA foreign_keys = ON;").unwrap();
        conn.execute_batch(include_str!(
            "../../migrations/003_domain_documents_sync_outbox.sql"
        ))
        .unwrap();
        conn.execute_batch(include_str!(
            "../../migrations/015_feature025_foundation.sql"
        ))
        .unwrap();
        conn
    }

    fn insert_doc(conn: &Connection, key: &str, schema: i64, value: Value) {
        conn.execute(
            "INSERT INTO app_document(key, schema_version, record_version, payload_json)
             VALUES (?1, ?2, 7, ?3)",
            params![key, schema, value.to_string()],
        )
        .unwrap();
    }

    fn food() -> Value {
        json!({
            "id": "chicken", "name": "Ức gà", "protein": 31, "fat": 3.6, "carbs": 0,
            "calories": 165, "provenance": "custom", "verified": true, "allergens": [],
            "dietaryTags": [], "conversions": [{"unit": "serving", "gramsPerUnit": 101.25, "label": "phần"}]
        })
    }

    fn fixture(conn: &Connection) {
        insert_doc(
            conn,
            "nutrition",
            1,
            json!({
                "foods": [food()],
                "meals": [
                    {"id": "actual", "date": "2026-11-21", "mealNumber": 1, "status": "eaten",
                     "planId": "week", "createdAt": "2026-11-21T00:00:00Z",
                     "eatenAt": "2026-11-21T02:00:00Z",
                     "nutritionSnapshot": {"protein": 31, "fat": 3.6, "carbs": 0, "calories": 165},
                     "entries": [{"foodId": "chicken", "grams": 100, "inputAmount": 100, "inputUnit": "g"}]},
                    {"id": "tomorrow", "date": "2026-11-22", "mealNumber": 1, "status": "planned",
                     "planId": "week", "createdAt": "2026-11-21T00:00:00Z",
                     "entries": [{"foodId": "chicken", "grams": 200}]},
                    {"id": "manual-plan", "date": "2026-11-22", "mealNumber": 2, "status": "planned",
                     "createdAt": "2026-11-21T00:00:00Z",
                     "entries": [{"foodId": "chicken", "grams": 100}]}
                ],
                "metrics": [],
                "policy": {"diet": "omnivore", "allergens": ["peanut"]}
            }),
        );
        insert_doc(
            conn,
            "pantry",
            2,
            json!({
                "items": [
                    {"id": "z-lot", "foodId": "chicken", "quantityGrams": 200, "location": "Bếp", "version": 4},
                    {"id": "a-lot", "foodId": "chicken", "quantityGrams": 98.75, "location": "Tủ lạnh",
                     "expiresOn": "2026-12-01", "version": 2}
                ],
                "consumedKeys": ["meal-confirm:actual"],
                "plans": [{
                    "id": "week", "startDate": "2026-11-21", "status": "partially_eaten",
                    "days": [
                        {"id": "actual", "planId": "week", "date": "2026-11-21", "mealNumber": 1,
                         "status": "confirmed", "ingredients": [{"pantryItemId": "used-up-lot", "foodId": "chicken", "grams": 125}],
                         "nutrition": {"protein": 38.75, "fat": 4.5, "carbs": 0, "calories": 206.25}, "grocery": []},
                        {"id": "tomorrow", "planId": "week", "date": "2026-11-22", "mealNumber": 1,
                         "status": "proposed", "ingredients": [{"pantryItemId": "z-lot", "foodId": "chicken", "grams": 200}],
                         "nutrition": {"protein": 62, "fat": 7.2, "carbs": 0, "calories": 330}, "grocery": []}
                    ]
                }]
            }),
        );
    }

    fn count(conn: &Connection, table: &str) -> i64 {
        conn.query_row(&format!("SELECT count(*) FROM {table}"), [], |row| {
            row.get(0)
        })
        .unwrap()
    }

    #[test]
    fn empty_and_absent_documents_are_noops() {
        let mut conn = database();
        let mut tx = conn.transaction().unwrap();
        let plan = read_plan(&tx, None).unwrap();
        assert_eq!(plan.report, Reconciliation::default());
        assert_eq!(plan.apply_015(&mut tx).unwrap(), ApplyCounts::default());
        insert_doc(
            &tx,
            "nutrition",
            2,
            json!({"foods": [], "meals": [], "metrics": []}),
        );
        insert_doc(&tx, "pantry", 1, json!({"items": [], "consumedKeys": []}));
        insert_doc(&tx, "schedule", 99, json!({}));
        let plan = read_plan(&tx, None).unwrap();
        assert_eq!(plan.report.documents.len(), 2);
        assert!(plan.report.discrepancies.is_empty());
        assert!(plan.confirmed.is_empty());
        assert_eq!(plan.apply_015(&mut tx).unwrap(), ApplyCounts::default());
    }

    #[test]
    fn stages_v2_data_and_keeps_lot_metadata_and_source_mappings() {
        let mut conn = database();
        fixture(&conn);
        let mut tx = conn.transaction().unwrap();
        let plan = read_plan(&tx, ZONE).unwrap();
        assert_eq!(
            plan.report
                .documents
                .iter()
                .map(|doc| doc.schema_version)
                .collect::<Vec<_>>(),
            [1, 2]
        );
        assert!(plan
            .report
            .documents
            .iter()
            .all(|doc| doc.record_version == 7 && doc.sha256.len() == 64));
        assert_eq!(
            plan.apply_015(&mut tx).unwrap(),
            ApplyCounts {
                inserted: 9,
                unchanged: 0
            }
        );
        let (id, quantity, revision, metadata): (String, i64, i64, String) = tx
            .query_row(
                "SELECT id, stock_mg, revision, legacy_meta_json FROM f025_pantry_item",
                [],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            )
            .unwrap();
        assert_eq!((id.as_str(), quantity, revision), ("a-lot", 298_750, 4));
        let lots: Value = serde_json::from_str(&metadata).unwrap();
        assert_eq!(lots["lots"][0]["expiresOn"], "2026-12-01");
        assert_eq!(lots["lots"][0]["location"], "Tủ lạnh");
        assert_eq!(lots["lots"][1]["id"], "z-lot");
        let lot_targets: Vec<_> = plan
            .report
            .records
            .iter()
            .filter(|source| source.document == "pantry" && source.path.starts_with("/items/"))
            .map(|source| source.targets[0].id.as_str())
            .collect();
        assert_eq!(lot_targets, ["a-lot", "a-lot"]);
        let reference: (String, String, i64, String, i64) = tx
            .query_row(
                "SELECT f.provenance, f.verification, f.p100_mg, c.verification, c.mg_per_unit
             FROM f025_food_version f JOIN f025_unit_conversion c ON c.food_id = f.food_id",
                [],
                |row| {
                    Ok((
                        row.get(0)?,
                        row.get(1)?,
                        row.get(2)?,
                        row.get(3)?,
                        row.get(4)?,
                    ))
                },
            )
            .unwrap();
        assert_eq!(
            reference,
            (
                "custom".into(),
                "verified".into(),
                31_000,
                "unverified".into(),
                101_250
            )
        );
        let conversion = plan
            .report
            .records
            .iter()
            .find(|row| row.path.ends_with("/conversions/0"))
            .unwrap();
        assert_eq!(conversion.legacy_json["label"], "phần");
        assert_eq!(count(&tx, "f025_daily_plan"), 1);
        assert_eq!(count(&tx, "f025_planned_meal"), 2);
        let protein: i64 = tx
            .query_row(
                "SELECT p_mg FROM f025_planned_component WHERE meal_id = 'tomorrow'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(protein, 62_000);
        assert_eq!(count(&tx, "f025_target_revision"), 0);
        assert_eq!(count(&tx, "sync_outbox"), 0);
    }

    #[test]
    fn confirmation_sources_share_id_but_only_log_has_authoritative_actuals() {
        let mut conn = database();
        fixture(&conn);
        let tx = conn.transaction().unwrap();
        let plan = read_plan(&tx, ZONE).unwrap();
        let [log, proposal] = plan.confirmed.as_slice() else {
            panic!("missing confirmation evidence")
        };
        assert_eq!(log.kind, LegacyConfirmation::NutritionLog);
        assert_eq!(proposal.kind, LegacyConfirmation::PantryProposal);
        assert_eq!(log.id, proposal.id);
        assert_eq!(log.snapshot.unwrap().energy_mcal, 165_000);
        assert_eq!(proposal.snapshot.unwrap().energy_mcal, 206_250);
        assert_eq!(log.portions[0].mass_mg, Some(100_000));
        assert_eq!(log.portions[0].input_unit.as_deref(), Some("g"));
        assert_eq!(
            proposal.portions[0].pantry_item_id.as_deref(),
            Some("used-up-lot")
        );
        assert_eq!(plan.consumed_keys, ["meal-confirm:actual"]);
        assert!(plan.report.records[log.source_record].targets.is_empty());
        assert!(plan.report.records[proposal.source_record]
            .targets
            .is_empty());
    }

    #[test]
    fn rerun_after_commit_skips_immutable_rows_and_reproduces_report() {
        let mut conn = database();
        fixture(&conn);
        let mut tx = conn.transaction().unwrap();
        let first = read_plan(&tx, ZONE).unwrap();
        let rows = first.apply_015(&mut tx).unwrap().inserted;
        tx.commit().unwrap();
        let mut tx = conn.transaction().unwrap();
        let second = read_plan(&tx, ZONE).unwrap();
        assert_eq!(first.report, second.report);
        assert_eq!(first.confirmed, second.confirmed);
        assert_eq!(
            second.apply_015(&mut tx).unwrap(),
            ApplyCounts {
                inserted: 0,
                unchanged: rows
            }
        );
        assert_eq!(count(&tx, "f025_food_version"), 1);
    }

    #[test]
    fn missing_and_invalid_canonical_values_never_become_zero_or_planned_totals() {
        let mut conn = database();
        let mut missing = food();
        missing.as_object_mut().unwrap().remove("calories");
        let mut invalid = food();
        invalid["id"] = json!("invalid");
        invalid["carbs"] = json!(-0.0001);
        insert_doc(
            &conn,
            "nutrition",
            1,
            json!({
                "foods": [missing, invalid, false],
                "meals": [
                    {"id": "plan", "date": "2026-11-21", "mealNumber": 1, "status": "planned",
                     "createdAt": "2026-11-21T00:00:00Z", "entries": [{"foodId": "chicken", "grams": 100}]},
                    {"id": "legacy-actual", "date": "2026-11-21", "mealNumber": 2, "createdAt": "2026-11-21T00:00:00Z",
                     "entries": [{"foodId": "invalid", "grams": 123}]}
                ], "metrics": []
            }),
        );
        insert_doc(
            &conn,
            "pantry",
            2,
            json!({
                "items": [{"id": "missing-parent", "foodId": "missing", "quantityGrams": 5, "location": "Bếp"},
                          {"id": "negative", "foodId": "chicken", "quantityGrams": -5, "location": "Bếp"}],
                "consumedKeys": []
            }),
        );
        let mut tx = conn.transaction().unwrap();
        let plan = read_plan(&tx, ZONE).unwrap();
        for field in [
            "calories",
            "carbs",
            "verifiedPortion",
            "nutritionSnapshot",
            "foodId",
        ] {
            assert!(
                plan.report
                    .discrepancies
                    .iter()
                    .any(|d| d.kind == DiscrepancyKind::NeedsInput && d.field == field),
                "{field}"
            );
        }
        assert_eq!(plan.confirmed[0].id, "legacy-actual");
        assert!(plan.confirmed[0].snapshot.is_none());
        plan.apply_015(&mut tx).unwrap();
        assert_eq!(count(&tx, "f025_planned_component"), 0);
        assert_eq!(count(&tx, "f025_pantry_item"), 0);
        assert_eq!(tx.query_row(
            "SELECT count(*) FROM f025_food_version WHERE verification = 'needs_input' AND energy100_mcal IS NULL",
            [], |r| r.get::<_, i64>(0),
        ).unwrap(), 2);
    }

    #[test]
    fn generated_ids_and_decimal_rounding_are_stable() {
        let id = generated_id("food", &["nutrition", "/foods/0"]);
        assert_eq!(id, stable_id(None, "food", "nutrition", "/foods/0"));
        assert_eq!(id.len(), 36);
        assert_eq!(id.as_bytes()[14], b'8');
        assert_ne!(id, generated_id("pantry-lot", &["nutrition", "/foods/0"]));
        assert_ne!(
            generated_id("food", &["a", "bc"]),
            generated_id("food", &["ab", "c"])
        );
        for (input, expected) in [
            ("1.0005", Some(1001)),
            ("5e-4", Some(1)),
            ("4e-4", Some(0)),
            ("-0.0", Some(0)),
            ("-1e-11", None),
            ("9223372036854776", None),
            ("1e+100", None),
        ] {
            assert_eq!(scaled(&input.parse().unwrap()), expected, "{input}");
        }
        assert!(valid_date("2024-02-29"));
        assert!(!valid_date("2026-02-29"));
        assert!(!valid_date("2026-02-00"));
    }

    #[test]
    fn unknown_timezone_defers_plan_and_leaves_history_dates_alone() {
        let mut conn = database();
        fixture(&conn);
        let mut tx = conn.transaction().unwrap();
        let plan = read_plan(&tx, None).unwrap();
        assert_eq!(plan.confirmed[0].date.as_deref(), Some("2026-11-21"));
        assert!(plan
            .report
            .discrepancies
            .iter()
            .any(|d| d.field == "timezone"));
        plan.apply_015(&mut tx).unwrap();
        assert_eq!(count(&tx, "f025_daily_plan"), 0);
        assert!(matches!(
            read_plan(&tx, Some("UTC+7")),
            Err(BackfillError::InvalidTimezone)
        ));
    }

    #[test]
    fn conflict_rolls_back_partial_apply_and_preserves_callers_other_work() {
        let mut conn = database();
        fixture(&conn);
        let mut tx = conn.transaction().unwrap();
        tx.execute(
            "INSERT INTO f025_daily_plan(id, profile_id, local_date, timezone)
                    VALUES ('existing', 'local', '2026-11-22', 'UTC')",
            [],
        )
        .unwrap();
        let plan = read_plan(&tx, ZONE).unwrap();
        assert!(matches!(
            plan.apply_015(&mut tx),
            Err(BackfillError::TargetConflict {
                table: "f025_daily_plan",
                ..
            })
        ));
        tx.commit().unwrap();
        assert_eq!(count(&conn, "f025_daily_plan"), 1);
        assert_eq!(count(&conn, "f025_food_version"), 0);
        assert_eq!(count(&conn, "f025_pantry_item"), 0);
        assert_eq!(count(&conn, "app_document"), 2);
    }

    #[test]
    fn caller_can_roll_back_successful_apply() {
        let mut conn = database();
        fixture(&conn);
        let mut tx = conn.transaction().unwrap();
        read_plan(&tx, ZONE).unwrap().apply_015(&mut tx).unwrap();
        assert_eq!(count(&tx, "f025_pantry_item"), 1);
        tx.rollback().unwrap();
        assert_eq!(count(&conn, "f025_pantry_item"), 0);
        assert_eq!(count(&conn, "app_document"), 2);
    }

    #[test]
    fn invalid_document_schema_and_missing_foreign_keys_are_typed_errors() {
        let mut conn = database();
        conn.execute_batch("PRAGMA foreign_keys = OFF;").unwrap();
        let mut tx = conn.transaction().unwrap();
        assert!(matches!(
            read_plan(&tx, None).unwrap().apply_015(&mut tx),
            Err(BackfillError::ForeignKeysDisabled)
        ));
        insert_doc(&tx, "nutrition", 1, json!([]));
        assert!(
            matches!(read_plan(&tx, None), Err(BackfillError::InvalidDocument { document }) if document == "nutrition")
        );
        tx.execute("UPDATE app_document SET schema_version = 3", [])
            .unwrap();
        assert!(
            matches!(read_plan(&tx, None), Err(BackfillError::UnsupportedSchema { document, version: 3 }) if document == "nutrition")
        );
    }

    #[test]
    fn reconcile_persists_source_map_cutover_and_is_rerunnable() {
        let mut connection = database();
        connection
            .execute_batch(include_str!("../../migrations/016_feature025_events.sql"))
            .unwrap();
        connection
            .execute_batch(include_str!(
                "../../migrations/017_feature025_projections.sql"
            ))
            .unwrap();
        fixture(&connection);
        reconcile(&mut connection, ZONE).unwrap();
        let first_maps = count(&connection, "f025_source_map");
        assert!(first_maps > 0);
        assert_eq!(
            connection
                .query_row(
                    "SELECT mode FROM f025_cutover_state WHERE singleton=1",
                    [],
                    |row| row.get::<_, String>(0)
                )
                .unwrap(),
            "compatibility"
        );
        reconcile(&mut connection, ZONE).unwrap();
        assert_eq!(count(&connection, "f025_source_map"), first_maps);
        assert_eq!(count(&connection, "app_document"), 2);
    }
}
