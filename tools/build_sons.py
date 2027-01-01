"""Fabrique public/sons : musiques, ambiances, trains, interface et voix des gares.

usage : python tools/build_sons.py DOSSIER_SOURCES [musique] [boucles] [interface] [voix]
Le dossier contient :
  mus/Titre_du_morceau.mp3   Kevin MacLeod, incompetech.com (CC BY 4.0), liste MUSIQUES ci-dessous
  brut/NNNN.mp3              Joseph Sardin, BigSoundBank.com (CC0), numéros cités dans BOUCLES et COUPS
  voix/fr_FR-siwis-medium.onnx (+ .json)   voix française de Piper, tirée du corpus SIWIS (CC BY 4.0)
Dépendances : numpy, scipy, piper-tts, et ffmpeg avec libopus.
"""
import concurrent.futures as cf, glob, gzip, io, json, os, re, struct, subprocess, sys, wave
import numpy as np, scipy.signal as sg
SRC, QUOI = sys.argv[1], sys.argv[2:] or ['musique', 'boucles', 'interface', 'voix']
OUT, SR = 'public/sons', 48000
MUSIQUES = ['Just As Soon', 'Night in Venice', 'Backbay Lounge', 'George Street Shuffle', 'Long Stroll', 'Airport Lounge', 'Sidewalk Shade - slower', 'Shades of Spring']
# nom : (enregistrement, début, durée, passe-haut en Hz) ; la fin est fondue avec le début pour tourner sans accroc
BOUCLES = {
    'campagne': ('1911', 18.8, 22, 120), 'nuit': ('1880', 254.8, 22, 150), 'ville': ('2722', 10, 15, 60), 'ville-nuit': ('0680', 37.8, 22, 60), 'mer': ('0698', 39.2, 22, 50), 'pluie': ('1019', 125.8, 22, 150), 'vent': ('1450', 32.5, 22, 50), 'gare': ('0647', 85.5, 22, 80),
    'train': ('3341', 14.8, 11, 50), 'grande-vitesse': ('0120', 6.4, 5, 60), 'tram': ('3374', 5.2, 4, 60), 'diesel': ('0369', 12.8, 10, 40),
    'bord-train': ('2727', 2, 22, 45), 'bord-vitesse': ('0635', 5, 22, 45), 'bord-metro': ('3042', 2, 11, 45), 'bord-tram': ('3525', 107.2, 22, 45),
}
# nom : (enregistrement, début, durée, fondu de sortie)
COUPS = {'portes': ('3343', 0, 7.1, .3), 'klaxon': ('0277', 0, 1.8, .15), 'klaxon-lourd': ('2846', 0, 3.2, 1.6), 'freinage': ('2723', 26, 15, 4), 'orage1': ('3115', 2, 14, 5), 'orage2': ('3113', 1.2, 3.9, .8), 'photo': ('0307', 0, .4, .05), 'piece': ('0339', 0, .9, .2), 'page': ('0362', 0, 1.8, .3), 'tampon': ('1588', 0, .33, .05), 'metal': ('3590', 5.5, .7, .4), 'gravier': ('0510', 0, .8, .3)}

def lire(f, ch=2):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(b, np.float32).reshape(-1, ch).astype(np.float64)
def opus(x, debit, sortie=None):
    """Encode en Ogg Opus ; renvoie les octets si aucune sortie n'est donnée."""
    x = np.atleast_2d(x.T).T; r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', str(x.shape[1]), '-ar', str(SR), '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact', '-c:a', 'libopus', '-b:a', f'{debit}k', '-vbr', 'on', '-f', 'ogg', sortie or '-'], input=np.clip(x, -1, 1).astype(np.float32).tobytes(), capture_output=True, check=True)
    return r.stdout
def haut(x, f): return sg.sosfiltfilt(sg.butter(2, f, 'high', fs=SR, output='sos'), x, axis=0)
def rms(x, cible): return x * 10 ** (cible / 20) / (np.sqrt((x ** 2).mean()) + 1e-9)
def crete(x, cible): return x * 10 ** (cible / 20) / (np.abs(x).max() + 1e-9)
def sortie(x, f): n = int(SR * f); x = x.copy(); x[-n:] *= np.cos(np.linspace(0, np.pi / 2, n))[:, None] ** 2; return x

def musique():
    def un(t):
        f = f"{SRC}/mus/{t.replace(' ', '_')}.mp3"; a = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', f, '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'], capture_output=True, text=True).stderr
        g = -20 - float(re.findall(r'I:\s+(-?[\d.]+)', a)[-1]); o = f"{OUT}/musique/{re.sub('[^a-z]+', '-', t.lower())}.ogg"
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f, '-map', '0:a', '-map_metadata', '-1', '-af', f'volume={g:.2f}dB,alimiter=limit=0.95:level=disabled', '-c:a', 'libopus', '-b:a', '72k', o], check=True); return o, round(g, 1), os.path.getsize(o)
    with cf.ThreadPoolExecutor(4) as e: [print(*r) for r in e.map(un, MUSIQUES)]

