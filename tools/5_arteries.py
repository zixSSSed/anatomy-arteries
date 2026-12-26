"""Этап 5. Артерии: раскладка атласных кривых по деталям сайта, недостающие ветви, дерево и путь крови от сердца.
python 5_arteries.py <raw_dir> <proc_dir>   ->   <proc_dir>/arteries.json, gut.npz
Координаты в миллиметрах: x - влево от тела, y - назад, z - вверх."""
import sys, json, re
import numpy as np
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation
from parts_io import Dense, loops
import meshlib as G
raw, proc = sys.argv[1], sys.argv[2]
C = json.load(open(raw + '/curves.json', encoding='utf-8')); AT = {a['name']: a['splines'] for a in C['arteries']}
D = Dense(proc); rng = np.random.default_rng(7); used = set()

def dense(P, step=0.6):
    """частая выборка по длине"""
    P = np.asarray(P, float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, :3], axis=0), axis=1))]
    if s[-1] < 1e-6: return P[:1]
    k = np.r_[True, np.diff(s) > 1e-9]; n = max(2, int(np.ceil(s[-1] / step)) + 1); u = np.linspace(0, s[-1], n)
    return np.stack([np.interp(u, s[k], P[k, c]) for c in range(P.shape[1])], 1)
def bez(name, i=0, rev=False):
    used.add((name, i)); out = []; b = AT[name][i].get('bez') or []
    if len(b) < 2: return None
    b = np.array(b)
    for a, c in zip(b[:-1], b[1:]):
        t = np.linspace(0, 1, 25)[:, None]; p0, p1, p2, p3 = a[3:6], a[6:9], c[0:3], c[3:6]
        q = (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t * t * p2 + t ** 3 * p3
        h = t * t * (3 - 2 * t); out.append(np.c_[q, a[9] + (c[9] - a[9]) * h])
    P = dense(np.concatenate(out) * 1000); return P[::-1] if rev else P
def spl(*pts):
    """плавная кривая через точки (x, y, z, радиус)"""
    P = np.array(pts, float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, :3], axis=0), axis=1) ** 0.7)]
    u = np.linspace(0, s[-1], max(30, len(P) * 24)); q = CubicSpline(s, P[:, :3], bc_type='natural')(u); return dense(np.c_[q, np.interp(u, s, P[:, 3])])
