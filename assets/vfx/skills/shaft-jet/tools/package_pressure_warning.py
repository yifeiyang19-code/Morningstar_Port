"""Package the user-approved pressure telegraph without repainting any pixels."""
from pathlib import Path
import hashlib
import json
import shutil
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DATE = '2026-10-02'
META = ROOT / 'draft/pressure-warning-preview.json'

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

meta = json.loads(META.read_text(encoding='utf-8'))
assert meta['date'] == DATE and len(meta['parts']) == 10
# Packaging is permitted by the user's explicit approval of this exact GIF.
# This tool copies approved files and writes metadata only; it never repaints.
locked = {p: digest(p) for p in (ROOT / 'draft').glob('pressure-*.png')}
locked.update({p: digest(p) for p in (ROOT / 'draft').glob('pressure-*.gif')})

colors = []
for name in ['west', 'warning', 'pressure-heat']:
    for rgb in Image.open(ROOT / f'palettes/{name}.png').convert('RGB').getdata():
        if rgb not in colors:
            colors.append(rgb)
palette = Image.new('RGB', (len(colors), 1))
palette.putdata(colors)
palette.save(ROOT / 'palettes/pressure-base.png')

origins = {
 'pressure-base-grate': ('source/warning-source-generated.png; source/nozzle-reference.png; source/pressure-base-hot-generated.png', 'Built-in imagegen reference edits of the existing project steam grate/nozzle; uniform offline contain, west metal palette retained, four heat palettes applied only to authored hot slots.'),
 'pressure-base-ripple': ('source/pressure-base-ripple-generated.png', 'Built-in imagegen reference edit of the existing magnetic accelerator ring rhythm into a thin thermal-pressure ellipse; shared cell crop and uniform offline shrink; pressure-heat RGB and discrete alpha; no purple.'),
 'pressure-front-line': ('source/edge-reference.png', 'Existing steam-warning rim crop, exact 90-degree bitmap turn and 96x2 native crop; pressure-heat palette. Repeat/crop width; no generated drawing primitives.'),
 'pressure-graphic-edge-left': ('source/pressure-graphic-edge-generated.png; source/pressure-graphic-steam-reference.png', 'Built-in imagegen reference edit; existing inward dither cropped and uniformly reduced 5x; discrete alpha bands; exact mirrored half for seamless 96px vertical repetition.'),
 'pressure-graphic-arrow-up': ('source/pressure-graphic-arrow-generated.png; source/pressure-graphic-danger-reference.png', 'Built-in imagegen reference edit of the existing danger texture; uniform contain of authored open chevron, warning palette, centered in fixed 48x48 transparent cell.'),
 'pressure-graphic-edge-dashed': ('source/pressure-graphic-steam-reference.png', 'Native crop of the existing steam-warning edge; twelve-pixel bitmap segments with twelve-pixel gaps; warning palette, alpha128; no stretch.'),
 'pressure-graphic-corner-top-left': ('source/pressure-graphic-steam-reference.png', 'Native two-pixel rim crop with exact 90-degree turn and overlap; fixed line width and empty corner interior; warning palette.'),
 'pressure-steam-front': ('source/pressure-steam-front-source.png', 'Built-in imagegen reference edit of existing steam-front; six equal source cells, shared crop and uniform offline shrink; fixed 96x36 registration, locked steam palette and alpha tiers.'),
 'pressure-steam-leak': ('source/pressure-steam-leak-reference.png', 'Existing purchased-project steam-smoke six-frame art; complete frames uniformly reduced, pixel rotation and mirroring offline; thin lateral wisps, empty center, steam palette and alpha capped128.'),
 'pressure-steam-fragments': ('source/pressure-steam-fragments-reference.png', 'Existing blue anchor-overhead-strike friction-sparks frames; exact90-degree pixel turns, steam palette, translated authored clusters; three clusters max per frame, no emitters.')
}

manifest = {
 'schemaVersion': 1,
 'packageId': 'skill.shaft-jet',
 'kind': 'skill',
 'status': 'user-approved',
 'authorization': '已授权交给核心接入',
 'authorizedForCoreIntegration': True,
 'sheets': [], 'animations': [], 'frameData': {}, 'audio': [], 'sources': [],
 'approvals': [{'date': DATE, 'scope': '用户确认当前 pressure-warning.gif 的分层压力预警：白热格栅、压力波纹、两侧光边、上滚箭头、压力前锋与小蒸汽、顶角、楼板格栅微震/弱漏气、末200ms白闪内收、零星碎屑，以及三种高度的正式镜头预览。仅本预警素材已授权交给核心接入；不含喷发/强漏气/格栅掀回/灼烧/减速/禁疗、整招实机或平衡。', 'status': 'user-approved'}]
}

