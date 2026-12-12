ALTER TABLE personal_profile
ADD COLUMN calorie_strategy TEXT NOT NULL DEFAULT 'suggested'
CHECK (calorie_strategy IN ('suggested', 'custom'));

ALTER TABLE personal_profile
ADD COLUMN custom_calorie_adjustment REAL
CHECK (
    (calorie_strategy = 'suggested' AND custom_calorie_adjustment IS NULL)
    OR
    (calorie_strategy = 'custom'
        AND custom_calorie_adjustment BETWEEN -1000 AND 1000)
);
