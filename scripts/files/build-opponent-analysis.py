# -*- coding: utf-8 -*-
import sys, copy
from pptx import Presentation
from pptx.util import Emu, Pt
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE, MSO_CONNECTOR
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.dml import MSO_LINE_DASH_STYLE
from pptx.oxml.ns import qn

SRC, OUT = sys.argv[1], sys.argv[2]
BG, PANEL, LIME, INK, SUB, MUTE, RULE = '0D1420', '151E2E', 'C6F24E', 'EDEBE4', 'B8C0CC', '8A93A3', '2A3548'
RED = 'E5484D'
I = 914400
MX = 812800                      # 바깥 여백
W, H = 12192000, 6858000
CW = W - 2 * MX

prs = Presentation(SRC)
ids = prs.slides._sldIdLst
for sid in list(ids):
    prs.part.drop_rel(sid.rId); ids.remove(sid)
blank = [l for l in prs.slide_layouts if l.name == 'Blank'][0]

def rgb(h): return RGBColor.from_string(h)

def new(bg=BG, note=''):
    s = prs.slides.add_slide(blank)
    f = s.background.fill; f.solid(); f.fore_color.rgb = rgb(bg)
    if note: s.notes_slide.notes_text_frame.text = note
    return s

def tb(s, x, y, w, h, text, size=15, color=INK, bold=False, align='l', anchor='t', spc=None, lh=None):
    sh = s.shapes.add_textbox(Emu(int(x)), Emu(int(y)), Emu(int(w)), Emu(int(h)))
    tf = sh.text_frame; tf.word_wrap = True
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = {'t': MSO_ANCHOR.TOP, 'm': MSO_ANCHOR.MIDDLE, 'b': MSO_ANCHOR.BOTTOM}[anchor]
    lines = text if isinstance(text, list) else [text]
    for i, ln in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = {'l': PP_ALIGN.LEFT, 'c': PP_ALIGN.CENTER, 'r': PP_ALIGN.RIGHT}[align]
        p.line_spacing = Pt(lh if lh else round(size * 1.45))
        r = p.add_run(); r.text = ln
        f = r.font; f.size = Pt(size); f.bold = bold; f.color.rgb = rgb(color); f.name = 'Pretendard'
        rp = r._r.get_or_add_rPr()
        for tag in ('a:ea', 'a:cs'):
            e = rp.makeelement(qn(tag), {'typeface': 'Pretendard'}); rp.append(e)
        if spc is not None: rp.set('spc', str(spc))
    return sh

def box(s, x, y, w, h, fill=PANEL, line=None, dash=False, radius=0.06, shape=MSO_SHAPE.ROUNDED_RECTANGLE, lw=1):
    sh = s.shapes.add_shape(shape, Emu(int(x)), Emu(int(y)), Emu(int(w)), Emu(int(h)))
    if shape == MSO_SHAPE.ROUNDED_RECTANGLE:
        sh.adjustments[0] = min(0.5, radius * I / min(w, h) * 1.0) if radius > 0.5 else radius
    if fill: sh.fill.solid(); sh.fill.fore_color.rgb = rgb(fill)
    else: sh.fill.background()
    if line:
        sh.line.color.rgb = rgb(line); sh.line.width = Pt(lw)
        if dash: sh.line.dash_style = MSO_LINE_DASH_STYLE.DASH
    else: sh.line.fill.background()
    sh.shadow.inherit = False
    sh.text_frame.text = ''
    return sh

def rule(s, x, y, w, color=RULE, lw=1, x2=None, y2=None):
    c = s.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, Emu(int(x)), Emu(int(y)), Emu(int(x + w if x2 is None else x2)), Emu(int(y if y2 is None else y2)))
    c.line.color.rgb = rgb(color); c.line.width = Pt(lw)
    return c