def smooth(P, k=9):
    if len(P) < k: return P
    w = np.hanning(k + 2)[1:-1]; w /= w.sum(); Q = P.copy()
    for c in range(P.shape[1]): Q[:, c] = np.convolve(np.pad(P[:, c], k // 2, mode='edge'), w, 'valid')
    Q[0], Q[-1] = P[0], P[-1]; return Q
def join(*a): return dense(np.concatenate(a))

class Surf:
    def __init__(s, *names, left=False):
        V, N = [], []
        for n in names:
            v, nr, _ = D.get(n, left); V.append(v); N.append(nr)
        s.v, s.n = np.concatenate(V), np.concatenate(N); s.t = cKDTree(s.v)
    def near(s, p):
        d, i = s.t.query(p, k=6); w = 1 / (d + 0.3); w /= w.sum(-1, keepdims=True)
        q = (s.v[i] * w[..., None]).sum(-2); n = (s.n[i] * w[..., None]).sum(-2); return q, n / (np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9)
    def lay(s, P, gap=0.4, a=0, b=None, k=11):
        """уложить участок кривой на поверхность"""
        P = P.copy(); b = len(P) if b is None else b; q, n = s.near(P[a:b, :3]); P[a:b, :3] = q + n * (P[a:b, 3:4] + gap); return smooth(P, k)
    def clear(s, P, gap=0.5, k=9):
        """вытолкнуть кривую наружу там, где она заходит в орган"""
        P = P.copy()
        for _ in range(4):
            q, n = s.near(P[:, :3]); d = ((P[:, :3] - q) * n).sum(1); need = P[:, 3] + gap - d; m = need > 0
            if not m.any(): break
            P[m, :3] += n[m] * need[m, None]; P = smooth(P, k)
        return P

A = {}                                   # id -> {'side','splines','variant'}
def put(id, side, splines, variant=''):
    sp = [s for s in splines if s is not None and len(s) > 1]
    if sp: A.setdefault((id, side), {'splines': [], 'variant': variant})['splines'] += sp
def both(id, *splines, variant=''):
    """правая ветвь и её зеркальная копия"""
    put(id, 'r', splines, variant); put(id, 'l', [s * [-1, 1, 1, 1] for s in splines], variant)
def take(id, *names, idx=None, side=None):
    """атласные кривые: имя без .r/.l берётся с обеих сторон"""
    for n in names:
        for sfx, sd in (('.r', 'r'), ('.l', 'l'), ('', side or '')):
            full = n + sfx
            if full not in AT: continue
            put(id, sd, [bez(full, i) for i in (idx if idx is not None else range(len(AT[full]))) if i < len(AT[full])])
def drop(*names):
    for n in names:
        for s in ('', '.r', '.l'):
            for i in range(len(AT.get(n + s, []))): used.add((n + s, i))

# ---------- аорта и её ветви ----------
take('aorta-ascendens', 'Ascending aorta'); take('arcus-aortae', 'Aortic arch'); take('aorta-thoracica', 'Thoracic aorta'); take('aorta-abdominalis', 'Abdominal aorta')
take('truncus-brachiocephalicus', 'Brachiocephalic trunk'); take('subclavia', 'Right subclavian artery', side='r'); take('subclavia', 'Left subclavian artery', side='l')
take('carotis-communis', 'Right common carotid artery', side='r'); take('carotis-communis', 'Left common carotid artery', side='l')
take('coronaria-dextra', 'Right coronary artery', 'Right inferolateral branch of right coronary artery'); take('coronaria-sinistra', 'Left coronary artery')
take('interventricularis-anterior', 'Anterior interventricular artery', 'Septal branches of anterior interventricular artery'); take('circumflexa-cordis', 'Circumflex artery of heart')
take('intercostales-posteriores', 'Posterior intercostal arteries', 'First posterior intercostal artery', 'Second posterior intercostal artery'); take('subcostalis', 'Subcostal artery')
take('phrenicae-superiores', 'Superior phrenic arteries'); take('phrenica-inferior', 'Inferior phrenic artery'); take('suprarenales', 'Inferior suprarenal artery')
take('renalis', 'Right renal artery', side='r'); take('renalis', 'Left renal artery', side='l'); take('renalis', 'Anterior branch of renal artery', 'Posterior branch of renal artery')
take('testicularis', 'Right testicular artery', side='r'); take('testicularis', 'Left testicular artery', side='l'); drop('Right testicular artery'); drop('Left testicular artery')
take('lumbales', 'Lumbar arteries'); take('sacralis-mediana', 'Median sacral artery')
take('mesenterica-inferior', 'Inferior mesenteric artery'); take('colica-sinistra', 'Left colic artery', 'Ascending branch of left colic artery', 'Descending branch of left colic artery'); take('sigmoideae', 'Sigmoid arteries'); take('rectalis-superior', 'Superior anorectal artery')
take('iliaca-communis', 'Common iliac artery'); take('iliaca-externa', 'External iliac artery'); take('iliaca-interna', 'Internal iliac artery', 'Anterior division of internal iliac artery', 'Posterior division of internal iliac artery')
take('iliolumbalis', 'Iliolumbar artery', 'Iliacus branch of iliolumbar artery', 'Lumbar branch of iliolumbar artery', 'Spinal branch of iliolumbar artery')
take('obturatoria', 'Obturator artery'); take('glutea-superior', 'Superior gluteal artery'); take('glutea-inferior', 'Inferior gluteal artery'); take('pudenda-interna', 'Internal pudendal artery', 'Deep artery of penis', 'Dorsal artery of penis'); take('epigastrica-inferior', 'Inferior epigastric artery')
# ---------- шея и голова ----------
take('carotis-externa', 'External carotid artery'); take('carotis-interna', 'Internal carotid artery'); take('vertebralis', 'Vertebral artery')
take('facialis', 'Facial artery'); take('angularis', 'Angular artery'); take('submentalis', 'Submental artery'); take('labialis-superior', 'Superior labial artery'); take('labialis-inferior', 'Inferior labial artery')
take('occipitalis', 'Occipital artery'); take('pharyngea-ascendens', 'Ascending pharyngeal artery'); take('transversa-faciei', 'Transverse facial artery')
take('maxillaris', 'Maxillary artery', idx=[0]); take('meningea-media', 'Middle meningeal artery', 'Accessory branch of middle meningeal artery')
take('alveolaris-inferior', 'Inferior alveolar artery', 'Mental branch of inferior alveolar artery', 'Mylohyoid branch of inferior alveolar artery'); take('temporales-profundae', 'Anterior deep temporal artery', 'Posterior deep temporal artery')
take('buccalis', 'Buccal artery'); take('infraorbitalis', 'Infra-orbital artery'); take('alveolaris-superior-posterior', 'Posterior superior alveolar artery'); take('alveolaris-superior-posterior', 'Maxillary artery', idx=range(1, 9))
take('palatina-descendens', 'Descending palatine artery', 'Greater palatine artery'); take('sphenopalatina', 'Posterior lateral nasal branches of sphenopalatine artery.', 'Posterior septal branches of sphenopalatine artery'); drop('Artery of pterygoid canal')
take('temporalis-superficialis', 'Superficial temporal artery', idx=[0, 1, 2, 3, 7, 8, 9, 10, 11, 12, 13]); take('temporalis-superficialis', 'Frontal branch of superficial temporal artery')
take('ophthalmica', 'Ophthalmic artery', 'Lacrimal artery', 'Anterior ethmoidal artery', 'Posterior ethmoidal artery'); take('supraorbitalis', 'Supra-orbital artery'); take('supratrochlearis', 'Supratrochlear artery')
drop('Central retinal artery', 'Short posterior ciliary arteries', 'Long posterior ciliary arteries', 'Anterior septal branches of anterior ethmoidal artery', 'Septal branches of posterior ethmoidal artery')
take('truncus-thyrocervicalis', 'Thyrocervical trunk'); take('thyroidea-inferior', 'Inferior thyroid artery'); take('suprascapularis', 'Suprascapular artery')
take('transversa-colli', 'Transverse cervical artery', '(Deep branch of transverse cervical artery)', '(Superficial branch of transverse cervical artery)')
take('truncus-costocervicalis', 'Costocervical trunk', 'Supreme intercostal artery'); take('cervicalis-profunda', 'Deep cervical artery')
take('thoracica-interna', 'Internal thoracic artery'); take('epigastrica-superior', 'Superior epigastric artery'); take('musculophrenica', 'Musculophrenic artery')
take('cerebri-anterior', 'Anterior cerebral artery', 'Pericallosal artery', 'Callosomarginal artery', 'Frontal branches of callosomarginal artery', 'Orbitofrontal branches of anterior cerebral artery')
take('cerebri-media', 'Middle cerebral artery (M1-segment)', 'Middle cerebral artery (M3 segment)', 'Middle cerebral artery (M3-segment)', 'Insular branches of middle cerebral artery (M2)', 'Insular branches of middle cerebral artery (M2-segment)', 'Parietal branches of middle cerebral artery',
     'Temporal branches of middle cerebral artery', 'Prefrontal artery', 'Lateral frontobasal artery', 'Artery of central sulcus', 'Artery of precentral sulcus', 'Postcentral arterial branch', 'Posterior parietal artery', 'Branch to angular gyrus', 'Temporo-occipital branch', 'Anterior temporal branch', 'Posterior temporal branch')
take('cerebri-media', 'Proximal lateral striate branches', 'Distal lateral striate branches')
take('cerebri-posterior', 'Posterior cerebral artery', 'Parieto-occipital artery', 'Medial occipital artery', 'Lateral occipital artery'); take('communicans-posterior', 'Posterior communicating artery')
take('basilaris', 'Basilar artery', 'Medial pontine branches of basilar artery', 'Lateral pontine branches of basilar artery'); take('cerebelli', 'Superior cerebellar artery', 'Anterior inferior cerebellar artery', 'Posterior inferior cerebellar artery'); take('spinalis-anterior', 'Anterior spinal artery')
# ---------- рука ----------
take('axillaris', 'Axillary artery'); take('brachialis', 'Brachial artery'); take('thoracica-lateralis', 'Lateral thoracic artery'); take('subscapularis', 'Subscapular artery'); take('thoracodorsalis', 'Thoracodorsal artery'); take('circumflexa-scapulae', 'Circumflex scapular artery')
take('circumflexa-humeri-anterior', 'Anterior circumflex humeral artery'); take('circumflexa-humeri-posterior', 'Posterior circumflex humeral artery'); take('profunda-brachii', 'Deep brachial artery'); take('collateralis-media', 'Middle collateral artery'); take('collateralis-radialis', 'Radial collateral artery')
take('collateralis-ulnaris-superior', 'Superior ulnar collateral artery'); take('collateralis-ulnaris-inferior', 'Inferior ulnar collateral artery'); take('recurrens-ulnaris', '(Ulnar recurrent artery)'); take('recurrens-interossea', 'Recurrent interosseous artery')
take('radialis', 'Radial artery'); take('ulnaris', 'Ulnar artery'); take('interossea-communis', 'Common interosseous artery'); take('interossea-posterior', 'Posterior interosseous artery'); take('rami-carpales', 'Palmar carpal branch of radial artery', 'Dorsal carpal branch of ulnar artery', 'Dorsal carpal anastomosis')
take('arcus-palmaris-profundus', 'Deep palmar arch'); take('arcus-palmaris-superficialis', 'Superficial palmar arch'); take('digitales-palmares-communes', 'Common palmar digital arteries'); take('digitales-palmares-propriae', 'Proper palmar digital arteries', idx=range(2, 10))
take('metacarpales-palmares', 'Palmar metacarpal arteries'); take('metacarpales-dorsales', 'Dorsal metacarpal arteries'); take('digitales-dorsales-manus', 'Dorsal digital arteries of hand')
# ---------- нога ----------
take('femoralis', 'Femoral artery'); take('profunda-femoris', 'Deep femoral artery'); take('circumflexa-femoris-lateralis', 'Lateral circumflex femoral artery', 'Descending branch of lateral circumflex femoral artery'); put('circumflexa-femoris-lateralis', 'r', [bez('Descending branch of lateral circumflex femoral artery', 0)]) if ('circumflexa-femoris-lateralis', '') in A else None
A.pop(('circumflexa-femoris-lateralis', ''), None)
take('circumflexa-femoris-medialis', 'Medial circumflex femoral artery'); take('perforans-prima', 'Perforating femoral arteries', idx=[0]); take('perforantes', 'Perforating femoral arteries', idx=[1, 2, 3])
take('epigastrica-superficialis', 'Superficial epigastric artery'); take('pudendae-externae', 'Superficial external pudendal artery', 'Deep external pudendal artery')
take('descendens-genus', 'Superior medial genicular artery', idx=[0]); take('ramus-articularis', 'Superior medial genicular artery', idx=[1]); take('superior-medialis-genus', 'Superior medial genicular artery', idx=[2])
take('superior-lateralis-genus', 'Superior lateral genicular artery'); take('inferior-lateralis-genus', 'Inferior lateral genicular artery'); take('inferior-medialis-genus', 'Inferior medial genicular artery'); take('media-genus', 'Middle genicular artery'); take('rete-articulare-genus', 'Patellar anastomosis')
take('poplitea', 'Popliteal artery'); take('tibialis-anterior', 'Anterior tibial artery'); take('tibialis-posterior', 'Posterior tibial artery', 'Calcaneal branches of posterior tibial artery'); take('fibularis', 'Fibular artery', 'Calcaneal branches of fibular artery')
take('dorsalis-pedis', 'Dorsalis pedis artery'); take('tarsalis-lateralis', 'Lateral tarsal artery'); take('arcuata', 'Arcuate artery'); take('metatarsales-dorsales', 'Dorsal metatarsal arteries'); take('digitales-dorsales-pedis', 'Dorsal digital arteries of foot')
take('plantaris-medialis', 'Medial plantar artery', 'Superficial branch of medial plantar artery'); take('plantaris-lateralis', 'Lateral plantar artery'); take('arcus-plantaris', 'Plantar arch', 'Deep plantar artery'); take('metatarsales-plantares', 'Plantar metatarsal arteries', 'Perforating branches of plantar metatarsal arteries'); take('digitales-plantares', 'Common plantar digital arteries', 'Proper plantar digital arteries')

# ---------- недостающие ветви шеи ----------
thy = Surf('Thyroid gland')
st = spl((-32.5, -2.5, 1498, 1.05), (-31, -8.5, 1502.5, 1.05), (-28, -14, 1500.5, 1.0), (-25.5, -14.5, 1494, .95), (-22.6, -11.4, 1488.2, .9))
ant = thy.lay(spl((-22.6, -11.4, 1488.2, .7), (-20, -18, 1482, .65), (-16.5, -25, 1475, .6), (-11, -31, 1468, .5), (-3, -36, 1463, .3)), .2, a=6); pos_ = thy.lay(spl((-22.6, -11.4, 1488.2, .6), (-23, -5, 1482, .55), (-21, -1, 1473, .45), (-17, -2, 1463, .28)), .2, a=6)
mid = thy.lay(spl((-20.8, -17, 1482.5, .42), (-22, -17, 1475, .4), (-20, -19, 1467, .32), (-15, -22, 1461, .2)), .15, a=4)
both('thyroidea-superior', st, ant, pos_, mid, spl((-29.6, -12.3, 1501.6, .6), (-24, -19, 1500, .55), (-18, -25, 1497.5, .5), (-13.5, -29.5, 1496, .35)))
both('lingualis', spl((-33.5, -4, 1511, 1.2), (-30.5, -9, 1515, 1.2), (-26.5, -13, 1514, 1.15), (-21.5, -18.5, 1511.5, 1.1), (-15.5, -27, 1512.5, 1.0), (-11, -37, 1514.5, .95), (-8, -49, 1519, .85), (-6, -61, 1525, .65), (-4.5, -71, 1530, .35)),
     spl((-14.3, -30, 1513, .7), (-15.5, -41, 1508.5, .65), (-14, -53, 1508, .55), (-9.5, -63, 1510, .35)), spl((-16.5, -25.5, 1512.4, .5), (-13.5, -27.5, 1521, .45), (-10.5, -30, 1531, .25)), spl((-13, -33, 1513.5, .45), (-11.5, -37, 1523, .4), (-9, -41, 1532, .22)))
for sd, sg in (('r', 1), ('l', -1)):
    b = bez(f'Superficial temporal artery.{sd}', 4); k = int(np.argmin(np.linalg.norm(b[:, :3] - [-67 * sg, 15, 1576], axis=1))); root = spl((-42, -4, 1555, 1.1), (-47, .5, 1560, 1.1), (-54, 4, 1566, 1.05), (-61.5, 8.5, 1572, 1.0), (-67, 15, 1576, .95)) * [sg, 1, 1, 1]
    put('auricularis-posterior', sd, [smooth(join(root, b[k + 2:]), 9), bez(f'Superficial temporal artery.{sd}', 5), bez(f'Superficial temporal artery.{sd}', 6)])
take('thoracoacromialis', 'Thoraco-acromial artery', 'Pectoral branches of thoraco-acromial artery')
sh = Surf('Clavicle', 'Scapula', 'Humerus')
both('thoracoacromialis', sh.clear(spl((-95, -4, 1396, 1.2), (-107, -8, 1401, 1.1), (-122, -3, 1408, 1.0), (-138, 9, 1416, .9), (-152, 19, 1424.5, .7), (-164, 31, 1423, .4)), .6),
     spl((-95, -4, 1396, 1.2), (-108, -14, 1391, 1.1), (-121, -21, 1380, 1.0), (-132, -25, 1364, .9), (-141, -27, 1345, .75), (-150, -26, 1324, .4)), sh.clear(spl((-95, -4, 1396, .8), (-88, -10, 1399, .75), (-77, -20, 1399, .65), (-63, -31, 1397.5, .55), (-49, -39, 1396, .35)), .6))
# ---------- артерия большого пальца ----------
th = Surf('First metacarpal bone', 'Proximal phalanx of first finger of hand', 'Distal phalanx of first finger of hand')
for sd, sg in (('r', 1), ('l', -1)):
    s1 = bez(f'Proper palmar digital arteries.{sd}', 1); s0 = bez(f'Proper palmar digital arteries.{sd}', 0); m = np.array([sg, 1, 1, 1])
    i = int(np.argmin(np.linalg.norm(s1[:, :3] - [-294 * sg, -32, 827], axis=1))); f = int(np.argmin(np.linalg.norm(s1[:, :3] - [-305 * sg, -42, 812], axis=1))); j = int(np.argmin(np.linalg.norm(s0[:, :3] - [-325 * sg, -67, 792], axis=1)))
    root = spl((-285.5, -25, 834.5, 1.15), (-288, -30, 830.5, 1.15), (-294, -32, 827, 1.1)) * m; tr = smooth(join(root, np.c_[s1[i + 2:, :3], np.interp(np.arange(len(s1) - i - 2), [0, len(s1) - i - 3], [1.1, .3])]), 9)
    cr = th.clear((spl((-304.5, -41, 813, .95), (-307, -50, 812, .9), (-313, -57, 808, .85), (-320, -63, 801, .8), (-325, -67, 792, .7)) * m) * m, .5) * m
    put('princeps-pollicis', sd, [tr, smooth(join(cr, np.c_[s0[j + 2:, :3], np.linspace(.7, .28, len(s0) - j - 2)]), 7)])
# ---------- глубокая артерия, огибающая подвздошную кость ----------
hip = Surf('Hip bone')
both('circumflexa-ilium-profunda', hip.clear(spl((-53, -20, 908, 1.4), (-60, -32, 915, 1.35), (-75, -43, 927, 1.3), (-93, -50, 939, 1.25), (-107, -51, 951, 1.2), (-114, -45, 962, 1.1), (-117, -35, 973, 1.0), (-118, -24, 982, .9), (-116, -13, 990, .8), (-111, -2, 997, .7), (-104, 8, 1002, .5), (-96, 17, 1005, .3)), .5),
     spl((-109, -50.5, 953, .8), (-109, -57, 972, .75), (-106, -62, 996, .55), (-103, -65, 1020, .3)))

# ---------- желудок ----------
stv, stn, stt = D.get('Stomach')
def fill_window():
    """закрыть вырезанное в атласе окно: убрать повреждённый край и продолжить стенку гладкой поверхностью"""
    from scipy.interpolate import RBFInterpolator
    L = max((l for l in loops(stt)), key=lambda l: np.linalg.norm(stv[l] - stv[l].mean(0), axis=1).mean()); c = stv[L].mean(0); r = np.linalg.norm(stv[L] - c, axis=1).mean()
    d = np.linalg.norm(stv - c, axis=1); front = stn[:, 1] < .25
    n0 = stn[(d > r * 1.45) & (d < r * 1.9) & front].mean(0); n0 /= np.linalg.norm(n0); e1 = np.cross(n0, [0, 0, 1]); e1 /= np.linalg.norm(e1); e2 = np.cross(n0, e1); loc = lambda P: np.stack([(P - c) @ e1, (P - c) @ e2, (P - c) @ n0], 1)
    q = loc(stv); rr = np.hypot(q[:, 0], q[:, 1]); dx = ((stv - c) - ((stv - c) @ n0)[:, None] * n0)[:, 0] / (rr + 1e-6); lim = r * (1.08 + .3 * np.clip((dx + .75) / .6, 0, 1)); bad = (rr < lim) & front; T = stt[~bad[stt].any(1)]
    l2 = max(loops(T), key=lambda l: -np.linalg.norm(stv[l].mean(0) - c)); n = len(l2); R = 16
    ann = np.where((rr >= lim) & (rr < lim + r * .75) & (stn @ n0 > .3))[0]; ann = ann[:: max(1, len(ann) // 700)]; f = RBFInterpolator(q[ann, :2], q[ann, 2], kernel='thin_plate_spline', smoothing=.6, degree=1)
    V = [stv]; idx = [l2]; o = len(stv); ql = loc(stv[l2]); hb = ql[:, 2] - f(ql[:, :2])
    for k in range(1, R + 1):
        w = 1 - k / (R + 1); uv = ql[:, :2] * w; h = f(uv) + hb * w ** 6; V.append(c + uv[:, :1] * e1 + uv[:, 1:] * e2 + h[:, None] * n0); idx.append(np.arange(o, o + n)); o += n
    h0 = f(np.zeros((1, 2)))[0]; V.append((c + h0 * n0)[None]); T = [T]
    for a_, b_ in zip(idx[:-1], idx[1:]):
        a2, b2 = np.roll(a_, -1), np.roll(b_, -1); T += [np.stack([a_, b_, a2], 1), np.stack([a2, b_, b2], 1)]
    T.append(np.stack([idx[-1], np.full(n, o), np.roll(idx[-1], -1)], 1)); V = np.concatenate(V); new = np.concatenate(T[1:])
    nn = np.cross(V[new[:, 1]] - V[new[:, 0]], V[new[:, 2]] - V[new[:, 0]]).sum(0); new = new if nn @ n0 > 0 else new[:, ::-1]; T = np.concatenate([T[0], new])
    use = np.unique(T); m = np.full(len(V), -1); m[use] = np.arange(len(use)); V, T = V[use], m[T]; return V, G.normals(V, T), T
SV, SN, ST = fill_window()
class SSurf(Surf):
    def __init__(s, v, n): s.v, s.n, s.t = v, n, cKDTree(v)
gs = SSurf(SV, SN)
take('truncus-coeliacus', 'Coeliac trunk'); take('hepatica-communis', 'Common hepatic artery'); take('hepatica-propria', 'Proper hepatic artery'); drop('Left gastric artery', 'Gastroduodenal artery', 'Anterior inferior pancreaticoduodenal artery', 'Inferior pancreaticoduodenal artery', 'Middle colic artery')
def curv(pts, r0, r1, gap):   # линия вдоль кривизны желудка
    P = spl(*[(x, y, z, 1) for x, y, z in pts]); P[:, 3] = np.linspace(r0, r1, len(P)); return gs.lay(P, gap, k=21)
less = [(-15, -52, 1146), (-4, -56, 1146), (6, -58, 1149), (15, -57, 1153), (21, -54, 1158), (25, -50, 1165), (25, -45, 1172), (21, -38, 1180), (16, -30, 1187)]
lc = curv([(x - 2, y - 6, z + 1) for x, y, z in less], 1, 1, 2.0); cut = int(len(lc) * .47); rg = lc[:cut].copy(); rg[:, 3] = np.linspace(.85, .5, len(rg)); lg = lc[cut:][::-1].copy(); lg[:, 3] = np.linspace(1.35, .5, len(lg))
right_gastric = join(spl((-31.5, -63.5, 1156.5, .95), (-28, -60, 1151, .95), (-22, -55, 1148, .9), tuple(rg[0, :3]) + (.85,)), rg[2:]); left_gastric = join(spl((6.5, -33, 1157, 2.4), (8.5, -37.5, 1165, 1.9), (10.5, -37, 1175, 1.7), (12.5, -33, 1184, 1.55), tuple(lg[0, :3]) + (1.35,)), lg[2:])
great = [(-20, -60, 1117), (-12, -68, 1111), (0, -74, 1105), (14, -78, 1101), (30, -79, 1100), (46, -78, 1103), (60, -75, 1108), (73, -71, 1115), (84, -64, 1124), (92, -54, 1134), (98, -42, 1144)]
gc = curv(great, 1, 1, 3.2); cut = int(len(gc) * .52); rge = gc[:cut + 8].copy(); rge[:, 3] = np.linspace(1.35, .7, len(rge)); lge = gc[cut - 8:][::-1].copy(); lge[:, 3] = np.linspace(1.25, .65, len(lge))
GDA = Surf('Duodenum').clear(spl((-21, -60, 1147, 1.8), (-23, -51, 1148, 1.8), (-26.5, -41, 1144, 1.75), (-29, -36.5, 1134, 1.7), (-30, -36.5, 1123, 1.6), (-30, -42, 1115.5, 1.5)), .4)
put('gastroduodenalis', '', [GDA]); e = GDA[-1]
put('gastroomentalis-dextra', '', [join(spl(tuple(e[:3]) + (1.35,), (-28.5, -50, 1114.5, 1.35), (-25, -56.5, 1114.5, 1.35), tuple(rge[0, :3]) + (1.35,)), rge[2:])])
put('gastrica-dextra', '', [right_gastric]); put('gastrica-sinistra', '', [left_gastric, spl((12.3, -33.3, 1183.5, .8), (9, -25, 1191, .7), (6.5, -20, 1201, .55), (5, -16, 1213, .3))])
take('lienalis', 'Splenic artery', idx=[0]); take('rami-lienales', 'Splenic artery', idx=range(1, 7))
put('gastroomentalis-sinistra', '', [join(spl((83.5, 1.5, 1158, 1.25), (89, -8, 1153, 1.25), (94, -20, 1148, 1.25), tuple(lge[0, :3]) + (1.25,)), lge[2:])])
def grow(sf, start, d, n, r0, r1, gap=.1, step=2.0, wob=.28, fork=.2, depth=0):
    """ветвление по поверхности органа"""
    p = np.array(start, float); d = np.array(d, float); P = [np.r_[p, r0]]; out = []
    for k in range(n):
        q, nr = sf.near(p); d = d - nr * (d @ nr); d /= np.linalg.norm(d) + 1e-9; sd = np.cross(nr, d); a = rng.normal(0, wob); d = d * np.cos(a) + sd * np.sin(a)
        r = r0 + (r1 - r0) * (k + 1) / n; q, nr = sf.near(p + d * step); p = q + nr * (r + gap); P.append(np.r_[p, r])
        if depth < 2 and k > 1 and rng.random() < fork and n - k > 3:
            sg = rng.choice([-1, 1]); a = sg * rng.uniform(.5, .95); out += grow(sf, p, d * np.cos(a) + np.cross(nr, d) * np.sin(a), max(3, int((n - k) * .7)), r * .85, r1, gap, step, wob, fork, depth + 1)
    return [smooth(dense(P), 5)] + out
def feather(sf, line, id, every, target, n, r0, r1, faces=(-1, 1), a=.06, b=.94):
    """желудочные ветви от дуги на переднюю и заднюю стенки"""
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line[:, :3], axis=0), axis=1))]
    for s in np.arange(L[-1] * a, L[-1] * b, every):
        for face in faces:
            i = int(np.searchsorted(L, s + rng.uniform(-.25, .25) * every)); i = min(max(i, 1), len(line) - 2); p = line[i, :3]; d = np.array(target) - p; d /= np.linalg.norm(d); d = d + np.array([0, face * .9, 0])
            put(id, '', grow(sf, p, d, int(n * rng.uniform(.75, 1.2)), r0, r1))
