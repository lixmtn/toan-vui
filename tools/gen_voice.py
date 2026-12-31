#!/usr/bin/env python3
"""Tạo sẵn giọng đọc tiếng Việt (Gemini TTS, giọng Kore) cho mọi câu Toán Vui nói.

Mỗi câu (tách theo . ! ?) = 1 file audio/vi/<hash>.mp3, danh sách ở audio/vi/index.json.
app.js ghép các câu lại khi phát; câu nào chưa có file thì dùng giọng iPad như cũ.

  python3 tools/gen_voice.py --dry      # chỉ đếm số câu
  python3 tools/gen_voice.py            # tạo các câu còn thiếu (key: gemini_test_key trong ~/Documents/key/.env)

Thêm câu mới trong app.js → thêm template vào corpus() rồi chạy lại; chỉ câu mới tốn tiền.
"""
import base64, json, os, re, subprocess, sys, tempfile, threading, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.environ.get('OUT') or os.path.join(ROOT, 'audio', 'vi')
MODEL = os.environ.get('MODEL', 'gemini-2.5-pro-preview-tts')
PRICE = (1e-6, 20e-6) if 'pro' in MODEL else (0.5e-6, 10e-6)  # $/token vào, ra
MAXUSD = float(os.environ.get('MAXUSD', 3))  # trần chi phí mỗi lần chạy
VOICE = 'Kore'
STYLE = 'Đọc bằng giọng cô giáo mầm non người Việt miền Nam, ấm áp, vui vẻ, chậm rãi, rõ dấu. Đọc đúng nguyên văn, không thêm bớt chữ nào: '

STYLE_Q = ('Say in Vietnamese, with the warm, cheerful, slow voice of a Southern Vietnamese preschool teacher, '
           'clear tones. Say exactly this sentence and nothing else: ')

NUMW = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín', 'mười']
W = lambda n: NUMW[n] if 0 <= n <= 10 else str(n)
cap = lambda s: s[:1].upper() + s[1:]
PRAISE = ['Đúng rồi!', 'Giỏi quá!', 'Chính xác!', 'Hay quá!', 'Tuyệt vời!']
ITEMS = ['quả dâu', 'cái bánh', 'viên kẹo', 'quả cam', 'con bọ rùa', 'ngôi sao', 'cái bánh kem', 'quả táo']
FOODS = ['cái bánh', 'quả dâu', 'cái bánh vòng', 'cây kẹo', 'quả chuối']
SCENES = [('con chim', 'bay tới'), ('con cá', 'bơi tới'), ('con vịt', 'bơi tới'), ('con ong', 'bay tới'), ('chú thỏ', 'nhảy tới'), ('con ốc sên', 'bò tới')]
NAMES = ['Minh', 'Pony']


def split(text):  # phải khớp splitSentences() trong app.js
    return [s.strip() for s in re.split(r'(?<=[.!?])\s+', text) if s.strip()]


def key(s):  # phải khớp vkey() trong app.js
    return re.sub(r'\s+', ' ', s.strip().lower())


def fnv(s):  # FNV-1a 32-bit trên UTF-16 code units, giống JS
    h = 0x811c9dc5
    b = s.encode('utf-16-le')
    for i in range(0, len(b), 2):
        h ^= b[i] | (b[i + 1] << 8)
        h = (h * 0x01000193) & 0xffffffff
    return format(h, '08x')


