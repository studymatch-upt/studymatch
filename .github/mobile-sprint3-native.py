import json
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request
import re
import subprocess
import time
import xml.etree.ElementTree as ET
from urllib.request import urlopen

 
output = Path(os.environ['RUNNER_TEMP'])
hold_response = output / 'hold-generation-response'
response_pending = output / 'generation-response-pending'

class BackendProxy(BaseHTTPRequestHandler):
    def forward(self):
        size = int(self.headers.get('Content-Length', 0))
        data = self.rfile.read(size) if size else None
        headers = {'Content-Type': self.headers['Content-Type']} if self.headers.get('Content-Type') else {}
        request = Request(f'http://127.0.0.1:8080{self.path}', data=data, headers=headers, method=self.command)
        try:
            response = urlopen(request, timeout=9)
        except HTTPError as error:
            response = error
        with response:
            payload = response.read()
            if self.command == 'POST' and self.path.endswith('/generations') and hold_response.exists():
                response_pending.touch()
                deadline = time.monotonic() + 8
                while hold_response.exists() and time.monotonic() < deadline:
                    time.sleep(0.05)
            self.send_response(response.status)
            self.send_header('Content-Type', response.headers.get('Content-Type', 'application/json'))
            self.send_header('Content-Length', str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)

    do_GET = do_PUT = do_POST = forward

if '--proxy' in sys.argv:
    ThreadingHTTPServer(('127.0.0.1', 8082), BackendProxy).serve_forever()
    sys.exit()

def screenshot(name):
    (output / name).write_bytes(subprocess.check_output(['adb', 'exec-out', 'screencap', '-p'], timeout=10))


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
            if label not in (node.get('text'), node.get('content-desc')) and not (node.get('text') or '').startswith(label + ' ('):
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
hold_response.touch()
try:
    tap('Gerar grupos', scroll=True)
    deadline = time.monotonic() + 5
    while not response_pending.exists() and time.monotonic() < deadline:
        time.sleep(0.05)
    assert response_pending.exists(), 'The real generation request did not reach the server'
    screenshot('studymatch-matching-pending.png')
finally:
    hold_response.unlink(missing_ok=True)
pending_text = subprocess.check_output(['tesseract', str(output / 'studymatch-matching-pending.png'), 'stdout', '--psm', '11'], text=True, timeout=15)
assert 'gerar grupos' in pending_text.lower(), pending_text
print('Native UI showed the matching animation while the real generation request was pending.', flush=True)
locate('Grupos gerados')
locate('23 alunos distribuídos · 5 grupos')
screenshot('studymatch-matching-result.png')
locate('5 + 5 + 5 + 4 + 4', scroll=True)
tap('Ver grupos', scroll=True)
first_summary, = api(project_path + '/generations')
first = members(project_path, first_summary)
tap('Ver grupo 1', scroll=True)
locate(first['groups'][0]['members'][0]['name'], scroll=True)
locate('Explicação da composição', scroll=True)
print('Native UI saved weights, generated groups and showed the official explanation.', flush=True)
edit(project_path, '90')
tap('Gerar novamente', scroll=True)
locate('Grupos gerados')
locate('5 + 5 + 5 + 4 + 4', scroll=True)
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

adb('shell', 'input', 'keyevent', 4)
tap('Criar projeto', scroll=True)
tap('Nome do projeto')
adb('shell', 'input', 'text', 'ProjetoSprint3TesteAndroid')
adb('shell', 'input', 'keyevent', 4)
tap('Seguinte', scroll=True)
tap('Selecionar todos')
tap('Seguinte')
tap('Seguinte', scroll=True)
locate('Revisão antes de criar')
tap('Criar projeto', scroll=True)
locate('ProjetoSprint3TesteAndroid')
created, = [item for item in api(f"/api/projects?teacherId={teacher['id']}") if item['name'] == 'ProjetoSprint3TesteAndroid']
created_path = f"/api/projects/{created['id']}"
assert len(api(created_path)['students']) == len(api('/api/students'))
assert api(created_path + '/generations') == []
print('Native UI created a project with the selected real students and no automatic generation.', flush=True)
