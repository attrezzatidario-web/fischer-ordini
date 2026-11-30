import json, sys, math
c,k,minx,miny,ox,oy = 0.743145, 35.5311, 4.9079, -47.0848, 42.726, 14
P = lambda lon,lat: ((lon*c-minx)*k+ox, (-lat-miny)*k+oy)
def dp(pts, t):
    if len(pts) < 3: return pts
    keep=[False]*len(pts); keep[0]=keep[-1]=True; st=[(0,len(pts)-1)]
    while st:
        a,b=st.pop(); ax,ay=pts[a]; bx,by=pts[b]; dx,dy=bx-ax,by-ay; L=math.hypot(dx,dy) or 1e-9; best=-1; bi=-1
        for i in range(a+1,b):
            px,py=pts[i]; d=abs(dy*px-dx*py+bx*ay-by*ax)/L if L>1e-9 else math.hypot(px-ax,py-ay)
            if d>best: best,bi=d,i
        if best>t: keep[bi]=True; st+= [(a,bi),(bi,b)]
    return [p for p,kk in zip(pts,keep) if kk]
def area(r): return abs(sum(r[i][0]*r[i-1][1]-r[i-1][0]*r[i][1] for i in range(len(r))))/2
t=float(sys.argv[1]); amin=float(sys.argv[2])
g=json.load(open('prove/limits_IT_regions.geojson')); out=[]
for f in g['features']:
    n=f['properties'].get('reg_name'); geo=f['geometry']; polys=geo['coordinates'] if geo['type']=='MultiPolygon' else [geo['coordinates']]
    d=[]
    for poly in polys:
        for ring in poly[:1]:
            pts=[P(*p[:2]) for p in ring]
            if area(pts)<amin: continue
            # anello chiuso: dividi in due metà per DP
            h=len(pts)//2; s=dp(pts[:h+1],t)[:-1]+dp(pts[h:],t)
            if len(s)<4: continue
            d.append('M'+' '.join(f'{x:.1f} {y:.1f}' for x,y in s)+'Z')
    out.append({'n':n,'d':''.join(d)})
s=json.dumps(out,separators=(',',':'),ensure_ascii=False); open(sys.argv[3],'w').write(s); print(t,amin,len(s))
