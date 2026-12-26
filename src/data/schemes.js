// Схемы с плакатов. n - номер, как напечатан на плакате; t - место выноски на артерии (0 начало, 1 конец).
const spine = (a, b) => {
  const all = ['atlas-c1', 'axis-c2', ...[3, 4, 5, 6, 7].map(i => `vertebra-c${i}`), ...Array.from({ length: 12 }, (_, i) => `vertebra-t${i + 1}`), ...[1, 2, 3, 4, 5].map(i => `vertebra-l${i}`)]
  const d = ['c2-c3', 'c3-c4', 'c4-c5', 'c5-c6', 'c6-c7', 'c7-t1', 't1-t2', 't2-t3', 't3-t4', 't4-t5', 't5-t6', 't6-t7', 't7-t8', 't8-t9', 't9-t10', 't10-t11', 't11-t12', 't12-l1', 'l1-l2', 'l2-l3', 'l3-l4', 'l4-l5']
  return [...all.slice(a, b), ...d.slice(Math.max(0, a - 1), Math.max(0, b - 2)).map(x => 'intervertebral-disc-' + x)]
}
const AORTA = ['aorta-ascendens', 'arcus-aortae', 'aorta-thoracica', 'aorta-abdominalis']
const TRUNK = [...AORTA, 'truncus-brachiocephalicus', 'subclavia', 'carotis-communis', 'intercostales-posteriores', 'subcostalis', 'truncus-coeliacus', 'renalis', 'testicularis', 'mesenterica-superior', 'mesenterica-inferior', 'lumbales', 'iliaca-communis', 'iliaca-externa', 'iliaca-interna', 'sacralis-mediana']
const HEAD = ['carotis-communis', 'carotis-externa', 'carotis-interna', 'thyroidea-superior', 'lingualis', 'facialis', 'angularis', 'submentalis', 'labialis-superior', 'labialis-inferior', 'occipitalis', 'auricularis-posterior', 'pharyngea-ascendens', 'maxillaris', 'temporalis-superficialis', 'transversa-faciei', 'meningea-media', 'temporales-profundae', 'alveolaris-inferior', 'infraorbitalis', 'buccalis', 'supraorbitalis', 'supratrochlearis', 'vertebralis']
const NECK = ['subclavia', 'truncus-brachiocephalicus', 'arcus-aortae', 'truncus-thyrocervicalis', 'thyroidea-inferior', 'transversa-colli', 'suprascapularis', 'thoracica-interna', 'truncus-costocervicalis', 'cervicalis-profunda']
const BRAIN = ['cerebri-anterior', 'cerebri-media', 'cerebri-posterior', 'communicans-posterior', 'basilaris', 'cerebelli', 'spinalis-anterior', 'ophthalmica', 'alveolaris-superior-posterior', 'palatina-descendens', 'sphenopalatina']
const SHOULDER = ['axillaris', 'thoracoacromialis', 'thoracica-lateralis', 'subscapularis', 'thoracodorsalis', 'circumflexa-scapulae', 'circumflexa-humeri-anterior', 'circumflexa-humeri-posterior']
const ARM = ['brachialis', 'profunda-brachii', 'collateralis-media', 'collateralis-radialis', 'collateralis-ulnaris-superior', 'collateralis-ulnaris-inferior']
const HAND = ['radialis', 'ulnaris', 'interossea-communis', 'interossea-posterior', 'recurrens-ulnaris', 'recurrens-interossea', 'rami-carpales', 'arcus-palmaris-profundus', 'arcus-palmaris-superficialis', 'digitales-palmares-communes', 'digitales-palmares-propriae', 'princeps-pollicis', 'metacarpales-palmares', 'metacarpales-dorsales', 'digitales-dorsales-manus']
const PELVIS = ['iliolumbalis', 'obturatoria', 'glutea-superior', 'glutea-inferior', 'pudenda-interna', 'epigastrica-inferior', 'circumflexa-ilium-profunda']
const THIGH = ['femoralis', 'profunda-femoris', 'circumflexa-femoris-lateralis', 'circumflexa-femoris-medialis', 'perforans-prima', 'perforantes', 'epigastrica-superficialis', 'pudendae-externae', 'descendens-genus', 'ramus-articularis']
const LEG = ['poplitea', 'superior-medialis-genus', 'superior-lateralis-genus', 'inferior-medialis-genus', 'inferior-lateralis-genus', 'media-genus', 'rete-articulare-genus', 'tibialis-anterior', 'tibialis-posterior', 'fibularis', 'dorsalis-pedis', 'tarsalis-lateralis', 'arcuata', 'metatarsales-dorsales', 'digitales-dorsales-pedis', 'plantaris-medialis', 'plantaris-lateralis', 'arcus-plantaris', 'metatarsales-plantares', 'digitales-plantares']
const COELIAC = ['truncus-coeliacus', 'gastrica-sinistra', 'hepatica-communis', 'hepatica-propria', 'gastrica-dextra', 'gastroduodenalis', 'gastroomentalis-dextra', 'gastroomentalis-sinistra', 'lienalis', 'rami-lienales', 'gastricae-breves', 'pancreaticoduodenalis-superior', 'pancreaticoduodenalis-inferior']
const GUT = ['mesenterica-superior', 'colica-media', 'colica-media-body', 'colica-dextra', 'ileocolica', 'appendicularis', 'marginalis', 'jejunales', 'ileales', 'jejunales-gut', 'ileales-gut', 'mesenterica-inferior', 'colica-sinistra', 'sigmoideae', 'rectalis-superior']
const CHEST = ['coronaria-dextra', 'coronaria-sinistra', 'interventricularis-anterior', 'circumflexa-cordis', 'phrenica-inferior', 'phrenicae-superiores', 'suprarenales', 'epigastrica-superior', 'musculophrenica']
const ALL = [...new Set([...TRUNK, ...HEAD, ...NECK, ...BRAIN, ...SHOULDER, ...ARM, ...HAND, ...PELVIS, ...THIGH, ...LEG, ...COELIAC, ...GUT, ...CHEST])]
const B_ALL = ['b-skull', 'b-spine', 'b-thorax', 'b-neck', 'b-arm', 'b-leg'], M_ALL = ['m-head', 'm-trunk', 'm-arm', 'm-leg'], O_ALL = ['o-chest', 'o-abdomen', 'o-neck']
const FACE = ['frontal-bone']

