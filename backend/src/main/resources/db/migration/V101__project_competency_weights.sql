CREATE TABLE project_competency_weight (
    project_id BIGINT NOT NULL,
    competency VARCHAR(40) NOT NULL,
    weight DOUBLE NOT NULL,
    PRIMARY KEY (project_id, competency),
    CONSTRAINT fk_project_weight_project FOREIGN KEY (project_id) REFERENCES project (id) ON DELETE CASCADE
);
