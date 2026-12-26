"""Какие объекты атласа Z-Anatomy попадают на сайт и в какие файлы (чанки) они собираются.
pair  - симметричные детали: экспортируется правая (.r), левая зеркалится в браузере
mid   - непарные детали и несимметричные пары (почки, надпочечники, мочеточники)"""

ORD = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth']
ord_ = [o.lower() for o in ORD]

BONES = {
  'b-skull': {
    'pair': ['Parietal bone', 'Temporal bone', 'Maxilla', 'Zygomatic bone', 'Nasal bone', 'Lacrimal bone', 'Palatine bone', 'Inferior nasal concha bone'],
    'mid': ['Frontal bone', 'Occipital bone', 'Sphenoid bone', 'Ethmoid bone', 'Vomer', 'Mandible'],
  },
  'b-spine': {
    'pair': [],
    'mid': ['Atlas (C1)', 'Axis (C2)'] + [f'Vertebra C{i}' for i in range(3, 8)] + [f'Vertebra T{i}' for i in range(1, 13)] + [f'Vertebra L{i}' for i in range(1, 6)] + ['Sacrum', 'Coccyx']
           + ['Intervertebral disc ' + s for s in ('C2-C3 C3-C4 C4-C5 C5-C6 C6-C7 C7-T1 T1-T2 T2-T3 T3-T4 T4-T5 T5-T6 T6-T7 T7-T8 T8-T9 T9-T10 T10-T11 T11-T12 T12-L1 L1-L2 L2-L3 L3-L4 L4-L5 L5-S1').split()],
  },
  'b-thorax': {
    'pair': [f'{o} rib' for o in ORD] + [f'Costal cartilage of {o} rib' for o in ord_[:10]],
    'mid': ['Manubrium of sternum', 'Body of sternum', 'Xiphoid process'],
  },
  'b-neck': {
    'pair': ['Arytenoid cartilage'],
    'mid': ['Hyoid bone', 'Thyroid cartilage', 'Cricoid cartilage', 'Epiglottis'],
  },
  'b-arm': {
    'pair': ['Clavicle', 'Scapula', 'Humerus', 'Radius', 'Ulna', 'Scaphoid bone', 'Lunate bone', 'Triquetrum bone', 'Pisiform bone', 'Trapezium bone', 'Trapezoid bone', 'Capitate bone', 'Hamate bone']
            + [f'{o} metacarpal bone' for o in ORD[:5]] + [f'Proximal phalanx of {o} finger of hand' for o in ord_[:5]] + [f'Middle phalanx of {o} finger of hand' for o in ord_[1:5]] + [f'Distal phalanx of {o} finger of hand' for o in ord_[:5]],
    'mid': [],
  },
  'b-leg': {
    'pair': ['Hip bone', 'Femur', 'Patella', 'Tibia', 'Fibula', 'Talus', 'Calcaneus', 'Navicular bone', 'Cuboid bone', 'Medial cuneiform bone', 'Intermediate cuneiform bone', 'Lateral cuneiform bone', 'Sesamoid bones of foot']
            + [f'{o} metatarsal bone' for o in ORD[:5]] + [f'Proximal phalanx of {o} finger of foot' for o in ord_[:5]] + [f'Middle phalanx of {o} finger of foot' for o in ord_[1:5]] + [f'Distal phalanx of {o} finger of foot' for o in ord_[:5]],
    'mid': [],
  },
}
# зубы и носовые хрящи объединяются в одну деталь с соседней костью
MERGE = {
  'Maxilla': ['Upper ' + t for t in ('medial incisor', 'lateral incisor', 'canine', 'first premolar', 'second premolar', 'first molar tooth', 'second molar tooth')],
  'Mandible': ['Lower ' + t + s for t in ('medial incisor', 'lateral incisor', 'canine', 'first premolar', 'second premolar', 'first molar tooth', 'second molar tooth') for s in ('.r', '.l')],
}

