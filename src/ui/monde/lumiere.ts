// Lumière et matières du décor : les programmes graphiques, et les réglages communs de l'heure et du temps qu'il fait.
import type { M4, V3 } from './maille';

const COMMUN = `#version 300 es
precision highp float;precision highp int;
layout(std140) uniform Commun{mat4 VP;mat4 OM;vec4 sol;vec4 solC;vec4 ciel;vec4 bas;vec4 brume;vec4 phare;vec4 phareD;vec4 zen;vec4 oeil;};
`;
// sol : direction du soleil, force ; solC : couleur, nuit ; ciel, bas : lumière d'ambiance (+ pluie, neige) ; brume : couleur, densité ;
// phare : position par rapport à l'œil, force ; phareD : direction, temps ; zen : haut du ciel, hauteur de l'œil ; oeil : ombres, coupe, lumière de quai, relief
const BRUIT = `
float h1(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return vn(p)*.55+vn(p*2.13+7.)*.28+vn(p*4.7+3.)*.17;}
`;
const ECLAIRAGE = `uniform highp sampler2DShadow O;
float ombre(vec3 R,vec3 n){if(oeil.x<.5)return 1.;vec4 q=OM*vec4(R+n*.12,1.);vec3 p=q.xyz*.5+.5;vec2 e=abs(q.xy);float b=max(e.x,e.y);if(b>.98||p.z>1.)return 1.;p.z-=.0009;float s=0.;for(int i=0;i<4;i++)s+=texture(O,p+vec3((vec2(i&1,i>>1)-.5)*.00075,0.));return mix(s*.25,1.,smoothstep(.8,.98,b));}
/** Lumière reçue : soleil, ciel, lampadaires (lum) et phares du train. */
vec3 recu(vec3 R,vec3 n,float lum){
  float j=max(dot(n,sol.xyz),0.)*sol.w;if(j>.001)j*=ombre(R,n);
  vec3 L=mix(bas.rgb,ciel.rgb,.5+.5*n.z)+solC.rgb*j;
  L+=vec3(1.,.8,.52)*lum*(solC.a*.95+oeil.z);
  if(phare.w>0.){vec3 d=R-phare.xyz;float l=length(d);d/=max(l,.01);float c=dot(d,phareD.xyz),k=smoothstep(.9,.985,c)*.8+smoothstep(.55,.95,c)*.2;L+=vec3(1.,.95,.84)*phare.w*k*(.25+.75*max(0.,dot(n,-d)+.25))/(1.+l*l*.00042)*exp(-l*brume.w*1.3);}
  return L;}
vec3 dansBrume(vec3 c,vec3 R){float l=length(R),f=1.-exp(-pow(l*brume.w,1.6));vec3 v=R/max(l,.01);float s=pow(max(dot(v,sol.xyz),0.),8.)*sol.w*.35;return mix(c,brume.rgb+solC.rgb*s*.4,clamp(f,0.,1.));}
vec3 reflet(vec3 R,vec3 n){vec3 r=reflect(normalize(R),n);return mix(brume.rgb,zen.rgb,smoothstep(0.,.5,r.z));}
`;
export const SOMMET = `${COMMUN}layout(location=0) in vec3 p;layout(location=1) in vec4 n;layout(location=2) in vec4 c;layout(location=3) in vec2 t;
#ifdef SEMIS
layout(location=4) in vec4 q;layout(location=5) in vec4 k;
#endif
uniform vec3 D;uniform mat3 A;out vec3 R,N,B;out vec4 C;out vec2 T;flat out int M;flat out float G;
void main(){vec3 w;G=0.;B=p;
#ifdef SEMIS
  float a=k.x,co=cos(a),si=sin(a);vec3 e=vec3(k.y,k.y,k.z);w=p*e;B=w;
  #ifdef VENT
  w.x+=sin(phareD.w*1.3+q.x*.3+q.y*.2)*.012*w.z*w.z/max(4.,k.z);
  #endif
  w=vec3(w.x*co-w.y*si,w.x*si+w.y*co,w.z)+q.xyz+D;N=vec3(n.x*co-n.y*si,n.x*si+n.y*co,n.z)/127.;C=vec4(c.rgb*mix(vec3(1.),vec3(.78+.5*fract(k.w*7.1),.84+.32*fract(k.w*3.7),.7+.5*fract(k.w*11.3)),.75),c.a);G=k.w;
#else
  w=A*p+D;N=A*(n.xyz/127.);C=c;
#endif
  R=w;T=t;M=int(n.w+.5);gl_Position=VP*vec4(w,1.);}`;