def pill(s, x, y, text, fill=LIME, color=BG, line=None, w=None):
    w = w or int((len(text) * 0.19 + 0.36) * I)
    h = int(0.3 * I)
    b = box(s, x, y, w, h, fill=fill, line=line, radius=0.5)
    tf = b.text_frame; tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    p = tf.paragraphs[0]; p.alignment = PP_ALIGN.CENTER
    r = p.add_run(); r.text = text; f = r.font; f.size = Pt(12); f.bold = True; f.color.rgb = rgb(color); f.name = 'Pretendard'
    rp = r._r.get_or_add_rPr()
    for tag in ('a:ea', 'a:cs'): rp.append(rp.makeelement(qn(tag), {'typeface': 'Pretendard'}))
    return w

def head(s, kicker, title, sub=None):
    tb(s, MX, MX, CW, 0.29 * I, kicker, 14, LIME, spc=200)
    tb(s, MX, 1206500, CW, 0.52 * I, title, 32, INK, True, spc=-50, lh=40)
    if sub: tb(s, MX, 1851620, CW, 0.38 * I, sub, 16, SUB)

def foot(s, text):
    tb(s, MX, 6253559, CW, 0.22 * I, text, 12, MUTE)

def ph(s, x, y, w, h, lines, size=13):
    box(s, x, y, w, h, fill=PANEL, line='3A465A', dash=True, radius=0.035)
    n = len(lines); lh = round(size * 1.6)
    th = n * lh * 12700
    tb(s, x + 0.2 * I, y + (h - th) / 2, w - 0.4 * I, th, lines, size, MUTE, align='c', lh=lh)

def items(s, x, y, w, rows, size=15, gap=0.42):
    for t in rows:
        tb(s, x, y, w, 0.3 * I, t, size, INK)
        rule(s, x, y + 0.36 * I, w)
        y += gap * I
    return y

def section(no, title, sub, note):
    s = new(LIME, note)
    tb(s, MX, 3416300, CW, 1270000, no, 100, BG, True, lh=100)
    tb(s, MX, 4686300, CW, 838200, title, 60, BG, True, spc=-100, lh=66)
    tb(s, MX, 5702300, CW, 342900, sub, 18, BG)

# ── 운동장(가로) — 도형으로 그려 옮길 수 있다 ──
def pitch(s, x, y, w, h, line='3A465A'):
    box(s, x, y, w, h, fill='111A28', line=line, radius=0.0, shape=MSO_SHAPE.RECTANGLE, lw=1.25)
    rule(s, x + w / 2, y, 0, line, 1.25, x2=x + w / 2, y2=y + h)
    r = h * 9.15 / 68
    box(s, x + w / 2 - r, y + h / 2 - r, 2 * r, 2 * r, fill=None, line=line, shape=MSO_SHAPE.OVAL, lw=1.25)
    for side in (0, 1):
        pw, phh = w * 16.5 / 105, h * 40.3 / 68
        gw, gh = w * 5.5 / 105, h * 18.3 / 68
        px = x if side == 0 else x + w - pw
        gx = x if side == 0 else x + w - gw
        box(s, px, y + (h - phh) / 2, pw, phh, fill=None, line=line, shape=MSO_SHAPE.RECTANGLE, lw=1.25)
        box(s, gx, y + (h - gh) / 2, gw, gh, fill=None, line=line, shape=MSO_SHAPE.RECTANGLE, lw=1.25)

def token(s, cx, cy, text, fill=RED, color='FFFFFF', d=0.34):
    r = d * I / 2
    b = box(s, cx - r, cy - r, 2 * r, 2 * r, fill=fill, line='0D1420', shape=MSO_SHAPE.OVAL, lw=1)
    tf = b.text_frame; tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE; tf.word_wrap = False
    p = tf.paragraphs[0]; p.alignment = PP_ALIGN.CENTER
    r_ = p.add_run(); r_.text = text; f = r_.font; f.size = Pt(11); f.bold = True; f.color.rgb = rgb(color); f.name = 'Pretendard'

