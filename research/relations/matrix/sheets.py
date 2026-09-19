# Sheets API access through gcloud. SHEETS_ACCOUNT picks the gcloud account (default: the active one);
# SHEETS_PROJECT is the Cloud project charged for quota and must have sheets.googleapis.com enabled.
import json, os, subprocess, urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / 'out'
OUT.mkdir(exist_ok=True)
SID = json.loads((HERE / 'sheet.json').read_text())['id']

def token():
    cmd = ['gcloud', 'auth', 'print-access-token']
    if os.environ.get('SHEETS_ACCOUNT'): cmd.append('--account=' + os.environ['SHEETS_ACCOUNT'])
    return subprocess.check_output(cmd).decode().strip()

_T = None
def call(method, url, body=None):
    global _T
    _T = _T or token()
    headers = {'Authorization': f'Bearer {_T}', 'Content-Type': 'application/json'}
    if os.environ.get('SHEETS_PROJECT'): headers['x-goog-user-project'] = os.environ['SHEETS_PROJECT']
    req = urllib.request.Request(url, method=method, data=json.dumps(body).encode() if body else None, headers=headers)
    try: return json.load(urllib.request.urlopen(req))
    except urllib.error.HTTPError as e: raise SystemExit(e.read().decode())

def get(rng, render='FORMATTED_VALUE'):
    return call('GET', f'https://sheets.googleapis.com/v4/spreadsheets/{SID}/values/{rng}?valueRenderOption={render}')['values']
