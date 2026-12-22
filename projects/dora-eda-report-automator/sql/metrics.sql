-- DORA business metric layer (SQLite / MySQL 8 compatible syntax where possible).
-- Every metric block starts with @metric / @label / @formula directives so that
-- metrics.py can parse it into a metric dictionary automatically.

-- @metric: overview_kpi
-- @label: 核心指标总览
-- @formula: 有效保单数=COUNT(*)；总保费=SUM(charges)；户均保费=AVG(charges)；吸烟率=AVG(is_smoker)*100；高风险客户=吸烟且BMI>=30的人数，高风险占比=高风险人数/有效保单数；高风险客户户均保费=高风险客户 charges 均值
SELECT
    COUNT(*) AS policy_count,
    ROUND(SUM(charges), 2) AS total_charges,
    ROUND(AVG(charges), 2) AS avg_charges,
    ROUND(AVG(bmi), 2) AS avg_bmi,
    ROUND(AVG(age), 1) AS avg_age,
    ROUND(AVG(is_smoker) * 100, 2) AS smoker_rate_pct,
    SUM(is_high_risk) AS high_risk_count,
    ROUND(AVG(is_high_risk) * 100, 2) AS high_risk_rate_pct,
    ROUND(AVG(CASE WHEN is_high_risk = 1 THEN charges END), 2) AS high_risk_avg_charges,
    ROUND(AVG(CASE WHEN is_high_risk = 0 THEN charges END), 2) AS other_avg_charges
FROM policies;

-- @metric: region_ranking
-- @label: 分区域保费排名
-- @formula: 按 dim_region 关联区域中文名；户均保费排名=RANK() OVER (ORDER BY AVG(charges) DESC)；保费占比=区域总保费/全量总保费（窗口汇总）
SELECT
    r.region_cn AS region,
    COUNT(*) AS policy_count,
    ROUND(SUM(p.charges), 2) AS total_charges,
    ROUND(AVG(p.charges), 2) AS avg_charges,
    ROUND(AVG(p.bmi), 2) AS avg_bmi,
    ROUND(AVG(p.is_smoker) * 100, 2) AS smoker_rate_pct,
    RANK() OVER (ORDER BY AVG(p.charges) DESC) AS avg_charge_rank,
    ROUND(SUM(p.charges) * 100.0 / SUM(SUM(p.charges)) OVER (), 2) AS total_charge_share_pct
FROM policies p
JOIN dim_region r ON p.region = r.region_code
GROUP BY r.region_cn
ORDER BY avg_charge_rank;

-- @metric: age_group_profile
-- @label: 分年龄段客户画像
-- @formula: 按 age_group 分组；户均保费排名=RANK() OVER (ORDER BY AVG(charges) DESC)；吸烟率=AVG(is_smoker)*100
SELECT
    age_group,
    COUNT(*) AS policy_count,
    ROUND(AVG(charges), 2) AS avg_charges,
    ROUND(AVG(bmi), 2) AS avg_bmi,
    ROUND(AVG(is_smoker) * 100, 2) AS smoker_rate_pct,
    RANK() OVER (ORDER BY AVG(charges) DESC) AS avg_charge_rank
FROM policies
GROUP BY age_group, age_group_order
ORDER BY age_group_order;

-- @metric: smoker_comparison
-- @label: 吸烟与不吸烟客户对比
-- @formula: 按 is_smoker 分组；vs_non_smoker_multiple=吸烟组户均保费/不吸烟组户均保费（窗口函数取非吸烟组均值）
WITH smoker_stats AS (
    SELECT
        is_smoker,
        COUNT(*) AS policy_count,
        ROUND(AVG(charges), 2) AS avg_charges,
        ROUND(AVG(bmi), 2) AS avg_bmi,
        ROUND(SUM(charges), 2) AS total_charges
    FROM policies
    GROUP BY is_smoker
)
SELECT
    CASE WHEN is_smoker = 1 THEN '吸烟' ELSE '不吸烟' END AS smoker_group,
    policy_count,
    avg_charges,
    avg_bmi,
    total_charges,
    ROUND(
        avg_charges / MAX(CASE WHEN is_smoker = 0 THEN avg_charges END) OVER (),
        2
    ) AS vs_non_smoker_multiple
FROM smoker_stats
ORDER BY is_smoker DESC;

-- @metric: region_smoker_matrix
-- @label: 区域 × 吸烟交叉分析
-- @formula: 关联 dim_region 后按区域与吸烟分组；charge_rank_in_region=RANK() OVER (PARTITION BY 区域 ORDER BY AVG(charges) DESC)
SELECT
    r.region_cn AS region,
    CASE WHEN p.is_smoker = 1 THEN '吸烟' ELSE '不吸烟' END AS smoker_group,
    COUNT(*) AS policy_count,
    ROUND(AVG(p.charges), 2) AS avg_charges,
    RANK() OVER (PARTITION BY r.region_cn ORDER BY AVG(p.charges) DESC) AS charge_rank_in_region
FROM policies p
JOIN dim_region r ON p.region = r.region_code
GROUP BY r.region_cn, p.is_smoker
ORDER BY r.region_cn, charge_rank_in_region;

-- @metric: age_group_top_region
-- @label: 各年龄段保费最高区域
-- @formula: 按年龄段与区域分组求户均保费；取每个年龄段户均保费最高的区域（ROW_NUMBER() OVER (PARTITION BY 年龄段 ORDER BY AVG(charges) DESC) = 1）
WITH ranked_regions AS (
    SELECT
        p.age_group,
        p.age_group_order,
        r.region_cn AS region,
        COUNT(*) AS policy_count,
        ROUND(AVG(p.charges), 2) AS avg_charges,
        ROW_NUMBER() OVER (PARTITION BY p.age_group ORDER BY AVG(p.charges) DESC) AS rn
    FROM policies p
    JOIN dim_region r ON p.region = r.region_code
    GROUP BY p.age_group, p.age_group_order, r.region_cn
)
SELECT
    age_group,
    region AS top_region,
    policy_count,
    avg_charges
FROM ranked_regions
WHERE rn = 1
ORDER BY age_group_order;

-- @metric: bmi_level_profile
-- @label: BMI 分层画像
-- @formula: 按 bmi_level 分组（偏瘦<18.5、正常18.5-24.9、超重25-29.9、肥胖>=30）；户均保费排名=RANK() OVER (ORDER BY AVG(charges) DESC)
SELECT
    bmi_level,
    COUNT(*) AS policy_count,
    ROUND(AVG(charges), 2) AS avg_charges,
    ROUND(AVG(is_smoker) * 100, 2) AS smoker_rate_pct,
    RANK() OVER (ORDER BY AVG(charges) DESC) AS avg_charge_rank
FROM policies
GROUP BY bmi_level, bmi_level_order
ORDER BY avg_charge_rank;

-- @metric: quality_summary
-- @label: 数据清洗规则执行日志
-- @formula: 来自入库表 data_quality_log，逐条记录清洗规则、作用字段、处理动作与影响行数，用于报告可追溯
SELECT
    rule_name,
    column_name,
    action,
    affected_rows,
    detail
FROM data_quality_log
ORDER BY log_id;
