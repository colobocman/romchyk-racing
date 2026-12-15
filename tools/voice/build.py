"""Ріже записи голосу Gemini на фрагменти й складає js/voice-data.js.

  python3 tools/voice/build.py texts            # тексти, які треба начитати
  python3 tools/voice/build.py pack ТЕКА_WAV    # потрібен ffmpeg

Записи зроблено в Google AI Studio (Gemini TTS, голос Leda), у три тони:
A — веселий, B — захоплений, C — ніжний. У тексті після кожного рядка стоїть
<long pause>, за цими паузами запис і ріжеться. Речення з буквами й числами гра
складає з частин сама: audio.voiceParts у js/audio.js.
"""
import array, base64, json, math, os, subprocess, sys, wave

ONE = ['', 'один', 'два', 'три', 'чотири', "п'ять", 'шість', 'сім', 'вісім', "дев'ять", 'десять']
LETTERS = dict(zip('АБВГҐДЕЄЖЗИІЇЙКЛМНОПРСТУФХЦЧШЩЮЯ', (
    'а бе ве ге ґе де е є же зе и і ї йот ка ел ем ен о пе ер ес те у еф ха це че ша ща ю я').split()))


def lead(*texts):
    return [(t, t + '...') for t in texts]


def named(*texts):
    return [(t, t + '!') for t in texts]


def same(*texts):
    return [(t, t) for t in texts]


# (ключ у грі, що начитано)
LET = (lead('Проїдь через букву', 'Проїдь через', 'Знайди букву', 'Знайди', 'Це буква', 'Це')
       + same('Наступного разу вийде!')
       + [(ch, f'«{n}»!') for ch, n in LETTERS.items()] + [('Ь', "м'який знак!")])
NUM = (lead('Проїдь через цифру', 'Проїдь через число', 'Це цифра', 'Це число', 'Скільки буде')
       + [(f'{i}!', ONE[i] + '!') for i in range(1, 11)]
       + [(f'{i} плюс', ONE[i] + ' плюс...') for i in range(1, 10)]
       + [(f'{i} мінус', ONE[i] + ' мінус...') for i in range(2, 11)]
       + [(f'{i}?', ONE[i] + '?') for i in range(1, 10)])
PHR = same('Молодець!', 'Супер!', 'Чудово!', 'Так тримати!', 'Вау, правильно!', 'Оце швидкість!',
           'Ти справжній гонщик!', 'Ой, спробуй ще!', 'Майже! Спробуй ще раз!', 'Скільки вагонів у потяга?',
           'Скільки конусів на дорозі?', 'Фініш! Перемога!', 'Перемога! Ти справжній чемпіон!', 'Нова наліпка!')
OBJ = named('Червона гоночна', 'Синій джип', 'Зелений баггі', 'Жовтий пікап', 'Фіолетовий кабріолет',
            'Райдужний болід', 'Гори', 'Море', 'Місто', 'Гоночна машинка', 'Джип', 'Таксі', 'Поліцейська машина',
            'Пожежна машина', 'Трактор', 'Потяг', 'Вагончик', 'Автобус', 'Вантажівка', 'Гелікоптер', 'Літак',
            'Ракета', 'Вітрильник', 'Катер', 'Маяк', 'Песик', 'Котик', 'Лисичка', 'Ведмедик', 'Зайчик', 'Левеня',
            'Черепашка', 'Дельфін', 'Три', 'Два', 'Один')
SCR = same('Привіт, гонщику! Натискай грати!', 'Хто сьогодні гонщик?', 'Обери машинку!', 'Куди поїдемо?',
           'Я готовий! Поїхали!', 'Чур я перший!', 'Мотор уже гуде!', 'Я готова! Поїхали!', 'Руш!', 'Твої наліпки!',
           'Проїдь гонку і отримаєш наліпку!', 'Цю наліпку ще треба виграти!')
# Файл -> (тон, рядки). Порядок тонів у грі: A, B, C.
TAKES = [('A-letters', 0, LET), ('A-numbers', 0, NUM + PHR), ('A-names', 0, OBJ), ('A-screens', 0, SCR),
         ('B-letters', 1, LET), ('B-numbers', 1, NUM + PHR),
         ('C-letters', 2, LET), ('C-numbers', 2, NUM + PHR)]


def load(path):
    with wave.open(path) as w:
        assert w.getsampwidth() == 2 and w.getnchannels() == 1, path
        a = array.array('h')
        a.frombytes(w.readframes(w.getnframes()))
        return a, w.getframerate()


def rms(a):
    return math.sqrt(sum(x * x for x in a) / max(1, len(a)))