# ════════ 1 표지 ════════
s = new(note='표지입니다. 대괄호 안을 상대 팀 · 경기 정보로 바꿉니다. 오른쪽 칸에는 상대 엠블럼이나 경기 사진을 넣습니다.')
tb(s, MX, MX, 7965440, 266700, 'OPPONENT ANALYSIS', 14, LIME, spc=200)
tb(s, MX, 1206500, 6705600, 1676400, ['상대 분석', '[상대 팀]'], 60, INK, True, spc=-100, lh=66)
tb(s, MX, 3060700, 7965440, 342900, '[대회 · 라운드] · [날짜 · 킥오프] · [장소]', 18, INK)
tb(s, MX, 5588000, 7965440, 228600, '[우리 팀] · [분석한 사람] · [분석한 경기 수]', 12, SUB)
tb(s, MX, 5816600, 7965440, 228600, 'PROCESS STUDIO로 정리한 상대 분석', 12, SUB)
ph(s, 7823200, MX, 3556000, 5232400, ['[상대 엠블럼 또는 경기 사진]', '세로 사진 한 장'])

# ════════ 2 채우는 법 ════════
s = new(note='이 장은 안내입니다. 미팅 · 공유 전에 지웁니다.')
head(s, 'HOW TO USE', '이 양식을 채우는 법', '미팅 전에 이 장은 지웁니다.')
rows = [('1', '대괄호 [ ] 안은 모두 예시입니다', '본 것만 내 말로 바꿔 적습니다. 못 본 국면의 장은 지웁니다.'),
        ('2', '한 장에 세 줄까지', '상대가 하는 것 세 줄, 우리의 대응 두 줄. 더 적으면 선수는 기억하지 못합니다.'),
        ('3', '장면 하나를 짝지어 넣습니다', '영상 캡처나 작전판 그림 한 장. 어느 경기 몇 분인지 아래에 적습니다.'),
        ('4', '코치용과 선수용을 가릅니다', '3 ~ 15번은 코치 분석, 16 ~ 18번은 선수 미팅에 그대로 씁니다.')]
y = 2550120
for n, t, d in rows:
    tb(s, MX, y, 0.5 * I, 0.35 * I, n, 22, LIME, True, lh=28)
    tb(s, MX + 0.6 * I, y, 4.3 * I, 0.35 * I, t, 17, INK, True, lh=28)
    tb(s, MX + 5.1 * I, y + 0.03 * I, CW - 5.1 * I, 0.35 * I, d, 14, SUB, lh=24)
    rule(s, MX, y + 0.52 * I, CW)
    y += 0.78 * I
foot(s, '프로세스에서는: 팀 운영 › 경기 › 상대 분석에 같은 국면(공격 시 · 수비 시 · 전환 · 세트피스)으로 메모할 수 있습니다.')

# ════════ 3 한 장 요약 ════════
s = new(note='분석을 다 한 뒤 맨 마지막에 채우는 장입니다. 감독 · 코치진이 이 한 장만 봐도 되게 씁니다.')
head(s, 'SUMMARY', '한 장 요약', '[상대는 어떤 팀인가 — 한 문장으로. 예: 뒤에서 풀어 나오고, 잃으면 바로 누르는 팀]')
cw = (CW - 2 * 0.18 * I) / 3
cards = [('강점', '조심할 것', ['[가장 위협적인 것]', '[두 번째]', '[세 번째]']),
         ('약점', '노릴 것', ['[가장 크게 열리는 곳]', '[두 번째]', '[세 번째]']),
         ('우리 계획', '이렇게 이긴다', ['[공을 가졌을 때]', '[상대에게 있을 때]', '[세트피스 · 전환]'])]
for i, (t, d, ls) in enumerate(cards):
    x = MX + i * (cw + 0.18 * I)
    box(s, x, 2550120, cw, 3291880, radius=0.06)
    tb(s, x + 0.25 * I, 2778720, cw - 0.5 * I, 0.34 * I, t, 20, LIME, True, lh=26)
    tb(s, x + 0.25 * I, 3124901, cw - 0.5 * I, 0.25 * I, d, 12, MUTE)
    items(s, x + 0.25 * I, 3600000, cw - 0.5 * I, ls, 15, 0.62)
foot(s, '프로세스에서는: 팀 운영 › 경기 › 상대 분석 › 결론')