def corpus():
    T = []
    add = T.append
    nouns = sorted(set(ITEMS + FOODS + [n for n, _ in SCENES]))
    for n in range(11):
        add(W(n)); add(W(n) + '...')
    T += PRAISE
    T += ['Mình cùng đếm nhé!', 'Chưa đúng rồi, thử lại nhé!', 'Gần đúng rồi, con thử số khác xem!', 'Nhìn kỹ lại nè!',
          'Hôm nay mình chơi gì nè?', 'Con được thêm một bông hoa.', 'Chơi xong năm lượt là được một bông hoa nè!',
          'Nhìn nè!', 'Có mấy chấm?', 'Nhìn thật nhanh nhé!', 'Vậy có mấy chấm?',
          'Chuyển bớt qua đĩa kia đi.', 'Cách này con tìm rồi!', 'Thử chia kiểu khác nhé.', 'Thử kiểu khác nhé.',
          'Còn cách chia nào khác nữa không?', 'Con chia ra hai đĩa nhé!', 'Đầy khung rồi!',
          'Chạm vào ô trống cho đầy khung nhé!', 'Cần thêm mấy chấm?', 'Bạn Măm đói bụng!', 'Măm măm, no rồi!', 'Măm no rồi!',
          'Một, hai, ba, bốn, năm.', 'Sáu là bốn với hai.', 'Con giỏi quá!']
    for nm in NAMES:
        add(f'Chào {nm}!'); add(f'Giỏi quá {nm}!')
        T += [f'Vườn của {nm} có {g} bông hoa.' for g in range(1, 41)]
    for z in range(1, 11):
        add(f'{cap(W(z))} chấm.'); add(f'Đây là nhà số {W(z)}.'); add(f'Nhà số {W(z)} sáng đèn hết rồi!')
        add(f'Có {W(z)} chấm đỏ.'); add(f'Có {W(z)} chấm.'); add(f'Đếm tiếp từ {W(z)} nhanh hơn nè!')
        add(f'Ngoài này còn {W(z)}.')
        for t in range(2, 6):
            add(f'Con tìm được {W(t)} cách tách số {W(z)} rồi!')
        for a in range(0, z + 1):
            b = z - a
            add(f'{cap(W(a))} với {W(b)} là {W(z)}.'); add(f'{cap(W(a))} với {W(b)} là {W(z)}!')
            add(f'{cap(W(a))} thêm {W(b)} là {W(z)}.'); add(f'{cap(W(z))} bớt {W(a)} còn {W(b)}.')
            if a and b: add(f'{cap(W(a))} với {W(b)} cũng giống {W(b)} với {W(a)} đó!')
            if b: add(f'Mấy với {W(b)} là {W(z)}?')
            if a: add(f'{cap(W(a))} với mấy là {W(z)}?')
        add(f'Cần thêm mấy chấm cho đủ {W(z)}?')
        add(f'Ba với hai là năm.')
    for n in nouns:
        add(f'Đĩa nào cũng phải có {n} nhé!'); add(f'Có mấy {n} trốn trong chén?'); add(f'Mấy {n} đang trốn?')
        add(f'Có mấy {n} trốn?'); add(f'Có tất cả mấy {n}?'); add(f'Trên đĩa còn mấy {n}?'); add(f'Còn mấy {n}?')
        for z in range(1, 11):
            add(f'Có {W(z)} {n}.'); add(f'Bông có {W(z)} {n}.'); add(f'Còn {W(z)} {n} ở ngoài.')
            add(f'Có {W(z)} {n} trốn trong chén.'); add(f'Con cho Măm ăn {W(z)} {n} nhé.')
    for n, v in SCENES:
        for b in range(1, 10):
            add(f'{cap(v)} thêm {W(b)} {n} nữa.')
    seen, out = set(), []
    for t in T:
        for s in split(t):
            k = key(s)
            if k not in seen: seen.add(k); out.append(s)
    return out


BATCH_STYLE = ('Đọc bằng giọng cô giáo mầm non người Việt miền Nam, ấm áp, vui vẻ, chậm rãi, rõ dấu. '
               'Đọc lần lượt từng dòng dưới đây đúng nguyên văn, nghỉ hẳn hai giây giữa các dòng:\n\n')


def speech_spans(pcm, nsec=0.9):
    """Các đoạn có tiếng (giây) trong pcm, ngăn cách bởi khoảng lặng >= nsec."""
    o = subprocess.run(['ffmpeg', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', '-', '-af',
                        f'silencedetect=noise=-40dB:d={nsec}', '-f', 'null', '-'], input=pcm, capture_output=True).stderr.decode()
    sil = list(zip(map(float, re.findall(r'silence_start: ([\d.]+)', o)), map(float, re.findall(r'silence_end: ([\d.]+)', o))))
    total = len(pcm) / 48000
    spans, cur = [], 0.0
    for a, b in sil:
        if a - cur > 0.15: spans.append((cur, a))
        cur = b
    if total - cur > 0.15: spans.append((cur, total))
    return spans


def tts(text, apikey, batch=False):
    # câu toán thuần ("Hai với ba là năm.") hay bị model hiểu là câu hỏi → không ra audio; QUOTE=1 bọc ngoặc
    prompt = (BATCH_STYLE + text) if batch else (STYLE_Q + text) if os.environ.get('QUOTE') else (STYLE + text)
    body = {'contents': [{'parts': [{'text': prompt}]}],
            'generationConfig': {'responseModalities': ['AUDIO'],
                                 'speechConfig': {'voiceConfig': {'prebuiltVoiceConfig': {'voiceName': VOICE}}}}}
    url = f'https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent?key={apikey}'
    for attempt in range(10):
        if attempt == 3 and not batch:  # câu toán thuần hay bị từ chối; viết bằng chữ số ("2 với 3 là 5.") thì model đọc
            digits = re.sub(r'\b(' + '|'.join(NUMW) + r')\b', lambda m: str(NUMW.index(m.group(1).lower())), text, flags=re.I)
            body['contents'][0]['parts'][0]['text'] = STYLE + digits
        try:
            req = urllib.request.Request(url, json.dumps(body).encode(), {'Content-Type': 'application/json'})
            j = json.loads(urllib.request.urlopen(req, timeout=240).read())
            part = j['candidates'][0]['content']['parts'][0]
            return base64.b64decode(part['inlineData']['data']), j.get('usageMetadata', {})
        except urllib.error.HTTPError as e:
            msg = e.read()[:300]
            if e.code in (429, 500, 503):
                time.sleep(min(60, 5 * 2 ** attempt)); continue
            raise RuntimeError(f'{e.code} {msg}')
        except (KeyError, IndexError):  # finishReason OTHER: không có audio, thử lại ngay
            time.sleep(1)
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            time.sleep(3 * (attempt + 1))
    raise RuntimeError('hết lượt thử')


