# Aerial photos (JPEG 2000, red green blue infrared) to raw pixels of 20 cm. Needs Blender for its decoder.

import sys,os,time
import numpy as np
src,dst=sys.argv[sys.argv.index('--')+1:][:2]
import OpenImageIO as oiio
for f in sorted(os.listdir(src)):
    if not f.endswith('.jp2') or sys.argv[-1] not in f: continue
    t=time.time();c=oiio.ImageSpec();c.attribute('oiio:UnassociatedAlpha',1);i=oiio.ImageInput.open(os.path.join(src,f),c)
    if not i: print('FEHLER',f,oiio.geterror());continue
    s=i.spec();a=i.read_image(oiio.UINT8);i.close();a=np.asarray(a).reshape(s.height,s.width,s.nchannels).astype(np.uint16)
    a=((a[0::2,0::2]+a[1::2,0::2]+a[0::2,1::2]+a[1::2,1::2])//4).astype(np.uint8)
    p=f.split('_');a.tofile(os.path.join(dst,p[2]+'_'+p[3]+'.raw'));print('OK',f,a.shape,round(time.time()-t,1),flush=True)
