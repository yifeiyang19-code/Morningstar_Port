"""Apply the authorized D ankle brake sockets without touching any image."""
from pathlib import Path
import json, math, hashlib
from PIL import Image
P = Path.cwd() / 'assets/vfx/mech/shared/dash-strike'
def read(name):
    return json.loads((P / name).read_text(encoding='utf-8'))
def write(name, obj):
    (P / name).write_text(json.dumps(obj, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
ports = read('source/brake-sockets.json')
rear_hash = sha(P / 'source/thruster-sockets.json')
rig = read('source/complete-keypose-rig.json')
manifest = read('manifest.json')
checks = read('source/complete-keypose-checks.json')
for port in ports['poses']:
    color, socket, point = port['unit'], port['socket'], port['position']
    im_path = P / port['sourceFrame']
    assert sha(im_path) == port['sourceFrameSha256'], 'Brake image changed after socket inspection'
    im = Image.open(im_path).convert('RGBA')
    assert im.size == (192, 192)
    edge = port['nearestOriginalOutlinePixel']
    assert im.getpixel((edge['x'], edge['y']))[3] == 255
    assert math.hypot(point['x'] - edge['x'] - .5, point['y'] - edge['y'] - .5) == .5
    angle = math.radians(port['nozzleDirectionDegrees'])
    vector = [math.cos(angle), math.sin(angle)]
    hits = 0
    for n in range(401):
        distance = n / 8
        x, y = math.floor(point['x'] + distance * vector[0]), math.floor(point['y'] + distance * vector[1])
        if 0 <= x < 192 and 0 <= y < 192 and im.getpixel((x, y))[3]:
            hits += 1
    assert hits == port['centerRayCheck']['opaqueIntersections'] == 0
    record = next(r for r in rig['units'][color] if r['id'] == 'brake')
    record['sockets'][socket] = dict(point)
    record['socketDirectionsDegrees'][socket] = port['nozzleDirectionDegrees']
    record.setdefault('socketMetadata', {})[socket] = {
        'classification': port['classification'],
        'existingNozzleShape': False,
        'unitVector': port['unitVector'],
        'source': 'source/brake-sockets.json',
    }
    ids = [port['sheet']] + (['blue-afterimage-keys'] if color == 'blue' else [])
    for sid in ids:
        frame = next(f for f in manifest['frameData'][sid] if f['frame'] == 2)
        frame['sockets'][socket] = dict(point)
        frame['socketDirectionsDegrees'][socket] = port['nozzleDirectionDegrees']
manifest['review']['brakeAlignment'] = 'source/brake-sockets.json'
manifest['handoff']['brakeAlignmentAuthorized'] = True
manifest['handoff']['brakeAlignmentNote'] = 'D uses designated brake-jet-front at foot/ankle outer edge,45deg forward/down for right-facing frame; no physical nozzle added. Rear thruster-main stays unchanged.'
checks['brakeSocketChecks'] = {'source': 'source/brake-sockets.json', 'units': ['blue', 'purple', 'green'], 'pose': 'brake', 'frame': 2, 'sourceImagesUnchanged': True, 'originalRearSocketsUnchanged': True, 'existingNozzleShape': False, 'classification': 'designated-emission-point', 'centerRayDistanceSourcePixels': 50, 'centerRayOpaqueIntersections': 0}
write('source/complete-keypose-rig.json', rig)
write('manifest.json', manifest)
write('source/complete-keypose-checks.json', checks)
assert sha(P / 'source/thruster-sockets.json') == rear_hash
print('PASS D brake sockets:3 original foot/ankle edges,45deg,0 ray hits; no images or rear socket file changed.')