def batch_mp3(lines, apikey):
    """1 request cho nhiều câu, cắt theo khoảng lặng. Trả về True nếu cắt đúng số câu."""
    pcm, u = tts('\n'.join(lines), apikey, batch=True)
    spans = speech_spans(pcm)
    if len(spans) != len(lines):
        return False, u
    for line, (a, b) in zip(lines, spans):
        i0, i1 = max(0, int((a - 0.08) * 24000)) * 2, min(len(pcm), int((b + 0.08) * 24000) * 2)
        to_mp3(pcm[i0:i1], os.path.join(OUT, fnv(key(line)) + '.mp3'))
    return True, u


def to_mp3(pcm, dst):
    with tempfile.NamedTemporaryFile(suffix='.pcm', delete=False) as f:
        f.write(pcm); src = f.name
    trim = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,apad=pad_dur=0.05'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', src,
                    '-af', trim, '-ac', '1', '-ar', '24000', '-b:a', '40k', dst], check=True)
    os.unlink(src)


def main():
    lines = corpus()
    os.makedirs(OUT, exist_ok=True)
    idx_path = os.path.join(OUT, 'index.json')
    idx = json.load(open(idx_path)) if os.path.exists(idx_path) else {}
    for s in lines:  # file mp3 đã có (vd. lần chạy trước bị dừng giữa chừng) → đưa lại vào index
        h = fnv(key(s)); f = os.path.join(OUT, h + '.mp3')
        if h not in idx and os.path.exists(f) and os.path.getsize(f) > 500:
            idx[h] = s
    todo = [s for s in lines if fnv(key(s)) not in idx]
    print(f'{len(lines)} câu, đã có {len(lines) - len(todo)}, cần tạo {len(todo)} ({sum(map(len, todo))} ký tự)')
    if os.environ.get('LIMIT'): todo = todo[:int(os.environ['LIMIT'])]
    if '--dry' in sys.argv or not todo:
        return
    env = dict(l.strip().split('=', 1) for l in open(os.path.expanduser('~/Documents/key/.env')) if '=' in l)
    apikey = env['gemini_test_key']
    tok = {'in': 0, 'out': 0}
    done = [0]

    lock = threading.Lock()

    def account(u, lines):
        with lock:
            tok['in'] += u.get('promptTokenCount', 0); tok['out'] += u.get('candidatesTokenCount', 0)
            for l in lines: idx[fnv(key(l))] = l
            done[0] += len(lines)
            json.dump(idx, open(idx_path, 'w'), ensure_ascii=False, indent=0, sort_keys=True)
            print(f'  {done[0]}/{len(todo)}  ~${tok["in"] * PRICE[0] + tok["out"] * PRICE[1]:.3f}', flush=True)

    def work(lines):
        if tok['in'] * PRICE[0] + tok['out'] * PRICE[1] > MAXUSD:
            raise RuntimeError('chạm trần MAXUSD, dừng')
        ok, u = False, {}
        for _ in range(2 if len(lines) > 1 else 0):  # gộp nhiều câu; cắt lệch số câu thì thử lại, rồi mới đọc từng câu
            try: ok, u2 = batch_mp3(lines, apikey); u = {k: u.get(k, 0) + u2.get(k, 0) for k in ('promptTokenCount', 'candidatesTokenCount')}
            except RuntimeError: ok = False
            if ok: return account(u, lines)
        if u: account(u, [])
        for l in lines:
            pcm, u = tts(l, apikey)
            to_mp3(pcm, os.path.join(OUT, fnv(key(l)) + '.mp3'))
            account(u, [l])

    B = int(os.environ.get('BATCH', 1))  # >1: gộp nhiều câu/request (nhanh hơn khi API ổn định)
    groups = [todo[i:i + B] for i in range(0, len(todo), B)]
    with ThreadPoolExecutor(int(os.environ.get('JOBS', 8))) as ex:
        for f in [ex.submit(work, g) for g in groups]:
            try: f.result()
            except Exception as e: print('  lỗi:', e, flush=True)
    json.dump(idx, open(idx_path, 'w'), ensure_ascii=False, indent=0, sort_keys=True)
    print(f'xong {done[0]}/{len(todo)} · token in {tok["in"]} out {tok["out"]} · ước tính ${tok["in"] * PRICE[0] + tok["out"] * PRICE[1]:.3f}')


if __name__ == '__main__':
    main()