feather(gs, rg, 'gastrica-dextra', 6.5, (10, -85, 1112), 13, .46, .12); feather(gs, lg, 'gastrica-sinistra', 5.6, (85, -75, 1168), 25, .55, .12)
feather(gs, rge, 'gastroomentalis-dextra', 6.5, (18, -70, 1155), 15, .46, .12); feather(gs, lge, 'gastroomentalis-sinistra', 6, (45, -80, 1185), 22, .5, .12)
for a_, b_ in (((85, 9, 1163), (99, -14, 1180)), ((83.5, 14, 1166.5), (98, -4, 1192)), ((80, 16, 1168.5), (92, 6, 1206)), ((81, 10.5, 1165), (80, 12, 1214)), ((79.5, 12, 1167), (66, 13, 1220))):
    q, nr = gs.near(np.array(b_, float)); m_ = (np.array(a_) + q) / 2 + nr * 5; put('gastricae-breves', '', [spl(tuple(a_) + (.7,), tuple(m_) + (.65,), tuple(q + nr * .8) + (.55,))]); put('gastricae-breves', '', grow(gs, q + nr * .7, np.array([60, -20, 1200]) - q + np.array([0, 0, 12]), 10, .5, .12))
pan = Surf('Pancreas'); r_ = lambda P: pan.lay(P, .3, a=8, k=13)
sup = r_(spl(tuple(e[:3]) + (1.05,), (-35, -42, 1110, 1.0), (-40.5, -38, 1101, .9), (-43, -36, 1092, .8), (-41, -37, 1084, .65)))
sup2 = spl(tuple(GDA[int(len(GDA) * .72), :3]) + (.9,), (-34, -28, 1122, .85), (-39, -20, 1111, .75), (-41, -17, 1099, .65), (-38, -18, 1088, .5))
put('pancreaticoduodenalis-superior', '', [sup, pan.clear(sup2, .3)])
inf = pan.lay(spl((-2.5, -36.5, 1103, 1.05), (-9, -43, 1097, 1.0), (-18, -44, 1089, .9), (-28, -42, 1082.5, .8), (-37, -39, 1081.5, .7), (-41, -37, 1084, .65)), .3, a=14, k=13); inf2 = pan.clear(spl((-7, -41.5, 1098.5, .8), (-13, -28, 1093, .75), (-23, -19, 1086, .65), (-32, -17, 1084, .55), (-38, -18, 1088, .5)), .3)
put('pancreaticoduodenalis-inferior', '', [inf, inf2])