export const SCHEMES = [
  {
    id: 'body', title: 'Всё тело', poster: null, on: { bone: 1, outline: 1 }, chunks: { bone: B_ALL, muscle: M_ALL, organ: O_ALL }, vessels: ALL, outlineR: 9,
    views: [{ name: 'Целиком', c: [0, 0, 858], w: 640, h: 1790, az: 0, el: 0 }],
    links: [
      { to: 'neck', name: 'Голова и шея', id: 'carotis-externa', side: 'l', t: 0.6 }, { to: 'aorta', name: 'Аорта', id: 'arcus-aortae', t: 0.5 }, { to: 'arm', name: 'Рука', id: 'brachialis', side: 'r', t: 0.45 },
      { to: 'stomach', name: 'Желудок', id: 'truncus-coeliacus', t: 1 }, { to: 'gut', name: 'Кишечник', id: 'mesenterica-superior', t: 0.55 }, { to: 'trunk', name: 'Туловище', id: 'iliaca-communis', side: 'r', t: 0.5 }, { to: 'leg', name: 'Нога', id: 'femoralis', side: 'r', t: 0.6 },
    ],
    labels: [],
  },
  {
    id: 'aorta', title: 'Аорта', poster: 'p136', on: { bone: 1, muscle: 1, organ: 1 }, cut: { ribs: 0.026, 'internal-intercostal-muscles': 0.026, diaphragm: -0.012 },
    chunks: { bone: ['b-spine', 'b-thorax', 'b-leg'], muscle: ['m-trunk'], organ: ['o-chest', 'o-abdomen'] }, vessels: TRUNK,
    show: { 'b-leg': ['hip-bone'], 'o-chest': ['trachea', 'left-main-bronchus', 'right-main-bronchus', 'bifurcation-of-pulmonary-trunk'], 'o-abdomen': ['kidney-l', 'ureter-l', 'urinary-bladder'] },
    hide: ['manubrium-of-sternum', 'body-of-sternum', 'xiphoid-process', 'inguinal-ligament', ...['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'].map(o => `costal-cartilage-of-${o}-rib`)],
    views: [{ name: 'Целиком', c: [0, 0, 1178], w: 330, h: 640, az: 0, el: 2 }, { name: 'Дуга', c: [4, 0, 1398], w: 230, h: 190, az: 0, el: 4 }, { name: 'Живот', c: [4, -10, 1115], w: 250, h: 230, az: 0, el: 2 }, { name: 'Таз', c: [0, -5, 965], w: 250, h: 200, az: 0, el: 4 }],
    labels: [
      { n: '1', id: 'aorta-ascendens', t: 0.45 }, { n: '2', id: 'truncus-brachiocephalicus', t: 0.55 }, { n: '3', id: 'subclavia', side: 'r', t: 0.55 }, { n: '4', id: 'carotis-communis', side: 'r', t: 0.75 }, { n: '5', id: 'carotis-communis', side: 'l', t: 0.7 }, { n: '6', id: 'subclavia', side: 'l', t: 0.72 }, { n: '7', id: 'arcus-aortae', t: 0.55 },
      { n: '8', id: 'aorta-thoracica', t: 0.55 }, { n: '9', id: 'truncus-coeliacus', t: 0.8 }, { n: '10', id: 'renalis', side: 'l', t: 0.55 }, { n: '11', id: 'testicularis', side: 'l', t: 0.11 }, { n: '12', id: 'mesenterica-inferior', t: 0.45 }, { n: '13', id: 'iliaca-interna', side: 'l', t: 0.6 }, { n: '14', id: 'iliaca-externa', side: 'r', t: 0.55 }, { n: '15', id: 'iliaca-communis', side: 'r', t: 0.5 },
      { n: '16', id: 'lumbales', side: 'r', t: 0.74 }, { n: '17', id: 'aorta-abdominalis', t: 0.55 }, { n: '18', id: 'mesenterica-superior', t: 0.1 }, { n: '19', id: 'intercostales-posteriores', side: 'r', t: 0.12, spl: 5 },
    ],
  },
  {
    id: 'trunk', title: 'Туловище', poster: 'p290', fig: 'torso', on: { bone: 1, outline: 1, through: 1 },
    chunks: { bone: ['b-spine', 'b-thorax', 'b-arm', 'b-leg'], muscle: ['m-trunk', 'm-arm', 'm-leg'], organ: ['o-chest', 'o-abdomen'] }, vessels: [...TRUNK, ...SHOULDER, ...ARM, ...PELVIS, ...THIGH, ...CHEST, 'thoracica-interna', 'vertebralis', 'truncus-thyrocervicalis', 'suprascapularis', 'transversa-colli', 'thyroidea-inferior', 'hepatica-communis', 'lienalis', 'gastrica-sinistra'],
    outlineR: 0.52,
    views: [{ name: 'Спереди', c: [0, 0, 1125], w: 560, h: 760, az: 0, el: 0 }, { name: 'Сзади', c: [0, 0, 1125], w: 560, h: 760, az: 180, el: 0 }, { name: 'Грудь', c: [0, 0, 1330], w: 420, h: 300, az: 0, el: 2 }, { name: 'Таз и бёдра', c: [0, 0, 890], w: 420, h: 330, az: 0, el: 2 }],
    labels: [
      { n: '1', id: 'truncus-brachiocephalicus', t: 0.79 }, { n: '2', id: 'aorta-ascendens', t: 0.5 }, { n: '3', id: 'aorta-thoracica', t: 0.35 }, { n: '4', id: 'aorta-descendens', part: 'aorta-thoracica', t: 0.85 }, { n: '5', id: 'aorta-abdominalis', t: 0.62 }, { n: '6', id: 'iliaca-communis', side: 'r', t: 0.5 }, { n: '7, 9', id: 'femoralis', side: 'l', t: 0.3 }, { n: '8', id: 'profunda-femoris', side: 'r', t: 0.45 },
      { n: '10', id: 'sacralis-mediana', t: 0.45 }, { n: '11', id: 'truncus-coeliacus', t: 0.8 }, { n: '12', id: 'brachialis', side: 'l', t: 0.35 }, { n: '13', id: 'axillaris', side: 'l', t: 0.39 }, { n: '14', id: 'subclavia', side: 'l', t: 0.7 }, { n: '15', id: 'carotis-communis', side: 'l', t: 0.75 },
    ],
  },
  {
    id: 'neck', title: 'Голова и шея', poster: 'p126', on: { bone: 1, muscle: 1, organ: 1, through: 1 }, through: ['truncus-thyrocervicalis', 'maxillaris', 'thyroidea-inferior', 'suprascapularis', 'transversa-colli', 'subclavia', 'lingualis', 'submentalis', 'carotis-interna'],
    chunks: { bone: ['b-skull', 'b-neck', 'b-spine', 'b-thorax', 'b-arm'], muscle: ['m-head', 'm-arm'], organ: ['o-neck', 'o-chest'] }, vessels: [...HEAD, ...NECK, ...SHOULDER],
    show: { 'b-spine': spine(0, 9), 'b-thorax': ['first-rib', 'second-rib', 'manubrium-of-sternum'], 'b-arm': ['clavicle', 'scapula', 'humerus'], 'o-chest': ['trachea', 'oesophagus'], 'o-neck': ['thyroid-gland', 'tongue', 'submandibular-gland'], 'm-arm': ['subclavius-muscle', 'pectoralis-minor-muscle', 'supraspinatus-muscle', 'subscapularis-muscle', 'coracobrachialis-muscle', 'short-head-of-biceps-brachii'] },
    hide: ['sternocleidomastoid-muscle', 'frontalis-muscle', 'occipitalis-muscle', 'procerus-muscle', 'risorius-muscle', 'zygomaticus-major-muscle', 'zygomaticus-minor-muscle', 'depressor-anguli-oris', 'transverse-part-of-trapezius-muscle', 'ascending-part-of-trapezius-muscle', 'omohyoid-muscle', 'submandibular-gland'],
    views: [{ name: 'Сбоку', c: [-70, 0, 1535], w: 250, h: 310, az: -82, el: 3 }, { name: 'Лицо', c: [-20, -30, 1575], w: 190, h: 220, az: -42, el: 2 }, { name: 'Шея', c: [-45, -8, 1470], w: 180, h: 160, az: -66, el: 4 }, { name: 'Спереди', c: [0, 0, 1530], w: 240, h: 310, az: 0, el: 0 }],
    labels: [
      { n: '1, 2, 24', id: 'thoracoacromialis', side: 'r', t: 0.09 }, { n: '3, 20, 23', id: 'subclavia', side: 'r', t: 0.72 }, { n: '4', id: 'transversa-colli', side: 'r', t: 0.2 }, { n: '5', id: 'occipitalis', side: 'r', t: 0.4 }, { n: '6', id: 'auricularis-posterior', side: 'r', t: 0.55 }, { n: '7', id: 'maxillaris', side: 'r', t: 0.06 }, { n: '8', id: 'transversa-faciei', side: 'r', t: 0.19 }, { n: '9', id: 'temporalis-superficialis', side: 'r', t: 0.4 },
      { n: '10', id: 'angularis', side: 'r', t: 0.4 }, { n: '11', id: 'submentalis', side: 'r', t: 0.63 }, { n: '12', id: 'carotis-interna', side: 'r', t: 0.13 }, { n: '13', id: 'facialis', side: 'r', t: 0.72 }, { n: '14', id: 'lingualis', side: 'r', t: 0.2 }, { n: '15', id: 'carotis-externa', side: 'r', t: 0.45 }, { n: '16', id: 'thyroidea-superior', side: 'r', t: 0.55 }, { n: '17', id: 'carotis-communis', side: 'r', t: 0.6 },
      { n: '18', id: 'thyroidea-inferior', side: 'r', t: 0.5 }, { n: '19', id: 'truncus-thyrocervicalis', side: 'r', t: 0.6 }, { n: '21', id: 'thoracica-interna', side: 'r', t: 0.05 }, { n: '22', id: 'suprascapularis', side: 'r', t: 0.19 }, { n: '25', id: 'axillaris', side: 'r', t: 0.4 },
    ],
  },
  {
    id: 'head', title: 'Голова и шея на черепе', short: 'Череп', poster: 'p290', fig: 'head', on: { bone: 1, outline: 1, through: 1 },
    chunks: { bone: ['b-skull', 'b-neck', 'b-spine'], muscle: ['m-head'], organ: ['o-neck'] }, vessels: [...HEAD, 'subclavia', 'truncus-brachiocephalicus'], extra: { name: 'Сосуды мозга', vessels: BRAIN }, show: { 'b-spine': spine(0, 8) }, outlineR: 0.2,
    views: [{ name: 'Сбоку', c: [-10, 8, 1572], w: 245, h: 320, az: -90, el: 0 }, { name: 'Спереди', c: [0, 0, 1572], w: 230, h: 320, az: 0, el: 0 }, { name: 'Лицо', c: [-25, -35, 1555], w: 170, h: 180, az: -62, el: 2 }],
    labels: [
      { n: '1', id: 'meningea-media', side: 'r', t: 0.75 }, { n: '2', id: 'temporalis-superficialis', side: 'r', t: 0.45 }, { n: '3', id: 'auricularis-posterior', side: 'r', t: 0.55 }, { n: '4', id: 'occipitalis', side: 'r', t: 0.35 }, { n: '5', id: 'pharyngea-ascendens', side: 'r', t: 0.4 }, { n: '6, 14', id: 'carotis-interna', side: 'r', t: 0.14 }, { n: '7', id: 'vertebralis', side: 'r', t: 0.47 }, { n: '8', id: 'carotis-communis', side: 'r', t: 0.75 },
      { n: '9', id: 'thyroidea-superior', side: 'r', t: 0.6 }, { n: '10', id: 'lingualis', side: 'r', t: 0.45 }, { n: '11', id: 'facialis', side: 'r', t: 0.75 }, { n: '12', id: 'maxillaris', side: 'r', t: 0.6 }, { n: '13', id: 'angularis', side: 'r', t: 0.55 },
    ],
  },
  {
    id: 'arm', title: 'Рука', poster: 'p129', side: 'r', on: { bone: 1, muscle: 1, through: 1 }, through: ['interossea-communis', 'ulnaris', 'radialis', 'brachialis', 'arcus-palmaris-profundus'],
    chunks: { bone: ['b-arm'], muscle: ['m-arm'] }, vessels: [...SHOULDER, ...ARM, ...HAND, 'subclavia'],
    hide: ['clavicular-head-of-pectoralis-major-muscle', 'sternocostal-head-of-pectoralis-major-muscle', 'abdominal-part-of-pectoralis-major-muscle', 'latissimus-dorsi-muscle', 'serratus-anterior-muscle', 'pectoralis-minor-muscle', 'subclavius-muscle', 'superficial-head-of-pronator-teres', 'flexor-carpi-radialis', 'palmaris-longus-muscle', 'humero-ulnar-head-of-flexor-digitorum-superficialis', 'radial-head-of-flexor-digitorum-superficialis', 'flexor-retinaculum-of-wrist', 'humeral-head-of-flexor-carpi-ulnaris', 'infraspinatus-muscle', 'supraspinatus-muscle', 'teres-minor-muscle'],
    views: [{ name: 'Вся рука', c: [-205, 0, 1062], w: 260, h: 750, az: 16, el: 0 }, { name: 'Плечо', c: [-170, 0, 1262], w: 200, h: 340, az: 26, el: 2 }, { name: 'Предплечье', c: [-250, -4, 975], w: 170, h: 270, az: 6, el: 0 }, { name: 'Кисть', c: [-276, -38, 800], w: 150, h: 200, az: 0, el: -4 }],
    labels: [
      { n: '1', id: 'radialis', t: 0.45 }, { n: '2', id: 'collateralis-ulnaris-inferior', t: 0.5 }, { n: '3', id: 'collateralis-ulnaris-superior', t: 0.45 }, { n: '4', id: 'brachialis', t: 0.19 }, { n: '5', id: 'ulnaris', t: 0.18 }, { n: '6', id: 'interossea-communis', t: 0.4 }, { n: '7', id: 'arcus-palmaris-profundus', t: 0.52 }, { n: '8', id: 'arcus-palmaris-superficialis', t: 0.45 },
      { n: '9', id: 'digitales-palmares-communes', t: 0.6, spl: 1 }, { n: '10', id: 'digitales-palmares-propriae', t: 0.4, spl: 4 }, { n: '11', id: 'princeps-pollicis', t: 0.4 },
    ],
  },
  {
    id: 'forearm', title: 'Рука, кости', poster: 'p290', fig: 'arm', side: 'r', on: { bone: 1, outline: 1, through: 1 },
    chunks: { bone: ['b-arm'], muscle: ['m-arm'] }, vessels: [...ARM, ...HAND, 'axillaris'], outlineR: 0.24,
    views: [{ name: 'Целиком', c: [-262, -14, 890], w: 170, h: 400, az: 0, el: 0 }, { name: 'Кисть', c: [-276, -38, 798], w: 150, h: 200, az: 0, el: -4 }, { name: 'Тыл кисти', c: [-276, -30, 798], w: 150, h: 200, az: 180, el: 0 }],
    labels: [
      { n: '1', id: 'brachialis', t: 0.97 }, { n: '2', id: 'radialis', t: 0.45 }, { n: '3', id: 'princeps-pollicis', t: 0.3 }, { n: '4', id: 'digitales-palmares-propriae', t: 0.45, spl: 4 }, { n: '5', id: 'digitales-palmares-communes', t: 0.6, spl: 1 }, { n: '6', id: 'arcus-palmaris-superficialis', t: 0.5 }, { n: '7', id: 'ulnaris', t: 0.6 }, { n: '8', id: 'interossea-communis', t: 0.5 },
    ],
  },
  {
    id: 'leg', title: 'Нога', poster: 'pleg', side: 'r', on: { bone: 1, muscle: 1, through: 1 }, through: ['superior-lateralis-genus', 'superior-medialis-genus', 'circumflexa-femoris-medialis', 'circumflexa-femoris-lateralis', 'descendens-genus', 'profunda-femoris', 'perforans-prima', 'ramus-articularis', 'tibialis-anterior'],
    chunks: { bone: ['b-leg'], muscle: ['m-leg', 'm-trunk'] }, vessels: [...THIGH, ...LEG, 'iliaca-externa', 'iliaca-interna', 'iliaca-communis', 'circumflexa-ilium-profunda', 'epigastrica-inferior'],
    show: { 'm-trunk': ['iliacus-muscle', 'psoas-major', 'inguinal-ligament'] },
    hide: ['sartorius-muscle', 'rectus-femoris-muscle', 'tensor-fasciae-latae', 'iliotibial-tract', 'adductor-longus', 'gracilis-muscle', 'tibialis-anterior-muscle', 'superior-extensor-retinaculum-of-ankle', 'inferior-extensor-retinaculum-of-ankle', 'gluteus-maximus-muscle', 'pectineus-muscle', 'extensor-hallucis-brevis'],
    views: [{ name: 'Вся нога', c: [-88, 0, 508], w: 240, h: 1030, az: 8, el: 0 }, { name: 'Бедро', c: [-85, -10, 780], w: 230, h: 420, az: 14, el: 2 }, { name: 'Колено', c: [-74, 0, 470], w: 170, h: 200, az: 6, el: 0 }, { name: 'Голень и стопа', c: [-88, 0, 205], w: 190, h: 430, az: -14, el: 4 }, { name: 'Сзади', c: [-85, 0, 508], w: 240, h: 1030, az: 180, el: 0 }],
    labels: [
      { n: '1', id: 'inferior-lateralis-genus', t: 0.84 }, { n: '2', id: 'superior-lateralis-genus', t: 0.6 }, { n: '3', id: 'superior-medialis-genus', t: 0.84 }, { n: '4', id: 'tibialis-anterior', t: 0.5 }, { n: '5', id: 'extensor-digitorum-longus', side: 'r' }, { n: '6', id: 'dorsalis-pedis', t: 0.5 }, { n: '7', id: 'rete-articulare-genus', t: 0.5, spl: 0 }, { n: '8, 11', id: 'femoralis', t: 0.35 }, { n: '9', id: 'perforans-prima', t: 0.33 },
      { n: '10', id: 'circumflexa-femoris-lateralis', t: 0.1 }, { n: '12', id: 'circumflexa-ilium-profunda', t: 0.45 }, { n: '13', id: 'circumflexa-femoris-medialis', t: 0.4 }, { n: '14', id: 'profunda-femoris', t: 0.23 }, { n: '15', id: 'descendens-genus', t: 0.5 }, { n: '16', id: 'ramus-articularis', t: 0.5 },
    ],
  },
  {
    id: 'stomach', title: 'Желудок', poster: 'p290', fig: 'stomach', on: { organ: 1, through: 1 },
    through: ['lienalis', 'rami-lienales', 'gastricae-breves', 'gastroduodenalis'], chunks: { bone: ['b-spine', 'b-thorax'], organ: ['o-abdomen'] }, vessels: [...COELIAC, 'aorta-abdominalis', 'mesenterica-superior'],
    show: { 'o-abdomen': ['stomach', 'duodenum', 'pancreas', 'spleen'], 'b-spine': spine(17, 24) }, hide: FACE,
    views: [{ name: 'Спереди', c: [20, -40, 1158], w: 225, h: 165, az: 0, el: 2 }, { name: 'Сзади', c: [20, -20, 1158], w: 225, h: 165, az: 180, el: 4 }, { name: 'Чревный ствол', c: [4, -40, 1152], w: 110, h: 80, az: -18, el: 8 }],
    labels: [
      { n: '1', id: 'gastrica-sinistra', t: 0.4 }, { n: '2', id: 'truncus-coeliacus', t: 0.65 }, { n: '3', id: 'hepatica-communis', t: 0.25 }, { n: '4', id: 'hepatica-propria', t: 0.3 }, { n: '5', id: 'gastrica-dextra', t: 0.45 }, { n: '6', id: 'lienalis', t: 0.2 }, { n: '7', id: 'gastroduodenalis', t: 0.5 }, { n: '8', id: 'pancreaticoduodenalis-superior', t: 0.5 },
      { n: '9', id: 'gastroomentalis-dextra', t: 0.6 }, { n: '10', id: 'gastroomentalis-sinistra', t: 0.55 }, { n: '11', id: 'rami-lienales', t: 0.6 }, { n: '12', id: 'gastricae-breves', t: 0.6, spl: 0 },
    ],
  },
  {
    id: 'gut', title: 'Кишечник', poster: 'p290', fig: 'gut', variant: 'gut', on: { organ: 1, through: 1 }, through: ['colica-media', 'appendicularis', 'pancreaticoduodenalis-inferior'],
    chunks: { bone: ['b-spine', 'b-leg'], organ: ['o-abdomen', 'o-gut'] }, vessels: [...GUT, 'aorta-abdominalis', 'iliaca-communis', 'pancreaticoduodenalis-inferior'],
    show: { 'o-abdomen': ['duodenum', 'ascending-colon', 'descending-colon', 'sigmoid-colon', 'vermiform-appendix'], 'b-spine': spine(17, 24), 'b-leg': ['hip-bone'] },
    views: [{ name: 'Спереди', c: [5, -40, 1035], w: 250, h: 285, az: 0, el: 0 }, { name: 'Брыжейка', c: [20, -45, 1040], w: 170, h: 170, az: 0, el: 2 }, { name: 'Правая сторона', c: [-60, -25, 1010], w: 120, h: 170, az: -20, el: 4 }],
    labels: [
      { n: '13', id: 'transverse-colon-lifted', at: [40, -52, 1150] }, { n: '14', id: 'colica-media', t: 0.18 }, { n: '15, 16', id: 'colica-dextra', t: 0.3 }, { n: '17', id: 'ileocolica', t: 0.25 }, { n: '18', id: 'appendicularis', t: 0.35 }, { n: '19', id: 'ileales-gut', t: 0.6, spl: 6 }, { n: '20', id: 'jejunales-gut', t: 0.6, spl: 1 }, { n: '21', id: 'mesenterica-superior', t: 0.4 }, { n: '22', id: 'pancreaticoduodenalis-inferior', t: 0.4 },
    ],
  },
]
