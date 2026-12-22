-- MySQL 8 建表脚本（与 etl.py 的 SQLite 表结构保持一致，方便迁移）
CREATE DATABASE IF NOT EXISTS jd_radar DEFAULT CHARACTER SET utf8mb4;
USE jd_radar;

DROP VIEW IF EXISTS v_skill_rank;
DROP TABLE IF EXISTS job_skills;
DROP TABLE IF EXISTS jobs;

CREATE TABLE jobs (
    id VARCHAR(32) PRIMARY KEY COMMENT '岗位编号',
    title VARCHAR(128) NOT NULL COMMENT '岗位名称',
    direction VARCHAR(32) COMMENT '方向：数据分析/数据开发/BI/AI/其他',
    company VARCHAR(128) COMMENT '公司',
    salary VARCHAR(64) COMMENT '薪资',
    attendance VARCHAR(64) COMMENT '出勤要求原文',
    days_per_week TINYINT COMMENT '每周天数',
    months TINYINT COMMENT '实习月数',
    education VARCHAR(32) COMMENT '学历要求',
    duty TEXT COMMENT '岗位职责（清洗后）',
    requirement TEXT COMMENT '任职要求（清洗后）',
    source VARCHAR(255) COMMENT '来源链接',
    data_status VARCHAR(64) COMMENT '数据状态',
    score INT DEFAULT 0 COMMENT '匹配分',
    risk VARCHAR(255) COMMENT '风险提示',
    is_banned TINYINT DEFAULT 0 COMMENT '是否禁投：1是 0否'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='长沙数据类实习岗位';

CREATE TABLE job_skills (
    job_id VARCHAR(32) NOT NULL,
    skill VARCHAR(64) NOT NULL,
    domain VARCHAR(32) NOT NULL,
    PRIMARY KEY (job_id, skill),
    CONSTRAINT fk_job_skills_job FOREIGN KEY (job_id) REFERENCES jobs(id),
    INDEX idx_skill (skill)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='岗位-技能命中明细';

CREATE OR REPLACE VIEW v_skill_rank AS
SELECT s.skill, s.domain, COUNT(*) AS job_count,
       ROUND(100.0 * COUNT(*) / (SELECT COUNT(*) FROM jobs), 1) AS coverage_pct
FROM job_skills s
GROUP BY s.skill, s.domain;
