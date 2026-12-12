use std::collections::BTreeMap;
use std::sync::Mutex;

use rusqlite::Connection;
use serde::{Deserialize, Serialize};

use crate::CommandError;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct PreviewInput {
    start_date: String,
    day_count: i64,
    target_mcal: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PreviewComponent {
    food_id: String,
    food_name: String,
    planned_mg: String,
    energy_mcal: String,
    available_mg: String,
    shortage_mg: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PreviewDay {
    local_date: String,
    status: String,
    components: Vec<PreviewComponent>,
    shortage_energy_mcal: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PlanPreview {
    days: Vec<PreviewDay>,
    warnings: Vec<String>,
}

fn leap(year: i64) -> bool {
    year % 4 == 0 && (year % 100 != 0 || year % 400 == 0)
}
fn days_in_month(year: i64, month: i64) -> i64 {
    match month {
        2 => {
            if leap(year) {
                29
            } else {
                28
            }
        }
        4 | 6 | 9 | 11 => 30,
        _ => 31,
    }
}
fn parse_date(value: &str) -> Result<(i64, i64, i64), CommandError> {
    let parts = value
        .split('-')
        .map(str::parse::<i64>)
        .collect::<Result<Vec<_>, _>>()
        .map_err(|_| CommandError::validation("Ngày bắt đầu không hợp lệ"))?;
    if parts.len() != 3
        || !(1..=12).contains(&parts[1])
        || parts[2] < 1
        || parts[2] > days_in_month(parts[0], parts[1])
    {
        return Err(CommandError::validation("Ngày bắt đầu không hợp lệ"));
    }
    Ok((parts[0], parts[1], parts[2]))
}
fn add_days(value: &str, amount: i64) -> Result<String, CommandError> {
    let (mut y, mut m, mut d) = parse_date(value)?;
    for _ in 0..amount {
        d += 1;
        if d > days_in_month(y, m) {
            d = 1;
            m += 1;
            if m > 12 {
                m = 1;
                y += 1
            }
        }
    }
    Ok(format!("{y:04}-{m:02}-{d:02}"))
}

pub(crate) fn preview(
    connection: &Mutex<Connection>,
    input: PreviewInput,
) -> Result<PlanPreview, CommandError> {
    if !(1..=14).contains(&input.day_count) {
        return Err(CommandError::validation("Số ngày phải từ 1 đến 14"));
    }
    parse_date(&input.start_date)?;
    let target = input
        .target_mcal
        .parse::<i64>()
        .ok()
        .filter(|v| *v > 0)
        .ok_or_else(|| CommandError::validation("Mục tiêu năng lượng không hợp lệ"))?;
    let guard = connection.lock().map_err(|_| CommandError::database())?;
    let mut stmt=guard.prepare("SELECT f.id,v.name,v.energy100_mcal,COALESCE(p.stock_mg,0),c.mg_per_unit FROM f025_food f JOIN f025_food_version v ON v.food_id=f.id AND v.version=(SELECT MAX(version) FROM f025_food_version WHERE food_id=f.id) JOIN f025_unit_conversion c ON c.food_id=f.id AND c.food_version=v.version AND c.unit_code='serving' AND c.verification='verified' LEFT JOIN f025_pantry_item p ON p.food_id=f.id AND p.profile_id='local' WHERE f.archived_at IS NULL AND v.verification='verified' AND v.energy100_mcal>0 AND v.allergen_state='verified' AND c.mg_per_unit>0 ORDER BY CASE WHEN p.stock_mg>0 THEN 0 ELSE 1 END,v.name,f.id").map_err(|_|CommandError::database())?;
    let foods = stmt
        .query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, i64>(2)?,
                r.get::<_, i64>(3)?,
                r.get::<_, i64>(4)?,
            ))
        })
        .map_err(|_| CommandError::database())?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|_| CommandError::database())?;
    if foods.is_empty() {
        return Ok(PlanPreview {
            days: (0..input.day_count)
                .map(|offset| {
                    Ok(PreviewDay {
                        local_date: add_days(&input.start_date, offset)?,
                        status: "needs_input".into(),
                        components: vec![],
                        shortage_energy_mcal: target.to_string(),
                    })
                })
                .collect::<Result<Vec<_>, CommandError>>()?,
            warnings: vec![
                "Cần bổ sung khối lượng mỗi khẩu phần đã xác minh trong Dữ liệu thực phẩm".into(),
            ],
        });
    }
    let mut reserved: BTreeMap<String, i64> = BTreeMap::new();
    let mut days = Vec::new();
    for offset in 0..input.day_count {
        let mut components = Vec::new();
        let mut delivered = 0_i64;
        let mut has_stock_shortage = false;
        for (food_id, name, energy100, stock, serving_mg) in &foods {
            if delivered >= target {
                break;
            }
            let used = *reserved.get(food_id).unwrap_or(&0);
            let remaining = stock.saturating_sub(used).max(0);
            let allocated = (*serving_mg).min(remaining);
            reserved.insert(food_id.clone(), used + allocated);
            let shortage = serving_mg - allocated;
            has_stock_shortage |= shortage > 0;
            let serving_energy =
                i64::try_from(i128::from(*energy100) * i128::from(*serving_mg) / 100_000)
                    .map_err(|_| CommandError::validation("Năng lượng vượt giới hạn"))?;
            let available_energy =
                i64::try_from(i128::from(*energy100) * i128::from(allocated) / 100_000)
                    .map_err(|_| CommandError::validation("Năng lượng vượt giới hạn"))?;
            delivered = delivered.saturating_add(available_energy);
            components.push(PreviewComponent {
                food_id: food_id.clone(),
                food_name: name.clone(),
                planned_mg: serving_mg.to_string(),
                energy_mcal: serving_energy.to_string(),
                available_mg: allocated.to_string(),
                shortage_mg: shortage.to_string(),
            });
        }
        days.push(PreviewDay {
            local_date: add_days(&input.start_date, offset)?,
            status: if has_stock_shortage || delivered < target {
                "shortage".into()
            } else {
                "ready".into()
            },
            components,
            shortage_energy_mcal: target.saturating_sub(delivered).to_string(),
        });
    }
    Ok(PlanPreview {
        days,
        warnings: vec![],
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::migrations;
    fn db(stock: i64) -> Mutex<Connection> {
        let mut c = Connection::open_in_memory().unwrap();
        c.pragma_update(None, "foreign_keys", "ON").unwrap();
        migrations::run(&mut c).unwrap();
        c.execute_batch(&format!("INSERT INTO f025_food(id,profile_id)VALUES('food','local');INSERT INTO f025_food_version(food_id,version,name,base_mg,raw_p_mg,raw_c_mg,raw_f_mg,raw_energy_mcal,p100_mg,c100_mg,f100_mg,energy100_mcal,allergen_state,allergen_json,provenance,verification,dietary_json)VALUES('food',1,'Gạo',100000,0,0,0,100000,0,0,0,100000,'verified','[]','label','verified','[]');INSERT INTO f025_unit_conversion(food_id,food_version,unit_code,mg_per_unit,verification)VALUES('food',1,'serving',100000,'verified');INSERT INTO f025_pantry_item(id,profile_id,food_id,stock_mg)VALUES('item','local','food',{stock});")).unwrap();
        Mutex::new(c)
    }
    #[test]
    fn reserves_across_days_without_deducting_stock_and_reports_shortage() {
        let db = db(250000);
        let result = preview(
            &db,
            PreviewInput {
                start_date: "2026-12-31".into(),
                day_count: 3,
                target_mcal: "100000".into(),
            },
        )
        .unwrap();
        assert_eq!(
            result
                .days
                .iter()
                .map(|d| d.local_date.as_str())
                .collect::<Vec<_>>(),
            vec!["2026-12-31", "2027-01-01", "2027-01-02"]
        );
        assert_eq!(result.days[2].status, "shortage");
        assert_eq!(result.days[2].components[0].shortage_mg, "50000");
        assert_eq!(
            db.lock()
                .unwrap()
                .query_row("SELECT stock_mg FROM f025_pantry_item", [], |r| r
                    .get::<_, i64>(0))
                .unwrap(),
            250000
        );
    }
    #[test]
    fn validates_day_limit_and_marks_missing_food_as_needs_input() {
        let db = db(1);
        assert_eq!(
            preview(
                &db,
                PreviewInput {
                    start_date: "2026-11-23".into(),
                    day_count: 15,
                    target_mcal: "100".into()
                }
            )
            .unwrap_err()
            .code,
            "validation_error"
        );
        let empty = {
            let mut c = Connection::open_in_memory().unwrap();
            c.pragma_update(None, "foreign_keys", "ON").unwrap();
            migrations::run(&mut c).unwrap();
            Mutex::new(c)
        };
        assert_eq!(
            preview(
                &empty,
                PreviewInput {
                    start_date: "2026-11-23".into(),
                    day_count: 1,
                    target_mcal: "100".into()
                }
            )
            .unwrap()
            .days[0]
                .status,
            "needs_input"
        );
    }
}