MUSCLES = {
  'm-head': {'pair': ['Temporalis muscle', 'Superficial part of masseter', 'Deep part of masseter', 'Medial pterygoid muscle', 'Superior head of lateral pterygoid muscle', 'Inferior head of lateral pterygoid muscle',
      'Bucinator', 'Orbicularis oris muscle', 'Orbital part of orbicularis oculi', 'Palpebral part of orbicularis oculi', 'Zygomaticus major muscle', 'Zygomaticus minor muscle', 'Levator labii superioris', 'Levator nasolabialis',
      'Levator anguli oris', 'Depressor anguli oris', 'Depressor labii inferioris', 'Mentalis muscle', 'Nasalis muscle', 'Procerus muscle', 'Corrugator supercilii', 'Risorius muscle', 'Frontalis muscle', 'Occipitalis muscle',
      'Sternocleidomastoid muscle', 'Splenius capitis muscle', 'Levator scapulae', 'Scalenus anterior muscle', 'Scalenus medius muscle', 'Scalenus posterior muscle', 'Longus capitis muscle', 'Longus colli muscle',
      'Anterior belly of digastric muscle', 'Posterior belly of digastric muscle', 'Intermediate tendon of digastric muscle', 'Stylohyoid muscle', 'Mylohyoid muscle', 'Geniohyoid muscle', 'Hyoglossus muscle', 'Genioglossus muscle',
      'Omohyoid muscle', 'Sternohyoid muscle', 'Sternothyroid muscle', 'Thyrohyoid muscle', 'Inferior pharyngeal constrictor', 'Middle pharyngeal constrictor', 'Superior pharyngeal constrictor',
      'Straight part of cricothyroid muscle', 'Oblique part of cricothyroid muscle', 'Descending part of trapezius muscle', 'Transverse part of trapezius muscle', 'Ascending part of trapezius muscle'], 'mid': []},
  'm-trunk': {'pair': ['Psoas major', 'Iliacus muscle', 'Quadratus lumborum muscle', 'Internal intercostal muscles', 'Inguinal ligament'], 'mid': ['Diaphragm']},
  'm-arm': {'pair': ['Clavicular part of deltoid muscle', 'Acromial part of deltoid muscle', 'Scapular spinal part of deltoid muscle', 'Clavicular head of pectoralis major muscle', 'Sternocostal head of pectoralis major muscle',
      '(Abdominal part of pectoralis major muscle)', 'Pectoralis minor muscle', 'Subclavius muscle', 'Subscapularis muscle', 'Supraspinatus muscle', 'Infraspinatus muscle', 'Teres minor muscle', 'Teres major muscle', 'Latissimus dorsi muscle',
      'Serratus anterior muscle', 'Coracobrachialis muscle', 'Long head of biceps brachii', 'Short head of biceps brachii', 'Brachialis muscle', 'Long head of triceps brachii', 'Lateral head of triceps brachii', 'Medial head of triceps brachii',
      'Anconeus muscle', 'Brachioradialis muscle', 'Extensor carpi radialis longus', 'Extensor carpi radialis brevis', 'Supinator', 'Superficial head of pronator teres', 'Deep head of pronator teres', 'Flexor carpi radialis', 'Palmaris longus muscle',
      'Humeral head of flexor carpi ulnaris', 'Ulnar head of flexor carpi ulnaris', 'Humero-ulnar head of flexor digitorum superficialis', 'Radial head of flexor digitorum superficialis', 'Flexor digitorum profundus', 'Flexor pollicis longus',
      'Pronator quadratus', 'Extensor digitorum', 'Extensor digiti minimi', 'Humeral head of extensor carpi ulnaris', 'Ulnar head of extensor carpi ulnaris', 'Abductor pollicis longus', 'Extensor pollicis brevis', 'Extensor pollicis longus', 'Extensor indicis',
      'Abductor pollicis brevis', 'Superficial head of flexor pollicis brevis', 'Deep head of flexor pollicis brevis', 'Opponens pollicis muscle', 'Oblique head of adductor pollicis', 'Transverse head of adductor pollicis',
      'Abductor digiti minimi of hand', 'Flexor digiti minimi of hand', 'Opponens digiti minimi muscle of hand', 'Lumbrical muscles of hand', 'Dorsal interossei muscles of hand', 'Palmar interossei muscles',
      'Flexor retinaculum of wrist', 'Extensor retinaculum of wrist'], 'mid': []},
  'm-leg': {'pair': ['Gluteus maximus muscle', 'Gluteus medius muscle', 'Gluteus minimus muscle', 'Piriformis muscle', 'Obturator internus', 'Obturator externus', 'Superior gemellus muscle', 'Inferior gemellus muscle', 'Quadratus femoris muscle',
      'Tensor fasciae latae', 'Iliotibial tract', 'Sartorius muscle', 'Rectus femoris muscle', 'Vastus lateralis muscle', 'Vastus medialis muscle', 'Vastus intermedius muscle', 'Pectineus muscle', 'Adductor longus', 'Adductor brevis', 'Adductor magnus',
      'Gracilis muscle', 'Long head of biceps femoris', 'Short head of biceps femoris', 'Semitendinosus muscle', 'Semimembranosus muscle', 'Popliteus muscle', 'Tibialis anterior muscle', 'Extensor digitorum longus', 'Tendon of extensor digitorum longus',
      'Extensor hallucis longus', 'Fibularis longus muscle', 'Fibularis brevis muscle', 'Fibularis tertius muscle', 'Medial head of gastrocnemius', 'Lateral head of gastrocnemius', 'Soleus muscle', 'Plantaris muscle', 'Calcaneal tendon',
      'Tibialis posterior muscle', 'Flexor digitorum longus', 'Flexor hallucis longus', 'Extensor digitorum brevis', 'Extensor hallucis brevis', 'Abductor hallucis', 'Abductor digiti minimi of foot', 'Flexor digitorum brevis',
      'Dorsal interossei muscles of foot', 'Superior extensor retinaculum of ankle', 'Inferior extensor retinaculum of ankle'], 'mid': []},
}

