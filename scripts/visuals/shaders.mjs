// The ready-made backgrounds & effects of the Visuals page, drawn with WebGL.
// T goes from 0 to 1 during the loop, so everything has to be back where it started at 1.
// The words are white: keep backgrounds from getting too bright. No flashing (photosensitive people).
// Effects are drawn on black, which disappears when they're put on top of a background.

const PRELUDE = `#version 300 es
precision highp float;
uniform vec2 R; uniform float T; out vec4 O;
#define TAU 6.28318530718
#define A (R.x/R.y)
float h1(float n){ return fract(sin(n*127.1+3.7)*43758.5453); }
float h2(vec2 p){ vec3 a=fract(vec3(p.xyx)*.1031); a+=dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z); }
vec3 h33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx)*2.-1.; }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
// gradient noise that repeats after "per" along z
float gn(vec3 p,float per){
    vec3 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.); float r[8];
    for(int k=0;k<8;k++){ vec3 o=vec3(k&1,(k>>1)&1,(k>>2)&1); vec3 c=i+o; c.z=mod(c.z,per); r[k]=dot(h33(c+vec3(91.,17.,5.)),f-o); }
    return mix(mix(mix(r[0],r[1],u.x),mix(r[2],r[3],u.x),u.y),mix(mix(r[4],r[5],u.x),mix(r[6],r[7],u.x),u.y),u.z);
}
float fbm(vec2 p,float per,int oct){ float s=0.,a=.5; for(int i=0;i<oct;i++){ s+=a*gn(vec3(p,T*per+float(i)*.37),per); p=rot(.6)*p*2.02+13.7; a*=.5; } return s; }
vec3 hsv(float h,float s,float v){ return v*mix(vec3(1),clamp(abs(fract(h+vec3(0,2./3.,1./3.))*6.-3.)-1.,0.,1.),s); }
// pink, orange, yellow, green, blue, violet
vec3 pop(float i){ i=mod(floor(i),6.); return i<1.?vec3(.93,.16,.47):i<2.?vec3(.98,.42,.12):i<3.?vec3(.96,.70,.10):i<4.?vec3(.05,.68,.52):i<5.?vec3(.10,.42,.95):vec3(.47,.22,.88); }
float box(vec2 p,vec2 b){ vec2 d=abs(p)-b; return length(max(d,0.))+min(max(d.x,d.y),0.); }
float tri(vec2 p,float r){ const float k=1.7320508; p.x=abs(p.x)-r; p.y=p.y+r/k; if(p.x+k*p.y>0.) p=vec2(p.x-k*p.y,-k*p.x-p.y)/2.; p.x-=clamp(p.x,-2.*r,0.); return -length(p)*sign(p.y); }
float hexa(vec2 p,float r){ const vec3 k=vec3(-.8660254,.5,.57735); p=abs(p); p-=2.*min(dot(k.xy,p),0.)*k.xy; p-=vec2(clamp(p.x,-k.z*r,k.z*r),r); return length(p)*sign(p.y); }
float plus(vec2 p,float r){ return min(box(p,vec2(r,r*.32)),box(p,vec2(r*.32,r))); }
// 0 circle, 1 square, 2 triangle, 3 plus, 4 ring, 5 hexagon, 6 half circle
float shape(float k,vec2 p,float r){
    k=floor(k);
    if(k<1.) return length(p)-r; if(k<2.) return box(p,vec2(r*.8))-r*.06; if(k<3.) return tri(p,r*.95)-r*.05; if(k<4.) return plus(p,r);
    if(k<5.) return abs(length(p)-r*.8)-r*.2; if(k<6.) return hexa(p,r*.85)-r*.05; return max(length(p)-r,-p.y);
}
float fill(float d){ return smoothstep(1.5/R.y,-1.5/R.y,d); }
float ease(float x){ return x*x*x*(x*(x*6.-15.)+10.); }
`
const MAIN = `
void main(){
    vec2 uv=gl_FragCoord.xy/R, p=(uv-.5)*vec2(A,1.)*2.;
    vec3 c=draw(p,uv);
    c+=(h2(gl_FragCoord.xy+floor(T*360.)*7.)-.5)/200.;
    O=vec4(clamp(c,0.,1.),1.);
}`