# ---------- кишечник ----------
take('mesenterica-superior', 'Superior mesenteric artery', idx=[0]); take('jejunales', 'Superior mesenteric artery', idx=range(3, 8)); take('ileales', 'Superior mesenteric artery', idx=[1, 2]); A[('jejunales', '')]['variant'] = 'body'; A[('ileales', '')]['variant'] = 'body'
take('colica-dextra', 'Right colic artery'); take('ileocolica', 'Ileocolic artery', 'Colic branch of ileocolic artery', 'Ileal branch of ileocolic artery'); take('appendicularis', 'Appendicular artery'); take('marginalis', 'Marginal artery')
TV, TN, TT = D.get('Transverse colon'); Rend = np.array([-74.5, -28.2, 1097.2]); Lend = np.array([83.7, -21.4, 1112.7]); ax = (Lend - Rend) / np.linalg.norm(Lend - Rend)
from scipy import sparse; from scipy.sparse.linalg import spsolve
_l = sorted(loops(TT), key=lambda l: TV[l].mean(0)[0]); _u, _ = G.edges(TT); _n = len(TV); _A = sparse.coo_matrix((np.ones(len(_u) * 2), (np.r_[_u[:, 0], _u[:, 1]], np.r_[_u[:, 1], _u[:, 0]])), (_n, _n)).tocsr(); _L = sparse.diags(np.asarray(_A.sum(1)).ravel()) - _A
_f = np.zeros(_n, bool); _f[_l[0]] = _f[_l[-1]] = True; _h = np.zeros(_n); _h[_l[-1]] = 1; _h[~_f] = spsolve(_L[~_f][:, ~_f].tocsc(), -_L[~_f][:, _f] @ _h[_f])
_t = np.linspace(0, 1, 26); _c = np.array([(TV * np.exp(-((_h - t) / .022) ** 2)[:, None]).sum(0) / np.exp(-((_h - t) / .022) ** 2).sum() for t in _t]); _c = smooth(np.c_[_c, _t], 5)[:, :3]
_m = Rend + Rotation.from_rotvec(ax * np.radians(-92)).apply(_c - Rend); _e = np.clip(np.minimum(_t, 1 - _t) / .1, 0, 1); _e = (_e * _e * (3 - 2 * _e))[:, None]; _m = _c * (1 - _e) + _m * _e; _m = smooth(np.c_[_m, _t], 5)[:, :3]
_cs, _ms = CubicSpline(_t, _c), CubicSpline(_t, _m); _c0, _m0 = _cs(_h), _ms(_h); _T0, _T1 = _cs(_h, 1), _ms(_h, 1); _T0 /= np.linalg.norm(_T0, axis=1, keepdims=True); _T1 /= np.linalg.norm(_T1, axis=1, keepdims=True)
_x = np.cross(_T0, _T1); _si = np.linalg.norm(_x, axis=1); _an = np.arctan2(_si, (_T0 * _T1).sum(1)); _w = np.clip(np.minimum(_h, 1 - _h) / .09, 0, 1); _w = _w * _w * (3 - 2 * _w); _R = Rotation.from_rotvec(_x / (_si[:, None] + 1e-9) * (_an * _w)[:, None])
LV = _m0 + _R.apply(TV - _c0); LN = G.normals(LV, TT); LN *= np.sign((LN * _R.apply(TN)).sum()); col = SSurf(LV, LN)
print('поднятая ободочная', LV.min(0).round(), LV.max(0).round(), 'середина', LV[np.abs(LV[:, 0] - 5) < 4].mean(0).round())
acs = Surf('Ascending colon')
mcR = spl((-3.5, -39.5, 1100, 1.5), (-3, -45, 1113, 1.45), (-3, -46, 1122, 1.4), (-14, -44, 1127.5, 1.15), (-32, -40, 1126, 1.05), (-49, -34, 1116, .95), (-58, -30, 1102, .9), (-61, -27, 1089, .85)); mcL = spl((-3, -46, 1121, 1.2), (8, -46, 1129, 1.15), (26, -43, 1131, 1.05), (44, -37, 1127, .95), (56, -29, 1117, .9), (62, -21, 1105, .85), (63, -15, 1093, .8))
put('colica-media', '', [mcR, mcL], 'gut')
nat = spl((-3.5, -39.5, 1100, 1.5), (-5, -53, 1096, 1.4), (-4, -62, 1090, 1.3)); put('colica-media-body', '', [nat, spl((-4, -62, 1090, 1.05), (-22, -58, 1092, 1.0), (-42, -45, 1096, .9), (-57, -33, 1096, .8), (-61, -27, 1089, .75)), spl((-4, -62, 1090, 1.05), (18, -60, 1092, 1.0), (42, -46, 1099, .9), (57, -30, 1101, .8), (63, -15, 1093, .75))], 'body')
def recta(line, sf, id, every, r=.38, mx=40, variant='gut', a=.03, b=.98):
    """прямые сосуды от краевой дуги к стенке кишки"""
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line[:, :3], axis=0), axis=1))]
    for s in np.arange(L[-1] * a, L[-1] * b, every):
        i = min(int(np.searchsorted(L, s)), len(line) - 1); p = line[i, :3]; q, n = sf.near(p); d = np.linalg.norm(q - p)
        if d > mx or d < 1.5: continue
        m = (p + q) / 2 + n * d * .05 + rng.normal(0, .5, 3); put(id, '', [spl(tuple(p) + (r,), tuple(m) + (r * .9,), tuple(q + n * .2) + (r * .8,))], variant)
        for sg in (-1, 1): put(id, '', grow(sf, q + n * .25, -n + sg * np.cross(n, (q - p) / d) * .9 + (q - p) / d * .5, 5, r * .7, .1, step=1.8, fork=.12), variant)
