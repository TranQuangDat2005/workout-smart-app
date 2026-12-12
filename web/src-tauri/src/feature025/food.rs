//! Versioned food references and canonical portion nutrition for Feature 025.

const PER_100G_MG: i64 = 100_000;
const MAX_ENERGY_PER_100G_MCAL: i64 = 1_000_000;
const MILLI_UNITS_PER_UNIT: i64 = 1_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Verification {
    Verified,
    Unverified,
    NeedsInput,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FoodKind {
    Single,
    Composite,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AllergenState {
    Verified,
    Unknown,
    NeedsInput,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DietaryTag {
    Vegetarian,
    Vegan,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Diet {
    Omnivore,
    Vegetarian,
    Vegan,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ConversionUnit {
    Serving,
    Ml,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NutritionField {
    Protein,
    Carb,
    Fat,
    Energy,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RequiredInput {
    Nutrition(NutritionField),
    VerifiedNutrition,
    AllergenMetadata,
    DietaryTags,
    Conversion(ConversionUnit),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum InvalidFood {
    Identity,
    Version,
    Name,
    Provenance,
    BaseMass,
    Nutrient(NutritionField),
    Allergen,
    ConversionMass(ConversionUnit),
    DuplicateConversion(ConversionUnit),
    Portion,
    KindMismatch,
    Overflow,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum FoodError {
    Validation(InvalidFood),
    NeedsInput(RequiredInput),
    #[cfg_attr(
        not(test),
        expect(
            dead_code,
            reason = "repository rejects archived identities before domain reconstruction"
        )
    )]
    Archived,
    AllergenBlocked(String),
    DietBlocked(Diet),
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct NutritionFields {
    pub protein_mg: Option<i64>,
    pub carb_mg: Option<i64>,
    pub fat_mg: Option<i64>,
    pub energy_mcal: Option<i64>,
}

impl NutritionFields {
    fn complete(self) -> Result<Nutrition, FoodError> {
        let require = |value: Option<i64>, field| {
            value.ok_or(FoodError::NeedsInput(RequiredInput::Nutrition(field)))
        };
        Ok(Nutrition {
            protein_mg: require(self.protein_mg, NutritionField::Protein)?,
            carb_mg: require(self.carb_mg, NutritionField::Carb)?,
            fat_mg: require(self.fat_mg, NutritionField::Fat)?,
            energy_mcal: require(self.energy_mcal, NutritionField::Energy)?,
        })
    }

    fn normalize(self, base_mg: i64) -> Result<Self, FoodError> {
        let nutrient = |value, field| normalize(value, field, base_mg, base_mg, PER_100G_MG);
        Ok(Self {
            protein_mg: nutrient(self.protein_mg, NutritionField::Protein)?,
            carb_mg: nutrient(self.carb_mg, NutritionField::Carb)?,
            fat_mg: nutrient(self.fat_mg, NutritionField::Fat)?,
            energy_mcal: normalize(
                self.energy_mcal,
                NutritionField::Energy,
                base_mg,
                i64::MAX,
                MAX_ENERGY_PER_100G_MCAL,
            )?,
        })
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Nutrition {
    pub protein_mg: i64,
    pub carb_mg: i64,
    pub fat_mg: i64,
    pub energy_mcal: i64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct UnitConversion {
    pub unit_code: ConversionUnit,
    pub mg_per_unit: i64,
    pub verification: Verification,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FoodReferenceDraft {
    pub name: String,
    pub base_mg: i64,
    pub nutrition: NutritionFields,
    pub provenance: String,
    pub verification: Verification,
    pub kind: FoodKind,
    pub allergen_state: AllergenState,
    pub allergens: Option<Vec<String>>,
    pub dietary_tags: Option<Vec<DietaryTag>>,
    pub conversions: Vec<UnitConversion>,
}

/// Only the constructor can attach a draft and its normalized values to a version.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FoodReferenceVersion {
    food_id: String,
    version: i64,
    draft: FoodReferenceDraft,
    per_100g: NutritionFields,
}

impl FoodReferenceVersion {
    pub fn new(
        food_id: String,
        version: i64,
        mut draft: FoodReferenceDraft,
    ) -> Result<Self, FoodError> {
        if invalid_text(&food_id) || food_id.trim() != food_id {
            return Err(FoodError::Validation(InvalidFood::Identity));
        }
        if version <= 0 {
            return Err(FoodError::Validation(InvalidFood::Version));
        }
        check_text(&draft.name, InvalidFood::Name)?;
        check_text(&draft.provenance, InvalidFood::Provenance)?;
        if draft.base_mg <= 0 {
            return Err(FoodError::Validation(InvalidFood::BaseMass));
        }
        let per_100g = draft.nutrition.normalize(draft.base_mg)?;
        draft.allergens = draft.allergens.map(canonical_allergens).transpose()?;
        if draft.verification == Verification::Verified {
            per_100g.complete()?;
            if draft.allergen_state != AllergenState::Verified {
                return Err(FoodError::NeedsInput(RequiredInput::AllergenMetadata));
            }
            draft
                .dietary_tags
                .as_ref()
                .ok_or(FoodError::NeedsInput(RequiredInput::DietaryTags))?;
        }
        if draft.allergen_state == AllergenState::Verified && draft.allergens.is_none() {
            return Err(FoodError::NeedsInput(RequiredInput::AllergenMetadata));
        }
        check_conversions(&draft.conversions)?;

        Ok(Self {
            food_id,
            version,
            draft,
            per_100g,
        })
    }

    pub fn food_id(&self) -> &str {
        &self.food_id
    }

    pub fn version(&self) -> i64 {
        self.version
    }

    pub fn draft(&self) -> &FoodReferenceDraft {
        &self.draft
    }

    /// Known values are retained for display and storage, even for unverified drafts.
    pub fn per_100g(&self) -> NutritionFields {
        self.per_100g
    }

    pub fn check_policy(&self, diet: Diet, blocked_allergens: &[String]) -> Result<(), FoodError> {
        if self.draft.allergen_state != AllergenState::Verified {
            return Err(FoodError::NeedsInput(RequiredInput::AllergenMetadata));
        }
        let allergens = self
            .draft
            .allergens
            .as_ref()
            .ok_or(FoodError::NeedsInput(RequiredInput::AllergenMetadata))?;
        for value in blocked_allergens {
            let allergen = allergen_key(value)?;
            if allergens.contains(&allergen) {
                return Err(FoodError::AllergenBlocked(allergen));
            }
        }
        self.verified_nutrition()?;
        let tags = self
            .draft
            .dietary_tags
            .as_ref()
            .ok_or(FoodError::NeedsInput(RequiredInput::DietaryTags))?;
        let required = match diet {
            Diet::Omnivore => return Ok(()),
            Diet::Vegetarian => DietaryTag::Vegetarian,
            Diet::Vegan => DietaryTag::Vegan,
        };
        if tags.contains(&required) {
            Ok(())
        } else {
            Err(FoodError::DietBlocked(diet))
        }
    }

    /// `expected_kind` is explicit so a mixed dish cannot silently fall back to a single food.
    /// For a new planned portion, select an active version and also call `check_policy`.
    pub fn snapshot_portion(
        &self,
        expected_kind: FoodKind,
        portion: Portion,
    ) -> Result<PortionSnapshot, FoodError> {
        if expected_kind != self.draft.kind {
            return Err(FoodError::Validation(InvalidFood::KindMismatch));
        }
        let (portion_mg, measurement) = self.resolve_portion(portion)?;
        let nutrition = self.verified_nutrition()?;
        let scale_nutrient = |value| scale(value, portion_mg, PER_100G_MG);
        Ok(PortionSnapshot {
            food_id: self.food_id.clone(),
            food_version: self.version,
            food_name: self.draft.name.clone(),
            kind: self.draft.kind,
            portion_mg,
            measurement,
            nutrition: Nutrition {
                protein_mg: scale_nutrient(nutrition.protein_mg)?,
                carb_mg: scale_nutrient(nutrition.carb_mg)?,
                fat_mg: scale_nutrient(nutrition.fat_mg)?,
                energy_mcal: scale_nutrient(nutrition.energy_mcal)?,
            },
        })
    }

    fn verified_nutrition(&self) -> Result<Nutrition, FoodError> {
        let nutrition = self.per_100g.complete()?;
        if self.draft.verification != Verification::Verified {
            return Err(FoodError::NeedsInput(RequiredInput::VerifiedNutrition));
        }
        Ok(nutrition)
    }

    fn resolve_portion(&self, portion: Portion) -> Result<(i64, MeasurementSnapshot), FoodError> {
        let (mass, measurement) = match portion {
            Portion::MassMg(mg) => (mg, MeasurementSnapshot::MassMg),
            Portion::Converted {
                unit_code,
                milli_units,
            } => {
                if milli_units <= 0 {
                    return Err(FoodError::Validation(InvalidFood::Portion));
                }
                let conversion = self
                    .draft
                    .conversions
                    .iter()
                    .find(|conversion| {
                        conversion.unit_code == unit_code
                            && conversion.verification == Verification::Verified
                    })
                    .ok_or(FoodError::NeedsInput(RequiredInput::Conversion(unit_code)))?;
                (
                    scale(conversion.mg_per_unit, milli_units, MILLI_UNITS_PER_UNIT)?,
                    MeasurementSnapshot::Converted {
                        unit_code,
                        milli_units,
                        mg_per_unit: conversion.mg_per_unit,
                    },
                )
            }
        };
        if mass <= 0 {
            return Err(FoodError::Validation(InvalidFood::Portion));
        }
        Ok((mass, measurement))
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Portion {
    MassMg(i64),
    #[cfg_attr(
        not(test),
        expect(
            dead_code,
            reason = "conversion is persisted now; meal quantity UI currently submits normalized mass"
        )
    )]
    Converted {
        unit_code: ConversionUnit,
        milli_units: i64,
    },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MeasurementSnapshot {
    MassMg,
    Converted {
        unit_code: ConversionUnit,
        milli_units: i64,
        mg_per_unit: i64,
    },
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PortionSnapshot {
    pub food_id: String,
    pub food_version: i64,
    pub food_name: String,
    pub kind: FoodKind,
    pub portion_mg: i64,
    pub nutrition: Nutrition,
    pub measurement: MeasurementSnapshot,
}

/// The current state of a stable identity. The repository retains previous version rows.
#[cfg_attr(
    not(test),
    expect(
        dead_code,
        reason = "aggregate lifecycle is exercised by domain tests while repository persists immutable versions directly"
    )
)]
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FoodReference {
    current: FoodReferenceVersion,
    archived: bool,
}

#[cfg_attr(
    not(test),
    expect(
        dead_code,
        reason = "aggregate lifecycle is exercised by domain tests while repository persists immutable versions directly"
    )
)]
impl FoodReference {
    pub fn new(food_id: String, draft: FoodReferenceDraft) -> Result<Self, FoodError> {
        Ok(Self::from_current(
            FoodReferenceVersion::new(food_id, 1, draft)?,
            false,
        ))
    }

    pub fn from_current(current: FoodReferenceVersion, archived: bool) -> Self {
        Self { current, archived }
    }

    pub fn current_version(&self) -> &FoodReferenceVersion {
        &self.current
    }

    pub fn active_version(&self) -> Result<&FoodReferenceVersion, FoodError> {
        if self.archived {
            return Err(FoodError::Archived);
        }
        Ok(&self.current)
    }

    pub fn revise(&self, draft: FoodReferenceDraft) -> Result<Self, FoodError> {
        let current = self.active_version()?;
        let next = current
            .version
            .checked_add(1)
            .ok_or(FoodError::Validation(InvalidFood::Overflow))?;
        Ok(Self::from_current(
            FoodReferenceVersion::new(current.food_id.clone(), next, draft)?,
            false,
        ))
    }

    pub fn archive(&mut self) {
        self.archived = true;
    }
}

fn invalid_text(value: &str) -> bool {
    value.trim().is_empty() || value.chars().any(char::is_control)
}

fn check_text(value: &str, field: InvalidFood) -> Result<(), FoodError> {
    if invalid_text(value) {
        return Err(FoodError::Validation(field));
    }
    Ok(())
}

fn allergen_key(value: &str) -> Result<String, FoodError> {
    check_text(value, InvalidFood::Allergen)?;
    Ok(value.trim().to_lowercase())
}

fn canonical_allergens(values: Vec<String>) -> Result<Vec<String>, FoodError> {
    let mut keys = values
        .iter()
        .map(|value| allergen_key(value))
        .collect::<Result<Vec<_>, _>>()?;
    keys.sort_unstable();
    keys.dedup();
    Ok(keys)
}

fn check_conversions(conversions: &[UnitConversion]) -> Result<(), FoodError> {
    for (index, conversion) in conversions.iter().enumerate() {
        let unit = conversion.unit_code;
        if conversion.mg_per_unit <= 0 {
            return Err(FoodError::Validation(InvalidFood::ConversionMass(unit)));
        }
        if conversions[..index]
            .iter()
            .any(|previous| previous.unit_code == unit)
        {
            return Err(FoodError::Validation(InvalidFood::DuplicateConversion(
                unit,
            )));
        }
    }
    Ok(())
}

fn normalize(
    value: Option<i64>,
    field: NutritionField,
    base_mg: i64,
    raw_max: i64,
    normalized_max: i64,
) -> Result<Option<i64>, FoodError> {
    let Some(value) = value else { return Ok(None) };
    let invalid = FoodError::Validation(InvalidFood::Nutrient(field));
    if !(0..=raw_max).contains(&value) {
        return Err(invalid);
    }
    let normalized = scale(value, PER_100G_MG, base_mg)?;
    if normalized > normalized_max {
        return Err(invalid);
    }
    Ok(Some(normalized))
}

/// All divisors are positive domain units or a validated base mass.
fn scale(value: i64, numerator: i64, denominator: i64) -> Result<i64, FoodError> {
    let overflow = FoodError::Validation(InvalidFood::Overflow);
    let product = i128::from(value)
        .checked_mul(i128::from(numerator))
        .ok_or(overflow.clone())?;
    let denominator = i128::from(denominator);
    let quotient = product.checked_div(denominator).ok_or(overflow.clone())?;
    let remainder = product.checked_rem(denominator).ok_or(overflow.clone())?;
    let rounded = if remainder.abs() * 2 >= denominator {
        quotient
            .checked_add(remainder.signum())
            .ok_or(overflow.clone())?
    } else {
        quotient
    };
    i64::try_from(rounded).map_err(|_| overflow)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn chicken() -> FoodReferenceDraft {
        FoodReferenceDraft {
            name: "Ức gà chín".into(),
            base_mg: 100_000,
            nutrition: NutritionFields {
                protein_mg: Some(31_000),
                carb_mg: Some(0),
                fat_mg: Some(3_600),
                energy_mcal: Some(165_000),
            },
            provenance: "user_confirmed_label".into(),
            verification: Verification::Verified,
            kind: FoodKind::Single,
            allergen_state: AllergenState::Verified,
            allergens: Some(vec![]),
            dietary_tags: Some(vec![]),
            conversions: vec![],
        }
    }

    fn version(draft: FoodReferenceDraft) -> Result<FoodReferenceVersion, FoodError> {
        FoodReferenceVersion::new("chicken".into(), 1, draft)
    }

    fn converted(unit_code: ConversionUnit, milli_units: i64) -> Portion {
        Portion::Converted {
            unit_code,
            milli_units,
        }
    }

    #[test]
    fn scales_verified_reference_and_preserves_independent_label_calories() {
        let food = version(chicken()).unwrap();
        let result = food
            .snapshot_portion(FoodKind::Single, Portion::MassMg(200_000))
            .unwrap();
        assert_eq!(
            result,
            PortionSnapshot {
                food_id: "chicken".into(),
                food_version: 1,
                food_name: "Ức gà chín".into(),
                kind: FoodKind::Single,
                portion_mg: 200_000,
                nutrition: Nutrition {
                    protein_mg: 62_000,
                    carb_mg: 0,
                    fat_mg: 7_200,
                    energy_mcal: 330_000,
                },
                measurement: MeasurementSnapshot::MassMg,
            }
        );
    }

    #[test]
    fn normalizes_arbitrary_base_without_losing_raw_values() {
        let mut draft = chicken();
        draft.base_mg = 250_000;
        draft.nutrition.protein_mg = Some(77_500);
        let food = version(draft.clone()).unwrap();
        assert_eq!(food.draft(), &draft);
        assert_eq!(food.per_100g().protein_mg, Some(31_000));
        assert_eq!(food.per_100g().energy_mcal, Some(66_000));
    }

    #[test]
    fn rounds_half_away_at_normalization_and_portion_boundaries() {
        assert_eq!(scale(1, 1, 2), Ok(1));
        assert_eq!(scale(-1, 1, 2), Ok(-1));
        assert_eq!(scale(5, 1, 3), Ok(2));
        assert_eq!(scale(4, 1, 3), Ok(1));
        let mut draft = chicken();
        draft.base_mg = 200_000;
        draft.nutrition.protein_mg = Some(1);
        let food = version(draft).unwrap();
        assert_eq!(food.per_100g().protein_mg, Some(1));
        let protein = |mass| {
            food.snapshot_portion(FoodKind::Single, Portion::MassMg(mass))
                .unwrap()
                .nutrition
                .protein_mg
        };
        assert_eq!(protein(50_000), 1);
        assert_eq!(protein(49_999), 0);
    }

    #[test]
    fn validates_draft_identity_and_schema_bounds() {
        for id in ["", " chicken", "a\nb"] {
            assert_eq!(
                FoodReferenceVersion::new(id.into(), 1, chicken()),
                Err(FoodError::Validation(InvalidFood::Identity))
            );
        }
        assert_eq!(
            FoodReferenceVersion::new("chicken".into(), 0, chicken()),
            Err(FoodError::Validation(InvalidFood::Version))
        );

        let mut draft = chicken();
        draft.name = "   ".into();
        assert_eq!(
            version(draft),
            Err(FoodError::Validation(InvalidFood::Name))
        );
        let mut draft = chicken();
        draft.provenance.clear();
        assert_eq!(
            version(draft),
            Err(FoodError::Validation(InvalidFood::Provenance))
        );
        let mut draft = chicken();
        draft.base_mg = 0;
        assert_eq!(
            version(draft),
            Err(FoodError::Validation(InvalidFood::BaseMass))
        );
        let mut draft = chicken();
        draft.nutrition.protein_mg = Some(100_001);
        assert_eq!(
            version(draft),
            Err(FoodError::Validation(InvalidFood::Nutrient(
                NutritionField::Protein
            )))
        );
        let mut draft = chicken();
        draft.nutrition.carb_mg = Some(-1);
        assert_eq!(
            version(draft),
            Err(FoodError::Validation(InvalidFood::Nutrient(
                NutritionField::Carb
            )))
        );
        let mut draft = chicken();
        draft.nutrition.energy_mcal = Some(1_000_001);
        assert_eq!(
            version(draft),
            Err(FoodError::Validation(InvalidFood::Nutrient(
                NutritionField::Energy
            )))
        );
    }

    #[test]
    fn accepts_schema_boundaries_and_rejects_overflow() {
        let mut draft = chicken();
        draft.base_mg = i64::MAX;
        draft.nutrition.protein_mg = Some(i64::MAX);
        let food = version(draft).unwrap();
        assert_eq!(food.per_100g().protein_mg, Some(100_000));
        assert_eq!(
            food.snapshot_portion(FoodKind::Single, Portion::MassMg(i64::MAX))
                .unwrap()
                .nutrition
                .protein_mg,
            i64::MAX
        );

        let mut draft = chicken();
        draft.nutrition.energy_mcal = Some(MAX_ENERGY_PER_100G_MCAL);
        let food = version(draft).unwrap();
        assert_eq!(food.per_100g().energy_mcal, Some(MAX_ENERGY_PER_100G_MCAL));
        assert_eq!(
            food.snapshot_portion(FoodKind::Single, Portion::MassMg(i64::MAX)),
            Err(FoodError::Validation(InvalidFood::Overflow))
        );
        assert_eq!(
            scale(i64::MIN, 2, 1),
            Err(FoodError::Validation(InvalidFood::Overflow))
        );
    }

    #[test]
    fn missing_values_and_verification_never_default_to_zero() {
        for (nutrition, field) in [
            (
                NutritionFields {
                    protein_mg: None,
                    ..chicken().nutrition
                },
                NutritionField::Protein,
            ),
            (
                NutritionFields {
                    carb_mg: None,
                    ..chicken().nutrition
                },
                NutritionField::Carb,
            ),
            (
                NutritionFields {
                    fat_mg: None,
                    ..chicken().nutrition
                },
                NutritionField::Fat,
            ),
            (
                NutritionFields {
                    energy_mcal: None,
                    ..chicken().nutrition
                },
                NutritionField::Energy,
            ),
        ] {
            let mut draft = chicken();
            draft.nutrition = nutrition;
            let error = FoodError::NeedsInput(RequiredInput::Nutrition(field));
            assert_eq!(version(draft.clone()), Err(error.clone()));
            draft.verification = Verification::NeedsInput;
            let food = version(draft).unwrap();
            assert_eq!(food.per_100g(), nutrition);
            assert_eq!(
                food.snapshot_portion(FoodKind::Single, Portion::MassMg(1)),
                Err(error)
            );
        }
        let mut draft = chicken();
        draft.verification = Verification::Unverified;
        let food = version(draft).unwrap();
        assert_eq!(
            food.snapshot_portion(FoodKind::Single, Portion::MassMg(1)),
            Err(FoodError::NeedsInput(RequiredInput::VerifiedNutrition))
        );
    }

    #[test]
    fn validates_verified_allergen_and_dietary_metadata() {
        let mut draft = chicken();
        draft.allergens = None;
        assert_eq!(
            version(draft.clone()),
            Err(FoodError::NeedsInput(RequiredInput::AllergenMetadata))
        );
        draft.allergen_state = AllergenState::Unknown;
        assert_eq!(
            version(draft.clone()),
            Err(FoodError::NeedsInput(RequiredInput::AllergenMetadata))
        );
        draft.verification = Verification::NeedsInput;
        assert_eq!(
            version(draft).unwrap().check_policy(Diet::Omnivore, &[]),
            Err(FoodError::NeedsInput(RequiredInput::AllergenMetadata))
        );

        let mut draft = chicken();
        draft.dietary_tags = None;
        assert_eq!(
            version(draft),
            Err(FoodError::NeedsInput(RequiredInput::DietaryTags))
        );
        let mut draft = chicken();
        draft.allergens = Some(vec![" ".into()]);
        assert_eq!(
            version(draft),
            Err(FoodError::Validation(InvalidFood::Allergen))
        );
    }

    #[test]
    fn checks_canonical_allergen_tokens_and_explicit_diet_tags() {
        let mut draft = chicken();
        draft.allergens = Some(vec!["Egg".into(), " SOY ".into(), "soy".into()]);
        draft.dietary_tags = Some(vec![DietaryTag::Vegetarian]);
        let food = version(draft).unwrap();
        assert_eq!(food.draft().allergens.as_ref().unwrap(), &["egg", "soy"]);
        assert_eq!(food.check_policy(Diet::Omnivore, &[]), Ok(()));
        assert_eq!(
            food.check_policy(Diet::Vegetarian, &["peanut".into()]),
            Ok(())
        );
        assert_eq!(
            food.check_policy(Diet::Vegetarian, &[" EGG ".into()]),
            Err(FoodError::AllergenBlocked("egg".into()))
        );
        assert_eq!(
            food.check_policy(Diet::Vegan, &[]),
            Err(FoodError::DietBlocked(Diet::Vegan))
        );
    }

    #[test]
    fn uses_only_verified_version_specific_conversion_for_fractional_amounts() {
        let mut draft = chicken();
        draft.conversions = vec![
            UnitConversion {
                unit_code: ConversionUnit::Serving,
                mg_per_unit: 100_001,
                verification: Verification::Verified,
            },
            UnitConversion {
                unit_code: ConversionUnit::Ml,
                mg_per_unit: 700,
                verification: Verification::Unverified,
            },
        ];
        let food = version(draft).unwrap();
        let result = food
            .snapshot_portion(FoodKind::Single, converted(ConversionUnit::Serving, 1_500))
            .unwrap();
        assert_eq!(result.portion_mg, 150_002);
        assert_eq!(
            result.measurement,
            MeasurementSnapshot::Converted {
                unit_code: ConversionUnit::Serving,
                milli_units: 1_500,
                mg_per_unit: 100_001,
            }
        );
        let error = Err(FoodError::NeedsInput(RequiredInput::Conversion(
            ConversionUnit::Ml,
        )));
        assert_eq!(
            food.snapshot_portion(FoodKind::Single, converted(ConversionUnit::Ml, 1_000)),
            error
        );
        assert_eq!(
            version(chicken())
                .unwrap()
                .snapshot_portion(FoodKind::Single, converted(ConversionUnit::Ml, 1_000)),
            error
        );
    }

    #[test]
    fn rejects_invalid_units_masses_and_converted_overflow() {
        let mut draft = chicken();
        let mut conversion = UnitConversion {
            unit_code: ConversionUnit::Ml,
            mg_per_unit: 0,
            verification: Verification::Verified,
        };
        draft.conversions.push(conversion);
        assert_eq!(
            version(draft.clone()),
            Err(FoodError::Validation(InvalidFood::ConversionMass(
                ConversionUnit::Ml
            )))
        );
        conversion.mg_per_unit = 1;
        draft.conversions = vec![conversion, conversion];
        assert_eq!(
            version(draft.clone()),
            Err(FoodError::Validation(InvalidFood::DuplicateConversion(
                ConversionUnit::Ml
            )))
        );
        draft.conversions.pop();
        let food = version(draft.clone()).unwrap();
        for portion in [
            Portion::MassMg(0),
            Portion::MassMg(-1),
            converted(ConversionUnit::Ml, 0),
            converted(ConversionUnit::Ml, 499),
        ] {
            assert_eq!(
                food.snapshot_portion(FoodKind::Single, portion),
                Err(FoodError::Validation(InvalidFood::Portion))
            );
        }
        draft.conversions[0].mg_per_unit = i64::MAX;
        let food = version(draft).unwrap();
        assert_eq!(
            food.snapshot_portion(FoodKind::Single, converted(ConversionUnit::Ml, 2_000)),
            Err(FoodError::Validation(InvalidFood::Overflow))
        );
    }

    #[test]
    fn revision_and_archive_preserve_identity_versions_and_snapshots() {
        let mut original = chicken();
        original.conversions.push(UnitConversion {
            unit_code: ConversionUnit::Serving,
            mg_per_unit: 100_000,
            verification: Verification::Verified,
        });
        let reference = FoodReference::new("chicken".into(), original.clone()).unwrap();
        let measure = converted(ConversionUnit::Serving, 1_000);
        let first = reference.active_version().unwrap();
        let snapshot = first.snapshot_portion(FoodKind::Single, measure).unwrap();

        let mut edited = original.clone();
        edited.name = "Ức gà mới".into();
        edited.provenance = "updated_label".into();
        edited.conversions[0].mg_per_unit = 120_000;
        let mut updated = reference.revise(edited.clone()).unwrap();
        assert_eq!(updated.current_version().food_id(), first.food_id());
        assert_eq!(updated.current_version().version(), 2);
        assert_eq!(updated.current_version().draft(), &edited);
        assert_eq!(first.version(), 1);
        assert_eq!(first.draft(), &original);
        assert_eq!(
            updated
                .active_version()
                .unwrap()
                .snapshot_portion(FoodKind::Single, measure)
                .unwrap()
                .portion_mg,
            120_000
        );

        let saved_version = updated.current_version().clone();
        updated.archive();
        updated.archive();
        assert_eq!(updated.active_version(), Err(FoodError::Archived));
        assert_eq!(updated.revise(original), Err(FoodError::Archived));
        assert_eq!(updated.current_version(), &saved_version);
        assert_eq!(
            first.snapshot_portion(FoodKind::Single, measure).unwrap(),
            snapshot
        );
    }

    #[test]
    fn version_does_not_wrap() {
        let current = FoodReferenceVersion::new("chicken".into(), i64::MAX, chicken()).unwrap();
        let reference = FoodReference::from_current(current, false);
        assert_eq!(
            reference.revise(chicken()),
            Err(FoodError::Validation(InvalidFood::Overflow))
        );
    }

    #[test]
    fn composite_requires_explicit_kind_and_verified_nutrition() {
        let portion = Portion::MassMg(100_000);
        let single = version(chicken()).unwrap();
        assert_eq!(
            single.snapshot_portion(FoodKind::Composite, portion),
            Err(FoodError::Validation(InvalidFood::KindMismatch))
        );
        let mut draft = chicken();
        draft.kind = FoodKind::Composite;
        let composite = version(draft.clone()).unwrap();
        assert_eq!(
            composite.snapshot_portion(FoodKind::Single, portion),
            Err(FoodError::Validation(InvalidFood::KindMismatch))
        );
        assert_eq!(
            composite
                .snapshot_portion(FoodKind::Composite, portion)
                .unwrap()
                .nutrition
                .energy_mcal,
            165_000
        );
        draft.verification = Verification::Unverified;
        assert_eq!(
            version(draft)
                .unwrap()
                .snapshot_portion(FoodKind::Composite, portion),
            Err(FoodError::NeedsInput(RequiredInput::VerifiedNutrition))
        );
    }
}
