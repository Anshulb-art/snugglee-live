#!/usr/bin/env python3
"""Original Snugglee music. No samples, melodies or recordings from other apps.
Developer tool: Python 3, NumPy, SciPy and FFmpeg. Not required to build the app.
python scripts/compose-game-music.py [pool chess ...]
All notes are synthesized, arranged into sixteen bars and mastered as stereo AAC.
"""
from pathlib import Path
import hashlib, json, math, subprocess, sys, tempfile
import numpy as np
from scipy.signal import butter, sosfilt
from scipy.io.wavfile import write as write_wav

ROOT = Path(__file__).resolve().parents[1]
RATE = 44100
# title, tempo, tonic, scale, instrument, rhythm, original melodic phrase
TRACKS = {
 'pool': ('Midnight Felt',82,50,'minor','rhodes','brush',[7,9,11,7,4,2,0,4]),
 'chess': ('Quiet Variations',68,53,'minor','piano','none',[0,4,7,9,7,4,2,0]),
 'jackaroo': ('Cedar Courtyard',92,57,'minor','pluck','hand',[0,2,4,7,5,4,2,0]),
 'carrom': ('Maple House',84,50,'dorian','pluck','hand',[4,7,9,7,4,2,5,4]),
 'draw': ('Watercolour Evening',96,55,'major','marimba','light',[7,9,4,2,0,2,4,7]),
 'spy': ('After Hours',88,48,'minor','vibe','brush',[0,4,2,0,7,5,4,2]),
 'ludo': ('Together Again',98,60,'major','pluck','light',[0,4,7,4,9,7,2,4]),
 'snakes': ('Paper Trails',94,57,'major','marimba','hand',[4,2,0,7,9,7,4,2]),
 'dominoes': ('Ivory Lounge',86,53,'major','rhodes','brush',[7,4,2,0,2,4,9,7]),
 'checkers': ('Copper Lines',80,50,'minor','piano','light',[0,7,4,2,4,5,7,4]),
 'mancala': ('Amber Stones',90,55,'dorian','marimba','hand',[0,2,7,4,9,7,4,2]),
 'memory': ('Glass Garden',76,60,'major','vibe','none',[9,7,4,0,2,4,7,9]),
 'seabattle': ('Blue Horizon',72,50,'minor','soft','pulse',[0,7,9,7,2,4,5,4]),
 'crazy8': ('Sunday Shuffle',104,55,'major','pluck','brush',[4,7,9,7,2,0,4,2]),
 'hearts': ('Rosewood',78,53,'major','piano','brush',[0,2,4,9,7,4,7,2]),
 'spades': ('Velvet Club',84,48,'minor','rhodes','brush',[4,2,0,7,4,5,9,7]),
 'dice': ('Golden Hour',100,57,'major','vibe','light',[7,4,0,2,4,7,9,4]),
 'fruit': ('Orchard Terrace',106,52,'major','marimba','hand',[0,7,9,4,7,2,4,0]),
 'greedy': ('Brass & Velvet',96,54,'minor','rhodes','brush',[4,7,4,2,0,2,7,9]),
 'roulette': ('Evening in Jade',80,48,'minor','piano','brush',[0,4,2,7,9,7,4,2]),
 'mines': ('Hidden Corners',74,52,'dorian','soft','pulse',[0,4,7,5,4,2,7,4]),
 'connect4': ('Four Notes',96,55,'major','rhodes','light',[0,4,7,9,7,2,4,0]),
 'reversi': ('Obsidian',72,45,'minor','soft','none',[7,4,0,2,5,4,2,0]),
 'dots': ('Little Constellations',92,53,'major','pluck','light',[4,7,9,4,0,2,7,4]),
 'tictactoe': ('Nine Squares',102,57,'major','marimba','light',[0,2,4,7,4,2,9,7]),
 'quiz': ('Good Company',98,52,'major','rhodes','light',[4,7,9,7,0,4,2,0]),
 'truth': ('Low Lights',76,46,'minor','vibe','brush',[0,4,7,9,7,5,4,2]),
}
SCALES={'major':[0,2,4,5,7,9,11], 'minor':[0,2,3,5,7,8,10], 'dorian':[0,2,3,5,7,9,10]}

