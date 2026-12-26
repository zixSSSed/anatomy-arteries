"""Blender: достаёт из Z-Anatomy выбранные детали, места прикрепления мышц, кожу и оси артерий.
blender --background --factory-startup --disable-autoexec Startup.blend --python 1_export_blender.py -- <raw_dir>"""
import bpy, sys, os, re, json
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import manifest as M
OUT = sys.argv[sys.argv.index('--') + 1]
os.makedirs(OUT, exist_ok=True)
objs = bpy.data.objects
missing = []

for o in objs:                       # толщину стенок не берём: нужна только наружная поверхность
    for m in o.modifiers:
        if m.type == 'SOLIDIFY': m.show_viewport = False
        if m.type == 'SUBSURF': m.levels = min(m.levels, 2)
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()

def mesh_of(name):
    o = objs.get(name)
    if o is None: missing.append(name); return None
    e = o.evaluated_get(dg); me = e.to_mesh()
    me.calc_loop_triangles()
    n = len(me.vertices); v = np.empty(n * 3, np.float64); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3)
    W = np.array(o.matrix_world); v = v @ W[:3, :3].T + W[:3, 3]
    t = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', t); t = t.reshape(-1, 3)
    mi = np.empty(len(me.loop_triangles), np.int32); me.loop_triangles.foreach_get('material_index', mi)
    if np.linalg.det(W[:3, :3]) < 0: t = t[:, ::-1]
    names = [m.name if m else '' for m in o.data.materials] or ['']
    second = np.array([1.0 if re.match(r'(Cartilage|Tendon)', n) else 0.0 for n in names])
    mask = second[np.clip(mi, 0, len(second) - 1)]
    e.to_mesh_clear()
    return v, t, mask

def patches(base):
    """точки начала (o) и прикрепления (e) мышцы"""
    res = {'o': [], 'e': []}
    for o in objs:
        m = re.match(r'^(.*)\.([oe])\d*r$', o.name)
        if m and m.group(1) == base and o.type == 'MESH':
            v = np.array([tuple(o.matrix_world @ p.co) for p in o.data.vertices]); res[m.group(2)].append(v)
    return {k: (np.concatenate(x) if x else np.zeros((0, 3))) for k, x in res.items()}

store, index = {}, []
def add(layer, chunk, base, side, name, extra=(), muscle=False):
    got = mesh_of(name)
    if got is None: return
    V, T, K = [got[0]], [got[1]], [got[2]]; E = [np.zeros(len(got[1]))]; off = len(got[0])
    for x in extra:
        g = mesh_of(x)
        if g is None: continue
        V.append(g[0]); T.append(g[1] + off); K.append(g[2]); E.append(np.ones(len(g[1]))); off += len(g[0])
    k = f'p{len(index)}'
    store[k + 'v'] = np.concatenate(V).astype(np.float32); store[k + 't'] = np.concatenate(T).astype(np.int32)
    store[k + 'k'] = np.concatenate(K).astype(np.uint8); store[k + 'e'] = np.concatenate(E).astype(np.uint8)
    if muscle:
        p = patches(base); store[k + 'o'] = p['o'].astype(np.float32); store[k + 'i'] = p['e'].astype(np.float32)
    index.append({'key': k, 'layer': layer, 'chunk': chunk, 'name': base, 'side': side, 'src': name, 'v': int(len(store[k + 'v'])), 't': int(len(store[k + 't']))})

for layer, table, merge in (('bone', M.BONES, M.MERGE), ('muscle', M.MUSCLES, {}), ('organ', M.ORGANS, M.ORGAN_MERGE)):
    for chunk, d in table.items():
        for b in d['pair']:
            ex = [x + '.r' if not x.endswith(('.r', '.l')) else x for x in merge.get(b, [])]
            add(layer, chunk, b, 'pair', b + '.r', ex, layer == 'muscle')
        for b in d['mid']:
            add(layer, chunk, b, 'mid', b, merge.get(b, []), layer == 'muscle')

# кожа: области тела с материалом кожи, из них складывается наружный контур
SK = re.compile(r'line|sulcus|groove|fossa antih|arch of foot|Eyebrow', re.I)
sv, st, so = [], [], 0
for o in sorted(objs, key=lambda o: o.name):
    if o.type != 'MESH' or len(o.data.vertices) <= 6 or not o.name.endswith('.r'): continue
    if not any(m and m.name.startswith('Skin') for m in o.data.materials) or SK.search(o.name): continue
    g = mesh_of(o.name); sv.append(g[0]); st.append(g[1] + so); so += len(g[0])
store['skinv'] = np.concatenate(sv).astype(np.float32); store['skint'] = np.concatenate(st).astype(np.int32)

# артерии: контрольные точки кривых
arts = []
AR = re.compile(r'arter|[Aa]ort|[Cc]oeliac trunk|[Bb]rachiocephalic trunk|[Tt]hyrocervical|[Cc]ostocervical|palmar arch|Plantar arch|anastomosis|temporal branch|occipital branch|arterial branch|angular gyrus|striate branches')
NO = re.compile(r'vein|venous|nerve|lung|pulmonary|kidney|plexus', re.I)
VE = re.compile(r'gastro-omental vein|[Ss]uperior thyroid vein|Lingual vein|Posterior auricular vein|Splenic vein|Submental vein|Middle colic vein|Superior mesenteric vein')
def curve(o):
    W = o.matrix_world; res = []
    for s in o.data.splines:
        if s.type == 'BEZIER':
            res.append({'bez': [[*(W @ p.handle_left), *(W @ p.co), *(W @ p.handle_right), p.radius * o.data.bevel_depth] for p in s.bezier_points], 'cyc': s.use_cyclic_u})
        else:
            res.append({'pts': [[*(W @ p.co.to_3d()), p.radius * o.data.bevel_depth] for p in s.points], 'cyc': s.use_cyclic_u})
    return res
veins = {}
for o in objs:
    if o.type != 'CURVE': continue
    if AR.search(o.name) and not NO.search(o.name): arts.append({'name': o.name, 'parent': o.parent.name if o.parent else None, 'splines': curve(o)})
    elif VE.search(o.name): veins[o.name] = curve(o)
json.dump({'arteries': arts, 'veins': veins}, open(os.path.join(OUT, 'curves.json'), 'w', encoding='utf-8'), ensure_ascii=False)
np.savez(os.path.join(OUT, 'parts.npz'), **store)
json.dump(index, open(os.path.join(OUT, 'parts.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print('EXPORT parts', len(index), 'verts', sum(p['v'] for p in index), 'tris', sum(p['t'] for p in index), 'arteries', len(arts), 'skin', store['skinv'].shape, store['skint'].shape)
print('MISSING', missing)
