# -*- coding: utf-8 -*-
"""Збирає js/voice-more.js: фрази другої версії з extra.json (той самий голос Leda).
   python3 tools/voice/more.py"""
import json, os, re
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
src = open('js/voice-data.js', encoding='utf-8').read()
have = json.JSONDecoder().raw_decode(src[src.index('root.voiceData = ') + 17:])[0]
extra = json.load(open('tools/voice/extra.json', encoding='utf-8'))
code = open('js/learning.js', encoding='utf-8').read()
words = re.findall(r"\['([А-ЯІЇЄҐ]+)', '[^']+'(?:, '([^']+)')?\]", code[code.index('learning.WORDS'):code.index('learning.wordKey')])
keys = [k or w[0] + w[1:].lower() + '!' for w, k in words] + [
    'Склади слово!', 'Яка перша літера?', 'Яка цифра йде далі?', 'Далі йде...', 'Ой! Цифра загубилась! Яка це цифра?', 'Усі цифри на місці!', 'Турбо!', 'Скільки буде', 'Якої літери бракує?', 'Їдемо далі!', 'Поїхали!', 'Повний вперед!',
    'Обігнали!', 'Стрибок!', 'Ой, калюжа!', 'Порахуймо разом!', 'Знайди картинку до слова!', 'Помий машинку!', 'Погаси вогонь!', 'Збери врожай!',
    'Що буде далі?', 'Продовж візерунок!', 'Прочитай слово!', 'Скільки всього?'] + ['%d!' % n for n in [*range(11, 21), 25]]
out = {}
for k in dict.fromkeys(keys):
    if k in have: continue
    if k in extra: out[k] = extra[k]
    else: print('ще не начитано:', k)
with open('js/voice-more.js', 'w', encoding='utf-8') as f:
    f.write('// Згенеровано tools/voice/more.py, не редагувати вручну.\n(function (root) {\n  root.voiceMore = '
            + json.dumps(out, ensure_ascii=False, separators=(',\n', ':'))
            + ";\n  if (typeof module !== 'undefined' && module.exports) module.exports = root.voiceMore;\n"
              "})(typeof window !== 'undefined' ? (window.RG = window.RG || {}) : {});\n")
print('фраз', len(out), 'КБ', os.path.getsize('js/voice-more.js') // 1024)