export const shaders = {
    // COLOUR
    Aurora: `vec3 draw(vec2 p,vec2 uv){
        vec3 c=mix(vec3(.0,.06,.16),vec3(.01,.01,.06),uv.y);
        for(int i=0;i<4;i++){ float f=float(i);
            float y=-.75+f*.33+.55*fbm(vec2(p.x*.75+f*9.,f*3.),3.,3);
            float d=p.y-y, ray=.62+.75*gn(vec3(p.x*7.+f*5.+p.y*.4,f,T*4.),4.);
            float v=(d>0.?exp(-d*2.1):exp(d*11.))*ray;
            vec3 k=i==0?vec3(.0,.75,.62):i==1?vec3(.05,.45,.95):i==2?vec3(.35,.25,.95):vec3(.65,.15,.75);
            c+=k*v*.55*(1.-f*.12);
        }
        return c/(1.+.55*c); }`,
    "Violet Smoke": `vec3 draw(vec2 p,vec2 uv){
        vec2 q=vec2(fbm(p*.7,2.,4),fbm(p*.7+31.,2.,4));
        float n=fbm(p*.8+q*2.6,3.,5), m=fbm(p*.6+q*1.8+50.,2.,4);
        vec3 c=mix(vec3(.03,.01,.09),vec3(.42,.14,.80),smoothstep(-.35,.5,n));
        c=mix(c,vec3(.85,.30,.72),smoothstep(.05,.55,m)*.65);
        c+=vec3(.25,.35,.9)*pow(max(0.,.5+q.x),4.)*.6;
        return c*mix(.5,1.,smoothstep(1.9,.3,length(p))); }`,
    "Teal Drift": `vec3 draw(vec2 p,vec2 uv){
        float n=fbm(p*.45,2.,3), m=fbm(p*.4+20.+n,2.,3);
        vec3 c=mix(vec3(.01,.07,.11),vec3(.02,.42,.45),smoothstep(-.4,.45,n+.3*p.y));
        c=mix(c,vec3(.05,.20,.42),smoothstep(-.1,.4,m));
        return c+vec3(.05,.22,.18)*smoothstep(.1,.5,n); }`,
    Sunrise: `vec3 draw(vec2 p,vec2 uv){
        vec3 s=vec3(0); float w=0.; p+=.35*vec2(fbm(p*.5,2.,2),fbm(p*.5+9.,2.,2));
        for(int i=0;i<6;i++){ float f=float(i); vec2 o=vec2(-1.5+f*.6,sin(f*2.4)*.7)+vec2(.55,.4)*vec2(cos(TAU*(T+h1(f))),sin(TAU*(T*(i%2==0?1.:-1.)+h1(f+9.))));
            vec3 k=i==0?vec3(.95,.25,.35):i==1?vec3(.98,.55,.12):i==2?vec3(.80,.15,.50):i==3?vec3(.98,.68,.22):i==4?vec3(.95,.35,.22):vec3(.42,.16,.62);
            float g=exp(-dot(p-o,p-o)*2.2)+.002; s+=k*g; w+=g; }
        return s/w*.86; }`,
    "Pop Circles": `vec3 draw(vec2 p,vec2 uv){
        vec2 g=p*1.25+.5, i=floor(g), f=g-i-.5; float h=h2(i+7.), d=length(f), best=9., col=0.;
        for(int j=0;j<4;j++){ float r=fract(T+h+float(j)/4.)*.98; if(r>d&&r<best){ best=r; col=float(j); } }
        float inner=0.; for(int j=0;j<4;j++){ float r=fract(T+h+float(j)/4.)*.98; if(r<d) inner=max(inner,r); }
        vec3 a=pop(col*1.+floor(h*6.));
        float e=smoothstep(0.,.05,d-inner); return a*mix(.55,.82,e); }`,
    "Party Shapes": `vec3 draw(vec2 p,vec2 uv){
        vec3 c=mix(vec3(.13,.05,.30),vec3(.05,.10,.36),uv.x);
        for(int l=0;l<3;l++){ float fl=float(l), z=1.15+(2.-fl)*.55; vec2 g=p*z+fl*3.3, i=floor(g);
            for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 k=i+vec2(x,y); float h=h2(k+fl*41.), h3=h2(k*1.7+fl*11.+80.); if(h>.66) continue;
                vec2 o=k+.5+.24*vec2(cos(TAU*(T+h*9.)),sin(TAU*(T*(h3>.5?1.:-1.)+h3*7.)));
                vec2 q=rot(TAU*(h*13.+T*(h3>.5?1.:-1.)))*(g-o); float d=shape(h3*7.,q,.17+.13*h2(k+5.))/z;
                float sh=smoothstep(.10,-.04,shape(h3*7.,q+rot(TAU*(h*13.+T*(h3>.5?1.:-1.)))*vec2(-.05,.07),.17+.13*h2(k+5.))/z);
                c*=1.-.35*sh; c=mix(c,pop(h*97.)*(.62+.14*fl),fill(d)); } }
        return c; }`,
    "Neon Tunnel": `vec3 draw(vec2 p,vec2 uv){
        vec3 c=vec3(.01,.0,.03); p+=.12*vec2(cos(TAU*T),sin(TAU*T));
        for(int i=0;i<14;i++){ float f=fract((float(i)+T*7.)/14.); float s=2.6*pow(f,2.4)+.015;
            vec2 q=rot(.9*f+.35*sin(TAU*T))*p; float d=abs(hexa(q,s))/(.25+f);
            float a=smoothstep(0.,.12,f)*smoothstep(1.,.75,f);
            c+=hsv(.52+.5*f+T,.8,1.)*(.0045/(d+.004)*.75+exp(-d*14.)*.16)*a; }
        return c/(1.+.35*c); }`,
    "Rainbow Waves": `vec3 draw(vec2 p,vec2 uv){
        vec3 c=pop(5.)*.75; 
        for(int i=0;i<7;i++){ float f=float(i), s=i%2==0?1.:-1.;
            float y=.82-f*.29+.13*sin(p.x*1.7+f*1.9+s*TAU*T)+.06*sin(p.x*3.3-f+TAU*T*2.*s);
            float d=p.y-y; c*=mix(1.,.62,exp(-max(d,0.)*9.)); c=mix(c,pop(f)*(.80-.10*smoothstep(0.,.5,-d)),fill(d)); }
        return c; }`,
    Triangles: `vec3 draw(vec2 p,vec2 uv){
        vec2 g=p*2.3; vec2 s=vec2(g.x-g.y*.57735,g.y*1.1547), i=floor(s), f=s-i; float t=step(1.,f.x+f.y);
        vec2 id=i*2.+t; float h=h2(id+3.); vec2 ce=i+mix(vec2(.333),vec2(.667),t); vec2 w=vec2(ce.x+ce.y*.5,ce.y*.866)/2.3;
        float n=fbm(w*.5,2.,2);
        vec3 c=mix(vec3(.12,.30,.92),vec3(.90,.16,.55),smoothstep(-1.3,1.3,w.x+w.y*.6+n*2.5));
        c=mix(c,vec3(.98,.52,.14),smoothstep(.4,2.2,w.x-w.y*.5+n*2.));
        float b=.42+.24*sin(TAU*(T*(h>.7?2.:1.)+h*5.))+.18*h; float e=min(min(f.x,f.y),abs(f.x+f.y-1.)); e=min(e,min(1.-f.x,1.-f.y));
        return c*b+.05*smoothstep(.03,.0,e); }`,
    "Stage Colour": `vec3 draw(vec2 p,vec2 uv){
        vec3 c=mix(vec3(.03,.01,.08),vec3(.01,.01,.03),uv.y); float hz=.75+.7*fbm(p*1.1,4.,4);
        for(int i=0;i<8;i++){ float f=float(i); vec2 o=vec2(-1.75+f*.5,i%2==0?1.25:-1.25); vec2 d=p-o; float s=i%2==0?-1.:1.;
            float a=atan(d.x,d.y*s)-.5*sin(TAU*(T*(i%3==0?2.:1.)+h1(f)))-.12*sin(f*2.); float r=length(d);
            c+=pop(f*5.+1.)*(exp(-a*a*190.)*.85+exp(-a*a*28.)*.22)*exp(-r*.55)*hz; }
        return c/(1.+.35*c); }`,
    Kaleidoscope: `vec3 draw(vec2 p,vec2 uv){
        float r=length(p),a=atan(p.y,p.x)+TAU*T/6.; float k=TAU/12.; a=abs(mod(a,k*2.)-k); vec2 q=r*vec2(cos(a),sin(a));
        vec3 c=hsv(.68+.12*sin(r*2.-TAU*T),.75,.28);
        for(int i=0;i<9;i++){ float f=float(i); vec2 o=vec2(.15+f*.23,.05+.22*h1(f)*(.4+f*.2))+.13*vec2(cos(TAU*(T+h1(f+3.))),sin(TAU*(T*(i%2==0?1.:-1.)+h1(f+6.))));
            float d=shape(mod(f*2.+1.,7.),rot(TAU*(T*(i%2==0?1.:-1.)+f*.3))*(q-o),.11+.13*h1(f+20.));
            c*=1.-.35*smoothstep(.07,-.02,d); c=mix(c,pop(f*5.+floor(f/2.))*.78,fill(d)); }
        return c*mix(1.,.55,smoothstep(.6,2.1,r)); }`,
    "Colour Tiles": `vec3 draw(vec2 p,vec2 uv){
        vec2 g=p*2.6, i=floor(g), f=g-i-.5; float h=h2(i+11.), n=fbm(i*.16,3.,2);
        float w=.5+.5*sin(TAU*(T*(h>.6?2.:1.)+h)); float s=.30+.13*w; float d=box(f,vec2(s-.10))-.10;
        vec3 k=hsv(.60+.045*(i.x+i.y)+.5*n+.06*h,.82,.95);
        vec3 c=vec3(.03,.02,.07)+k*exp(-max(d,0.)*9.)*.22*w; return mix(c,k*(.30+.52*w)*(1.-.25*(f.y+.5)*-1.)*.85,smoothstep(.012,-.012,d)); }`,

    // BLACK AND WHITE
    "Mono Stripes": `vec3 draw(vec2 p,vec2 uv){
        float v=(p.x*.45+p.y)*3.2+3.4*fbm(p*.45,2.,2)+T*2.; float d=abs(fract(v)-.5)-.25; float w=fwidth(v);
        float b=smoothstep(-w,w,d); return vec3(mix(.025,.40-.14*smoothstep(0.,2.,length(p)),b)); }`,
    "Mono Rings": `vec3 draw(vec2 p,vec2 uv){
        vec2 o=vec2(.75*cos(TAU*T),.35*sin(TAU*T)); float a=length(p-o)*4.5-T*2., b=length(p+o)*4.5-T*2.;
        float wa=fwidth(a)*.8,wb=fwidth(b)*.8; float x=smoothstep(-wa,wa,abs(abs(fract(a)-.5)-.0)-.25), y=smoothstep(-wb,wb,abs(fract(b)-.5)-.25);
        return vec3(.02+.36*(x+y-2.*x*y)); }`,
    "Mono Dots": `vec3 draw(vec2 p,vec2 uv){
        vec2 g=rot(.5)*p*7.; vec2 i=floor(g),f=g-i-.5; vec2 w=(rot(-.5)*(i+.5))/7.;
        float s=.5+.5*sin(length(w)*3.2-TAU*T*2.+3.*fbm(w*.6,2.,2)); float r=.06+.40*s; 
        return vec3(.02+(.18+.27*s)*smoothstep(.03,-.03,length(f)-r)); }`,
    "Mono Squares": `vec3 draw(vec2 p,vec2 uv){
        vec2 g=p*2.; vec2 i=floor(g),f=g-i-.5; float ph=fract(T*2.+(i.x+i.y)*.0625+.03*h2(i)); float a=ease(clamp(ph*2.2,0.,1.))*TAU/4.;
        float ck=mod(i.x+i.y,2.); float d=box(rot(a*(ck>.5?1.:-1.))*f,vec2(.353)); float d2=box(rot(-a*(ck>.5?1.:-1.))*f,vec2(.17));
        float bg=ck>.5?.035:.10, fg=ck>.5?.36:.24; float v=mix(bg,fg,smoothstep(.01,-.01,d)); return vec3(mix(v,bg,smoothstep(.01,-.01,d2))); }`,
    "Mono Cubes": `vec3 draw(vec2 p,vec2 uv){
        vec2 g=p*2.2, s=vec2(1.,1.7320508); vec2 a=mod(g,s)-s*.5, b=mod(g-s*.5,s)-s*.5; vec2 q=dot(a,a)<dot(b,b)?a:b; vec2 id=g-q;
        float w=.5+.5*sin(TAU*T*1.+id.x*1.1+id.y*.7+3.*h2(floor(id*4.+.5))); float an=atan(q.x,-q.y); 
        float face=abs(an)>TAU/3.?0.:(an>0.?1.:2.); float in1=hexa(q.yx,.5*(.35+.65*w)); 
        float v=face<.5?.42:face<1.5?.20:.09; float sm=v*(.55+.45*w); return vec3(mix(.015,sm,smoothstep(.012,-.012,in1))); }`,
    "Mono Silk": `vec3 draw(vec2 p,vec2 uv){
        vec2 q=vec2(fbm(p*.45,2.,2),fbm(p*.45+31.,2.,2)); float n=gn(vec3(p*.6+q*2.4,T*2.),2.);
        float f=pow(.5+.5*sin(n*26.+p.x*2.2),2.2); float g=pow(.5+.5*sin(n*24.+p.x*2.+p.y+.7),14.);
        return vec3(.015+.27*f+.16*g)*mix(.6,1.,smoothstep(2.,.4,length(p))); }`
}

