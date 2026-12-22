-- 8 个核心分析指标（SQLite / MySQL 8 通用写法）
-- 在 app.py 中按 “-- name: 名称” 分段加载执行

-- name: overview
SELECT
    COUNT(*) AS total_jobs,
    ROUND(AVG(score), 1) AS avg_score,
    SUM(CASE WHEN direction = 'AI' THEN 1 ELSE 0 END) AS ai_jobs,
    SUM(CASE WHEN is_banned = 1 THEN 1 ELSE 0 END) AS banned_jobs,
    SUM(CASE WHEN is_banned = 0 THEN 1 ELSE 0 END) AS applyable_jobs
FROM jobs;

-- name: skill_top
SELECT skill, domain, COUNT(*) AS job_count,
       ROUND(100.0 * COUNT(*) / (SELECT COUNT(*) FROM jobs), 1) AS coverage_pct
FROM job_skills
GROUP BY skill, domain
ORDER BY job_count DESC, skill
LIMIT 15;

-- name: direction_summary
SELECT
    j.direction,
    COUNT(DISTINCT j.id) AS job_count,
    ROUND(AVG(j.score), 1) AS avg_score,
    SUM(CASE WHEN j.is_banned = 0 THEN 1 ELSE 0 END) AS applyable_jobs,
    SUM(CASE WHEN EXISTS (
        SELECT 1 FROM job_skills s WHERE s.job_id = j.id AND s.domain = 'AI 能力'
    ) THEN 1 ELSE 0 END) AS ai_skill_jobs
FROM jobs j
GROUP BY j.direction
ORDER BY job_count DESC;

-- name: direction_skill_top
SELECT direction, skill, job_count, coverage_pct
FROM (
    SELECT
        j.direction,
        s.skill,
        COUNT(DISTINCT j.id) AS job_count,
        ROUND(100.0 * COUNT(DISTINCT j.id) /
              (SELECT COUNT(*) FROM jobs j2 WHERE j2.direction = j.direction), 1) AS coverage_pct,
        ROW_NUMBER() OVER (
            PARTITION BY j.direction
            ORDER BY COUNT(DISTINCT j.id) DESC, s.skill
        ) AS rn
    FROM jobs j
    JOIN job_skills s ON s.job_id = j.id
    GROUP BY j.direction, s.skill
) t
WHERE rn <= 5
ORDER BY direction, rn;

-- name: duration_distribution
SELECT
    CASE
        WHEN months IS NULL THEN '未注明'
        WHEN months < 3 THEN '3 个月以下'
        WHEN months < 6 THEN '3-5 个月'
        ELSE '6 个月及以上'
    END AS duration_bucket,
    COUNT(*) AS job_count,
    ROUND(AVG(days_per_week), 1) AS avg_days_per_week
FROM jobs
GROUP BY duration_bucket
ORDER BY job_count DESC;

-- name: ai_skill_top
SELECT skill, COUNT(DISTINCT job_id) AS job_count,
       ROUND(100.0 * COUNT(DISTINCT job_id) / (SELECT COUNT(*) FROM jobs), 1) AS coverage_pct
FROM job_skills
WHERE domain = 'AI 能力'
GROUP BY skill
ORDER BY job_count DESC, skill;

-- name: applyable_job_list
SELECT j.id, j.title, j.direction, j.score, j.months, j.days_per_week,
       (SELECT COUNT(*) FROM job_skills s WHERE s.job_id = j.id) AS skill_hits
FROM jobs j
WHERE j.is_banned = 0
ORDER BY j.score DESC, j.id;

-- name: skill_matrix
SELECT j.direction, s.skill, s.domain, COUNT(DISTINCT j.id) AS job_count
FROM jobs j
JOIN job_skills s ON s.job_id = j.id
GROUP BY j.direction, s.skill, s.domain
ORDER BY j.direction, job_count DESC;
