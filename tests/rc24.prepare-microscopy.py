"""Prepare real microscopy test fixtures; no resampling or intensity normalization."""
import hashlib,json,pathlib,sys
import numpy as np
import tifffile as tf
p=pathlib.Path(sys.argv[1])
src=p/'hela-16bit.tif'
with tf.TiffFile(src) as t:
    s=t.series[0]
    a=s.asarray()
    axes=s.axes
    if axes=='CYX' and a.shape[0]==3:
        channels=a
    elif axes=='YXC' and a.shape[-1]==3:
        channels=np.moveaxis(a,-1,0)
    elif len(t.pages)==3 and all(q.shape==t.pages[0].shape for q in t.pages):
        channels=np.stack([q.asarray() for q in t.pages])
    else:
        raise ValueError(f'Unexpected source axes: {axes}, shape {a.shape}')
    assert channels.ndim==3 and channels.shape[0]==3 and channels.dtype.kind=='u' and channels.dtype.itemsize==2
    h,w=channels.shape[1:]
    ranges=[[143,500],[100,509],[100,5055]]
    names=['Public_DNA.tif','Public_MTS.tif','Public_Actin.tif']
    for name,c in zip(names,channels):
        tf.imwrite(p/name,c,photometric='minisblack',compression=None,metadata=None)
        assert np.array_equal(tf.imread(p/name),c)
    probes=[]
    for y in [h//4,h//2,3*h//4]:
        for x in [w//4,w//2,3*w//4]:
            v=[int(np.floor(np.clip((int(c[y,x])-lo)*255/(hi-lo),0,255)+0.5)) for c,(lo,hi) in zip(channels,ranges)]
            probes.append({'x':x,'y':y,'rgba':[v[2],v[1],v[0],255]})
    # Use a deterministic ROI; calibration supplied by the browser test is explicitly synthetic.
    roi={'x':w//4,'y':h//4,'w':w//2,'h':h//2}
    assert roi['w']>=32 and roi['h']>=32
    manifest={'source':'https://neubias.github.io/training-resources/multichannel_images/','credit':'Monica Gobran, MPI-NAT, Göttingen; NEUBIAS training resources','source_sha256':hashlib.sha256(src.read_bytes()).hexdigest(),'axes':axes,'shape':list(channels.shape),'names':names,'ranges':ranges,'roi':roi,'probes':probes,'source_notes':'Three single-channel 16-bit TIFFs losslessly extracted from the same public composite. No sample comparison or biological claim.'}
    (p/'microscopy.json').write_text(json.dumps(manifest,indent=2))
    print(json.dumps(manifest))