export const MATIERES = `${COMMUN}${BRUIT}${ECLAIRAGE}
in vec3 R,N,B;in vec4 C;in vec2 T;flat in int M;flat in float G;uniform sampler2D X;uniform sampler2D E;out vec4 o;
float net(vec2 g){vec2 w=fwidth(T)/g;return clamp(1.15-max(w.x,w.y)*1.9,0.,1.);}
float boite(vec2 f,vec2 a,vec2 b,vec2 w){vec2 s=smoothstep(a-w,a+w,f)*(1.-smoothstep(b-w,b+w,f));return s.x*s.y;}
void main(){
  vec3 n=normalize(N),b=C.rgb,em=vec3(0.);if(!gl_FrontFacing)n=-n;float al=1.,br=0.,nuit=solC.a,d=length(R);
#ifdef SEMIS
  // vue extérieure : les arbres entre la caméra et le train s'effacent en pointillé
  if(oeil.w>0.&&d<oeil.w&&smoothstep(.8,.93,dot(R,vec3(VP[0].w,VP[1].w,VP[2].w))/d)*smoothstep(oeil.w,oeil.w*.8,d)>h1(floor(gl_FragCoord.xy)))discard;
#endif
  if(M==1||M==2){ // façades : fenêtres, volets, commerces
    bool ville=M==2;vec2 g=ville?vec2(2.7,3.1):vec2(3.3,2.9),u=T/g,i=floor(u),f=fract(u),w=fwidth(u)*.7;float k=net(g),s=h1(i+floor(b.rg*97.)),etage=i.y;
    b*=.93+.1*vn(T*.7)*k+.05*smoothstep(0.,1.5,T.y);
    vec2 a0=ville?vec2(.26,.2):vec2(.32,.3),b0=ville?vec2(.74,.86):vec2(.68,.8);float v=boite(f,a0,b0,w);
    if(!ville){float vo=boite(f,vec2(.15,.28),vec2(.85,.82),w)*(1.-v);vec3 cv=mix(vec3(.3,.42,.38),vec3(.47,.25,.2),step(.5,h1(floor(C.rb*61.))));b=mix(b,cv,vo*k*.85);}
    else{float l=smoothstep(.0,w.y+.02,f.y)*(1.-smoothstep(.05,.05+w.y,f.y));b*=1.-.16*l*k;if(etage<.5){v=boite(f,vec2(.06,.06),vec2(.94,.8),w);}}
    vec3 vit=mix(vec3(.13,.17,.21),reflet(R,n),.35+.25*s);float cadre=boite(f,a0+.04,b0-.04,w);b=mix(b,mix(vec3(.9),vit,ville&&etage<.5?1.:cadre),v*k);b=mix(b,mix(b,vit,.32),1.-k);
    float al2=step(ville&&etage<.5?.35:.62,s)*v*k+(1.-k)*.13;em=mix(vec3(1.,.78,.45),vec3(.85,.9,1.),step(.93,s))*al2*nuit*.85;
  }else if(M==3){ // ballast et traverses
    float k=net(vec2(.6)),x=abs(T.y),p=vn(T*9.)*.5+vn(T*23.)*.5;b*=mix(.93,.5+.95*p,net(vec2(.12)));b*=.86+.24*vn(T*.6);float tr=step(x,1.28)*smoothstep(.0,.06,fract(T.x/.6))*(1.-smoothstep(.4,.46,fract(T.x/.6)));b=mix(b,vec3(.7,.68,.63)*(.84+.24*vn(T*vec2(2.,14.))),tr*.92*step(x,1.3));b*=1.-.35*k*(smoothstep(.0,.05,abs(fract(T.x/.6)-.53))<.5?1.:0.)*step(x,1.3);float ro=smoothstep(.3,0.,abs(x-.75))*.5;b=mix(b,vec3(.33,.24,.19),ro);br=.05;
  }else if(M==4){float h=smoothstep(.7,.95,n.z);b=mix(vec3(.3,.235,.2),b,h);b=mix(b,reflet(R,n)*.92,h*.3);br=h*.4;}
  else if(M==5){em=b;b=vec3(0.);}
  else if(M==6){em=b*(nuit+oeil.z*.8);b=mix(vec3(.72,.75,.77),b*.7,max(nuit,oeil.z));}
  else if(M==7){ // feuillage : masses d'ombre, feuilles claires et bord déchiqueté
    vec3 z=B+G*31.;float pr=clamp(1.3-d/210.,0.,1.),e=abs(dot(n,normalize(R))),f=(vn(z.xz*6.3)+vn(z.yz*6.3+11.)+vn(z.xy*6.3+23.))*.5-.25,h=vn(z.xy*2.3+z.z*1.9);if(G>0.&&d<420.&&e<.5&&f>e*2.+.12)discard;
    n=normalize(n+vec3(f-.5,vn(z.zy*7.1+30.)-.5,h-.5)*.9*pr*step(.0001,G));b*=.52+.55*T.y;b*=mix(.95,.62+.5*f+.35*h,pr*.9+.1);}
  else if(M==8){vec2 f=fract(T/vec2(1.,1.));float k=net(vec2(1.));float j=max(smoothstep(.97,1.,f.x),smoothstep(.97,1.,f.y));b*=(1.-.14*j*k)*(.93+.12*vn(T*.35)+.05*vn(T*5.));br=.12;}
  else if(M==9){b=mix(b,reflet(R,n),.55);em=vec3(1.,.9,.7)*(nuit*.35+oeil.z*.15);br=.6;}
  else if(M==10){al=clamp(1.25-d/C.a/420.,0.,1.);}
  else if(M==11){ // paroi de tunnel, avec une lampe tous les vingt mètres
    float k=net(vec2(1.2));b*=.85+.25*vn(T*vec2(.3,1.1));b*=1.-.25*k*step(.965,fract(T.x/1.5));float l=abs(fract(T.x/20.)-.5)*20.;float lam=step(l,.45)*step(abs(abs(T.y)-3.15),.14);em=vec3(1.,.93,.78)*lam;b*=.24+.5*exp(-l*l*.05)*(.55+.45*smoothstep(0.,3.,abs(T.y)));em+=b*.28*exp(-l*l*.035);}
  else if(M==12){vec2 g=vec2(.34,.42);float k=net(g);vec2 f=fract(vec2(T.x/g.x+.5*floor(T.y/g.y),T.y/g.y));b*=(1.-.28*k*smoothstep(.75,1.,f.y))*(.85+.3*mix(.5,h1(floor(vec2(T.x/g.x+.5*floor(T.y/g.y),T.y/g.y))),k*.7));b*=.92+.16*vn(T*.5);}
  else if(M==13){vec4 t=texture(X,T);b=t.rgb;em=t.rgb*(nuit*.5+oeil.z*.45)*C.a;if(t.a<.4)discard;}
  else if(M==14){float x=abs(T.y);float p=fbm(T*3.);if(C.a>.5){b=mix(vec3(.36,.48,.22),vec3(.5,.58,.3),p);b*=.82+.3*vn(T*11.);float l=smoothstep(.16,.1,abs(x-.75));b=mix(b,vec3(.52,.5,.47),l);}else{b*=1.-.35*smoothstep(.1,.06,abs(x-.75));float k=net(vec2(.5));vec2 f=fract(T/vec2(.5,.25)+vec2(.5*floor(T.y/.25),0.));b*=(1.-.13*k*max(step(.94,f.x),step(.9,f.y)))*(.9+.16*p);}br=.1;}
  else if(M==15){ // chaussée : enrobé et marquages ; alpha : rang de la route
    b*=.88+.2*vn(T*vec2(1.,6.))+.1*vn(T*9.)*net(vec2(.2));float y=T.y,W=C.a*25.5,w=fwidth(y)*.8,k=clamp(.14/w,0.,1.);float bord=W>5.5?1.-smoothstep(.07,.07+w,abs(abs(y)-W*.5+.35)):0.;float ax=(1.-smoothstep(.06,.06+w,abs(y)))*step(fract(T.x/13.),.32);if(W>13.)ax=(1.-smoothstep(.06,.06+w,abs(abs(y)-W*.25)))*step(fract(T.x/13.),.3)+(1.-smoothstep(.4,.4+w,abs(y)))*.6;b=mix(b,vec3(.88),min(1.,bord+ax*step(4.9,W))*k*.8);br=.16;}
  else if(M==16){b*=.85+.3*T.y;}
  else if(M==18){float k=net(vec2(.5));b*=1.-.14*k*smoothstep(.3,.5,abs(fract(T.x*2.)-.5));float v=boite(fract(T/vec2(9.,20.)),vec2(.3,.0),vec2(.7,.21),fwidth(T)/vec2(9.,20.));b=mix(b,vec3(.55,.58,.6),v*.7);em=vec3(1.,.9,.7)*boite(fract(T/vec2(6.,40.)),vec2(.1,.13),vec2(.9,.155),fwidth(T)/vec2(6.,40.))*nuit*.5;}
  else if(M==19){vec4 t=texture(E,T);b=t.rgb*.25;em=t.rgb*(C.a>.5?1.:.75);}
  else if(M==21){ // touffe : feuilles découpées dans la carte
    if(!gl_FrontFacing)n=-n;vec2 t=fract(T+.00001);float ca=floor(T.x),bo=length(t-.5)*2.,ok=0.,q=0.;for(int k=0;k<2;k++){vec2 u=t*(d<70.?8.:5.)+float(k)*3.7,i=floor(u),f=fract(u)-.5;float z=h1(i+ca*3.1+floor(G*41.)+float(k)*19.);f-=(vec2(h1(i+ca+3.),h1(i+ca+8.))-.5)*.4;float an=z*6.28;f=mat2(cos(an),-sin(an),sin(an),cos(an))*f;if(length(f*vec2(1.,1.75))<.5&&bo<.62+.42*z){ok=1.;q=z;}}if(ok<.5)discard;
    b*=(.6+.6*q)*(.72+.28*n.z);n=normalize(n+(vec3(q,fract(q*7.),fract(q*13.))-.5)*.5);}
  else if(M==20){b*=T.x*(.94+.1*vn(B.xy*210.+B.z*170.));float f=pow(1.-abs(dot(n,normalize(R))),3.);b=mix(b,reflet(R,n)*.8,clamp(T.y*(.12+.9*f),0.,.6)*(1.-nuit*.8));em=C.rgb*vec3(.3,.36,.42)*T.x*.13*max(nuit,oeil.z);}
  float nei=bas.a*smoothstep(.35,.8,n.z)*(M==5||M==6||M==10||M==11||M==13||M>=19?0.:M==4?.15:.86);if(nei>0.){b=mix(b,vec3(.93,.95,.99),nei*(.7+.3*vn(R.xy*.5+zen.a)));}
  float mo=ciel.a;if(mo>0.&&M!=11&&M<19){b*=1.-.25*mo*smoothstep(-.1,.6,n.z);if(br>0.&&n.z>.5){float f=pow(1.-max(dot(n,-normalize(R)),0.),3.);b=mix(b,reflet(R,n),mo*br*3.*f);}}
  vec3 q=b*recu(R,n,C.a*float(M!=3&&M!=10&&M!=13&&M!=14&&M!=15&&M!=19))+em;if(M==11)q=b+em;o=vec4(dansBrume(q,R),al);}`;