def tone(midi, seconds, kind, rng):
    t=np.arange(max(32,int(seconds*RATE)),dtype=np.float64)/RATE
    f=440*2**((midi-69)/12)
    ph=2*np.pi*f*t
    # Different physical envelopes and partials avoid the old two-sine beep sound.
    if kind=='piano':
        y=sum(a*np.sin(ph*k*(1+0.00008*k*k))*np.exp(-t*(0.8+0.24*k)) for k,a in [(1,.8),(2,.3),(3,.15),(4,.07),(6,.026)])
        attack=.007
    elif kind=='rhodes':
        y=np.sin(ph+1.35*np.exp(-t*3)*np.sin(ph*2.002))*np.exp(-t*1.3)+.16*np.sin(ph*2)*np.exp(-t*3)
        attack=.01
    elif kind=='pluck':
        y=sum((1/k**1.3)*np.sin(ph*k)*np.exp(-t*(1.5+.65*k)) for k in range(1,9))
        attack=.006
    elif kind=='marimba':
        y=(np.sin(ph)*np.exp(-t*3)+.32*np.sin(ph*3.997)*np.exp(-t*6)+.08*np.sin(ph*9.92)*np.exp(-t*10))
        attack=.005
    elif kind=='vibe':
        y=(np.sin(ph)+.19*np.sin(ph*3.99)*np.exp(-t*2))*(.85+.15*np.sin(2*np.pi*4.6*t))*np.exp(-t*.85)
        attack=.012
    elif kind=='bass':
        y=(np.sin(ph)+.23*np.sin(ph*2)+.07*np.sin(ph*3))*np.exp(-t*1.8)
        attack=.025
    elif kind=='pad':
        y=(np.sin(ph)+.22*np.sin(ph*2)*np.sin(2*np.pi*.3*t)+.18*np.sin(ph*1.0015))*.5
        attack=.18
    else:
        y=(np.sin(ph)+.17*np.sin(ph*2.003))*(1+.025*np.sin(2*np.pi*3.6*t))*np.exp(-t*.8)
        attack=.05
    env=np.minimum(1,t/attack)*np.minimum(1,(seconds-t)/min(.16,seconds*.2))
    return (y*np.maximum(0,env)).astype(np.float32)

def drum(kind,rng):
    dur=.3 if kind!='brush' else .45
    t=np.arange(int(dur*RATE))/RATE
    noise=rng.standard_normal(len(t))
    if kind=='kick':
        y=np.sin(2*np.pi*(47*t+2.1*(1-np.exp(-t*28))))*np.exp(-t*14)
    elif kind=='rim':
        y=(np.sin(2*np.pi*920*t)+.4*np.sin(2*np.pi*1370*t)+.1*noise)*np.exp(-t*75)
    elif kind=='hand':
        y=(np.sin(2*np.pi*190*t)+.45*np.sin(2*np.pi*310*t)+.17*noise)*np.exp(-t*30)
    elif kind=='hat':
        hp=sosfilt(butter(2,5500,fs=RATE,btype='high',output='sos'),noise)
        y=hp*np.exp(-t*70)*.35
    else:
        band=sosfilt(butter(2,[1200,5200],fs=RATE,btype='band',output='sos'),noise)
        y=band*np.exp(-t*10)*.28
    y*=np.minimum(1,t/.001)
    return y.astype(np.float32)