# ════════ 4 최근 경기 ════════
s = new(note='최근 다섯 경기입니다. 직접 본 경기에는 «봄» 칸에 표시합니다. 아래 숫자 넷은 필요한 것으로 이름을 바꿔 씁니다.')
head(s, 'RECENT FORM', '최근 경기')
cols = [('날짜', 1.2), ('상대', 2.6), ('홈 · 원정', 1.2), ('결과', 1.1), ('포메이션', 1.4), ('봄', 0.7), ('메모', 4.19)]
y = 1950000; x = MX
for n, wd in cols:
    tb(s, x, y, wd * I, 0.25 * I, n, 12, MUTE); x += wd * I
rule(s, MX, y + 0.32 * I, CW, '3A465A', 1.25)
y += 0.44 * I
for r in range(5):
    x = MX
    for n, wd in cols:
        v = {'날짜': '[__.__]', '상대': '[상대 팀]', '홈 · 원정': '[홈]', '결과': '[2 : 1 승]', '포메이션': '[4-3-3]', '봄': '[○]', '메모': '[선제 실점 뒤 5-4-1 로 내려섬]'}[n]
        tb(s, x, y, wd * I - 0.1 * I, 0.28 * I, v, 14, INK if n in ('상대', '결과') else SUB); x += wd * I
    rule(s, MX, y + 0.36 * I, CW)
    y += 0.46 * I
nw = (CW - 3 * 0.18 * I) / 4
for i, (n, d) in enumerate([('[9]', '득점 · 5경기'), ('[6]', '실점 · 5경기'), ('[3]', '세트피스 득점'), ('[4]', '후반 30분 뒤 실점')]):
    x = MX + i * (nw + 0.18 * I)
    box(s, x, 4830000, nw, 1.18 * I, radius=0.1)
    tb(s, x + 0.25 * I, 4830000 + 0.16 * I, nw - 0.5 * I, 0.5 * I, n, 30, LIME, True, lh=38)
    tb(s, x + 0.25 * I, 4830000 + 0.74 * I, nw - 0.5 * I, 0.25 * I, d, 12, SUB)
foot(s, '숫자는 직접 센 것만 적습니다. 모르는 칸은 비워 둡니다.')

# ════════ 5 예상 선발 ════════
s = new(note='운동장과 선수 토큰은 도형입니다. 토큰을 끌어 상대 포메이션대로 놓고 번호를 고칩니다. 상대는 오른쪽에서 왼쪽으로 공격하는 것으로 그렸습니다(왼쪽이 우리 골문).')
head(s, 'LINE-UP', '예상 선발 · 포메이션')
lx, lw = MX, 4.1 * I
tb(s, lx, 1950000, lw, 0.6 * I, '[4-3-3]', 40, LIME, True, lh=48)
tb(s, lx, 1950000 + 0.62 * I, lw, 0.25 * I, '기본 포메이션 · 수비할 때 [4-4-2]', 13, SUB)
y = 3050000
for t, d in [('교체 패턴', '[60분쯤 양 윙 교체 · 지고 있으면 투톱]'), ('결장 · 변수', '[주전 CB 경고 누적 · GK 교체 가능]'), ('주장 · 키커', '[주장 6번 · 코너킥 10번 · PK 9번]')]:
    tb(s, lx, y, lw, 0.22 * I, t, 12, MUTE)
    tb(s, lx, y + 0.26 * I, lw, 0.3 * I, d, 14, INK)
    rule(s, lx, y + 0.64 * I, lw)
    y += 0.84 * I
phh = 4.05 * I; pw = phh * 105 / 68; px, py = MX + CW - pw, 1950000
pitch(s, px, py, pw, phh)
F = [(0.94, .5, '1'), (0.78, .14, '2'), (0.80, .38, '4'), (0.80, .62, '5'), (0.78, .86, '3'),
     (0.62, .5, '6'), (0.52, .30, '8'), (0.52, .70, '10'), (0.32, .14, '7'), (0.28, .5, '9'), (0.32, .86, '11')]
for u, v, n in F:
    token(s, px + pw * u, py + phh * v, n, fill=LIME if n == '1' else RED, color=BG if n == '1' else 'FFFFFF')
