/* passes: full-screen steps added to the main shaders (shaders.js).
   - PFE turns the HDR picture of the street around the player into light for every roughness: sharp for chrome and paint,
     blurred the way a rough surface blurs it (GGX), and one last step that is the light arriving from all sides.
   - AOF looks around every spot on screen: how closed in it is, which lit surfaces nearby throw their colour on it, and how
     much of the air in front of it stands in the sun (light shafts). Half size, cleaned up by AOB.
   - VEL, TMX, NMX, MBF: motion blur the way a camera shutter does it, from how far everything really moved.
   - DOF: a lens in focus on one distance, for photos and the title picture. */
(function () {
  const PFE = `in vec2 vU;uniform samplerCube uC;uniform vec3 uF0,uFx,uFy;uniform vec4 uH[NPF];uniform float uMode,uCl;out vec4 o;
void main(){vec2 q=vU*2.-1.;vec3 N=normalize(uF0+q.x*uFx+q.y*uFy);if(uMode<.5){o=textureLod(uC,N,0.);return;}
 vec3 up=abs(N.y)<.95?vec3(0.,1.,0.):vec3(1.,0.,0.),X=normalize(cross(up,N)),Y=cross(N,X);vec4 s=vec4(0.);
 for(int i=0;i<NPF;i++){vec4 h=uH[i];vec4 c=textureLod(uC,X*h.x+Y*h.y+N*h.z,h.w);if(uMode>1.5)s+=vec4(min(c.rgb,vec3(uCl))*(1.-c.a),c.a);else s+=vec4(c.rgb,1.)*h.z;}
 o=uMode>1.5?s/float(NPF):vec4(s.rgb/s.a,1.);}`;
  const AOF = `in vec2 vU;uniform sampler2D uD,uG1;uniform vec4 uPr;uniform mat4 uV;uniform vec2 uPx;uniform float uFr,uRad;layout(location=0)out vec4 o0;
#if NGI>0
uniform sampler2D uHist;uniform mat4 uVPP;uniform float uRg,uGm;layout(location=1)out vec4 o1;
#endif
#if NSH>0
uniform highp sampler2DArrayShadow uSA;uniform mat4 uL1,uL2;uniform vec3 uCam,uF0,uFx,uFy;uniform float uShO;
#endif
float lz(float d){return uPr.w/(d*2.-1.+uPr.z);}vec3 vp(vec2 u,float d){float z=lz(d);return vec3((u*2.-1.)*uPr.xy*z,-z);}
void main(){float d=textureLod(uD,vU,0.).r;float n1=ign(gl_FragCoord.xy,uFr),n2=ign(gl_FragCoord.yx+17.,uFr);float sh=1.;
#if NSH>0
 // is the air between the eye and this spot in the sun?
 if(uShO>.5){vec3 vR=uF0+(vU.x*2.-1.)*uFx+(vU.y*2.-1.)*uFy;float z=d>=1.?95.:min(lz(d),95.),n3=ign(gl_FragCoord.xy+vec2(31.,7.),uFr),w=0.;sh=0.;
  for(int i=0;i<NSH;i++){float t=(float(i)+n3)/float(NSH);t*=.35+.65*t;t*=z;vec3 p=uCam+vR*t;float k=exp(-t*.014)*(.35+1.3*t/z),v=1.;vec3 q=(uL1*vec4(p,1.)).xyz*.5+.5;vec2 e=abs(q.xy-.5);if(max(e.x,e.y)<.49)v=texture(uSA,vec4(q.xy,1.,q.z-.0003));else{q=(uL2*vec4(p,1.)).xyz*.5+.5;e=abs(q.xy-.5);if(max(e.x,e.y)<.49)v=texture(uSA,vec4(q.xy,2.,q.z-.0006));}sh+=v*k;w+=k;}sh/=w;}
#endif
 if(d>=1.){o0=vec4(1.,1.,sh,1.);
#if NGI>0
  o1=vec4(0.);
#endif
  return;}
 vec3 P=vp(vU,d),N=normalize(mat3(uV)*octD(textureLod(uG1,vU,0.).xy));float a=0.;
#if NGI>0
 float rp=min(uRg/(-P.z)/uPr.y*.5,.42);vec3 gi=vec3(0.);
#else
 float rp=min(uRad/(-P.z)/uPr.y*.5,.16);
#endif
 for(int i=0;i<NDIR;i++){float t=(float(i)+n1)*PI/float(NDIR);vec2 dir=vec2(cos(t),sin(t))*vec2(uPx.x/uPx.y,1.)*rp;
  for(int s=-1;s<=1;s+=2){float hz=0.,hg=.04;for(int j=0;j<NSTP;j++){float r=(float(j)+n2*.9+.1)/float(NSTP);
#if NGI>0
    r*=r*sqrt(r);
#else
    r*=r;
#endif
    vec2 st=dir*float(s)*r;st+=normalize(dir*float(s))*uPx*(1.2+float(j));vec2 u=vU+st;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)break;float du=textureLod(uD,u,0.).r;if(du>=1.)continue;vec3 Q=vp(u,du),D=Q-P;float l2=dot(D,D),l=sqrt(l2),e=dot(D,N)/max(l,1e-4);hz=max(hz,max(e-.06,0.)*sat(1.-l/uRad));
#if NGI>0
    if(e>hg&&l<uRg*1.5){vec4 h=uVPP*vec4(Q,1.);vec2 hu=h.xy/h.w*.5+.5;vec3 c=min(textureLod(uHist,hu,1.).rgb,vec3(uGm)),nu=normalize(mat3(uV)*octD(textureLod(uG1,u,0.).xy));gi+=c*(e*e-hg*hg)*smoothstep(-.05,.25,dot(nu,-D)/l)*sat(1.5-l/uRg);hg=e;}
#endif
   }a+=hz;}}
 a=1.-a/float(NDIR*2)*1.35;o0=vec4(sat(a),sat(-P.z/200.),sh,1.);
#if NGI>0
 o1=vec4(gi/float(NDIR*2),1.);
#endif
}`;
  const AOB = `in vec2 vU;uniform sampler2D uA;uniform vec2 uPx;layout(location=0)out vec4 o0;
#if NGI>0
uniform sampler2D uGi;layout(location=1)out vec4 o1;
#endif
void main(){vec3 c=textureLod(uA,vU,0.).xyz;vec3 s=vec3(0.),g=vec3(0.);float w=0.;for(int y=-2;y<=1;y++)for(int x=-2;x<=1;x++){vec2 u=vU+(vec2(x,y)+.5)*uPx;vec3 q=textureLod(uA,u,0.).xyz;float k=max(0.,1.-abs(q.y-c.y)/(.0025+c.y*.03))+1e-4;s+=q*k;w+=k;
#if NGI>0
 g+=textureLod(uGi,u,0.).rgb*k;
#endif
 }o0=vec4(s.x/w,c.y,s.z/w,1.);
#if NGI>0
 o1=vec4(g/w,1.);
#endif
}`;
  /* how far each spot moved on screen while the shutter was open, and how far away it is */
  const VEL = `in vec2 vU;uniform sampler2D uD,uVl;uniform mat4 uIV,uPVP;uniform float uHasV,uK,uMx;uniform vec4 uPr;uniform vec2 uOR;out vec4 o;
void main(){ivec2 p=ivec2(gl_FragCoord.xy);float d=texelFetch(uD,p,0).r;vec2 v=uHasV>.5?texelFetch(uVl,p,0).xy:vec2(9.);if(v.x>8.){vec4 h=uIV*vec4(vU*2.-1.,d*2.-1.,1.);h=uPVP*vec4(h.xyz/h.w,1.);v=vU-(h.xy/h.w*.5+.5);}
 v*=uOR*uK;float l=length(v);v*=min(l,uMx)/max(l,1e-4);o=vec4(v,min(uPr.w/(d*2.-1.+uPr.z),600.),1.);}`;
  const TMX = `uniform sampler2D uC;uniform float uTs;out vec4 o;void main(){vec2 b=floor(gl_FragCoord.xy)*uTs,m=vec2(0.);float ml=0.;ivec2 mx=textureSize(uC,0)-1;for(int y=0;y<5;y++)for(int x=0;x<5;x++){vec2 v=texelFetch(uC,min(ivec2(b+(vec2(x,y)+.5)*uTs*.2),mx),0).xy;float l=dot(v,v);if(l>ml){ml=l;m=v;}}o=vec4(m,0.,1.);}`;
  const NMX = `uniform sampler2D uC;out vec4 o;void main(){ivec2 p=ivec2(gl_FragCoord.xy),mx=textureSize(uC,0)-1;vec2 m=vec2(0.);float ml=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 v=texelFetch(uC,clamp(p+ivec2(x,y),ivec2(0),mx),0).xy;float l=dot(v,v);if(l>ml){ml=l;m=v;}}o=vec4(m,0.,1.);}`;
  const MBF = `in vec2 vU;uniform sampler2D uC,uV,uN;uniform vec2 uOR,uTc;uniform float uFr;out vec4 o;
float cone(float t,float v){return sat(1.-t/max(v,.01));}float cyl(float t,float v){return 1.-smoothstep(.95*v,1.05*v+.01,t);}
void main(){vec3 c0=textureLod(uC,vU,0.).rgb;float j=ign(gl_FragCoord.xy,uFr),j2=ign(gl_FragCoord.yx+9.,uFr);vec2 v=textureLod(uN,vU+(vec2(j,j2)-.5)*.6*uTc,0.).xy;float L=length(v);if(L<.7){o=vec4(c0,1.);return;}
 vec4 a=textureLod(uV,vU,0.);float la=max(length(a.xy),.5),W=1./la*1.5;vec3 S=c0*W;vec2 px=v/uOR;
 for(int i=0;i<NMB;i++){float t=mix(-1.,1.,(float(i)+j)/float(NMB)),T=abs(t)*L;vec2 u=vU+px*t;vec4 b=textureLod(uV,u,0.);float lb=max(length(b.xy),.5),so=.03*a.z+.06,f=sat(1.-(b.z-a.z)/so),g=sat(1.-(a.z-b.z)/so);float k=(f*cone(T,lb)/lb+g*cone(T,la)/la+cyl(T,lb)*cyl(T,la)*2./max(lb,la))*step(0.,u.x)*step(0.,u.y)*step(u.x,1.)*step(u.y,1.);W+=k;S+=textureLod(uC,u,0.).rgb*k;}
 o=vec4(S/W,1.);}`;
  /* uFd: distance in focus, how far around it stays sharp, blur in pixels for things far behind, and for things right in front */
  const DOF = `in vec2 vU;uniform sampler2D uC,uD;uniform vec4 uPr,uFd;uniform vec2 uOR;uniform float uFr;out vec4 o;
float coc(vec2 u){float z=uPr.w/(textureLod(uD,u,0.).r*2.-1.+uPr.z),k=z-uFd.x;return k>0.?uFd.z*sat((k-uFd.y)/(z*.9)):-uFd.w*sat((-k-uFd.y)/(z*1.2+.2));}
void main(){float c=coc(vU),mx=max(uFd.z,uFd.w),an=ign(gl_FragCoord.xy,uFr)*6.2832;vec3 s=textureLod(uC,vU,0.).rgb;float w=1.;for(int i=0;i<40;i++){float r=sqrt((float(i)+.5)/40.),a=float(i)*2.39996+an;vec2 u=vU+vec2(cos(a),sin(a))*r*mx/uOR;float q=coc(u),l=r*mx;float k=q>abs(c)?min(abs(q),abs(c)*1.6+.7):abs(q);if(q<0.)k=abs(q);float m=smoothstep(l-1.,l+1.,k+.3);vec3 cc=min(textureLod(uC,u,0.).rgb,vec3(60.));m*=1.+min(lum(cc),12.)*.12;s+=cc*m;w+=m;}o=vec4(s/w,1.);}`;
  Object.assign(G.SH, { PFE, AOF, AOB, VEL, TMX, NMX, MBF, DOF });
})();