/** Sol : image peinte d'après la carte, grain ajouté de près, reflets sur l'eau. */
export const SOL_V = `${COMMUN}layout(location=0) in vec2 p;uniform vec4 D;out vec3 R;out vec2 T,Q;void main(){T=p;Q=p*D.w;R=vec3(p*D.w,0.)+D.xyz;gl_Position=VP*vec4(R,1.);}`;
export const SOL_F = `${COMMUN}${BRUIT}${ECLAIRAGE}in vec3 R;in vec2 T,Q;uniform sampler2D X;uniform float plein;out vec4 o;
void main(){vec3 b=plein>.5?vec3(.46,.5,.34):texture(X,T).rgb;float d=length(R),pr=clamp(1.-d/160.,0.,1.),eau=smoothstep(.1,.17,b.b-b.r);vec3 n=vec3(0,0,1);
  float g=fbm(Q*.55),h=vn(Q*6.3)*.5+vn(Q*17.)*.5,vert=smoothstep(.0,.1,b.g-b.b);
  b*=mix(1.,.86+.28*g,1.-eau);b*=mix(1.,mix(.9+.2*h,.62+.7*h,vert),pr*(1.-eau));b=mix(b,b*vec3(.84,.98,.8),vert*pr*.7*vn(Q*1.7));
  if(eau>0.){float t=phareD.w;vec2 v=vec2(vn(Q*.35+t*.25)+vn(Q*.9-t*.4)*.5,vn(Q*.35+40.-t*.2)+vn(Q*.9+17.+t*.35)*.5)-.75;n=normalize(vec3(v*.09*eau,1.));float f=pow(1.-max(dot(n,-normalize(R)),0.),3.);vec3 r=reflet(R,n);float s=pow(max(dot(reflect(normalize(R),n),sol.xyz),0.),90.)*sol.w;b=mix(b,mix(b*.8,r*vec3(.78,.88,.95)/max(recu(R,n,0.),vec3(.05)),.2+.65*f),eau);b+=solC.rgb*s*eau;}
  b=mix(b,vec3(.93,.95,.99)*(.9+.1*g),bas.a*.9*(1.-eau*.9));float mo=ciel.a*(1.-eau);b*=1.-.22*mo;if(mo>0.&&vert<.4){float f=pow(1.-max(-normalize(R).z,0.),4.);b=mix(b,reflet(R,n),mo*.4*f*smoothstep(.45,.7,vn(Q*.5)));}
  o=vec4(dansBrume(b*recu(R,n,0.),R),1.);}`;