for part in meta['parts']:
    name = part['id']
    src = ROOT / part['file']
    dst = ROOT / f'{name}.png'
    shutil.copy2(src, dst)
    assert digest(src) == digest(dst), name
    image = Image.open(dst).convert('RGBA')
    w, h = part['nativeFrame']
    count = part['frames']
    assert image.size == (w * count, h)
    alphas = {pixel[3] for pixel in image.getdata()}
    pal = ('pressure-base' if name == 'pressure-base-grate' else
           'steam' if name.startswith('pressure-steam-') else
           'pressure-heat' if name in ('pressure-base-ripple', 'pressure-front-line') else 'pressure-heat')
    allowed = set(Image.open(ROOT / f'palettes/{pal}.png').convert('RGB').getdata())
    assert {p[:3] for p in image.getdata() if p[3]} <= allowed, name
    sheet = {'id': name, 'file': dst.name, 'frameWidth': w, 'frameHeight': h,
             'columns': count, 'rows': 1, 'frameCount': count, 'margin': 0, 'spacing': 0,
             'scale': {'numerator': 25, 'denominator': 12}, 'pivot': part['pivot'],
             'mirrorX': True, 'alphaMode': 'binary' if alphas <= {0,255} else 'blended',
             'blendMode': 'normal',
             'layerRole': 'smoke' if name in ('pressure-steam-front', 'pressure-steam-leak') else 'debris' if name == 'pressure-steam-fragments' else 'warning',
             'stretch': 'none', 'palette': f'palettes/{pal}.png'}
    manifest['sheets'].append(sheet)
    data = []
    for i in range(count):
        box = image.crop((w*i,0,w*(i+1),h)).getchannel('A').getbbox()
        assert box, (name,i)
        data.append({'frame': i, 'bounds': {'x':box[0],'y':box[1],'width':box[2]-box[0],'height':box[3]-box[1]}, 'sockets': {}, 'contacts': []})
    manifest['frameData'][name] = data
    if name == 'pressure-base-grate':
        for i, state in enumerate(['low','amber','yellow','white-hot']):
            manifest['animations'].append({'id': f'pressure-base-{state}', 'sheet':name, 'frames':[i], 'durationsMs':[100], 'loop':False, 'holdLast':True, 'markers':[]})
    else:
        ms = 90 if name == 'pressure-base-ripple' else 80 if name in ('pressure-steam-front','pressure-steam-leak') else 60 if name == 'pressure-steam-fragments' else 100
        manifest['animations'].append({'id': name + ('-loop' if count>1 else '-static'), 'sheet':name, 'frames':list(range(count)), 'durationsMs':[ms]*count, 'loop': count>1, 'holdLast':count==1, 'markers':[]})
    origin, changes = origins[name]
    manifest['sources'].append({'files':[dst.name], 'classification':part['source'], 'origin':origin,
                                'license':'existing-project-reference-and-generated-derivative' if part['source']=='new' else 'existing-project-asset', 'changes':changes})
write_json(ROOT / 'manifest.json', manifest)

meta['status'] = 'user-approved'
meta['authorizedForCoreIntegration'] = True
meta['authorization'] = '已授权交给核心接入'
meta['approval'] = manifest['approvals'][0]
meta['runtimeManifest'] = 'manifest.json'
meta['missing'] = ['runtime integration and real player-operation acceptance', 'other eruption/burn/status texture previews']
write_json(META, meta)

