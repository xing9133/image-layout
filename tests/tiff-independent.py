# Independent Pillow/libtiff fixtures. No scientific specimen data is synthesized for publication.
import json, pathlib, sys
from PIL import Image
p = pathlib.Path(sys.argv[1])
p.mkdir(parents=True, exist_ok=True)
manifest = []
for mode, size in [('L',(73,37)),('I;16',(71,35)),('RGB',(73,37))]:
    w,h = size
    if mode == 'I;16':
        import struct
        values = [(i*257+i//w*31)%65536 for i in range(w*h)]
        im = Image.frombytes(mode,size,struct.pack('<'+'H'*len(values),*values))
    elif mode == 'L':
        im = Image.frombytes(mode,size,bytes((i*17+i//w*3)%256 for i in range(w*h)))
    else:
        im = Image.frombytes(mode,size,bytes((i*31+i//(w*3)*7)%256 for i in range(w*h*3)))
    for compression in ('raw','tiff_lzw','packbits','tiff_adobe_deflate'):
        file = p / f'{mode.replace(";","")}-{compression}.tif'
        im.save(file,compression=compression)
        with Image.open(file) as read:
            pixels = list(read.getdata())
            values = [v for pixel in pixels for v in pixel] if mode=='RGB' else pixels
            manifest.append(dict(file=file.name,w=w,h=h,samples=values))
(p/'manifest.json').write_text(json.dumps(manifest),encoding='utf8')
# Verify our writer independently, not only using the JavaScript tag parser.
for file in p.glob('export-*.tif'):
    with Image.open(file) as im:
        im.load()
        dpi = int(file.stem.split('-')[1])
        assert im.mode == 'RGB' and im.size == (2,2)
        assert list(im.getdata()) == [(255,0,0),(0,255,0),(0,0,255),(255,255,255)]
        assert all(abs(v-dpi)<.1 for v in im.info['dpi'])
        print('PASS Pillow independent export', file.name)