def boucles():
    for n, (s, t0, d, hp) in BOUCLES.items():
        k = min(1.5, d / 4); x = haut(lire(f'{SRC}/brut/{s}.mp3'), hp)[int(t0 * SR): int((t0 + d + k) * SR)]; m = int(k * SR); L = len(x) - m; w = np.linspace(0, np.pi / 2, m)[:, None]
        if d <= 5: # passage devant le micro : on aplanit la montée et la descente
            e = np.sqrt(sg.fftconvolve((x ** 2).mean(1), np.hanning(SR // 2) / np.hanning(SR // 2).sum(), 'same') + 1e-7); x = x * (e.mean() / e)[:, None]
        y = x[:L].copy(); y[:m] = x[:m] * np.sin(w) + x[L:] * np.cos(w); y = rms(y, -23); y *= min(1, .9 / np.abs(y).max()); opus(y, 64, f'{OUT}/{n}.ogg'); print(n, round(L / SR, 1), 's')
    for n, (s, t0, d, f) in COUPS.items():
        x = lire(f'{SRC}/brut/{s}.mp3')[int(t0 * SR): int((t0 + d) * SR)]; x = crete(sortie(haut(x, 40), f), -3); opus(x, 72, f'{OUT}/{n}.ogg'); print(n, round(len(x) / SR, 1), 's')

def note(f, d, v=1., dur=.0):
    """Lame de vibraphone : fondamentale, quatrième et dixième partiels, léger trémolo."""
    t = np.arange(int(SR * d)) / SR; y = np.sin(2 * np.pi * f * t) * np.exp(-t * 2.6) + .22 * np.sin(2 * np.pi * 3.98 * f * t) * np.exp(-t * 7) + .07 * np.sin(2 * np.pi * 9.9 * f * t) * np.exp(-t * 22)
    y *= (1 + .18 * np.sin(2 * np.pi * 5.2 * t + 1)) * v; n = int(SR * (.002 + dur)); y[:n] *= np.linspace(0, 1, n); n = int(SR * min(.25, d / 3)); y[-n:] *= np.linspace(1, 0, n); return y
def mix(L, d, salle=.0):
    """[(instant, signal)] vers une stéréo avec un peu de salle."""
    x = np.zeros((int(SR * d), 2))
    for i, (t, s) in enumerate(L): a = int(t * SR); s = s[: len(x) - a]; p = .5 + .12 * (-1) ** i; x[a:a + len(s), 0] += s * p; x[a:a + len(s), 1] += s * (1 - p)
    if salle:
        g = np.random.default_rng(3); t = np.arange(int(SR * 1.6)) / SR; h = g.normal(size=(len(t), 2)) * np.exp(-t * 4.2)[:, None]; h = sg.sosfilt(sg.butter(2, [300, 4500], 'band', fs=SR, output='sos'), h, axis=0); h /= np.sqrt((h ** 2).sum(0)); x = x + salle * np.stack([sg.fftconvolve(x[:, c], h[:, c])[: len(x)] for c in (0, 1)], 1)
    return x
def tic(f, d, v=1., bruit=.3):
    """Petit choc de bois."""
    t = np.arange(int(SR * d)) / SR; g = np.random.default_rng(int(f)); return v * (np.sin(2 * np.pi * f * t * (1 - t * 1.5)) * np.exp(-t * 130) + bruit * sg.lfilter([1], [1, -.6], g.normal(size=len(t))) * np.exp(-t * 420))
H = lambda n: 440 * 2 ** ((n - 69) / 12)
def interface():
    S = {
        'clic': (mix([(0, tic(1150, .06))], .08), -16), 'survol': (mix([(0, tic(1900, .03, 1, .1))], .05), -27), 'ouvrir': (mix([(0, tic(700, .07)), (.05, note(H(76), .5, .35))], .6, .15), -17), 'fermer': (mix([(0, tic(620, .07)), (.04, note(H(69), .45, .3))], .55, .15), -19),
        'valider': (mix([(0, note(H(71), .7)), (.085, note(H(76), .9))], 1.1, .25), -12), 'refus': (mix([(0, note(H(52), .35)), (.12, note(H(51), .5))], .7, .1), -11), 'alerte': (mix([(0, note(H(66), .8)), (.17, note(H(63), 1.1))], 1.4, .3), -11),
        'etoile': (mix([(i * .095, note(H(n), 1.7, .8 + i * .05)) for i, n in enumerate((64, 68, 71, 75, 80))] + [(.55, note(H(83), 1.9, .5))], 2.7, .4), -7), 'succes': (mix([(i * .11, note(H(n), 1.6)) for i, n in enumerate((69, 73, 76, 81))], 2.3, .4), -8),
        'carillon': (mix([(i * .36, note(H(n), 2.2, v)) for i, (n, v) in enumerate(((69, .9), (73, .9), (78, 1), (76, .95)))], 3.1, .8), -8), 'gong': (mix([(0, note(1180, .5)), (0, note(1570, .4, .5)), (.24, note(1180, .9)), (.24, note(1570, .7, .5))], 1.2, .1), -8),
    }
    for n, (x, p) in S.items(): opus(crete(x, p), 64, f'{OUT}/{n}.ogg'); print(n, round(len(x) / SR, 2), 's')

PHRASES = {'destination': 'Le train à destination de', 'entre': 'va entrer en gare. Éloignez-vous de la bordure du quai, s’il vous plaît.', 'part': 'va partir. Attention à la fermeture automatique des portes.', 'passe': 'Attention, un train va passer sans s’arrêter. Éloignez-vous de la bordure du quai, s’il vous plaît.', 'retard': 'Votre train est annoncé avec du retard. Veuillez nous excuser pour la gêne occasionnée.', 'prochain': 'Prochain arrêt,', 'terminus': 'Terminus. Tous les voyageurs sont invités à descendre. Merci d’avoir voyagé avec nous.', 'bienvenue': 'Bienvenue à bord. Nous vous souhaitons un agréable voyage.', 'portes': 'Attention à la fermeture automatique des portes.'}
def lisible(n):
    n = re.sub(r'\(.*?\)', '', n); n = re.sub(r'\bSt(?=[- .])\.?', 'Saint', n); n = re.sub(r'\bSte(?=[- .])\.?', 'Sainte', n)
    for a, b in ((r'\bHbf\b', 'Hauptbahnhof'), (r'\bBf\b', 'Bahnhof'), (r'\bCFF\b', ''), (r'\bSBB\b', 'S B B'), (r'\bZI\b', 'zone industrielle'), (r'\bZA\b', 'zone d’activités'), (r'\bCHU\b', 'C H U'), (r'\bPl\.', 'place'), (r'\bAv\.', 'avenue'), (r'\bBd\.?\b', 'boulevard'), (r'\s*[/|–—]\s*', ', ')): n = re.sub(a, b, n)
    return re.sub(r'\s+', ' ', n).strip(' ,-')
_v = None
def dire(txt):
    global _v
    if _v is None:
        from piper import PiperVoice; _v = PiperVoice.load(f'{SRC}/voix/fr_FR-siwis-medium.onnx')
    b = io.BytesIO(); w = wave.open(b, 'wb'); _v.synthesize_wav(txt, w); w.close(); b.seek(0); r = wave.open(b); x = np.frombuffer(r.readframes(r.getnframes()), np.int16) / 32768; assert r.getframerate() == 22050; x = sg.resample_poly(x, 320, 147)
    i = np.flatnonzero(np.abs(x) > .012); x = x[max(0, i[0] - 900): i[-1] + 2600] if len(i) else x; x[:400] *= np.linspace(0, 1, 400); x[-1500:] *= np.linspace(1, 0, 1500); return opus(rms(x, -20)[:, None] * .9, 24)
def voix():
    os.environ['OMP_NUM_THREADS'] = '1'; R = {}
    for f in sorted(glob.glob('public/regions/*.bin')): r = json.loads(gzip.open(f).read()); R[r['id']] = sorted({s['name'] for s in r['real']['stations']})
    noms = sorted({n for l in R.values() for n in l}); part = os.environ.get('PART'); cache = f'{SRC}/voix/cache'; os.makedirs(cache, exist_ok=True); cle = lambda n: f"{cache}/{re.sub('[^A-Za-z0-9]+', '_', n)}-{sum(ord(c) * (i + 7) for i, c in enumerate(n))}.ogg"
    reste = [n for n in noms if not os.path.exists(cle(n))]; print(len(noms), 'gares,', len(reste), 'à dire')
    if part: a, b = map(int, part.split('/')); reste = reste[a::b]
    with cf.ProcessPoolExecutor(os.cpu_count()) as e:
        for n, d in zip(reste, e.map(dire, map(lisible, reste), chunksize=8)): open(cle(n), 'wb').write(d)
        if part: return
        P = list(e.map(dire, PHRASES.values()))
    def paquet(nom, L):
        """En-tête JSON {nom: [début, taille]} précédé de sa longueur, puis les fichiers bout à bout."""
        t, p = {}, 0
        for k, d in L: t[k] = [p, len(d)]; p += len(d)
        h = json.dumps(t, ensure_ascii=False, separators=(',', ':')).encode(); open(f'{OUT}/voix/{nom}.bin', 'wb').write(struct.pack('<I', len(h)) + h + b''.join(d for _, d in L)); print(nom, len(L), 4 + len(h) + p)
    paquet('phrases', list(zip(PHRASES, P)))
    for k, l in R.items(): paquet(k, [(n, open(cle(n), 'rb').read()) for n in l])

if __name__ == '__main__':
    for d in ('', '/musique', '/voix'): os.makedirs(OUT + d, exist_ok=True)
    for q in QUOI: globals()[q]()
