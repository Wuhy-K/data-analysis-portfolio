DROP TABLE IF EXISTS policies;
DROP TABLE IF EXISTS dim_region;
DROP TABLE IF EXISTS data_quality_log;

CREATE TABLE dim_region (
    region_code TEXT PRIMARY KEY,
    region_cn TEXT NOT NULL
);

CREATE TABLE policies (
    policy_id INTEGER PRIMARY KEY AUTOINCREMENT,
    age INTEGER NOT NULL,
    sex TEXT NOT NULL,
    bmi REAL NOT NULL,
    children INTEGER NOT NULL,
    smoker TEXT NOT NULL,
    region TEXT NOT NULL,
    charges REAL NOT NULL,
    is_smoker INTEGER NOT NULL,
    age_group TEXT NOT NULL,
    age_group_order INTEGER NOT NULL,
    bmi_level TEXT NOT NULL,
    bmi_level_order INTEGER NOT NULL,
    is_high_risk INTEGER NOT NULL
);

CREATE INDEX idx_policies_region ON policies (region);
CREATE INDEX idx_policies_smoker ON policies (is_smoker);
CREATE INDEX idx_policies_age_group ON policies (age_group_order);
CREATE INDEX idx_policies_bmi_level ON policies (bmi_level_order);

CREATE TABLE data_quality_log (
    log_id INTEGER PRIMARY KEY AUTOINCREMENT,
    rule_name TEXT NOT NULL,
    column_name TEXT NOT NULL,
    action TEXT NOT NULL,
    affected_rows INTEGER NOT NULL,
    detail TEXT NOT NULL
);