recta(mcR[40:], col, 'colica-media', 6.5); recta(mcL[12:], col, 'colica-media', 6.5)
rc = A[('colica-dextra', '')]['splines']; recta(rc[0][int(len(rc[0]) * .55):], acs, 'colica-dextra', 6, variant=''); ic = A[('ileocolica', '')]['splines']; recta(ic[1][int(len(ic[1]) * .35):], acs, 'ileocolica', 6, variant='')
# расправленная тонкая кишка: рамка с петлями вокруг брыжейки
ctr = np.array([4.0, -47.0, 1027.0]); rx, rz = 90.0, 84.0; A0, A1 = np.radians(46), np.radians(-150)
def frame(a): return ctr + np.stack([rx * np.cos(a), 0 * a, rz * np.sin(a)], -1)
fa = np.linspace(A0, A1, 4000); fl = np.r_[0, np.cumsum(np.linalg.norm(np.diff(frame(fa), axis=0), axis=1))]
NM = 9; q_ = np.linspace(0, NM, 6000); om = 1.72 * np.clip(np.minimum(q_, NM - q_) / .5, 0, 1) ** .6; th_ = om * np.cos(2 * np.pi * q_); du = np.cumsum(np.cos(th_)); dv = np.cumsum(np.sin(th_)); k_ = fl[-1] / du[-1]; du = du * k_; dv = (dv - np.interp(q_, np.arange(0, NM + 1), np.interp(np.arange(0, NM + 1), q_, dv))) * k_; dv -= np.median(dv)
a_ = np.interp(du, fl, fa); mean = frame(a_); out_ = np.stack([np.cos(a_) * rz, 0 * a_, np.sin(a_) * rx], 1); out_ /= np.linalg.norm(out_, axis=1, keepdims=True); mean = mean + out_ * dv[:, None]; mean[:, 1] += 4.5 * np.sin(2 * np.pi * q_ * .5 + .4)
print('петли: размах', dv.min().round(1), dv.max().round(1), 'длина', (np.linalg.norm(np.diff(mean, axis=0), axis=1).sum()).round())
rad = np.interp(np.linspace(0, 1, len(mean)), [0, .42, .55, 1], [8.8, 8.4, 7.3, 6.8]); m0, m1 = mean[60], mean[-60]
head = spl((24.9, -40, 1086.5, 8), (27, -43, 1078, 8.2), (36, -47, 1071.5, 8.4), (47, -48.5, 1075, 8.6), (55, -48, 1083, 8.7), tuple(m0) + (8.8,)); tail = spl(tuple(m1) + (6.8,), (-86, -41, 972, 6.6), (-90, -33, 966, 6.4), (-84, -26, 965, 6.2), (-77, -22, 966, 6))
bowel = join(head[:-1], np.c_[mean, rad][61:-60], tail[1:]); bowel = smooth(dense(bowel, 1.0), 13); half = int(len(bowel) * .45)
bt = cKDTree(bowel[:, :3]); sma = A[('mesenterica-superior', '')]['splines'][0]; sl = np.r_[0, np.cumsum(np.linalg.norm(np.diff(sma[:, :3], axis=0), axis=1))]
def rim(a, k): return ctr + np.array([rx * np.cos(a), 0, rz * np.sin(a)]) * k   # точка внутри рамки
N = 13; aa = np.radians(np.linspace(20, -140, N)); org = np.interp(np.linspace(.2, .93, N), sl / sl[-1], np.arange(len(sma))).astype(int); ends = []
for i, (a, o) in enumerate(zip(aa, org)):
    J = i < 5; id = 'jejunales' if J else 'ileales'; p = sma[o, :3]; k = .53 if J else .45; e_ = rim(a, k); m = p + (e_ - p) * .5 + np.array([np.cos(a - 1.2), 0, np.sin(a - 1.2)]) * 5; put(id, 'gut', [spl(tuple(p) + (1.25 if J else 1.05,), tuple(m) + (1.1 if J else .95,), tuple(e_) + (.85 if J else .75,))], 'gut'); ends.append((a, e_, J, k))