ORGANS = {
  'o-chest': {'pair': [], 'mid': ['Left ventricle', 'Right ventricle', 'Left atrium', 'Right atrium', 'Trachea', 'Oesophagus', 'Superior lobe of right lung', 'Middle lobe of right lung', 'Inferior lobe of right lung',
      'Superior lobe of left lung', 'Inferior lobe of left lung', 'Left main bronchus', 'Right main bronchus', 'Bifurcation of pulmonary trunk']},
  'o-abdomen': {'pair': [], 'mid': ['Liver', 'Gallbladder', 'Stomach', 'Duodenum', 'Pancreas', 'Spleen', 'Kidney.r', 'Kidney.l', 'Suprarenal gland.r', 'Suprarenal gland.l', 'Ureter.r', 'Ureter.l', 'Urinary bladder',
      'Jejunum', 'Ascending colon', 'Transverse colon', 'Descending colon', 'Sigmoid colon', 'Vermiform appendix', 'Testis.r', 'Testis.l']},
  'o-neck': {'pair': ['Parotid gland', 'Submandibular gland'], 'mid': ['Thyroid gland', 'Tongue']},
}
ORGAN_MERGE = {
  'Left main bronchus': ['Left superior lobar bronchus', 'Left inferior lobar bronchus'],
  'Right main bronchus': ['Right superior lobar bronchus', 'Intermediate bronchus.r', 'Middle lobar bronchus.r', 'Right inferior lobar bronchus'],
  'Bifurcation of pulmonary trunk': ['Right pulmonary artery', 'Left pulmonary artery', 'Pulmonary trunk'],
  'Kidney.r': ['Renal pelvis.r'], 'Kidney.l': ['Renal pelvis.l'],
  'Testis.r': ['Epididymis.r'], 'Testis.l': ['Epididymis.l'],
}
