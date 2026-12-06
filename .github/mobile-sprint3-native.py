import json
import re
import subprocess
import time
import xml.etree.ElementTree as ET
from urllib.request import urlopen


def api(path):
    with urlopen(f'http://127.0.0.1:8080{path}', timeout=10) as response:
        return json.load(response)


def adb(*args):
    return subprocess.check_output(['adb', *map(str, args)], text=True, timeout=30)


def layout():
    try:
        adb('shell', 'rm', '-f', '/sdcard/studymatch.xml')
        adb('shell', 'uiautomator', 'dump', '/sdcard/studymatch.xml')
        return list(ET.fromstring(adb('shell', 'cat', '/sdcard/studymatch.xml')).iter('node'))
    except (ET.ParseError, subprocess.SubprocessError):
        return []


def bounds(node):
    return tuple(map(int, re.findall(r'\d+', node.get('bounds', ''))))


def locate(label, scroll=False):
    direction = 1
    last = []
    for i in range(16 if scroll else 10):
        last = layout()
        candidates = sorted(last, key=lambda node: (node.get('content-desc') != label, node.get('clickable') != 'true'))
        for node in candidates:
            if label not in (node.get('text'), node.get('content-desc')):
                continue
            area = bounds(node)
            if len(area) == 4 and area[2] > area[0] and area[3] > area[1] and node.get('enabled', 'true') == 'true':
                return area
        if scroll:
            _, _, width, height = bounds(last[0]) if last and len(bounds(last[0])) == 4 else (0, 0, 1080, 1920)
            x, top, bottom = width // 2, int(height * 0.30), int(height * 0.78)
            if i == 7:
                direction = -1
            adb('shell', 'input', 'swipe', x, bottom if direction == 1 else top, x, top if direction == 1 else bottom, 450)
        else:
            time.sleep(1)
    observed = [n.get('text') or n.get('content-desc') for n in last if n.get('text') or n.get('content-desc')]
    raise AssertionError(f'Native view did not show {label!r}. Visible: {observed}')


def tap(label, scroll=False):
    x1, y1, x2, y2 = locate(label, scroll)
    adb('shell', 'input', 'tap', (x1 + x2) // 2, (y1 + y2) // 2)
    time.sleep(0.35)


def edit(project_path, value):
    tap('Geração', scroll=True)
    tap('Editar pesos', scroll=True)
    tap('Peso de Programação', scroll=True)
    adb('shell', 'input', 'text', value)
    adb('shell', 'input', 'keyevent', 4)
    tap('Guardar pesos', scroll=True)
    locate('Pesos guardados.', scroll=True)
    assert api(project_path)['competencyWeights']['PROGRAMMING'] == int(value) / 100


def members(project_path, generation):
    detail = api(f"{project_path}/generations/{generation['id']}")
    assert [len(group['members']) for group in detail['groups']] == [5, 5, 5, 4, 4]
    assert len({member['id'] for group in detail['groups'] for member in group['members']}) == 23
    return detail


teachers = api('/api/users?role=TEACHER')
teacher, project = next((teacher, project) for teacher in teachers for project in api(f"/api/projects?teacherId={teacher['id']}") if project['name'].startswith('Sprint 3 · Trabalho'))
project_path = f"/api/projects/{project['id']}"
roster = api(project_path)['students']
assert len(roster) == 23 and api(project_path + '/generations') == []

tap('Projetos do professor · servidor', scroll=True)
tap('Professor')
tap(teacher['name'])
tap(f"Abrir projeto {project['name']}")
tap('Alunos')
locate('Alunos elegíveis')
locate(roster[0]['name'])
print('Native UI opened the existing project and showed the official eligible roster.', flush=True)
edit(project_path, '20')
tap('Gerar grupos', scroll=True)
locate('5 + 5 + 5 + 4 + 4')
first_summary, = api(project_path + '/generations')
first = members(project_path, first_summary)
tap('Ver grupo 1', scroll=True)
locate(first['groups'][0]['members'][0]['name'], scroll=True)
locate('Explicação da composição', scroll=True)
print('Native UI saved weights, generated groups and showed the official explanation.', flush=True)
edit(project_path, '90')
tap('Gerar novamente', scroll=True)
locate('5 + 5 + 5 + 4 + 4')
second_summary, old_summary = api(project_path + '/generations')
assert old_summary == first_summary and second_summary['id'] != first_summary['id']
second = members(project_path, second_summary)
assert [g['explanation']['groupScore'] for g in first['groups']] != [g['explanation']['groupScore'] for g in second['groups']]
tap('Histórico', scroll=True)
tap(f"Abrir geração {first_summary['id']}", scroll=True)
locate(f"Geração {first_summary['id']}")
tap('Ver grupo 1', scroll=True)
locate(first['groups'][0]['members'][0]['name'], scroll=True)
locate('Explicação da composição', scroll=True)
assert api(f"{project_path}/generations/{first_summary['id']}") == first
print('Native UI generated again and reopened the original generation unchanged.', flush=True)