tb(s, px, py + phh + 0.08 * I, pw, 0.22 * I, '← 상대 공격 방향 · 토큰은 끌어서 옮기고 번호를 고칩니다', 12, MUTE)
foot(s, '프로세스에서는: 팀 운영 › 경기 › 상대 분석의 포메이션 보드 · 작전판 › 내보내기 › PNG 를 붙여도 됩니다.')

# ════════ 6 핵심 선수 ════════
s = new(note='경기를 바꾸는 선수 셋만 고릅니다. «막는 법»은 누가 · 어떻게까지 적습니다.')
head(s, 'KEY PLAYERS', '핵심 선수', '경기를 바꾸는 선수 셋. 무엇을 잘하고, 어떻게 막는가.')
for i in range(3):
    x = MX + i * (cw + 0.18 * I)
    box(s, x, 2550120, cw, 3291880, radius=0.06)
    token(s, x + 0.25 * I + 0.27 * I, 2778720 + 0.27 * I, ['[9]', '[10]', '[7]'][i], d=0.54)
    tb(s, x + 0.95 * I, 2778720 + 0.02 * I, cw - 1.2 * I, 0.3 * I, '[선수 이름]', 17, INK, True, lh=24)
    tb(s, x + 0.95 * I, 2778720 + 0.3 * I, cw - 1.2 * I, 0.25 * I, ['[ST · 오른발 · 188cm]', '[AM · 왼발]', '[RW · 오른발]'][i], 12, MUTE)
    yy = 3560000
    for t, d in [('잘하는 것', '[등지고 받아 돌아서는 플레이]'), ('자주 하는 것', '[왼쪽 하프스페이스로 빠짐]'), ('막는 법', '[CB 가 붙고 DM 이 앞을 막는다]')]:
        tb(s, x + 0.25 * I, yy, cw - 0.5 * I, 0.22 * I, t, 12, LIME if t == '막는 법' else MUTE, t == '막는 법')
        tb(s, x + 0.25 * I, yy + 0.25 * I, cw - 0.5 * I, 0.3 * I, d, 14, INK)
        rule(s, x + 0.25 * I, yy + 0.6 * I, cw - 0.5 * I)
        yy += 0.74 * I
foot(s, '선수 이름 · 사진은 팀 안에서만 씁니다.')

# ════════ 국면 ════════
section('01', '국면별 분석', '상대가 네 국면과 세트피스에서 하는 일', '여기부터 국면별 분석입니다. 장마다 상대가 하는 것 세 줄, 우리의 대응 두 줄, 장면 하나를 짝짓습니다.')

def phase(kicker, title, does, we, cap, note, ask):
    s = new(note=note)
    tb(s, MX, MX, CW, 0.29 * I, kicker, 14, LIME, spc=200)
    tb(s, MX, 1206500, CW, 0.52 * I, title, 32, INK, True, spc=-50, lh=40)
    lw_ = 5.25 * I
    y = 1890000
    pill(s, MX, y, '상대가 하는 것')
    y = items(s, MX, y + 0.5 * I, lw_, does, 16, 0.56)
    y += 0.16 * I
    pill(s, MX, y, '우리의 대응', fill=None, color=LIME, line=LIME)
    items(s, MX, y + 0.5 * I, lw_, we, 16, 0.56)
    rx = MX + 5.75 * I; rw = CW - 5.75 * I
    ph(s, rx, 1890000, rw, 3.9 * I, ['[경기 영상 캡처 또는 작전판 장면]', '이 모습이 실제로 나온 장면 하나'])
    tb(s, rx, 1890000 + 4.0 * I, rw, 0.25 * I, cap, 12, MUTE)
    foot(s, ask)

phase('OPPONENT 01 · 공격 시', '빌드업',
      ['[GK 포함 3명으로 시작, 풀백이 높이 선다]', '[6번이 CB 사이로 내려와 받는다]', '[압박받으면 9번 머리로 길게]'],
      ['[9번이 6번을 가리고 윙이 CB 를 누른다]', '[긴 공 세컨드볼은 우리 6 · 8번이 먼저]'],
      '[상대 팀 · 날짜 · 몇 분] — 영상 링크: [주소]',
      '상대가 뒤에서 어떻게 풀어 나오는지 봅니다. 골킥 · GK 가 잡았을 때 · 압박받을 때를 나눠 보면 쉽습니다.',
      '볼 것: 골킥 배치 · 누가 내려와 받는가 · 압박받으면 어디로 차는가')