tiers = [ends]
for lev, (kj, ki) in enumerate(((.635, .545), (None, .615))):
    nxt = []
    for (a0, p0, J0, k0), (a1, p1, J1, k1) in zip(tiers[-1][:-1], tiers[-1][1:]):
        J = J0 and J1; kk = kj if J else ki; id = 'jejunales' if J else 'ileales'
        if kk is None: nxt += [((a0 + a1) / 2, (p0 + p1) / 2, True, k0)]; continue
        am = (a0 + a1) / 2; top = rim(am, kk); q0, q1 = rim(a0 + (am - a0) * .35, kk - .025), rim(a1 + (am - a1) * .35, kk - .025); r = .72 - lev * .12
        arc = spl(tuple(p0) + (r,), tuple(q0) + (r,), tuple(top) + (r * .95,), tuple(q1) + (r,), tuple(p1) + (r,)); put(id, 'gut', [arc], 'gut'); nxt += [(am - (a1 - a0) * -.12, arc[int(len(arc) * .38), :3], J, kk), (am + (a1 - a0) * .12, arc[int(len(arc) * .62), :3], J, kk)] if lev == 0 and not J else [(am, top, J, kk)]
    tiers.append(nxt)
outer = [s for id in ('jejunales', 'ileales') for s in A[(id, 'gut')]['splines']]; pts = np.concatenate([np.c_[s[:, :3], np.full(len(s), i)] for i, s in enumerate(outer)])
for a in np.radians(np.arange(26, -147, -2.9)):   # прямые сосуды к петлям
    d = np.array([np.cos(a) * rx, 0, np.sin(a) * rz]); d /= np.linalg.norm(d); rel = pts[:, :3] - ctr; al = rel @ d; off = np.linalg.norm((rel - al[:, None] * d) * [1, .2, 1], axis=1); c = np.where((off < 1.2) & (al > 20))[0]
    if not len(c): continue
    p = pts[c[np.argmax(al[c])], :3]; J = np.degrees(a) > -38; id = 'jejunales' if J else 'ileales'; t = p.copy(); hit = None
    for _ in range(120):
        t = t + d * .5; dist, ib = bt.query(t); t[1] += (bowel[ib, 1] - t[1]) * .06
        if dist < bowel[ib, 3] + .3: hit = t; break
    if hit is None: continue
    put(id, 'gut', [spl(tuple(p) + (.42,), tuple((p + hit) / 2 + rng.normal(0, .4, 3)) + (.38,), tuple(hit) + (.32,))], 'gut')
