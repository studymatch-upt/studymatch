CREATE TABLE group_generation (
    id BIGINT NOT NULL AUTO_INCREMENT,
    project_id BIGINT NOT NULL,
    generated_at DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    INDEX idx_generation_project_date (project_id, generated_at, id),
    CONSTRAINT fk_generation_project FOREIGN KEY (project_id) REFERENCES project (id) ON DELETE CASCADE
);

CREATE TABLE project_student (
    project_id BIGINT NOT NULL,
    student_id BIGINT NOT NULL,
    PRIMARY KEY (project_id, student_id),
    CONSTRAINT fk_project_student_project FOREIGN KEY (project_id) REFERENCES project (id) ON DELETE CASCADE,
    CONSTRAINT fk_project_student_user FOREIGN KEY (student_id) REFERENCES app_user (id)
);

INSERT INTO group_generation (project_id, generated_at)
SELECT p.id, p.created_at FROM project p
WHERE EXISTS (SELECT 1 FROM project_group g WHERE g.project_id = p.id);

INSERT INTO project_student (project_id, student_id)
SELECT DISTINCT g.project_id, m.student_id
FROM project_group g JOIN project_group_member m ON m.group_id = g.id;

ALTER TABLE project_group ADD COLUMN generation_id BIGINT;
ALTER TABLE project_group ADD COLUMN result_snapshot TEXT;

UPDATE project_group
SET generation_id = (SELECT gen.id FROM group_generation gen WHERE gen.project_id = project_group.project_id);

ALTER TABLE project_group MODIFY COLUMN generation_id BIGINT NOT NULL;
ALTER TABLE project_group ADD CONSTRAINT fk_project_group_generation
    FOREIGN KEY (generation_id) REFERENCES group_generation (id) ON DELETE CASCADE;
ALTER TABLE project_group ADD CONSTRAINT uk_generation_group_number UNIQUE (generation_id, group_number);

-- Project ownership has been transferred to the generation; group and member IDs are unchanged.
ALTER TABLE project_group DROP FOREIGN KEY fk_project_group_project;
ALTER TABLE project_group DROP INDEX uk_project_group_number;
ALTER TABLE project_group DROP COLUMN project_id;