/** Profondeur seule : le bord du sol autour d'une trémie, puis l'ouverture remise à l'infini. */
export const TROU_V = `${COMMUN}layout(location=0) in vec3 p;uniform vec3 D;uniform float loin;void main(){gl_Position=VP*vec4(p+D,1.);if(loin>.5)gl_Position.z=gl_Position.w;}`;
export const TROU_F = `#version 300 es
precision mediump float;out vec4 o;void main(){o=vec4(0.);}`;
/** Trains : mêmes planches peintes que dans le reste du jeu, sous la lumière du décor. */
export const TRAIN_V = `${COMMUN}layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in vec4 c;uniform vec3 D;uniform mat3 A;out vec3 P,N,R,W;out vec4 C;void main(){P=p;N=n;C=c;R=A*p+D;W=A*n;gl_Position=VP*vec4(R,1.);}`;
export const TRAIN_F = `${COMMUN}${BRUIT}${ECLAIRAGE}in vec3 P,N,R,W;in vec4 C;uniform sampler2D X;uniform vec4 S,U,F,I;uniform float feu;out vec4 o;
void main(){vec3 n=normalize(N),w=normalize(W);vec4 t=vec4(C.rgb,1.);
  vec2 a=vec2(S.x-P.x*S.z,S.y-P.z*S.w),b=vec2(U.x-P.x*U.z,U.y+P.y*U.w),f=vec2(F.x+P.y*F.z,F.y-P.z*F.w),e=vec2(I.x+P.y*I.z,I.y-P.z*I.w);
  vec2 ax=dFdx(a),ay=dFdy(a),bx=dFdx(b),by=dFdy(b),fx=dFdx(f),fy=dFdy(f),ex=dFdx(e),ey=dFdy(e);
  if(C.a<.5){float z=C.r;if(z>.7){t=textureGrad(X,a,ax,ay);if(t.a<.5)discard;t.a=1.;}else if(z>.4)t=textureGrad(X,e,ex,ey);
    else if(z>.2&&((abs(n.x)>.3&&abs(n.x)>abs(n.y)*.8)||(n.z>.6&&abs(n.x)>.12&&abs(n.x)>abs(n.y)*.35)))t=textureGrad(X,f,fx,fy);else if(n.z>.74&&z<.2)t=textureGrad(X,b,bx,by);else t=textureGrad(X,a,ax,ay);}
  float gl=smoothstep(.96,.84,t.a),li=smoothstep(.72,.62,t.a),fe=smoothstep(.5,.4,t.a);vec3 q=t.rgb*(.94+.06*fbm(P.xz*.6));q*=mix(.6,1.,smoothstep(0.,1.1,P.z));
  float fr=pow(1.-max(dot(w,-normalize(R)),0.),3.);vec3 env=reflet(R,w);q*=recu(R,w,oeil.z*.35);q=mix(q,q*.7+env*(.22+.5*fr),gl*(1.-fe));q+=(1.-gl)*env*(.05+fr*.16);
  float nu=max(solC.a,oeil.z*.8);q=mix(q,vec3(1.,.88,.62)*(.68+.3*h1(vec2(floor(P.x*.8),sign(P.y)))),li*(1.-fe)*nu*.9);if(bas.a>0.)q=mix(q,vec3(.9,.93,.98)*ciel.rgb,bas.a*.7*smoothstep(.6,.9,w.z));
  q=mix(q,mix(t.rgb*.9,vec3(1.,.97,.86)*1.15,feu),fe);o=vec4(dansBrume(q,R),1.);}`;
