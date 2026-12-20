"""The browser's sounds as script files (js/sound.js): a page opened from the disk may load a script but may not read a
sound file. Only the scripts are kept (a sound twice would double what a clone weighs):

  python tools/pack_audio.py FOLDER     every FOLDER/*.mp3 -> assets/audio/<name>.mp3.js
  python tools/pack_audio.py --unpack FOLDER   the mp3s back out of them, to listen to or to edit

What is played, where and whose it is, is written by hand in assets/audio/tracks.js: raise AUDIO_V there when a file
changes under its name."""
import base64, glob, os, re, sys

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.join(root, 'assets', 'audio')
args = [a for a in sys.argv[1:] if a != '--unpack']
if len(args) != 1:
    sys.exit(__doc__)
n = size = 0
if '--unpack' in sys.argv:
    os.makedirs(args[0], exist_ok=True)
    for f in sorted(glob.glob(os.path.join(out, '*.mp3.js'))):
        data = re.match(r"AUDIODATA\('[^']+', '[^']+', '([^']+)'\)", open(f, encoding='ascii').read()).group(1)
        with open(os.path.join(args[0], os.path.basename(f)[:-3]), 'wb') as o:
            o.write(base64.b64decode(data))
        n += 1
    print(n, 'files unpacked')
else:
    os.makedirs(out, exist_ok=True)
    for f in sorted(glob.glob(os.path.join(args[0], '*.mp3'))):
        name = os.path.basename(f)
        s = "AUDIODATA('%s', 'audio/mpeg', '%s');\n" % (name, base64.b64encode(open(f, 'rb').read()).decode('ascii'))
        with open(os.path.join(out, name + '.js'), 'w', encoding='ascii', newline='\n') as o:
            o.write(s)
        n += 1
        size += len(s)
    print(n, 'files, %.1f MB as scripts' % (size / 1e6))
