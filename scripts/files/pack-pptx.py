# -*- coding: utf-8 -*-
import zipfile,sys,re
src,dst=sys.argv[1],sys.argv[2]
zi=zipfile.ZipFile(src);names=[n for n in zi.namelist() if not n.endswith('/')]
first=['[Content_Types].xml','_rels/.rels'];order=first+[n for n in names if n not in first]
zo=zipfile.ZipFile(dst,'w',zipfile.ZIP_DEFLATED,compresslevel=9)
for n in order:
    d=zi.read(n)
    if n=='ppt/presentation.xml': d=re.sub(rb' type="screen4x3"',b'',d)
    i=zipfile.ZipInfo(n,(2026,12,4,0,0,0));i.compress_type=zipfile.ZIP_DEFLATED;zo.writestr(i,d)
zo.close();print(len(order))