/** Voyageurs : trois teintes tirées au sort, jambes et bras en mouvement. */
export const GENS_V = `${COMMUN}layout(location=0) in vec3 p;layout(location=1) in vec4 n;layout(location=2) in vec4 c;layout(location=3) in vec2 t;layout(location=4) in vec4 q;layout(location=5) in vec4 k;
uniform vec3 D;out vec3 R,N,B;out vec4 C;out vec2 T;flat out int M;flat out float G;
vec3 teinte(float h){return h<.14?vec3(.19,.27,.37):h<.26?vec3(.54,.23,.2):h<.38?vec3(.24,.42,.33):h<.5?vec3(.49,.42,.24):h<.6?vec3(.36,.29,.47):h<.7?vec3(.8,.78,.72):h<.8?vec3(.66,.39,.23):h<.9?vec3(.37,.5,.59):vec3(.13,.19,.25);}
void main(){B=p;float s=k.w,a=q.w,z=p.z;vec3 w=p;float b=sin(k.x)*k.y*t.x;if(z<.92){float r=(.92-z);w.x+=b*r*.75;w.z+=abs(b)*r*.12;}else if(abs(t.x)>.5)w.x-=b*(1.42-z)*.6;w.z+=abs(sin(k.x))*k.y*.03;w.x+=sin(phareD.w*.7+s*40.)*.012*z;w*=vec3(1.,1.,k.z);
  float co=cos(a),si=sin(a);w=vec3(w.x*co-w.y*si,w.x*si+w.y*co,w.z)+q.xyz+D;N=vec3(n.x*co-n.y*si,n.x*si+n.y*co,n.z)/127.;
  vec3 pe=mix(vec3(.94,.79,.66),vec3(.42,.28,.19),pow(fract(s*5.3),1.7)),ch=fract(s*9.1)<.5?vec3(.16,.12,.1):fract(s*9.1)<.8?vec3(.38,.27,.17):vec3(.62,.58,.52);vec3 v=c.r>.9&&c.g>.9?ch:c.r>.9?teinte(fract(s*3.3)):c.g>.9?teinte(fract(s*7.7))*.72:pe;C=vec4(v,oeil.z>.3?.6:.3);T=vec2(0.,z/1.8);M=16;G=s;R=w;gl_Position=VP*vec4(w,1.);}`;