A[('jejunales-gut', '')] = A.pop(('jejunales', 'gut')); A[('ileales-gut', '')] = A.pop(('ileales', 'gut'))
# прочие неиспользованные атласные кривые
rest = sorted({n for n, s in AT.items() for i in range(len(s)) if (n, i) not in used and len(s[i].get('bez') or []) > 1}); print('не разложено:', rest)

# ---------- дерево ----------
S_ = []
for (id, side), v in A.items():
    for j, P in enumerate(v['splines']): S_.append({'id': id, 'side': side, 'j': j, 'P': P, 'var': v['variant']})
allp = np.concatenate([s['P'][:, :4] for s in S_]); own = np.concatenate([np.full(len(s['P']), i) for i, s in enumerate(S_)]); loc = np.concatenate([np.arange(len(s['P'])) for s in S_]); tree = cKDTree(allp[:, :3])
for s in S_: s['L'] = np.r_[0, np.cumsum(np.linalg.norm(np.diff(s['P'][:, :3], axis=0), axis=1))]; s['par'] = None; s['d0'] = None
root = next(i for i, s in enumerate(S_) if s['id'] == 'aorta-ascendens'); S_[root]['d0'] = 0.0
UP = json.load(open(proc + '/up.json', encoding='utf-8')); base = lambda n: re.sub(r'-(gut|body)$', '', n)
def cand(i, end):
    p = S_[i]['P'][0 if end == 0 else -1]; near = tree.query_ball_point(p[:3], 19.0); best = {}
    for k in near:
        o = own[k]
        if o == i or (S_[o]['var'] and S_[i]['var'] and S_[o]['var'] != S_[i]['var']) or (S_[o]['side'] and S_[i]['side'] and S_[o]['side'] != S_[i]['side']): continue
        g = np.linalg.norm(allp[k, :3] - p[:3]) - allp[k, 3] * .9
        if g > (9 if base(S_[o]['id']) in UP.get(base(S_[i]['id']), []) else 4.5): continue
        if o not in best or g < best[o][0]: best[o] = (g, k)
    me = base(S_[i]['id']); ok = {me, *UP.get(me, [])}; good = {o: v for o, v in best.items() if base(S_[o]['id']) in ok}
    return good or {o: (g + 25, k) for o, (g, k) in best.items() if g < 4.5}
CD = [(cand(i, 0), cand(i, 1)) for i in range(len(S_))]; import heapq
heap = [(0.0, root)]; done = set()
rev = [[] for _ in S_]
for i, (a, b) in enumerate(CD):
    for end, c in ((0, a), (1, b)):
        for o, (g, k) in c.items(): rev[o].append((i, end, max(g, 0), k))
while heap:
    d, o = heapq.heappop(heap)
    if o in done: continue
    done.add(o); so = S_[o]
    for i, end, g, k in rev[o]:
        if i in done: continue
        if end == 1 and S_[i]['P'][0, 3] > S_[i]['P'][-1, 3] * 1.35 and S_[i]['id'] != so['id'] : continue   # не разворачиваем явно сужающиеся ветви
        nd = so['d0'] + so['L'][loc[k]]; pen = nd + g * 40 + (60 if end == 1 else 0)
        if S_[i]['d0'] is None or pen < S_[i]['pen']:
            S_[i].update(d0=nd, pen=pen, par=o, park=int(loc[k]), end=end); heapq.heappush(heap, (pen, i))