phase('OPPONENT 01 · 공격 시', '전진 · 마무리',
      ['[왼쪽에서 만들고 오른쪽 윙이 뒷공간으로]', '[10번이 라인 사이에서 돌아선다]', '[크로스 때 박스 안에 3명, 2선이 늦게]'],
      ['[오른쪽 풀백은 윙을 먼저 본다 · 라인 유지]', '[10번은 DM 이 등 뒤에서 붙는다]'],
      '[상대 팀 · 날짜 · 몇 분] — 영상 링크: [주소]',
      '중앙선을 넘은 뒤 어떻게 골까지 가는지 봅니다. 득점 장면을 먼저 모아 보면 패턴이 보입니다.',
      '볼 것: 주로 쓰는 쪽 · 뒷공간 침투 · 크로스와 컷백 · 박스 안 숫자')
phase('OPPONENT 02 · 수비 시', '압박',
      ['[4-4-2 로 서서 CB 에게 공이 가면 시작]', '[안쪽을 막고 바깥으로 몬다]', '[풀백이 받으면 윙 · 풀백 · 8번이 가둔다]'],
      ['[GK 를 써서 3 대 2 를 만든다]', '[반대쪽 풀백으로 한 번에 바꾼다]'],
      '[상대 팀 · 날짜 · 몇 분] — 영상 링크: [주소]',
      '상대가 어디서부터 · 무엇을 신호로 누르는지 봅니다. 압박이 풀렸을 때 어디가 비는지도 같이 적습니다.',
      '볼 것: 시작 높이 · 압박 신호 · 모는 방향 · 풀리면 비는 곳')
phase('OPPONENT 02 · 수비 시', '블록 · 골문 수비',
      ['[미드블록 4-4-2, 라인 간격이 좁다]', '[풀백이 나가면 CB 사이가 벌어진다]', '[크로스 때 먼 쪽 포스트를 놓친다]'],
      ['[하프스페이스에서 받아 풀백을 끌어낸다]', '[먼 쪽 포스트로 크로스 · 2선이 늦게 들어간다]'],
      '[상대 팀 · 날짜 · 몇 분] — 영상 링크: [주소]',
      '상대가 자리 잡고 지킬 때의 모양과 약한 곳을 봅니다. 실점 장면을 먼저 모아 봅니다.',
      '볼 것: 블록 높이와 모양 · 라인 사이 간격 · 약한 쪽 · 크로스 수비')
phase('OPPONENT 03 · 수비→공격 전환', '공을 되찾은 순간',
      ['[되찾으면 첫 패스는 9번 발밑으로]', '[양 윙이 바로 뒷공간으로 뛴다]', '[못 나가면 6번에게 돌려 소유한다]'],
      ['[잃는 순간 가까운 3명이 바로 누른다]', '[CB 둘 + DM 이 9번 주변에 남는다]'],
      '[상대 팀 · 날짜 · 몇 분] — 영상 링크: [주소]',
      '상대의 역습입니다. 되찾은 뒤 첫 패스가 어디로 가는지, 몇 명이 뛰어나가는지 봅니다.',
      '볼 것: 첫 패스 방향 · 뛰어나가는 선수 · 역습 속도')
phase('OPPONENT 04 · 공격→수비 전환', '공을 잃은 순간',
      ['[잃으면 5초 동안 바로 누른다]', '[풀백이 높아 그 뒤가 빈다]', '[압박이 풀리면 파울로 끊는다]'],
      ['[되찾으면 첫 패스를 풀백 뒤로]', '[한 번에 못 가면 반대쪽으로 바꾼다]'],
      '[상대 팀 · 날짜 · 몇 분] — 영상 링크: [주소]',
      '상대가 공을 잃었을 때입니다. 바로 누르는지 내려서는지, 그때 어디가 비는지 봅니다 — 우리 역습의 길입니다.',
      '볼 것: 바로 누르는가 내려서는가 · 남는 숫자 · 비는 공간')