/** Passe d'ombre : la profondeur seule, vue du soleil. */
export const OMBRE_F = `#version 300 es
precision mediump float;precision highp int;
#ifdef FILS
flat in int M;
#endif
out vec4 o;void main(){
#ifdef FILS
if(M==10)discard;
#endif
o=vec4(1.);}`;
/** Ciel : dégradé, soleil, lune, étoiles, nuages et reliefs lointains. */
export const CIEL_V = `#version 300 es
precision highp float;uniform vec4 X,Y,Z;out vec3 V;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);V=X.xyz*p.x*X.w+Y.xyz*p.y*Y.w+Z.xyz;gl_Position=vec4(p,.9999,1.);}`;
export const CIEL_F = `${COMMUN}${BRUIT}in vec3 V;uniform vec4 K;out vec4 o;
void main(){vec3 v=normalize(V);float z=v.z,t=phareD.w,nu=solC.a;vec3 c=mix(brume.rgb,zen.rgb,pow(smoothstep(-.02,.62,z),.62));float s=max(dot(v,sol.xyz),0.);
  c+=solC.rgb*(pow(s,900.)*2.5+pow(s,24.)*.22+pow(s,5.)*.1)*sol.w;
  if(nu>.02&&z>0.){vec2 q=v.xy/(z+.35)*90.;float e=h1(floor(q));vec2 f=fract(q)-.5;c+=vec3(.9,.94,1.)*step(.972,e)*smoothstep(.22,0.,length(f))*nu*smoothstep(.02,.25,z)*(1.-K.x)*(.5+.5*h1(floor(q)+3.));vec3 l=normalize(vec3(-.5,.62,.52));float m=dot(v,l);c+=vec3(.93,.94,.88)*(smoothstep(.99955,.9997,m)+pow(max(m,0.),220.)*.22)*nu*(1.-K.x);}
  if(z>.005){vec2 q=v.xy/(z+.09)*1.15+vec2(t*.0016,t*.0009);float f=fbm(q*1.6)+.35*fbm(q*5.3),k=smoothstep(.98-K.x*.75,1.3-K.x*.6,f)*smoothstep(.005,.14,z);vec3 cl=mix(vec3(.96,.97,1.),vec3(.62,.66,.72),clamp(K.x*1.1-.1+.5*(f-1.),0.,1.));cl=mix(cl*mix(vec3(1.),brume.rgb*1.08,.45)+solC.rgb*.12*pow(s,4.),brume.rgb*1.7+.02,nu);c=mix(c,cl,k*.85);}
  float az=atan(v.y,v.x);float r=0.;for(int i=0;i<3;i++){float fi=float(i);float h=(vn(vec2(az*(3.+fi*4.)+20.+fi*9.,fi*7.+K.w))*.6+vn(vec2(az*(13.+fi*9.),fi*3.+K.w))*.25+vn(vec2(az*47.,fi+K.w))*.08*K.y);h=max(0.,h-.18)*(.018+.17*K.y)*(1.-fi*.3)-z;float k=smoothstep(0.,.0016,h);vec3 m=mix(brume.rgb,mix(vec3(.3,.4,.36),vec3(.34,.42,.52),K.y)*ciel.rgb*1.1,.16+.11*fi);float ng=K.y*smoothstep(.07,.11,z+.02*vn(vec2(az*40.,z*60.)))*(1.-.5*fi);m=mix(m,vec3(.93,.95,1.)*(ciel.rgb+solC.rgb*.3*sol.w),ng*.5);r=mix(r,1.,k);c=mix(c,m,k*(1.-K.z));}
  c=mix(c,brume.rgb,clamp(smoothstep(.03+.3*K.z,-.01,z)*(1.-.55*r)+K.z*.75*smoothstep(.5,0.,z),0.,1.));if(z<-.006)c=brume.rgb;o=vec4(c,1.);}`;