for _ in range(4):
    okp = [i for i, s in enumerate(S_) if s['d0'] is not None]
    if len(okp) == len(S_): break
    ap = np.concatenate([S_[i]['P'][:, :3] for i in okp]); ao = np.concatenate([np.full(len(S_[i]['P']), i) for i in okp]); al = np.concatenate([np.arange(len(S_[i]['P'])) for i in okp]); at = cKDTree(ap)
    for i, s in enumerate(S_):
        if s['d0'] is not None: continue
        (d0, k0), (d1, k1) = at.query(s['P'][0, :3]), at.query(s['P'][-1, :3]); e, k, d = (0, k0, d0) if d0 <= d1 + 3 else (1, k1, d1)
        if d > (12 if _ < 3 else 1e9): continue
        o = ao[k]; s.update(d0=S_[o]['d0'] + (S_[o]['L'][al[k]] if S_[o].get('end') != 1 else S_[o]['L'][-1] - S_[o]['L'][al[k]]) + d, par=int(o), park=int(al[k]), end=e)
flip = 0
for i, s in enumerate(S_):
    if s.get('end') == 1: s['P'] = s['P'][::-1]; s['L'] = s['L'][-1] - s['L'][::-1]; flip += 1
lost = [(s['id'], s['side'], s['j'], round(float(s['L'][-1]))) for s in S_ if s['d0'] is None]
print('сплайнов', len(S_), 'развернуто', flip, 'не присоединено', len(lost), lost[:40])
def rdp(P, tol):
    keep = np.zeros(len(P), bool); keep[[0, -1]] = True; st = [(0, len(P) - 1)]
    while st:
        a, b = st.pop()
        if b - a < 2: continue
        ab = P[b, :3] - P[a, :3]; q = P[a + 1:b, :3] - P[a, :3]; t = np.clip(q @ ab / (ab @ ab + 1e-12), 0, 1); e = np.linalg.norm(q - t[:, None] * ab, axis=1); e = np.maximum(e, np.abs(P[a + 1:b, 3] - (P[a, 3] + (P[b, 3] - P[a, 3]) * t)) * 1.0); m = int(e.argmax())
        if e[m] > tol or b - a > 14 and np.linalg.norm(ab) > 9: k = a + 1 + (m if e[m] > tol * .3 else (b - a) // 2 - 1); keep[k] = True; st += [(a, k), (k, b)]
    return P[keep]
out = []
for (id, side), v in A.items():
    sp = [s for s in S_ if s['id'] == id and s['side'] == side]; rec = {'id': id, 'side': side, 'var': v['variant'], 'splines': []}; pp = [s for s in sp if s['par'] is not None and (S_[s['par']]['id'], S_[s['par']]['side']) != (id, side)]
    mainp = max(pp, key=lambda s: s['L'][-1] * s['P'][0, 3], default=None); rec['parent'] = [S_[mainp['par']]['id'], S_[mainp['par']]['side']] if mainp else None
    for s in sp:
        P = rdp(np.asarray(s['P'], float), .04 if s['P'][:, 3].max() > .5 else .07); rec['splines'].append({'d0': round(float(s['d0'] if s['d0'] is not None else 600), 1), 'p': P.round(3).tolist(), 'pr': round(float(S_[s['par']]['P'][s['park'] if S_[s['par']].get('end') != 1 else -1 - s['park'], 3]), 2) if s['par'] is not None else 0})
    out.append(rec)
json.dump(out, open(proc + '/arteries.json', 'w', encoding='utf-8'), ensure_ascii=False)
json.dump([{'id': r['id'], 'color': [.75, .06, .04] if r['var'] != 'gut' else [.1, .5, .25], 'splines': [s['p'] for s in r['splines']]} for r in out if r['var'] != 'body'], open(proc + '/preview.json', 'w'))
json.dump([{'id': 'bowel', 'color': [.75, .55, .5], 'splines': [bowel.tolist()]}], open(proc + '/bowel.json', 'w'))
np.savez(proc + '/gut.npz', SV=SV, SN=SN, ST=ST, LV=LV, LN=LN, LT=TT, bowel=bowel, half=half)
def tube(P, seg=22, caps=(True, True)):
    """кишечная трубка с лёгкими перетяжками"""
    T_ = np.gradient(P[:, :3], axis=0); T_ /= np.linalg.norm(T_, axis=1, keepdims=True); n = np.cross(T_[0], [0, 1, 0]); n /= np.linalg.norm(n); V, F = [], []
    ln = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, :3], axis=0), axis=1))]
    for i in range(len(P)):
        n = n - T_[i] * (n @ T_[i]); n /= np.linalg.norm(n); b = np.cross(T_[i], n); th = np.arange(seg) / seg * 2 * np.pi; r = P[i, 3] * (1 + .028 * np.sin(ln[i] / 6.2 * 2 * np.pi) + .02 * np.sin(ln[i] * .37))
        V.append(P[i, :3] + r * (np.cos(th)[:, None] * n + np.sin(th)[:, None] * b))
    for i in range(len(P) - 1):
        a = i * seg + np.arange(seg); a2 = i * seg + (np.arange(seg) + 1) % seg; F += [np.stack([a, a2, a + seg], 1), np.stack([a2, a2 + seg, a + seg], 1)]
    V = np.concatenate(V)
    for end, i in ((0, 0), (1, len(P) - 1)):
        if caps[end]: V = np.r_[V, P[i:i + 1, :3] + T_[i] * (P[i, 3] * .35 * (1 if end else -1))]; a = i * seg + np.arange(seg); a2 = i * seg + (np.arange(seg) + 1) % seg; F.append(np.stack([a, a2, np.full(seg, len(V) - 1)], 1) if end else np.stack([a2, a, np.full(seg, len(V) - 1)], 1))
    F = np.concatenate(F); F = F if G.signed_volume(V - V.mean(0), F) > 0 else F[:, ::-1]; return V, G.normals(V, F), F
extra = [('organ', 'o-abdomen', 'Stomach', SV, SN, ST), ('organ', 'o-gut', 'Transverse colon lifted', LV, LN, TT)]
for nm, seg_, cp in (('Jejunum spread', bowel[:half + 1], (False, False)), ('Ileum spread', bowel[half:], (False, True))): extra.append(('organ', 'o-gut', nm, *tube(seg_[::2] if len(seg_) % 2 else np.r_[seg_[::2], seg_[-1:]], caps=cp)))
meta = json.load(open(proc + '/dense.json', encoding='utf-8')); B = open(proc + '/dense.bin', 'rb').read(); blob, mm, o = [], [], 0
for m in meta:
    if m['name'] in {e[2] for e in extra}: continue
    ln = m['nv'] * (40 if m['q'] else 28) + m['nt'] * 12; blob.append(B[m['off']:m['off'] + ln]); mm.append({**m, 'off': o}); o += ln
for lay, ch, nm, v, n, t in extra:
    b = (v / 1000).astype('<f4').tobytes() + n.astype('<f4').tobytes() + np.zeros(len(v), '<f4').tobytes() + t.astype('<u4').tobytes(); blob.append(b); mm.append({'layer': lay, 'chunk': ch, 'name': nm, 'side': 'mid', 'nv': len(v), 'nt': len(t), 'off': o, 'q': False}); o += len(b)
open(proc + '/dense2.bin', 'wb').write(b''.join(blob)); json.dump(mm, open(proc + '/dense2.json', 'w', encoding='utf-8'), ensure_ascii=False)
print('деталей', len(out), 'точек', sum(len(s['p']) for r in out for s in r['splines']), 'макс. путь', max(s['d0'] for r in out for s in r['splines']))
