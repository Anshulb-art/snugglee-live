#!/usr/bin/env python3
"""Decode every bundled game score and validate its manifest/format/signal.
Run: python scripts/verify-game-music.py (NumPy, FFmpeg and ffprobe required).
"""
from pathlib import Path
import hashlib,json,subprocess,sys
import numpy as np
root=Path(__file__).resolve().parents[1]
folder=root/'assets/game-music'
manifest=json.loads((folder/'manifest.json').read_text())
seen=set(); results=[]
for key,item in sorted(manifest['tracks'].items()):
    track=folder/f'{key}.m4a'
    digest=hashlib.sha256(track.read_bytes()).hexdigest()
    assert digest==item['sha256'],f'{key}: checksum mismatch'
    assert digest not in seen,f'{key}: duplicated recording'
    seen.add(digest)
    meta=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_format','-show_streams','-of','json',str(track)]))
    stream=meta['streams'][0]
    assert int(stream['sample_rate'])==44100 and stream['channels']==2,f'{key}: wrong audio format'
    assert abs(float(meta['format']['duration'])-item['durationSeconds'])<.08,f'{key}: incomplete duration'
    decoded=subprocess.check_output(['ffmpeg','-v','error','-xerror','-i',str(track),'-f','f32le','-acodec','pcm_f32le','-'])
    signal=np.frombuffer(decoded,dtype='<f4').reshape(-1,2)
    assert len(signal)>44100*30,f'{key}: unexpectedly short clip'
    peak=float(np.max(np.abs(signal)));rms=float(np.sqrt(np.mean(signal**2)))
    assert peak<.99,f'{key}: clipping'
    assert .02<rms<.20,f'{key}: silent or excessively loud score'
    assert float(np.sqrt(np.mean((signal[:,0]-signal[:,1])**2)))>.002,f'{key}: stereo field missing'
    results.append({'game':key,'duration':round(float(meta['format']['duration']),3),'peakDbFS':round(20*np.log10(peak),2),'rmsDbFS':round(20*np.log10(rms),2),'bytes':track.stat().st_size})
actual={x.stem for x in folder.glob('*.m4a')}
assert actual==set(manifest['tracks']), 'Manifest does not cover every audio file'
print(json.dumps({'verified':len(results),'totalBytes':sum(x['bytes'] for x in results),'tracks':results},indent=2))