/** Lueurs : lampes, feux et taches de lumière au sol, ajoutées à l'image. */
export const LUEUR_V = `${COMMUN}layout(location=0) in vec2 p;layout(location=4) in vec4 q;layout(location=5) in vec4 k;uniform vec3 X,Y,D;uniform float sol0;out vec2 T;out vec4 C;out float F;void main(){T=p;C=vec4(k.rgb,1.);vec3 w=q.xyz+D;float l=length(w);F=exp(-pow(l*brume.w,1.6)*.8);vec3 e;if(sol0>.5)e=vec3(w.xy,.06+D.z)+vec3(p*q.w,0.);else e=w*(1.-.25/max(l,1.))+(X*p.x+Y*p.y)*q.w*(1.+l*.0035);gl_Position=VP*vec4(e,1.);C.rgb*=k.a;}`;
export const LUEUR_F = `#version 300 es
precision highp float;in vec2 T;in vec4 C;in float F;uniform float sol0;out vec4 o;void main(){float r=length(T);if(r>1.)discard;float a=sol0>.5?pow(1.-r,1.6)*.5:pow(1.-r,3.)*.75+smoothstep(.16,.08,r);o=vec4(C.rgb*a*F,0.);}`;
/** Pluie et neige : traits et flocons autour de l'œil. */
export const CHUTE_V = `${COMMUN}layout(location=0) in vec2 p;layout(location=4) in vec4 q;uniform vec3 D,X,Y;uniform vec4 V;out vec2 T;out float F;
void main(){vec3 B=vec3(26.,26.,18.),c=mod(q.xyz*B+V.xyz-D,B)-B*.5;vec3 d=V.w>.5?vec3(0.):normalize(vec3(D.x*0.,0.,1.));T=p;float l=length(c);F=smoothstep(13.,6.,l)*smoothstep(.6,2.2,l);vec3 e;if(V.w>.5)e=c+(X*p.x+Y*p.y)*(.018+.03*q.w);else{vec3 tr=normalize(vec3(0.,0.,1.)+Y*0.);vec3 la=normalize(cross(tr,c));e=c+la*p.x*.006+tr*p.y*(.28+.3*q.w);}gl_Position=VP*vec4(e,1.);}`;
export const CHUTE_F = `#version 300 es
precision highp float;in vec2 T;in float F;uniform vec4 K;out vec4 o;void main(){float a=K.a*F*(1.-smoothstep(.4,1.,length(T)));o=vec4(K.rgb*a,a);}`;

