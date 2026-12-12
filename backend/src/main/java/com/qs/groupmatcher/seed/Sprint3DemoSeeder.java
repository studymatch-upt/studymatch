package com.qs.groupmatcher.seed;

import com.qs.groupmatcher.dto.CreateProjectRequest;
import com.qs.groupmatcher.dto.QuestionnaireRequest;
import com.qs.groupmatcher.model.Enrollment;
import com.qs.groupmatcher.model.Role;
import com.qs.groupmatcher.model.User;
import com.qs.groupmatcher.repository.CourseUnitRepository;
import com.qs.groupmatcher.repository.EnrollmentRepository;
import com.qs.groupmatcher.repository.ProjectRepository;
import com.qs.groupmatcher.repository.UserRepository;
import com.qs.groupmatcher.service.ProjectService;
import com.qs.groupmatcher.service.QuestionnaireService;
import com.qs.groupmatcher.service.profile.Competency;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class Sprint3DemoSeeder {

    public static final String PROJECT_NAME = "Trabalho de Qualidade de Software";
    public static final String TEACHER_EMAIL = "fatima.leal@demo.studymatch.test";
    private static final List<String> COURSE_CODES = List.of("AM", "AED", "BD", "LAM", "QS", "GP");
    private static final List<Competency> QUESTION_ORDER = List.of(
            Competency.PROGRAMMING, Competency.MATHEMATICS_AND_LOGIC, Competency.DATABASES,
            Competency.DESIGN_AND_UX, Competency.COMMUNICATION, Competency.ORGANISATION_AND_LEADERSHIP);
    private static final int CURRENT_ACADEMIC_YEAR = 2026;
    private static final int FIRST_ANSWER = 4;
    private static final int ANSWERS_PER_COMPETENCY = 3;
    private static final int FIRST_GRADE = FIRST_ANSWER + ANSWERS_PER_COMPETENCY * QUESTION_ORDER.size();

    private final DemoAcademicDataSeeder academicData;
    private final UserRepository users;
    private final CourseUnitRepository units;
    private final EnrollmentRepository enrollments;
    private final ProjectRepository projects;
    private final ProjectService projectService;
    private final QuestionnaireService questionnaires;

    public Sprint3DemoSeeder(DemoAcademicDataSeeder academicData, UserRepository users, CourseUnitRepository units,
                             EnrollmentRepository enrollments, ProjectRepository projects, ProjectService projectService,
                             QuestionnaireService questionnaires) {
        this.academicData = academicData;
        this.users = users;
        this.units = units;
        this.enrollments = enrollments;
        this.projects = projects;
        this.projectService = projectService;
        this.questionnaires = questionnaires;
    }

    @Transactional
    public void seed() {
        var teacher = users.findByEmailForUpdate(TEACHER_EMAIL)
                .orElseGet(() -> users.save(new User("Fátima Leal", TEACHER_EMAIL, Role.TEACHER)));
        if (!teacher.hasRole(Role.TEACHER)) {
            throw new IllegalStateException("The Sprint 3 teacher email is already in use");
        }
        var rows = fixture().lines().skip(1).map(line -> line.split(";", -1)).toList();
        var students = rows.stream().map(this::seedStudentAccount).toList();
        academicData.seed();
        List<Long> roster = new ArrayList<>();
        for (int i = 0; i < students.size(); i++) {
            var student = students.get(i);
            seedStudentProfile(student, rows.get(i));
            roster.add(student.getId());
        }
        if (projects.findFirstByTeacherIdAndNameOrderByIdAsc(teacher.getId(), PROJECT_NAME).isEmpty()) {
            projectService.createProject(new CreateProjectRequest(PROJECT_NAME,
                    "Qualidade de Software (QS). Turma de demonstração de 23 alunos.", 5, teacher.getId(), roster));
        }
    }

    private User seedStudentAccount(String[] row) {
        int year = Integer.parseInt(row[3]);
        User student = users.findByEmail(row[2])
                .orElseGet(() -> users.save(User.student(row[1], row[2], row[0], year)));
        if (!student.hasRole(Role.STUDENT)) {
            throw new IllegalStateException("The demo student email is already in use: " + row[2]);
        }
        if (student.getStudentNumber() == null || student.getCurricularYear() == null) {
            String number = student.getStudentNumber() == null ? row[0] : student.getStudentNumber();
            int curricularYear = student.getCurricularYear() == null ? year : student.getCurricularYear();
            student.updateStudent(student.getName(), student.getEmail(), number, curricularYear);
        }
        return student;
    }

    private void seedStudentProfile(User student, String[] row) {
        var currentAnswers = questionnaires.get(student.getId()).answers();
        if (currentAnswers.size() < Competency.values().length) {
            var completeAnswers = answers(row);
            completeAnswers.putAll(currentAnswers);
            questionnaires.replace(student.getId(), new QuestionnaireRequest(completeAnswers));
        }
        if (enrollments.countByStudentId(student.getId()) == 0) {
            seedGrades(student, row);
        }
    }

    private void seedGrades(User student, String[] row) {
        for (int i = 0; i < COURSE_CODES.size(); i++) {
            String grade = row[FIRST_GRADE + i];
            if (grade.isEmpty()) {
                continue;
            }
            var unit = units.findByCode(COURSE_CODES.get(i)).orElseThrow();
            if (unit.getCurricularYear() <= student.getCurricularYear()) {
                int academicYear = CURRENT_ACADEMIC_YEAR - student.getCurricularYear() + unit.getCurricularYear();
                enrollments.save(new Enrollment(student, unit, academicYear, 1, new BigDecimal(grade)));
            }
        }
    }

    private static Map<Competency, Integer> answers(String[] row) {
        Map<Competency, Integer> aggregated = new EnumMap<>(Competency.class);
        for (int i = 0; i < QUESTION_ORDER.size(); i++) {
            int start = FIRST_ANSWER + i * ANSWERS_PER_COMPETENCY;
            int total = 0;
            for (int offset = 0; offset < ANSWERS_PER_COMPETENCY; offset++) {
                int answer = Integer.parseInt(row[start + offset]);
                if (answer < 1 || answer > 5) {
                    throw new IllegalArgumentException("Invalid questionnaire answer for " + row[0]);
                }
                total += answer;
            }
            // The questionnaire API stores the rounded mean of each set of three answers.
            aggregated.put(QUESTION_ORDER.get(i), Math.round((float) total / ANSWERS_PER_COMPETENCY));
        }
        return aggregated;
    }

    private static String fixture() {
        try {
            return new ClassPathResource("demo/sprint3-students.csv").getContentAsString(StandardCharsets.UTF_8);
        } catch (IOException cause) {
            throw new UncheckedIOException("Cannot read the Sprint 3 demo fixture", cause);
        }
    }
}