def setpiece(title, kinds, note, ask):
    s = new(note=note)
    tb(s, MX, MX, CW, 0.29 * I, 'OPPONENT 05 · 세트피스', 14, LIME, spc=200)
    tb(s, MX, 1206500, CW, 0.52 * I, title, 32, INK, True, spc=-50, lh=40)
    for i, (k, a, b) in enumerate(kinds):
        x = MX + i * (cw + 0.18 * I)
        pill(s, x, 1890000, k)
        ph(s, x, 1890000 + 0.44 * I, cw, 2.2 * I, ['[배치 그림 또는 캡처]'], 12)
        yy = 1890000 + 2.84 * I
        tb(s, x, yy, cw, 0.22 * I, '상대가 하는 것', 12, MUTE)
        tb(s, x, yy + 0.25 * I, cw, 0.3 * I, a, 14, INK); rule(s, x, yy + 0.6 * I, cw)
        yy += 0.76 * I
        tb(s, x, yy, cw, 0.22 * I, '우리의 대응', 12, LIME, True)
        tb(s, x, yy + 0.25 * I, cw, 0.3 * I, b, 14, INK); rule(s, x, yy + 0.6 * I, cw)
    foot(s, ask)

setpiece('세트피스 — 상대 공격',
         [('코너킥', '[인스윙 · 가까운 포스트로 4번]', '[4번은 우리 5번이 맡는다]'),
          ('프리킥', '[옆에서는 먼 포스트로 띄운다]', '[라인을 페널티 점에 맞춘다]'),
          ('스로인 · 킥오프', '[롱 스로인 · 2번이 던진다]', '[가까운 포스트 앞에 한 명 더]')],
         '상대가 차는 세트피스입니다. 키커 · 노리는 곳 · 가장 위험한 선수를 적습니다.',
         '볼 것: 키커와 발 · 노리는 곳 · 위험한 선수 · 짧게 하는 신호')
setpiece('세트피스 — 상대 수비',
         [('코너킥', '[지역 + 대인 3명 · 역습에 1명 남김]', '[가까운 포스트 앞을 먼저 채운다]'),
          ('프리킥', '[벽 4명 · 라인이 깊다]', '[라인 앞 공간에 낮게]'),
          ('골킥 · 스로인', '[골킥을 짧게 못 하게 누른다]', '[길게 차고 세컨드볼]')],
         '우리가 찰 때 상대가 어떻게 지키는지 봅니다. 지역인지 대인인지, 어디가 비는지 적습니다.',
         '볼 것: 지역 · 대인 · 역습에 남기는 숫자 · 비는 곳')

# ════════ 경기 계획 ════════
section('02', '경기 계획', '그래서 우리는 이렇게 한다', '여기부터는 선수 미팅에 그대로 쓰는 장입니다. 분석이 아니라 우리가 할 일을 적습니다.')