/** Programme compilé, avec ses réglages. */
export interface Prog { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }
export function programme(g: WebGL2RenderingContext, v: string, f: string, noms: string[], def: string[] = []): Prog {
  const avec = (s: string) => s.replace('#version 300 es\n', `#version 300 es\n${def.map((d) => `#define ${d}\n`).join('')}`), fait = (t: number, s: string) => { const q = g.createShader(t)!; g.shaderSource(q, avec(s)); g.compileShader(q); if (!g.getShaderParameter(q, g.COMPILE_STATUS) && !g.isContextLost()) throw new Error(g.getShaderInfoLog(q) ?? 'shader'); return q; };
  const p = g.createProgram()!; g.attachShader(p, fait(g.VERTEX_SHADER, v)); g.attachShader(p, fait(g.FRAGMENT_SHADER, f)); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS) && !g.isContextLost()) throw new Error(g.getProgramInfoLog(p) ?? 'programme');
  const b = g.getUniformBlockIndex(p, 'Commun'); if (b !== g.INVALID_INDEX) g.uniformBlockBinding(p, b, 0); g.useProgram(p); const u = Object.fromEntries(noms.map((n) => [n, g.getUniformLocation(p, n)])); for (const [n, i] of [['X', 0], ['O', 1], ['E', 2]] as const) { const l = g.getUniformLocation(p, n), t = l && g.getActiveUniform(p, 0); void t; if (l && noms.includes(n)) g.uniform1i(l, i); } return { p, u };
}

/** Temps qu'il fait, tel que le décor le montre : de 0 à 1. */
export interface Ciel { pluie: number; neige: number; brouillard: number; nuages: number; vent: number }
export const BEAU: Ciel = { pluie: 0, neige: 0, brouillard: 0, nuages: 0.35, vent: 0.2 };
const melange = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** Couleurs de la lumière à une heure donnée, sous un ciel donné. Le soleil se lève à l'est et passe au sud. */
export function jour(h: number, c: Ciel): { sol: V3; force: number; solC: V3; ciel: V3; bas: V3; brume: V3; zen: V3; nuit: number } {
  const a = ((h - 6) / 15) * Math.PI, e = Math.sin(Math.max(0, Math.min(Math.PI, a))), sol: V3 = [Math.cos(a) * 0.9, -0.35 - 0.3 * e, Math.max(0.1, e * 0.95)], l = Math.hypot(...sol), lisse = (x: number, y: number) => { const t = Math.max(0, Math.min(1, (h - x) / (y - x))); return t * t * (3 - 2 * t); };
  const nuit = Math.max(lisse(19.9, 21.8), 1 - lisse(4.6, 6.2)), rose = Math.max(0, 1 - Math.abs(h - 6.6) / 1.7, 1 - Math.abs(h - 20.1) / 1.9) * (1 - c.nuages * 0.7), couvert = Math.min(1, Math.max(c.pluie, c.neige, c.brouillard) * 0.9 + Math.max(0, c.nuages - 0.4)), J = 1 - nuit;
  let brume: V3 = melange([0.8, 0.88, 0.94], [0.98, 0.76, 0.6], rose), zen: V3 = melange([0.34, 0.56, 0.82], [0.42, 0.47, 0.7], rose), ciel: V3 = melange([0.54, 0.6, 0.7], [0.56, 0.52, 0.58], rose), solC: V3 = melange([0.62, 0.56, 0.44], [0.74, 0.43, 0.24], rose);
  brume = melange(brume, [0.7, 0.74, 0.78], couvert); zen = melange(zen, [0.56, 0.61, 0.67], couvert); ciel = melange(ciel, [0.64, 0.67, 0.72], couvert); const N = 1 - c.nuages * 0.3;
  brume = melange(brume, [0.075 * N, 0.1 * N, 0.19 * N], nuit); zen = melange(zen, [0.022, 0.035, 0.09], nuit); ciel = melange(ciel, [0.15, 0.19, 0.32], nuit);
  return { sol: [sol[0] / l, sol[1] / l, sol[2] / l], force: J * (1 - couvert * 0.92) * Math.min(1, e * 4), solC, ciel, bas: [ciel[0] * 0.6, ciel[1] * 0.6, ciel[2] * 0.52], brume, zen, nuit };
}
/** Réglages communs, dans l'ordre du bloc `Commun`. */
export function bloc(o: { VP: M4; OM: M4; J: ReturnType<typeof jour>; c: Ciel; dens: number; phare: V3; fphare: number; dphare: V3; t: number; z: number; ombres: boolean; coupe: boolean; quai: number; relief: number }): Float32Array {
  const f = new Float32Array(68), J = o.J; f.set(o.VP, 0); f.set(o.OM, 16); f.set([...J.sol, J.force, ...J.solC, J.nuit, ...J.ciel, Math.max(o.c.pluie, o.c.neige * 0.3), ...J.bas, o.c.neige, ...J.brume, o.dens, ...o.phare, o.fphare, ...o.dphare, o.t, ...J.zen, o.z, +o.ombres, +o.coupe, o.quai, o.relief], 32); return f;
}
