use std::sync::Mutex;

use rusqlite::{params, Connection, OptionalExtension, Transaction};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use super::food::{
    AllergenState, ConversionUnit, DietaryTag, FoodError, FoodKind, FoodReferenceDraft,
    FoodReferenceVersion, NutritionFields, UnitConversion, Verification,
};
use crate::CommandError;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct NutritionInput {
    protein_mg: Option<String>,
    carb_mg: Option<String>,
    fat_mg: Option<String>,
    energy_mcal: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct ConversionInput {
    unit_code: String,
    mg_per_unit: String,
    verification: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct FoodDraftInput {
    name: String,
    base_mg: String,
    nutrition: NutritionInput,
    provenance: String,
    verification: String,
    kind: String,
    allergen_state: String,
    allergens: Option<Vec<String>>,
    dietary_tags: Option<Vec<String>>,
    conversions: Vec<ConversionInput>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct UpsertFoodInput {
    food_id: Option<String>,
    expected_revision: Option<i64>,
    draft: FoodDraftInput,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct ArchiveFoodInput {
    food_id: String,
    expected_revision: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct NutritionOutput {
    protein_mg: Option<String>,
    carb_mg: Option<String>,
    fat_mg: Option<String>,
    energy_mcal: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ConversionOutput {
    unit_code: String,
    mg_per_unit: String,
    verification: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct FoodRecord {
    pub(crate) food_id: String,
    pub(crate) revision: i64,
    pub(crate) archived_at: Option<String>,
    pub(crate) version: i64,
    name: String,
    base_mg: String,
    nutrition: NutritionOutput,
    nutrition_per_100g: NutritionOutput,
    provenance: String,
    verification: String,
    kind: String,
    allergen_state: String,
    allergens: Vec<String>,
    dietary_tags: Vec<String>,
    conversions: Vec<ConversionOutput>,
}

fn parse_i64(value: &str, field: &str, positive: bool) -> Result<i64, CommandError> {
    if value.is_empty() || (value.len() > 1 && value.starts_with('0')) {
        return Err(CommandError::validation(format!("{field} không hợp lệ")));
    }
    let parsed = value
        .parse::<i64>()
        .map_err(|_| CommandError::validation(format!("{field} không hợp lệ")))?;
    if parsed < 0 || (positive && parsed == 0) {
        return Err(CommandError::validation(format!("{field} không hợp lệ")));
    }
    Ok(parsed)
}

fn optional_i64(value: &Option<String>, field: &str) -> Result<Option<i64>, CommandError> {
    value
        .as_deref()
        .map(|value| parse_i64(value, field, false))
        .transpose()
}

fn verification(value: &str) -> Result<Verification, CommandError> {
    match value {
        "verified" => Ok(Verification::Verified),
        "unverified" => Ok(Verification::Unverified),
        "needs_input" => Ok(Verification::NeedsInput),
        _ => Err(CommandError::validation("Trạng thái xác minh không hợp lệ")),
    }
}

fn allergen_state(value: &str) -> Result<AllergenState, CommandError> {
    match value {
        "verified" => Ok(AllergenState::Verified),
        "unknown" => Ok(AllergenState::Unknown),
        "needs_input" => Ok(AllergenState::NeedsInput),
        _ => Err(CommandError::validation("Trạng thái dị ứng không hợp lệ")),
    }
}

fn conversion_unit(value: &str) -> Result<ConversionUnit, CommandError> {
    match value {
        "serving" => Ok(ConversionUnit::Serving),
        "ml" => Ok(ConversionUnit::Ml),
        _ => Err(CommandError::validation(
            "Đơn vị chỉ hỗ trợ serving hoặc ml trong phiên bản này",
        )),
    }
}

fn build_draft(input: &FoodDraftInput) -> Result<FoodReferenceDraft, CommandError> {
    let kind = match input.kind.as_str() {
        "single" => FoodKind::Single,
        "composite" => FoodKind::Composite,
        _ => return Err(CommandError::validation("Loại thực phẩm không hợp lệ")),
    };
    let tags = input
        .dietary_tags
        .as_ref()
        .map(|tags| {
            tags.iter()
                .map(|tag| match tag.as_str() {
                    "vegetarian" => Ok(DietaryTag::Vegetarian),
                    "vegan" => Ok(DietaryTag::Vegan),
                    _ => Err(CommandError::validation("Nhãn chế độ ăn không hợp lệ")),
                })
                .collect::<Result<Vec<_>, _>>()
        })
        .transpose()?;
    let conversions = input
        .conversions
        .iter()
        .map(|conversion| {
            Ok(UnitConversion {
                unit_code: conversion_unit(&conversion.unit_code)?,
                mg_per_unit: parse_i64(&conversion.mg_per_unit, "Khối lượng quy đổi", true)?,
                verification: verification(&conversion.verification)?,
            })
        })
        .collect::<Result<Vec<_>, CommandError>>()?;
    Ok(FoodReferenceDraft {
        name: input.name.clone(),
        base_mg: parse_i64(&input.base_mg, "Khẩu phần cơ sở", true)?,
        nutrition: NutritionFields {
            protein_mg: optional_i64(&input.nutrition.protein_mg, "Protein")?,
            carb_mg: optional_i64(&input.nutrition.carb_mg, "Carb")?,
            fat_mg: optional_i64(&input.nutrition.fat_mg, "Fat")?,
            energy_mcal: optional_i64(&input.nutrition.energy_mcal, "Năng lượng")?,
        },
        provenance: input.provenance.clone(),
        verification: verification(&input.verification)?,
        kind,
        allergen_state: allergen_state(&input.allergen_state)?,
        allergens: input.allergens.clone(),
        dietary_tags: tags,
        conversions,
    })
}

fn map_food_error(error: FoodError) -> CommandError {
    match error {
        FoodError::NeedsInput(field) => CommandError::typed(
            "needs_input",
            format!("Thiếu dữ liệu dinh dưỡng bắt buộc: {field:?}"),
        ),
        FoodError::Archived => CommandError::typed("archived", "Thực phẩm đã ngừng sử dụng"),
        FoodError::AllergenBlocked(_) | FoodError::DietBlocked(_) => {
            CommandError::typed("policy_violation", "Thực phẩm không phù hợp chính sách")
        }
        FoodError::Validation(field) => {
            CommandError::validation(format!("Dữ liệu thực phẩm không hợp lệ: {field:?}"))
        }
    }
}

fn version_payload(version: &FoodReferenceVersion, revision: i64, archived: bool) -> Value {
    let draft = version.draft();
    let fixed = |value: Option<i64>| value.map(|value| value.to_string());
    json!({
        "foodId": version.food_id(),
        "revision": revision,
        "version": version.version(),
        "archived": archived,
        "name": draft.name,
        "baseMg": draft.base_mg.to_string(),
        "nutrition": {
            "proteinMg": fixed(draft.nutrition.protein_mg),
            "carbMg": fixed(draft.nutrition.carb_mg),
            "fatMg": fixed(draft.nutrition.fat_mg),
            "energyMcal": fixed(draft.nutrition.energy_mcal),
        },
        "nutritionPer100g": {
            "proteinMg": fixed(version.per_100g().protein_mg),
            "carbMg": fixed(version.per_100g().carb_mg),
            "fatMg": fixed(version.per_100g().fat_mg),
            "energyMcal": fixed(version.per_100g().energy_mcal),
        },
        "provenance": draft.provenance,
        "verification": verification_name(draft.verification),
        "kind": kind_name(draft.kind),
        "allergenState": allergen_state_name(draft.allergen_state),
        "allergens": draft.allergens,
        "dietaryTags": draft.dietary_tags.as_deref().unwrap_or(&[]).iter().map(|tag| match tag { DietaryTag::Vegetarian => "vegetarian", DietaryTag::Vegan => "vegan" }).collect::<Vec<_>>(),
        "conversions": draft.conversions.iter().map(|conversion| json!({"unitCode":unit_name(conversion.unit_code),"mgPerUnit":conversion.mg_per_unit.to_string(),"verification":verification_name(conversion.verification)})).collect::<Vec<_>>(),
    })
}

fn store_version(tx: &Transaction<'_>, version: &FoodReferenceVersion) -> Result<(), CommandError> {
    let draft = version.draft();
    let per100 = version.per_100g();
    let allergens = serde_json::to_string(draft.allergens.as_deref().unwrap_or(&[]))
        .map_err(|_| CommandError::database())?;
    let dietary = serde_json::to_string(
        &draft
            .dietary_tags
            .as_deref()
            .unwrap_or(&[])
            .iter()
            .map(|tag| match tag {
                DietaryTag::Vegetarian => "vegetarian",
                DietaryTag::Vegan => "vegan",
            })
            .collect::<Vec<_>>(),
    )
    .map_err(|_| CommandError::database())?;
    let verification = verification_name(draft.verification);
    tx.execute(
        "INSERT INTO f025_food_version(food_id,version,name,base_mg,raw_p_mg,raw_c_mg,raw_f_mg,
         raw_energy_mcal,p100_mg,c100_mg,f100_mg,energy100_mcal,allergen_state,allergen_json,
         provenance,verification,food_kind,dietary_json)
         VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18)",
        params![
            version.food_id(),
            version.version(),
            draft.name,
            draft.base_mg,
            draft.nutrition.protein_mg,
            draft.nutrition.carb_mg,
            draft.nutrition.fat_mg,
            draft.nutrition.energy_mcal,
            per100.protein_mg,
            per100.carb_mg,
            per100.fat_mg,
            per100.energy_mcal,
            allergen_state_name(draft.allergen_state),
            allergens,
            draft.provenance,
            verification,
            kind_name(draft.kind),
            dietary,
        ],
    )
    .map_err(|_| CommandError::database())?;
    for conversion in &draft.conversions {
        tx.execute(
            "INSERT INTO f025_unit_conversion(food_id,food_version,unit_code,mg_per_unit,verification)
             VALUES(?1,?2,?3,?4,?5)",
            params![
                version.food_id(),
                version.version(),
                unit_name(conversion.unit_code),
                conversion.mg_per_unit,
                verification_name(conversion.verification),
            ],
        )
        .map_err(|_| CommandError::database())?;
    }
    Ok(())
}

fn verification_name(value: Verification) -> &'static str {
    match value {
        Verification::Verified => "verified",
        Verification::Unverified => "unverified",
        Verification::NeedsInput => "needs_input",
    }
}

fn allergen_state_name(value: AllergenState) -> &'static str {
    match value {
        AllergenState::Verified => "verified",
        AllergenState::Unknown => "unknown",
        AllergenState::NeedsInput => "needs_input",
    }
}

fn kind_name(value: FoodKind) -> &'static str {
    match value {
        FoodKind::Single => "single",
        FoodKind::Composite => "composite",
    }
}

fn unit_name(value: ConversionUnit) -> &'static str {
    match value {
        ConversionUnit::Serving => "serving",
        ConversionUnit::Ml => "ml",
    }
}

pub(crate) fn upsert(
    connection: &Mutex<Connection>,
    input: UpsertFoodInput,
) -> Result<FoodRecord, CommandError> {
    let draft = build_draft(&input.draft)?;
    let food_id = input
        .food_id
        .unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
    let mut connection = connection.lock().map_err(|_| CommandError::database())?;
    let tx = connection
        .transaction()
        .map_err(|_| CommandError::database())?;
    let existing = tx
        .query_row(
            "SELECT revision,archived_at,(SELECT MAX(version) FROM f025_food_version WHERE food_id=f.id)
             FROM f025_food f WHERE id=?1",
            [&food_id],
            |row| Ok((row.get::<_, i64>(0)?, row.get::<_, Option<String>>(1)?, row.get::<_, Option<i64>>(2)?)),
        )
        .optional()
        .map_err(|_| CommandError::database())?;
    let (revision, version) = match existing {
        None => {
            if input.expected_revision.is_some() {
                return Err(CommandError::typed(
                    "revision_conflict",
                    "FoodReference chưa tồn tại",
                ));
            }
            tx.execute(
                "INSERT INTO f025_food(id,profile_id) VALUES(?1,'local')",
                [&food_id],
            )
            .map_err(|_| CommandError::database())?;
            (1, 1)
        }
        Some((current, archived_at, latest)) => {
            if archived_at.is_some() {
                return Err(CommandError::typed(
                    "archived",
                    "Thực phẩm đã ngừng sử dụng",
                ));
            }
            if input.expected_revision != Some(current) {
                return Err(CommandError::typed(
                    "revision_conflict",
                    "FoodReference đã thay đổi",
                ));
            }
            let next_revision = current
                .checked_add(1)
                .ok_or_else(|| CommandError::validation("Revision vượt giới hạn"))?;
            tx.execute(
                "UPDATE f025_food SET revision=?2 WHERE id=?1 AND revision=?3",
                params![food_id, next_revision, current],
            )
            .map_err(|_| CommandError::database())?;
            (next_revision, latest.unwrap_or(0) + 1)
        }
    };
    let domain =
        FoodReferenceVersion::new(food_id.clone(), version, draft).map_err(map_food_error)?;
    store_version(&tx, &domain)?;
    let payload = version_payload(&domain, revision, false);
    crate::sync::repository::enqueue_entity(
        &tx,
        "f025_food",
        &food_id,
        revision,
        "upsert",
        Some(&payload),
    )?;
    tx.commit().map_err(|_| CommandError::database())?;
    get_one(&connection, &food_id)?.ok_or_else(CommandError::database)
}

pub(crate) fn archive(
    connection: &Mutex<Connection>,
    input: ArchiveFoodInput,
) -> Result<FoodRecord, CommandError> {
    if input.food_id.trim().is_empty() || input.expected_revision <= 0 {
        return Err(CommandError::validation("FoodReference không hợp lệ"));
    }
    let mut connection = connection.lock().map_err(|_| CommandError::database())?;
    let tx = connection
        .transaction()
        .map_err(|_| CommandError::database())?;
    let next = input
        .expected_revision
        .checked_add(1)
        .ok_or_else(|| CommandError::validation("Revision vượt giới hạn"))?;
    let changed = tx
        .execute(
            "UPDATE f025_food SET archived_at=CURRENT_TIMESTAMP,revision=?3
             WHERE id=?1 AND revision=?2 AND archived_at IS NULL",
            params![input.food_id, input.expected_revision, next],
        )
        .map_err(|_| CommandError::database())?;
    if changed == 0 {
        return Err(CommandError::typed(
            "revision_conflict",
            "FoodReference không tồn tại hoặc đã thay đổi",
        ));
    }
    let payload = json!({"foodId": input.food_id, "revision": next, "archived": true});
    crate::sync::repository::enqueue_entity(
        &tx,
        "f025_food",
        &input.food_id,
        next,
        "upsert",
        Some(&payload),
    )?;
    tx.commit().map_err(|_| CommandError::database())?;
    get_one(&connection, &input.food_id)?.ok_or_else(CommandError::database)
}

pub(crate) fn list(
    connection: &Mutex<Connection>,
    query: Option<String>,
    include_archived: bool,
) -> Result<Vec<FoodRecord>, CommandError> {
    let connection = connection.lock().map_err(|_| CommandError::database())?;
    let query = query.unwrap_or_default().trim().to_lowercase();
    let mut statement = connection
        .prepare(
            "SELECT f.id FROM f025_food f
             JOIN f025_food_version v ON v.food_id=f.id
               AND v.version=(SELECT MAX(v2.version) FROM f025_food_version v2 WHERE v2.food_id=f.id)
             WHERE (?1=1 OR f.archived_at IS NULL) AND (?2='' OR lower(v.name) LIKE '%' || ?2 || '%')
             ORDER BY lower(v.name),f.id",
        )
        .map_err(|_| CommandError::database())?;
    let ids = statement
        .query_map(params![i64::from(include_archived), query], |row| {
            row.get::<_, String>(0)
        })
        .map_err(|_| CommandError::database())?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|_| CommandError::database())?;
    ids.into_iter()
        .map(|id| get_one(&connection, &id)?.ok_or_else(CommandError::database))
        .collect()
}