s = new(note='앞의 «우리의 대응»을 모아 국면마다 한두 줄로 줄입니다. 우리 팀 게임모델의 말로 적습니다.')
head(s, 'GAME PLAN', '우리 경기 계획', '국면마다 한두 줄. 우리 팀의 말로 적습니다.')
qw = (CW - 3 * 0.18 * I) / 4
for i, (n, t, a, b, tag) in enumerate([
        ('01', '공을 가졌을 때', '[GK 를 써서 첫 줄을 넘는다]', '[풀백 뒤로 빠르게]', '빌드업 · 전진 · 마무리'),
        ('02', '잃은 순간', '[가까운 3명이 바로 누른다]', '[9번 주변에 셋이 남는다]', '즉시 압박 · 지연'),
        ('03', '상대에게 있을 때', '[6번을 가리고 바깥으로 몬다]', '[긴 공 세컨드볼 먼저]', '압박 · 블록 · 골문 수비'),
        ('04', '되찾은 순간', '[첫 패스는 풀백 뒤 공간]', '[못 가면 반대쪽으로]', '역습 · 소유 전환')]):
    x = MX + i * (qw + 0.18 * I)
    box(s, x, 2550120, qw, 3291880, radius=0.06)
    tb(s, x + 0.25 * I, 2778720, qw - 0.5 * I, 0.34 * I, n, 22, LIME, True, lh=26)
    tb(s, x + 0.25 * I, 3174901, qw - 0.5 * I, 0.3 * I, t, 17, INK, True, lh=22)
    tb(s, x + 0.25 * I, 3620000, qw - 0.5 * I, 0.6 * I, a, 13, SUB, lh=20)
    rule(s, x + 0.25 * I, 3620000 + 0.66 * I, qw - 0.5 * I)
    tb(s, x + 0.25 * I, 3620000 + 0.8 * I, qw - 0.5 * I, 0.6 * I, b, 13, SUB, lh=20)
    tb(s, x + 0.25 * I, 5384800, qw - 0.5 * I, 0.25 * I, tag, 12, MUTE)
foot(s, '프로세스에서는: 보관함 › 게임모델 › 한 장 — 우리 팀 원칙과 같은 네 칸입니다.')

s = new(note='선수에게는 이 장 하나만 남습니다. 세 가지를 넘기지 않습니다. 동사로 끝나는 짧은 문장으로 적습니다.')
head(s, 'KEY MESSAGES', '오늘 세 가지')
y = 2100000
for n, t, d in [('1', '[6번을 가린다]', '[9번이 등 뒤로 6번을 가리고, 윙이 CB 를 누른다]'),
                ('2', '[풀백 뒤로 간다]', '[되찾으면 첫 패스는 높이 올라온 풀백의 뒷공간]'),
                ('3', '[4번을 놓치지 않는다]', '[코너킥 가까운 포스트 — 5번이 끝까지 붙는다]')]:
    tb(s, MX, y - 0.06 * I, 1.0 * I, 0.9 * I, n, 60, LIME, True, lh=66)
    tb(s, MX + 1.1 * I, y, CW - 1.1 * I, 0.5 * I, t, 30, INK, True, spc=-50, lh=38)
    tb(s, MX + 1.1 * I, y + 0.52 * I, CW - 1.1 * I, 0.3 * I, d, 15, SUB)
    rule(s, MX, y + 1.0 * I, CW)
    y += 1.28 * I
foot(s, '미팅의 마지막 장입니다. 라커룸에 이 장만 인쇄해 붙여도 됩니다.')

# ════════ 경기 후 ════════
s = new(note='경기가 끝난 뒤 채웁니다. 분석이 맞았는지 적어 두면 다음 맞대결 때 그대로 꺼내 씁니다.')
head(s, 'AFTER THE MATCH', '경기 후 — 예상과 실제', '다음 맞대결을 위해 남깁니다.')
cols = [('', 2.2), ('예상', 3.1), ('실제', 3.1), ('다음에', 3.99)]
y = 2550120; x = MX
for n, wd in cols:
    tb(s, x, y, wd * I, 0.25 * I, n, 12, MUTE); x += wd * I
rule(s, MX, y + 0.32 * I, CW, '3A465A', 1.25)
y += 0.46 * I
for r in ['포메이션 · 선발', '공격 시', '수비 시', '전환', '세트피스']:
    x = MX
    for n, wd in cols:
        v = {'': r, '예상': '[4-3-3]' if r.startswith('포') else '[예상한 것]', '실제': '[4-4-2]' if r.startswith('포') else '[실제로 나온 것]', '다음에': '[다음에 바꿀 것]'}[n]
        tb(s, x, y, wd * I - 0.1 * I, 0.28 * I, v, 14, INK if n == '' else SUB, n == ''); x += wd * I
    rule(s, MX, y + 0.44 * I, CW)
    y += 0.64 * I
foot(s, '프로세스에서는: 팀 운영 › 경기 › 리뷰에 같이 남길 수 있습니다.')

prs.save(OUT)
print(len(prs.slides._sldIdLst), 'slides')