export const effects = {
    Dust: `vec3 draw(vec2 p,vec2 uv){
        vec3 c=vec3(0); for(int l=0;l<4;l++){ float fl=float(l), z=2.2+fl*1.5; vec2 g=p*z+fl*7.7, i=floor(g);
            for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 k=i+vec2(x,y); float h=h2(k+fl*31.),m=h2(k+fl*9.+60.);
                vec2 o=k+.5+.42*vec2(cos(TAU*(T+h)),sin(TAU*(T*(m>.5?1.:-1.)+m*3.)))*vec2(.8,1.); float d=length(g-o)/z; float s=.0042+.008*m*m+(l==0?.009:0.);
                float tw=.45+.55*sin(TAU*(T*2.+h*7.)); c+=vec3(1.,.95,.86)*(smoothstep(s,s*.3,d)*.75+exp(-d*d/(s*s*7.))*.22)*tw*(.35+.65*h); } }
        return c; }`,
    "Light Rays": `vec3 draw(vec2 p,vec2 uv){
        vec2 d=p-vec2(-.7,1.7); float a=atan(d.x,-d.y), r=length(d); 
        float n=gn(vec3(a*5.,1.,T*3.),3.)+.6*gn(vec3(a*13.,4.,T*4.),4.)+.3*gn(vec3(a*29.,8.,T*5.),5.);
        float v=pow(smoothstep(-.35,.75,n),1.7)*exp(-r*.55)*smoothstep(1.5,.2,abs(a-.25)); return vec3(1.,.93,.80)*v*1.5; }`,
    Embers: `vec3 draw(vec2 p,vec2 uv){
        vec3 c=vec3(0); for(int l=0;l<4;l++){ float fl=float(l), z=2.+fl*.9; vec2 g=p*z+vec2(fl*5.,0.); float P=ceil(2.*z)+1.; float col=floor(g.x);
            for(int x=-1;x<=1;x++){ float cx=col+float(x); float yy=g.y-T*P*(h1(cx+fl*50.)>.6?2.:1.)+h1(cx*3.+fl)*P; float iy=floor(yy);
                for(int y=-1;y<=1;y++){ float cy=mod(iy+float(y),P); float h=h2(vec2(cx,cy)+fl*21.); if(h>.75) continue;
                    vec2 o=vec2(cx+.5+.3*sin(TAU*(T*2.+h*8.)+cy),iy+float(y)+.5+.3*sin(h*50.)); float d=length((vec2(g.x,yy)-o)*vec2(1.,.75))/z; float s=.006+.012*h;
                    float fade=smoothstep(1.5,-.7,p.y); c+=mix(vec3(1.,.35,.06),vec3(1.,.75,.3),h*1.6)*(smoothstep(s,s*.2,d)+exp(-d*d/(s*s*14.))*.35)*fade*(.6+.4*sin(TAU*(T*3.+h*9.))); } } }
        return c; }`,
    Bokeh: `vec3 draw(vec2 p,vec2 uv){
        vec3 c=vec3(0); for(int l=0;l<3;l++){ float fl=float(l), z=.9+fl*.55; vec2 g=p*z+fl*4.4, i=floor(g);
            for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 k=i+vec2(x,y); float h=h2(k+fl*17.),m=h2(k+fl*5.+90.); if(h>.7) continue;
                vec2 o=k+.5+.35*vec2(cos(TAU*(T+h*5.)),sin(TAU*(T+m*5.))); float d=length(g-o), s=.13+.16*m; float b=smoothstep(s,s-.025-.03*fl,d)*(.55+.45*smoothstep(s*.4,s,d));
                c+=mix(vec3(1.,.62,.25),vec3(1.,.85,.62),m)*b*.30*(.55+.45*sin(TAU*(T+h*9.))); } }
        return c; }`,
    Confetti: `vec3 draw(vec2 p,vec2 uv){
        vec3 c=vec3(0); for(int l=0;l<3;l++){ float fl=float(l), z=2.6+fl*1.1; vec2 g=p*z+vec2(fl*5.,0.); float P=ceil(2.*z)+1.; float col=floor(g.x);
            for(int x=-1;x<=1;x++){ float cx=col+float(x); float yy=g.y+T*P*2.+h1(cx*3.+fl)*P; float iy=floor(yy);
                for(int y=-1;y<=1;y++){ float cy=mod(iy+float(y),P); float h=h2(vec2(cx,cy)+fl*21.),m=h2(vec2(cx,cy)*1.3+44.); if(h>.5) continue;
                    vec2 o=vec2(cx+.5+.28*sin(TAU*(T*2.+m)),iy+float(y)+.5); vec2 q=rot(TAU*(T*(m>.5?2.:-2.)+h*7.))*(vec2(g.x,yy)-o); q.y/=.25+.75*abs(cos(TAU*(T*3.+m)));
                    float d=shape(mod(m*31.,4.),q,.13)/z; c=mix(c,pop(h*83.)*(1.-.18*fl),fill(d)); } } }
        return c; }`,
    Sparkle: `vec3 draw(vec2 p,vec2 uv){
        vec3 c=vec3(0); for(int l=0;l<3;l++){ float fl=float(l), z=1.7+fl*1.1; vec2 g=p*z+fl*3.1, i=floor(g);
            for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 k=i+vec2(x,y); float h=h2(k+fl*71.),m=h2(k+fl*3.+20.); vec2 q=(g-k-.5-.7*(vec2(h,m)-.5))/z;
                float t=pow(max(0.,sin(TAU*(T*(m>.5?2.:1.)+h*5.))),5.); float s=(.05+.09*m)*t; vec2 a=abs(rot(.25*sin(TAU*T+h*6.))*q);
                float star=exp(-a.x/(s*.32+1e-4))*exp(-a.y*90.)+exp(-a.y/(s*.32+1e-4))*exp(-a.x*90.); c+=mix(vec3(.8,.9,1.),vec3(1.,.92,.75),h)*(star*.9+exp(-dot(q,q)*3500.)*.8)*t; } }
        return c; }`,
    Haze: `vec3 draw(vec2 p,vec2 uv){
        vec2 q=vec2(fbm(p*.6,2.,3),fbm(p*.6+31.,2.,3)); float n=fbm(p*vec2(.6,.95)+q*1.9,3.,5);
        return vec3(.80,.86,1.)*smoothstep(-.2,.6,n)*(.95-.40*uv.y); }`,
    "White Shapes": `vec3 draw(vec2 p,vec2 uv){
        float c=0.; for(int l=0;l<2;l++){ float fl=float(l), z=1.1+fl*.8; vec2 g=p*z+fl*6.3, i=floor(g);
            for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 k=i+vec2(x,y); float h=h2(k+fl*13.+3.),m=h2(k*1.9+fl*7.+30.); if(h>.62) continue; float s=m>.5?1.:-1.;
                vec2 o=k+.5+.25*vec2(cos(TAU*(T+h*4.)),sin(TAU*(T*s+m*4.))); float kk=mod(floor(m*29.),5.); if(kk==4.) kk=5.;
                float d=abs(shape(kk,rot(TAU*(T*s+h*7.))*(g-o),.16+.16*h2(k+70.)))/z; c+=(smoothstep(.0065,.0035,d)+exp(-d*55.)*.16)*(.75-.25*fl); } }
        return vec3(c); }`
}

export const getSource = (code) => PRELUDE + code + MAIN