def compose(key, spec, out):
    title,bpm,tonic,mode,instrument,rhythm,phrase=spec
    rng=np.random.default_rng(int.from_bytes(hashlib.sha256(key.encode()).digest()[:4],'big'))
    beat=60/bpm; length=64*beat; n=round(length*RATE)
    mix=np.zeros((n,2),dtype=np.float32)
    scale=SCALES[mode]
    def pitch(degree):
        return tonic+scale[degree%7]+12*(degree//7)
    def add(sound, when, gain, pan=0):
        start=int(when*RATE)%n
        # Notes, percussion and reverb tails wrap around the composition boundary.
        # This preserves the musical phrase rather than inserting an end silence.
        stereo=sound[:,None]*np.array([math.sqrt((1-pan)/2),math.sqrt((1+pan)/2)],dtype=np.float32)*gain
        count=min(len(sound),n)
        first=min(count,n-start)
        mix[start:start+first]+=stereo[:first]
        if first<count: mix[:count-first]+=stereo[first:count]
    progressions = [0,5,3,4] if mode=='major' else [0,5,2,6]
    if key in ('pool','roulette','spades','dominoes'): progressions=[0,3,1,4]
    offset=int.from_bytes(hashlib.sha256((key+'phrase').encode()).digest()[:2],'big')%3
    for bar in range(16):
        root=progressions[(bar//2)%4]
        start=bar*4*beat
        # Voiced seventh/ninth harmony, balanced and unobtrusive under speech.
        chord=[pitch(root+d) for d in (0,2,4,6)]
        for j,note in enumerate(chord):
            add(tone(note,4.2*beat,'pad',rng),start,.043,[-.5,-.2,.2,.5][j])
            if instrument in ('rhodes','piano'):
                add(tone(note,2.8*beat,instrument,rng),start+(0.015*j),.075,[-.32,-.1,.1,.32][j])
                if bar%2: add(tone(note,1.6*beat,instrument,rng),start+2.5*beat,.032,[-.32,-.1,.1,.32][j])
        add(tone(pitch(root)-24,2.0*beat,'bass',rng),start,.20)
        add(tone(pitch(root+4)-24,1.55*beat,'bass',rng),start+2.25*beat,.13)
        # Four-bar call/response. The second half adds a restrained countermelody.
        if bar%4 in (0,1,2):
            slots=[.5,1.5,2.75] if rhythm=='brush' else [.25,1.5,3.0]
            for j,slot in enumerate(slots):
                degree=phrase[(bar*3+j+offset)%len(phrase)]
                note=pitch(root+(degree%7))+12
                if note>84: note-=12
                gain=.15 if instrument in ('pluck','marimba') else .13
                add(tone(note,(1.8 if instrument=='vibe' else 1.3)*beat,instrument,rng),start+slot*beat,gain*(.9+.2*rng.random()),(-.3 if j%2 else .3))
        if bar>=8 and bar%4==3:
            for j in range(2):
                add(tone(pitch(root+2+j)+12,1.5*beat,'vibe',rng),start+(1+j*1.5)*beat,.08,.4-j*.8)
        if rhythm!='none':
            add(drum('kick',rng),start,.12 if rhythm!='pulse' else .07)
            if rhythm in ('brush','light'):
                add(drum('brush' if rhythm=='brush' else 'rim',rng),start+beat,.12,.13)
                add(drum('brush' if rhythm=='brush' else 'rim',rng),start+3*beat,.10,-.1)
                for j in range(8):
                    add(drum('hat',rng),start+(j*.5+(0.06 if j%2 and rhythm=='brush' else 0))*beat,.07 if j%2 else .04,.35)
            elif rhythm=='hand':
                for j,g in [(1,.13),(1.75,.07),(2.5,.11),(3.5,.07)]:
                    add(drum('hand',rng),start+j*beat,g,-.25 if j<2 else .25)
            else:
                add(drum('hat',rng),start+2*beat,.035,.3)
    # Circular stereo room reflection; tails already cross the loop boundary.
    dry=mix.copy()
    for delay,gain in [(.073,.12),(.131,.10),(.227,.08),(.379,.055),(.557,.035)]:
        mix += np.roll(dry[:,::-1],round(delay*RATE),axis=0)*gain
    mix=sosfilt(butter(2,40,fs=RATE,btype='high',output='sos'),mix,axis=0).astype(np.float32)
    mix-=np.mean(mix,axis=0)
    peak=float(np.max(np.abs(mix))); rms=float(np.sqrt(np.mean(mix**2)))
    mix*=min(.78/max(peak,1e-6),.10/max(rms,1e-6))
    # 2ms at digital boundary removes encoding-boundary clicks without a perceptible gap.
    edge=round(.002*RATE)
    mix[:edge]*=np.linspace(0,1,edge)[:,None]
    mix[-edge:]*=np.linspace(1,0,edge)[:,None]
    with tempfile.TemporaryDirectory(prefix='snugglee-score-', dir=out) as temp:
        wav=Path(temp)/f'{key}.wav'
        write_wav(wav,RATE,np.round(mix*32767).astype(np.int16))
        target=out/f'{key}.m4a'
        encoded=Path(temp)/f'{key}.m4a'
        subprocess.run(['ffmpeg','-v','error','-y','-i',str(wav),'-c:a','aac','-b:a','96k','-ar',str(RATE),'-ac','2','-movflags','+faststart','-metadata',f'title={title}','-metadata','artist=Snugglee Original Scores',str(encoded)],check=True)
        # Decode the complete file; a metadata-only header is never accepted.
        subprocess.run(['ffmpeg','-v','error','-xerror','-i',str(encoded),'-f','null','-'],check=True)
        # Publish a complete, decoded asset atomically. A failed encode must
        # never truncate an existing usable score or expose a half-written file.
        encoded.replace(target)
    return {'title':title,'bpm':bpm,'bars':16,'durationSeconds':round(length,4),'sampleRate':RATE,'channels':2,'instrument':instrument,'rhythm':rhythm,'bytes':target.stat().st_size,'sha256':hashlib.sha256(target.read_bytes()).hexdigest(),'peakDbFS':round(20*math.log10(max(float(np.max(np.abs(mix))),1e-8)),2),'rmsDbFS':round(20*math.log10(max(float(np.sqrt(np.mean(mix**2))),1e-8)),2), 'provenance':'Original synthesized composition; no third-party samples'}

if __name__=='__main__':
    out=ROOT/'assets/game-music'; out.mkdir(parents=True,exist_ok=True)
    keys=sys.argv[1:] or list(TRACKS)
    manifest_path=out/'manifest.json'
    manifest=json.loads(manifest_path.read_text()) if manifest_path.exists() else {'composer':'Snugglee Original Scores','version':2,'tracks':{}}
    for key in keys:
        if key not in TRACKS: raise SystemExit(f'Unknown game: {key}')
        manifest['tracks'][key]=compose(key,TRACKS[key],out)
        manifest_path.write_text(json.dumps(manifest,indent=2)+'\n')
        print(f"Verified {key}: {manifest['tracks'][key]['title']}",flush=True)