fn get_one(connection: &Connection, food_id: &str) -> Result<Option<FoodRecord>, CommandError> {
    let row = connection
        .query_row(
            "SELECT f.id,f.revision,f.archived_at,v.version,v.name,v.base_mg,
             v.raw_p_mg,v.raw_c_mg,v.raw_f_mg,v.raw_energy_mcal,
             v.p100_mg,v.c100_mg,v.f100_mg,v.energy100_mcal,v.provenance,v.verification,
             v.food_kind,v.allergen_state,v.allergen_json,v.dietary_json
             FROM f025_food f JOIN f025_food_version v ON v.food_id=f.id
             WHERE f.id=?1 AND v.version=(SELECT MAX(version) FROM f025_food_version WHERE food_id=f.id)",
            [food_id],
            |row| {
                Ok((
                    row.get::<_, String>(0)?, row.get::<_, i64>(1)?, row.get::<_, Option<String>>(2)?,
                    row.get::<_, i64>(3)?, row.get::<_, String>(4)?, row.get::<_, i64>(5)?,
                    row.get::<_, Option<i64>>(6)?, row.get::<_, Option<i64>>(7)?,
                    row.get::<_, Option<i64>>(8)?, row.get::<_, Option<i64>>(9)?,
                    row.get::<_, Option<i64>>(10)?, row.get::<_, Option<i64>>(11)?,
                    row.get::<_, Option<i64>>(12)?, row.get::<_, Option<i64>>(13)?,
                    row.get::<_, String>(14)?, row.get::<_, String>(15)?, row.get::<_, String>(16)?,
                    row.get::<_, String>(17)?, row.get::<_, String>(18)?, row.get::<_, String>(19)?,
                ))
            },
        )
        .optional()
        .map_err(|_| CommandError::database())?;
    let Some((
        id,
        revision,
        archived_at,
        version,
        name,
        base_mg,
        rp,
        rc,
        rf,
        re,
        pp,
        pc,
        pf,
        pe,
        provenance,
        verification,
        kind,
        allergen_state,
        allergen_json,
        dietary_json,
    )) = row
    else {
        return Ok(None);
    };
    let mut conversions = connection
        .prepare(
            "SELECT unit_code,mg_per_unit,verification FROM f025_unit_conversion
             WHERE food_id=?1 AND food_version=?2 ORDER BY unit_code",
        )
        .map_err(|_| CommandError::database())?
        .query_map(params![id, version], |row| {
            Ok(ConversionOutput {
                unit_code: row.get(0)?,
                mg_per_unit: row.get::<_, i64>(1)?.to_string(),
                verification: row.get(2)?,
            })
        })
        .map_err(|_| CommandError::database())?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|_| CommandError::database())?;
    conversions.sort_by(|a, b| a.unit_code.cmp(&b.unit_code));
    let amount = |value: Option<i64>| value.map(|value| value.to_string());
    Ok(Some(FoodRecord {
        food_id: id,
        revision,
        archived_at,
        version,
        name,
        base_mg: base_mg.to_string(),
        nutrition: NutritionOutput {
            protein_mg: amount(rp),
            carb_mg: amount(rc),
            fat_mg: amount(rf),
            energy_mcal: amount(re),
        },
        nutrition_per_100g: NutritionOutput {
            protein_mg: amount(pp),
            carb_mg: amount(pc),
            fat_mg: amount(pf),
            energy_mcal: amount(pe),
        },
        provenance,
        verification,
        kind,
        allergen_state,
        allergens: serde_json::from_str(&allergen_json).map_err(|_| CommandError::database())?,
        dietary_tags: serde_json::from_str(&dietary_json).map_err(|_| CommandError::database())?,
        conversions,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::migrations;

    fn database() -> Mutex<Connection> {
        let mut connection = Connection::open_in_memory().unwrap();
        connection
            .pragma_update(None, "foreign_keys", "ON")
            .unwrap();
        migrations::run(&mut connection).unwrap();
        Mutex::new(connection)
    }

    fn draft() -> FoodDraftInput {
        FoodDraftInput {
            name: "Ức gà".into(),
            base_mg: "100000".into(),
            nutrition: NutritionInput {
                protein_mg: Some("31000".into()),
                carb_mg: Some("0".into()),
                fat_mg: Some("3600".into()),
                energy_mcal: Some("165000".into()),
            },
            provenance: "user_label".into(),
            verification: "verified".into(),
            kind: "single".into(),
            allergen_state: "verified".into(),
            allergens: Some(vec![]),
            dietary_tags: Some(vec![]),
            conversions: vec![ConversionInput {
                unit_code: "serving".into(),
                mg_per_unit: "150000".into(),
                verification: "verified".into(),
            }],
        }
    }

    #[test]
    fn creates_revises_searches_and_archives_without_rewriting_versions() {
        let db = database();
        let created = upsert(
            &db,
            UpsertFoodInput {
                food_id: Some("food".into()),
                expected_revision: None,
                draft: draft(),
            },
        )
        .unwrap();
        assert_eq!((created.revision, created.version), (1, 1));
        let mut revised = draft();
        revised.name = "Ức gà chín".into();
        let updated = upsert(
            &db,
            UpsertFoodInput {
                food_id: Some("food".into()),
                expected_revision: Some(1),
                draft: revised,
            },
        )
        .unwrap();
        assert_eq!((updated.revision, updated.version), (2, 2));
        assert_eq!(list(&db, Some("chín".into()), false).unwrap().len(), 1);
        assert_eq!(
            db.lock()
                .unwrap()
                .query_row(
                    "SELECT COUNT(*) FROM f025_food_version WHERE food_id='food'",
                    [],
                    |row| row.get::<_, i64>(0)
                )
                .unwrap(),
            2
        );
        let archived = archive(
            &db,
            ArchiveFoodInput {
                food_id: "food".into(),
                expected_revision: 2,
            },
        )
        .unwrap();
        assert!(archived.archived_at.is_some());
        assert!(list(&db, None, false).unwrap().is_empty());
        assert_eq!(list(&db, None, true).unwrap().len(), 1);
    }

    #[test]
    fn rejects_revision_conflict_and_rolls_back_outbox_and_version() {
        let db = database();
        upsert(
            &db,
            UpsertFoodInput {
                food_id: Some("food".into()),
                expected_revision: None,
                draft: draft(),
            },
        )
        .unwrap();
        let error = upsert(
            &db,
            UpsertFoodInput {
                food_id: Some("food".into()),
                expected_revision: Some(9),
                draft: draft(),
            },
        )
        .unwrap_err();
        assert_eq!(error.code, "revision_conflict");
        let connection = db.lock().unwrap();
        assert_eq!(
            connection
                .query_row("SELECT COUNT(*) FROM f025_food_version", [], |row| row
                    .get::<_, i64>(0))
                .unwrap(),
            1
        );
        assert_eq!(
            connection
                .query_row(
                    "SELECT COUNT(*) FROM sync_outbox WHERE entity_type='f025_food'",
                    [],
                    |row| row.get::<_, i64>(0)
                )
                .unwrap(),
            1
        );
    }

    #[test]
    fn missing_verified_metadata_is_typed_and_does_not_write() {
        let db = database();
        let mut invalid = draft();
        invalid.allergen_state = "unknown".into();
        let error = upsert(
            &db,
            UpsertFoodInput {
                food_id: Some("food".into()),
                expected_revision: None,
                draft: invalid,
            },
        )
        .unwrap_err();
        assert_eq!(error.code, "needs_input");
        assert_eq!(
            db.lock()
                .unwrap()
                .query_row("SELECT COUNT(*) FROM f025_food", [], |row| row
                    .get::<_, i64>(0))
                .unwrap(),
            0
        );
    }
}