readme = (ROOT / 'README.md').read_text(encoding='utf-8')
readme = readme.replace('# 井道喷流：分层压力预警草稿', '# 井道喷流：已批准的分层压力预警')
readme = readme.replace('2026-10-02，状态：**已实现待验收（预警重做）**。原平涂矩形方案已被用户否定，仅保留历史文件；本轮候选尚未获视觉确认，**未授权核心接入**。不改游戏代码，不合并main。', '2026-10-02，状态：**用户已通过（当前分层压力预警素材）**。用户对当前 pressure-warning.gif 明确回复“此版通过”；本包 **已授权交给核心接入**。原平涂矩形已否定，仅保留历史文件，不在manifest加载清单中。不改游戏代码，不合并main；整招实机仍待验收。')
readme = readme.replace('## 候选贴图（均在draft/）', '## 正式贴图（包根目录；与已通过draft原件逐字节一致）')
readme = readme.replace('所有候选固定25/12', '所有素材固定25/12')
readme = readme.replace('本轮没有把素材检查记作用户通过。', '用户确认仅覆盖本预警素材与当前正式尺度预览，素材检查不代替实机验收。')
readme = readme.replace('用户确认本轮视觉后才打包manifest并标记授权。', '本预警已打包manifest并记录接入授权。')
readme = readme.split('## 接入说明（仅视觉，不另建技能时钟）')[0].rstrip() + '\n'
readme += '''
## 接入说明（仅视觉，不另建技能时钟）

manifest列10张表、33帧、13个动画，PNG最大宽864px、最大高96px。顶角、虚线从真实预警entry开始显示；光边、箭头和虚线按原生像素重复与尾段裁切，不能拉伸。底座/波纹以楼板格栅位置为中心，压力前锋与小蒸汽头共享同一前锋位置。

- 底座四帧是静态热档，不按400ms独立轮播：核心按实际预警进度选low/amber/yellow/white-hot，保持到真实阶段改变。各静态动画100ms只用于保持，不代表玩法时长。
- 波纹默认90ms/帧（6帧循环），压力升高时可按已通过预览逐渐到60ms/帧；蒸汽小头/弱漏气80ms/帧，碎屑60ms/帧，均随战斗时钟冻结。
- 使用真实warningMs。前锋在warningMs减最后200ms内线性爬升到真实柱顶，最后200ms包含在原倒计时内；开头80ms对已有光边、箭头、前锋和顶角作黄白换色/白闪，边缘最大内移4画布像素，不画白色填充块、不延迟喷发。
- 左光边注册点(0,96)，右镜像(12,96)；虚线右镜像(6,96)，顶角右镜像(24,0)。镜像坐标按x'=frameWidth-x，不只翻图片。底座(48,8)与波纹(72,24)对齐格栅地板点；前锋线(48,0)与小头(48,30)对齐前锋线位置；弱漏气(72,36)对齐楼板格栅；碎屑(24,96)对齐各自patch底部。
- 经过实际楼板后显示格栅微震和弱漏气；格栅相位是[0,1,0,-1,0,0]画布px、60ms/步，只移视觉件。强漏气、掀开/落回尚未批准。
- 普通混合normal；底座高热只改槽口，不提高整片金属亮度。保留预览的低整体透明度：光边0.46（白闪0.62），虚线0.32，顶角0.58（白闪0.70），主箭头0.38、插入纹0.12/0.22/0.32，薄前锋0.70（白闪0.78），小蒸汽0.60。预警须在自己的蒸汽/遮暗之上，不能被尘雾盖住。
- 纹理颜色由本包warning/pressure-heat/steam色板离散换档；边缘热色底部96px用黄白、再96px用暖橙、以上危险橙红。换色只改已有纹理像素，不用代码新增线或形状，不做平滑alpha渐变。
- 最多4柱，每柱最多6个碎屑patch×每patch3簇，满载最多72簇；粒子发射器0。重复边纹与箭头不算粒子。实际对象预算、并批、暂停、cancel/R/shutdown清理由核心统一处理，不能把预览覆盖检测当性能验收。

新增运行时素材来源：新做5项/改造5项/直接使用0项，详见上表和manifest.sources。每个源文件均保留于source/，不加载source、draft、tools。audio=[]，六类音效需求见audio-needs.md，由音频侧处理。

本次授权范围：只有当前分层压力预警及其中的小蒸汽头/弱漏气/碎屑。喷发柱、喷发前锋、强漏气、格栅掀回、侧向翻涌、顶团、冲击环、衰减、电梯底喷、玩家灼烧/减速/禁疗另做预览；不包含整招实机或平衡验收。已批准的PNG与GIF锁定，不运行旧制作脚本覆盖；新增修改须先另交预览。
'''
(ROOT / 'README.md').write_text(readme, encoding='utf-8')

# Prevent an old art-generation rerun from silently replacing approved files.
for name in ['make_pressure_graphics.py','make_pressure_steam.py','make_pressure_warning_preview.py','make_warning_preview.py']:
    path = ROOT / 'tools' / name
    code = path.read_text(encoding='utf-8')
    if 'Approved pressure telegraph is locked' in code:
        continue
    lines = code.splitlines(keepends=True)
    at = next(i for i,line in enumerate(lines) if line.startswith('ROOT') and 'parents[1]' in line)
    guard = "if (ROOT / 'manifest.json').exists():\n    raise RuntimeError('Approved pressure telegraph is locked; submit a new preview task before regenerating art.')\n"
    lines.insert(at+1, guard)
    path.write_text(''.join(lines), encoding='utf-8')

assert all(digest(path)==sha for path,sha in locked.items()), 'Approved pixels were changed'
print(json.dumps({'sheets':len(manifest['sheets']),'frames':sum(s['frameCount'] for s in manifest['sheets']),'animations':len(manifest['animations']),'draftAndGifHashesUnchanged':True,'authorization':manifest['authorization']},ensure_ascii=True))