def segments(a, sr, min_gap=0.18, thr=220, hop=0.01):
    n, out, st, last = int(sr * hop), [], None, 0
    for i in range(0, len(a), n):
        if rms(a[i:i + n]) <= thr:
            continue
        k = i // n
        if st is None:
            st = k
        elif k - last > min_gap / hop:
            out.append((st * hop, (last + 1) * hop))
            st = k
        last = k
    out.append((st * hop, (last + 1) * hop))
    return [s for s in out if s[1] - s[0] > 0.12]


def align(a, sr, texts):
    """Межі фраз: довжина має пасувати тексту, а паузи між фразами — бути найдовшими."""
    s = segments(a, sr)
    syl = [max(1, sum(c in 'аеиіоуєюяї' for c in t.lower())) + 1.2 for t in texts]
    k = sum(y - x for x, y in s) / sum(syl)
    want, n, m, inf = [x * k for x in syl], len(texts), len(s), float('inf')
    assert m >= n, f'фрагментів {m}, а рядків {n}'
    gap = [0] + [s[i][0] - s[i - 1][1] for i in range(1, m)]
    best = [[inf] * (m + 1) for _ in range(n + 1)]
    back = [[0] * (m + 1) for _ in range(n + 1)]
    best[0][0] = 0
    for i in range(1, n + 1):
        for j in range(i, m + 1):
            for p in range(max(i - 1, j - 6), j):
                if best[i - 1][p] == inf:
                    continue
                d = s[j - 1][1] - s[p][0]
                c = best[i - 1][p] + ((d - want[i - 1]) / (0.25 + 0.25 * want[i - 1])) ** 2
                c += sum(max(0, gap[q] - 0.35) * 8 for q in range(p + 1, j))
                c += max(0, 0.7 - gap[p]) * 12 if p else 0
                if c < best[i][j]:
                    best[i][j], back[i][j] = c, p
    cuts, j = [], m
    for i in range(n, 0, -1):
        p = back[i][j]
        cuts.append((s[p][0], s[j - 1][1]))
        j = p
    return cuts[::-1]


def clip(a, sr, x, y, key):
    """Однакова гучність, м'які краї; короткі букви трохи розтягнуто, протяжні зачини — стиснуто."""
    raw = a[max(0, int((x - 0.04) * sr)):int((y + 0.12) * sr)]
    loud = [v for i in range(0, len(raw), 240) for v in [rms(raw[i:i + 240])] if v > 400] or [rms(raw)]
    level = math.sqrt(sum(v * v for v in loud) / len(loud))
    gain = min(4200 / level, 29000 / max(1, max(abs(v) for v in raw)))
    n, fi, fo = len(raw), int(sr * 0.008), int(sr * 0.05)
    pcm = array.array('h', (int(v * gain * min(1, i / fi, (n - i) / fo)) for i, v in enumerate(raw)))
    d, tempo = y - x, 1
    if len(key) == 1 and key != 'Ь':
        tempo = max(0.8, min(1, d / 0.45))
    elif (key + '...') in dict((v, k) for k, v in LET + NUM):
        tempo = max(1, min(1.25, d / 1.45))
    return base64.b64encode(subprocess.run(
        ['ffmpeg', '-v', 'error', '-f', 's16le', '-ar', str(sr), '-ac', '1', '-i', '-', '-af', f'atempo={tempo:.3f}',
         '-b:a', '40k', '-map_metadata', '-1', '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'],
        input=pcm.tobytes(), check=True, capture_output=True).stdout).decode()


def pack(src, dst):
    data = {}
    for name, tone, lines in TAKES:
        a, sr = load(os.path.join(src, name + '.wav'))
        for (key, _), (x, y) in zip(lines, align(a, sr, [t for _, t in lines])):
            variants = data.setdefault(key, [])
            assert len(variants) == tone, (name, key)
            variants.append(clip(a, sr, x, y, key))
    with open(dst, 'w', encoding='utf-8') as f:
        f.write('// Згенеровано tools/voice/build.py, не редагувати вручну.\n'
                '// Фрагмент -> записи в різних тонах (mp3, base64): веселий, захоплений, ніжний.\n'
                '(function (root) {\n  root.voiceData = ' + json.dumps(data, ensure_ascii=False, separators=(',\n', ':'))
                + ";\n  if (typeof module !== 'undefined' && module.exports) module.exports = root.voiceData;\n"
                "})(typeof window !== 'undefined' ? (window.RG = window.RG || {}) : {});\n")
    print('фрагментів:', len(data), 'записів:', sum(map(len, data.values())), 'КБ:', os.path.getsize(dst) // 1024)


if __name__ == '__main__':
    if sys.argv[1:2] == ['texts']:
        for name, _, lines in TAKES:
            print(f'== {name}\n' + ' <long pause>\n'.join(t for _, t in lines) + '\n')
    else:
        pack(sys.argv[2], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'js', 'voice-data.js'))
