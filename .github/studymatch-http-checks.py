import json
import sys
from pathlib import Path
from urllib.request import Request, urlopen


BASE = 'http://127.0.0.1:18080'


def api(method, path, status=200, data=None):
    body = json.dumps(data).encode() if data is not None else None
    headers = {'Content-Type': 'application/json'} if body else {}
    with urlopen(Request(BASE + path, data=body, headers=headers, method=method), timeout=15) as result:
        assert result.status == status, (method, path, result.status)
        return json.load(result), result.headers


def demo_teacher():
    teachers, _ = api('GET', '/api/users?role=TEACHER')
    return next(teacher['id'] for teacher in teachers if teacher['email'] == 'ana.teacher@school.test')


def demo_project():
    projects, _ = api('GET', f'/api/projects?teacherId={demo_teacher()}')
    demo = [item for item in projects if item['name'].startswith('Sprint 3 · Trabalho')]
    assert len(demo) == 1 and demo[0]['studentCount'] == 23, demo
    return demo[0]


def member_ids(group):
    return sorted(member['id'] for member in group['members'])


def assignments(generation):
    return sorted((group['id'], member_ids(group)) for group in generation['groups'])


def generation(project):
    detail, headers = api('POST', project + '/generations', 201)
    assert sorted(len(group['members']) for group in detail['groups']) == [4, 4, 5, 5, 5]
    assert all(group['explanation'] is not None for group in detail['groups'])
    assert headers['Location'] == f"{project}/generations/{detail['id']}"
    return detail


mode, filename = sys.argv[1:]
record = Path(filename)
if mode == 'before-upgrade':
    students, _ = api('GET', '/api/students')
    project, _ = api('POST', '/api/projects', 201, {
        'name': 'Legacy migration verification', 'groupSize': 4, 'teacherId': demo_teacher(),
        'studentIds': [student['id'] for student in students[:8]],
        'competencyWeights': {'DATABASES': 0.6},
    })
    assert len(project['groups']) == 2, project
    persisted, _ = api('GET', f"/api/projects/{project['id']}")
    assert persisted['competencyWeights'] == {'DATABASES': 0.6}, persisted
    record.write_text(json.dumps(persisted))
    print('PR #69 started on MySQL and persisted project weights and two legacy groups.')
elif mode == 'after-upgrade':
    original = json.loads(record.read_text())
    project = f"/api/projects/{original['id']}"
    detail, _ = api('GET', project)
    summary, _ = api('GET', project + '/generations')
    assert len(summary) == 1 and summary[0]['groupCount'] == 2, summary
    history, _ = api('GET', f"{project}/generations/{summary[0]['id']}")
    assert assignments(history) == assignments(original), history
    assert history['generatedAt'] == original['createdAt'], history
    assert all(group['explanation'] is None for group in history['groups']), history
    assert detail['competencyWeights'] == original['competencyWeights'], detail
    assert sorted(student['id'] for student in detail['students']) == sorted(
        student for group in original['groups'] for student in member_ids(group))
    print('Upgrade verified through HTTP: group IDs, members, date, eligible students and weights were preserved.')
elif mode == 'demo':
    initial = demo_project()
    assert initial['groupCount'] == 0, initial
    project = f"/api/projects/{initial['id']}"
    detail, _ = api('GET', project)
    roster = sorted(student['id'] for student in detail['students'])
    assert len(roster) == len(set(roster)) == 23
    for student in roster:
        url = f'/api/students/{student}'
        questionnaire, _ = api('GET', url + '/questionnaire')
        enrollments, _ = api('GET', url + '/enrollments')
        profile, _ = api('GET', url + '/profile')
        assert len(questionnaire['answers']) == 6 and all(1 <= val <= 5 for val in questionnaire['answers'].values())
        assert enrollments and all(0 <= enrollment['grade'] <= 20 for enrollment in enrollments)
        assert len(profile['scores']) == 6 and all(0 <= value <= 100 for value in profile['scores'].values())
    weights = {'DATABASES': 0.5, 'PROGRAMMING': 0.3, 'COMMUNICATION': 0.2}
    replaced, _ = api('PUT', project + '/weights', data={'competencyWeights': weights})
    assert replaced['competencyWeights'] == weights, replaced
    first = generation(project)
    replaced, _ = api('PUT', project + '/weights', data={'competencyWeights': {'DESIGN_AND_UX': 1}})
    assert replaced['competencyWeights'] == {'DESIGN_AND_UX': 1.0}, replaced
    second = generation(project)
    assert first['id'] != second['id']
    for result in (first, second):
        assert sorted(student for group in result['groups'] for student in member_ids(group)) == roster
    assert [group['explanation']['groupScore'] for group in first['groups']] != [
        group['explanation']['groupScore'] for group in second['groups']]
    record.write_text(json.dumps([first, second]))
    print('Live demo verified: 23 questionnaires, academic histories and profiles, two generations of sizes 4/4/5/5/5, and changed scores.')
    mode = 'restart'

if mode == 'restart':
    first, second = json.loads(record.read_text())
    project = f"/api/projects/{demo_project()['id']}"
    history, _ = api('GET', project + '/generations')
    assert [entry['id'] for entry in history] == [second['id'], first['id']] and all(entry['groupCount'] == 5 for entry in history)
    restored, _ = api('GET', f"{project}/generations/{first['id']}")
    assert restored == first, restored
    print('Generation history unchanged and both runs present.')
