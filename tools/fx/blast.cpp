/* blast: works out how fire and smoke move, and photographs it.
   A small wind tunnel: air on a staggered grid, burning fuel that heats it, makes soot and swells, heat that lifts it and glows
   away, and a pressure solve that keeps it moving like a gas. Every picture stores four things per pixel, so the game can light
   it at any hour: how hot (red), light from above (green), light from the right minus the left (blue), how thick (alpha).
   g++ -O3 -march=native -ffast-math -fopenmp blast.cpp -o blast && ./blast boom|fire|puff out.rgba   (pack.py turns them into the sheets) */
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <cstring>
#include <vector>
#include <algorithm>
#include <string>
using namespace std; typedef vector<float> V;
static int NX,NY,NZ,SX,SXY; static float H; static inline int ID(int i,int j,int k){return i+SX*(j+(NY+1)*k);} 
static inline float cl(float x,float a,float b){return x<a?a:x>b?b:x;} static inline float sm(float a,float b,float x){x=cl((x-a)/(b-a),0,1);return x*x*(3-2*x);}
static unsigned long long SEED=12345; static float rnd(){SEED=SEED*6364136223846793005ULL+1442695040888963407ULL;return ((SEED>>33)&0xffffff)/16777216.f;}
static float hsh(int x,int y,int z){unsigned h=x*374761393u+y*668265263u+z*2147483647u;h=(h^(h>>13))*1274126177u;h^=h>>16;return (h&0xffffff)/16777216.f;}
static float noise(float x,float y,float z){int i=floorf(x),j=floorf(y),k=floorf(z);x-=i;y-=j;z-=k;x=x*x*(3-2*x);y=y*y*(3-2*y);z=z*z*(3-2*z);float r=0;for(int a=0;a<8;a++)r+=hsh(i+(a&1),j+((a>>1)&1),k+(a>>2))*((a&1)?x:1-x)*(((a>>1)&1)?y:1-y)*((a>>2)?z:1-z);return r;}
static float fbm(float x,float y,float z){return noise(x,y,z)*.5f+noise(x*2.1f+7,y*2.1f+3,z*2.1f)*.25f+noise(x*4.3f,y*4.3f+9,z*4.3f+5)*.13f+noise(x*8.7f+1,y*8.7f,z*8.7f)*.07f;}
struct Sim{ V u,v,w,u2,v2,w2,p,dv,T,D,F,T2,D2,F2,ex,cx,cy,cz,cm; float dt; bool ground; float buoy=34,weight=1.2f,vort=.9f,cool=.9f,rad=2.6f,burnK=5.f,heat=1.5f,soot=1.0f,swell=7.f,diss=.10f,drag=.0f,stir=0.f,age=0.f;
 void init(int x,int y,int z,float h,bool g){NX=x;NY=y;NZ=z;SX=x+1;SXY=SX*(y+1);H=h;ground=g;size_t n=(size_t)SXY*(z+1);for(V*a:{&u,&v,&w,&u2,&v2,&w2,&p,&dv,&T,&D,&F,&T2,&D2,&F2,&ex,&cx,&cy,&cz,&cm})a->assign(n,0.f);}
 // value at a spot given in cells, for something stored with an offset
 static inline float smp(const V&a,float x,float y,float z,int mx,int my,int mz){x=cl(x,0,mx-1.001f);y=cl(y,0,my-1.001f);z=cl(z,0,mz-1.001f);int i=x,j=y,k=z;x-=i;y-=j;z-=k;const float*q=&a[ID(i,j,k)];float a0=q[0]+(q[1]-q[0])*x,a1=q[SX]+(q[SX+1]-q[SX])*x,b0=q[SXY]+(q[SXY+1]-q[SXY])*x,b1=q[SXY+SX]+(q[SXY+SX+1]-q[SXY+SX])*x;a0+=(a1-a0)*y;b0+=(b1-b0)*y;return a0+(b0-a0)*z;}
 inline void vel(float x,float y,float z,float&a,float&b,float&c)const{a=smp(u,x,y-.5f,z-.5f,NX+1,NY,NZ);b=smp(v,x-.5f,y,z-.5f,NX,NY+1,NZ);c=smp(w,x-.5f,y-.5f,z,NX,NY,NZ+1);} // position in cell units, corner origin
 inline void back(float x,float y,float z,float k,float&X,float&Y,float&Z)const{float a,b,c;vel(x,y,z,a,b,c);float h=k*.5f;vel(x-a*h,y-b*h,z-c*h,a,b,c);X=x-a*k;Y=y-b*k;Z=z-c*k;}
 void advV(){float k=dt/H;
  #pragma omp parallel for schedule(static)
  for(int z=0;z<=NZ;z++)for(int y=0;y<=NY;y++)for(int x=0;x<=NX;x++){int i=ID(x,y,z);float X,Y,Z;if(y<NY&&z<NZ){back(x,y+.5f,z+.5f,k,X,Y,Z);u2[i]=smp(u,X,Y-.5f,Z-.5f,NX+1,NY,NZ);}if(x<NX&&z<NZ){back(x+.5f,y,z+.5f,k,X,Y,Z);v2[i]=smp(v,X-.5f,Y,Z-.5f,NX,NY+1,NZ);}if(x<NX&&y<NY){back(x+.5f,y+.5f,z,k,X,Y,Z);w2[i]=smp(w,X-.5f,Y-.5f,Z,NX,NY,NZ+1);}}
  swap(u,u2);swap(v,v2);swap(w,w2);}
 // soot, heat and fuel go with the wind; there and back again to keep them crisp
 void advS(V&a,V&o){float k=dt/H;V&t=cm;
  #pragma omp parallel for schedule(static)
  for(int z=0;z<NZ;z++)for(int y=0;y<NY;y++)for(int x=0;x<NX;x++){float X,Y,Z;back(x+.5f,y+.5f,z+.5f,k,X,Y,Z);t[ID(x,y,z)]=smp(a,X-.5f,Y-.5f,Z-.5f,NX,NY,NZ);}
  #pragma omp parallel for schedule(static)
  for(int z=0;z<NZ;z++)for(int y=0;y<NY;y++)for(int x=0;x<NX;x++){int i=ID(x,y,z);float X,Y,Z;back(x+.5f,y+.5f,z+.5f,k,X,Y,Z);float fx,fy,fz;back(x+.5f,y+.5f,z+.5f,-k,fx,fy,fz);float b=smp(t,fx-.5f,fy-.5f,fz-.5f,NX,NY,NZ),r=t[i]+.5f*(a[i]-b);
   int I=cl(X-.5f,0,NX-2),J=cl(Y-.5f,0,NY-2),K=cl(Z-.5f,0,NZ-2);float lo=1e9,hi=-1e9;for(int q=0;q<8;q++){float s=a[ID(I+(q&1),J+((q>>1)&1),K+(q>>2))];lo=min(lo,s);hi=max(hi,s);}bool out=X<1||Z<1||X>NX-1||Z>NZ-1||Y>NY-1;o[i]=out?0:cl(r,lo,hi);}
  swap(a,o);}
 void forces(){
  #pragma omp parallel for schedule(static)
  for(int z=0;z<NZ;z++)for(int y=1;y<NY;y++)for(int x=0;x<NX;x++){int i=ID(x,y,z);float t=.5f*(T[i]+T[i-SX]),d=.5f*(D[i]+D[i-SX]);v[i]+=dt*(buoy*t-weight*d);}
  if(stir>0){float q=H/.075f,t=age*3.1f;
   #pragma omp parallel for schedule(static)
   for(int z=1;z<NZ-1;z++)for(int y=1;y<NY-1;y++)for(int x=1;x<NX-1;x++){int i=ID(x,y,z);float m=min(1.f,(T[i]*1.4f+D[i]*.5f));if(m<.05f)continue;float X=x*q*.115f,Y=y*q*.115f-t,Z=z*q*.115f,k=stir*dt*m*2;u[i]+=(noise(X,Y,Z)+.6f*noise(X*2.3f+9,Y*2.3f,Z*2.3f)-.8f)*k;v[i]+=(noise(X+31,Y+7,Z)+.6f*noise(X*2.3f,Y*2.3f+9,Z*2.3f+4)-.8f)*k;w[i]+=(noise(X,Y+53,Z+17)+.6f*noise(X*2.3f+5,Y*2.3f,Z*2.3f+9)-.8f)*k;}}
  // curl, and a push that keeps small whirls spinning
  fill(u2.begin(),u2.end(),0);fill(v2.begin(),v2.end(),0);fill(w2.begin(),w2.end(),0);
  auto cu=[&](int x,int y,int z,float&a,float&b,float&c){int i=ID(x,y,z);a=.5f*(u[i]+u[i+1]);b=.5f*(v[i]+v[i+SX]);c=.5f*(w[i]+w[i+SXY]);};
  #pragma omp parallel for schedule(static)
  for(int z=1;z<NZ-1;z++)for(int y=1;y<NY-1;y++)for(int x=1;x<NX-1;x++){float a[6][3];cu(x+1,y,z,a[0][0],a[0][1],a[0][2]);cu(x-1,y,z,a[1][0],a[1][1],a[1][2]);cu(x,y+1,z,a[2][0],a[2][1],a[2][2]);cu(x,y-1,z,a[3][0],a[3][1],a[3][2]);cu(x,y,z+1,a[4][0],a[4][1],a[4][2]);cu(x,y,z-1,a[5][0],a[5][1],a[5][2]);int i=ID(x,y,z);float h=.5f/H;cx[i]=(a[2][2]-a[3][2]-a[4][1]+a[5][1])*h;cy[i]=(a[4][0]-a[5][0]-a[0][2]+a[1][2])*h;cz[i]=(a[0][1]-a[1][1]-a[2][0]+a[3][0])*h;cm[i]=sqrtf(cx[i]*cx[i]+cy[i]*cy[i]+cz[i]*cz[i]);}
  #pragma omp parallel for schedule(static)
  for(int z=2;z<NZ-2;z++)for(int y=2;y<NY-2;y++)for(int x=2;x<NX-2;x++){int i=ID(x,y,z);float q=T[i]+D[i];if(q<.02f)continue;float gx=cm[i+1]-cm[i-1],gy=cm[i+SX]-cm[i-SX],gz=cm[i+SXY]-cm[i-SXY],l=sqrtf(gx*gx+gy*gy+gz*gz)+1e-5f;gx/=l;gy/=l;gz/=l;float e=vort*H*min(1.f,q*2)*dt;float fx=(gy*cz[i]-gz*cy[i])*e,fy=(gz*cx[i]-gx*cz[i])*e,fz=(gx*cy[i]-gy*cx[i])*e;u2[i]=fx;v2[i]=fy;w2[i]=fz;}
  #pragma omp parallel for schedule(static)
  for(int z=2;z<NZ-2;z++)for(int y=2;y<NY-2;y++)for(int x=2;x<NX-2;x++){int i=ID(x,y,z);u[i]+=.5f*(u2[i]+u2[i-1]);v[i]+=.5f*(v2[i]+v2[i-SX]);w[i]+=.5f*(w2[i]+w2[i-SXY]);}}
 void burn(){
  #pragma omp parallel for schedule(static)
  for(int z=0;z<NZ;z++)for(int y=0;y<NY;y++)for(int x=0;x<NX;x++){int i=ID(x,y,z);float f=F[i],b=min(f,burnK*dt*(.25f+min(1.f,T[i]*1.5f)));F[i]=f-b;float t=T[i]+b*heat;D[i]=(D[i]+b*soot)*(1-diss*dt);ex[i]=b*swell/dt;t=min(t,1.9f);T[i]=t/(1+dt*(cool+rad*t*t*t));}}
 void project(int it){
  #pragma omp parallel for schedule(static)
  for(int z=0;z<NZ;z++)for(int y=0;y<NY;y++)for(int x=0;x<NX;x++){int i=ID(x,y,z);if(ground&&y==0)v[i]=0;dv[i]=(u[i+1]-u[i]+v[i+SX]-v[i]+w[i+SXY]-w[i])/H-ex[i];}
  float hh=H*H,om=1.86f;
  for(int q=0;q<it;q++)for(int c=0;c<2;c++){
   #pragma omp parallel for schedule(static)
   for(int z=0;z<NZ;z++)for(int y=0;y<NY;y++){int n0=(ground&&y==0)?5:6;for(int x=(z+y+c)&1;x<NX;x+=2){int i=ID(x,y,z);float s=(x>0?p[i-1]:0)+(x<NX-1?p[i+1]:0)+(y>0?p[i-SX]:0)+(y<NY-1?p[i+SX]:0)+(z>0?p[i-SXY]:0)+(z<NZ-1?p[i+SXY]:0);p[i]+=om*((s-dv[i]*hh)/n0-p[i]);}}}
  #pragma omp parallel for schedule(static)
  for(int z=0;z<=NZ;z++)for(int y=0;y<=NY;y++)for(int x=0;x<=NX;x++){int i=ID(x,y,z);if(y<NY&&z<NZ)u[i]-=((x<NX?p[i]:0)-(x>0?p[i-1]:0))/H;if(x<NX&&z<NZ){if(ground&&y==0)v[i]=0;else v[i]-=((y<NY?p[i]:0)-(y>0?p[i-SX]:0))/H;}if(x<NX&&y<NY)w[i]-=((z<NZ?p[i]:0)-(z>0?p[i-SXY]:0))/H;}}
 float fast(){float m=0;for(V*a:{&u,&v,&w})for(float x:*a)m=max(m,fabsf(x));return m;}
 void step(int it){age+=dt;burn();forces();project(it);advV();advS(T,T2);advS(D,D2);advS(F,F2);if(drag>0){float k=exp(-drag*dt);for(V*a:{&u,&v,&w})for(float&x:*a)x*=k;}}
 // put stuff in: a ball at (x,y,z) metres with a speed
 void ball(float x,float y,float z,float r,float f,float t,float d,float vx,float vy,float vz,float mixv,float nz=1){int a=max(0,(int)((x-r)/H)-1),b=min(NX-1,(int)((x+r)/H)+1),c=max(0,(int)((y-r)/H)-1),e=min(NY-1,(int)((y+r)/H)+1),g=max(0,(int)((z-r)/H)-1),h=min(NZ-1,(int)((z+r)/H)+1);
  for(int k=g;k<=h;k++)for(int j=c;j<=e;j++)for(int i=a;i<=b;i++){float X=(i+.5f)*H-x,Y=(j+.5f)*H-y,Z=(k+.5f)*H-z,l=sqrtf(X*X+Y*Y+Z*Z)/r;l+=(fbm(i*.16f+x*3,j*.16f,k*.16f+z*3)-.5f)*.9f*nz;float m=1-sm(.55f,1.f,l);if(m<=0)continue;int q=ID(i,j,k);F[q]=max(F[q],f*m);T[q]=max(T[q],t*m);D[q]=max(D[q],d*m);float w2=mixv*m;u[q]+=(vx-u[q])*w2;v[q]+=(vy-v[q])*w2;w[q]+=(vz-w[q])*w2;}}
};
/* one picture: straight from the side, everything in front dims what is behind it. x0 y0 to x1 y1 in metres */
static void shoot(Sim&S,float*out,int W,int Hh,float x0,float y0,float x1,float y1,float sig,float glow){
 size_t n=S.D.size();static V lt,lr,ll;lt.assign(n,1);lr.assign(n,1);ll.assign(n,1);float ds=H*sig*.62f;auto dn=[&](int i){return S.D[i]*sm(1.35f,.55f,S.T[i])+S.T[i]*.12f;};
 #pragma omp parallel for schedule(static)
 for(int z=0;z<NZ;z++){for(int x=0;x<NX;x++){float o=0;for(int y=NY-1;y>=0;y--){int i=ID(x,y,z);float d=dn(i)*ds;lt[i]=exp(-(o+d*.5f));o+=d;}}for(int y=0;y<NY;y++){float o=0;for(int x=NX-1;x>=0;x--){int i=ID(x,y,z);float d=dn(i)*ds;lr[i]=exp(-(o+d*.5f));o+=d;}o=0;for(int x=0;x<NX;x++){int i=ID(x,y,z);float d=dn(i)*ds;ll[i]=exp(-(o+d*.5f));o+=d;}}}
 const int AA=2;
 #pragma omp parallel for schedule(dynamic,4)
 for(int py=0;py<Hh;py++)for(int px=0;px<W;px++){float r[4]={0,0,0,0};for(int s=0;s<AA*AA;s++){float X=(x0+(x1-x0)*(px+((s%AA)+.5f)/AA)/W)/H,Y=(y1-(y1-y0)*(py+((s/AA)+.5f)/AA)/Hh)/H;float tr=1,e=0,t=0,q=0,a=0;if(X>=0&&Y>=0&&X<NX&&Y<NY)for(int z=NZ-1;z>=0;z--){ // nearest slice first
    float d=Sim::smp(S.D,X-.5f,Y-.5f,z,NX,NY,NZ),h=Sim::smp(S.T,X-.5f,Y-.5f,z,NX,NY,NZ);if(d<.004f&&h<.02f)continue;float k=(d*sm(1.35f,.5f,h)+h*.10f)*H*sig,A=1-expf(-k);float g=h>.14f?powf(h-.14f,2.2f)*glow*H:0;e+=tr*g;t+=tr*A*(.86f*Sim::smp(lt,X-.5f,Y-.5f,z,NX,NY,NZ)+.14f);q+=tr*A*(Sim::smp(lr,X-.5f,Y-.5f,z,NX,NY,NZ)-Sim::smp(ll,X-.5f,Y-.5f,z,NX,NY,NZ));a+=tr*A;tr*=1-A;if(tr<.004f)break;}
   r[0]+=e;r[1]+=t;r[2]+=q;r[3]+=a;}
  float*o=out+(py*W+px)*4;float a=r[3]/(AA*AA);o[0]=r[0]/(AA*AA);o[1]=a>1e-4f?r[1]/(AA*AA)/a:.6f;o[2]=a>1e-4f?r[2]/(AA*AA)/a:0;o[3]=a;}
}
static void save(const char*f,const V&a){FILE*o=fopen(f,"wb");vector<unsigned char>b(a.size());for(size_t i=0;i<a.size();i+=4){float e=a[i];b[i]=255*sqrtf(e/(1+e))+.5f;b[i+1]=255*cl(a[i+1],0,1)+.5f;b[i+2]=255*cl(a[i+2]*.5f+.5f,0,1)+.5f;b[i+3]=255*cl(a[i+3],0,1)+.5f;}fwrite(b.data(),1,b.size(),o);fclose(o);}
int main(int c,char**a){string m=c>1?a[1]:"boom";const char*f=c>2?a[2]:"out.rgba";Sim S;int q=c>3?atoi(a[3]):128;
 if(m=="boom"){ // a petrol tank going up: fingers of burning fuel thrown out of one spot, then a rolling ball that climbs and goes dark
  const float W=11.0f;S.init(q,q,q,W/q,true);const int N=49,P=192;V sheet((size_t)N*P*P*4);struct J{float x,y,z,vx,vy,vz,r,l,f;};vector<J>js;SEED=2026;float C=W/2;for(int i=0;i<34;i++){float az=(i+rnd()*.5f)*2.39996f,el=asinf(powf((i*7%34+rnd())/34.f,.60f)*.99f),s=(7+rnd()*11)*(i%6==0?1.4f:1)*(.62f+.5f*sinf(el));js.push_back({C,.5f,C,cosf(az)*cosf(el)*s,sinf(el)*s*1.1f+1.5f,sinf(az)*cosf(el)*s,.15f+rnd()*.20f,.06f+rnd()*.12f,.45f+rnd()*.6f});}
  S.vort=2.4f;S.swell=2.7f;S.burnK=5.5f;S.cool=1.25f;S.rad=2.4f;S.soot=1.5f;S.buoy=31;S.weight=.8f;S.diss=.26f;S.drag=1.0f;S.stir=95;float t=0,TT=3.0f;int n=0;while(n<N){float want=TT*powf((n+.35f)/(N-.4f),1.7f);S.dt=t<.30f?.005f:t<.8f?.008f:.012f;S.stir=t<.5f?95:55;if(t<.035f)S.ball(C,.62f,C,.80f,1.35f,1.0f,.05f,0,5,0,.25f,1.4f);
   for(auto&j:js)if(t<j.l){float k=1-t/j.l*.4f;S.ball(j.x,j.y,j.z,j.r*(.8f+t*2.4f),j.f,.95f,.10f,j.vx*k,j.vy*k,j.vz*k,.75f);j.x+=j.vx*k*S.dt;j.y+=j.vy*k*S.dt;j.z+=j.vz*k*S.dt;j.vy-=6*S.dt;}
   S.step(t<.35f?44:30);t+=S.dt;if(t>=want){V im(P*P*4);shoot(S,im.data(),P,P,0,0,W,W,4.6f,24.f);for(int y=0;y<P;y++)for(int x=0;x<P;x++){float X=(x+.5f)/P,Y=(y+.5f)/P,k=sm(0,.09f,X)*sm(1,.91f,X)*sm(0,.10f,Y);im[(y*P+x)*4]*=k;im[(y*P+x)*4+3]*=k;}memcpy(&sheet[(size_t)n*P*P*4],im.data(),im.size()*4);float hi=0,mx=0;for(size_t i=0;i<im.size();i+=4){hi=max(hi,im[i]);mx+=im[i+3];}if(n%6==0){printf("%d t=%.3f glow %.2f cover %.2f wind %.1f\n",n,t,hi,mx/(P*P),S.fast());fflush(stdout);}n++;}}
  save(f,sheet);}
 else if(m=="fire"){ // a car's worth of flames, long enough to go round and round
  const float W=3.4f;int qx=q*3/4;S.init(qx,qx*3/2,qx,W/qx,true);const int N=32,EX=10,PW=128,PH=192;V sheet((size_t)N*PW*PH*4),ext((size_t)(N+EX)*PW*PH*4);S.vort=1.5f;S.swell=2.2f;S.burnK=3.4f;S.cool=1.35f;S.rad=2.9f;S.soot=.42f;S.buoy=26;S.diss=.35f;S.dt=.0085f;float t=0;int n=0;const float FPS=22;SEED=5;while(n<N+EX){for(int k=0;k<6;k++){float a=k*1.047f+t*.9f,R=.34f+.18f*sinf(t*1.7f+k*2.1f),pu=.55f+.45f*sinf(t*(5.1f+k*.7f)+k*1.9f);S.ball(W/2+cosf(a)*R*1.35f,.10f,W/2+sinf(a)*R,.27f+.09f*pu,.62f*pu+.12f,.72f,.02f,0,1.6f,0,.28f,1.4f);}
   S.step(30);t+=S.dt;if(t>=2.2f+n/FPS){V im(PW*PH*4);shoot(S,im.data(),PW,PH,0,0,W,W*1.5f,3.4f,34.f);memcpy(&ext[(size_t)n*PW*PH*4],im.data(),im.size()*4);n++;if(n%8==0){printf("fire %d t=%.2f\n",n,t);fflush(stdout);}}}
  for(int i=0;i<N;i++)for(int k=0;k<PW*PH*4;k++){float v=ext[(size_t)i*PW*PH*4+k];if(i<EX){float b=(i+1.f)/(EX+1),o=ext[(size_t)(N+i)*PW*PH*4+k];v=v*b+o*(1-b);}sheet[(size_t)i*PW*PH*4+k]=v;}save(f,sheet);}
 else { // two loose balls of smoke, growing and coming apart
  const float W=3.0f;const int P=128,N=8;V sheet((size_t)N*2*P*P*4);for(int s=0;s<2;s++){Sim Q;Q.init(q*3/4,q*3/4,q*3/4,W/(q*3/4),false);Q.vort=1.6f;Q.buoy=9;Q.weight=0;Q.cool=1.6f;Q.rad=0;Q.diss=.05f;Q.dt=.012f;SEED=s?991:41;float C=W/2;for(int k=0;k<9;k++){float x=(rnd()-.5f)*.62f,y=(rnd()-.5f)*.6f,z=(rnd()-.5f)*.62f;Q.ball(C+x,C-.42f+y,C+z,.34f+rnd()*.2f,0,.34f,1.f,x*1.8f,y*1.6f,z*1.8f,1,1.6f);}
   float t=0;int n=0;while(n<N){Q.step(30);t+=Q.dt;if(t>=.10f+n*.13f){V im(P*P*4);float cy=0,m2=0,cx=0;for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++)for(int i=0;i<NX;i++){float d=Q.D[ID(i,j,k)];cy+=d*j;cx+=d*i;m2+=d;}cy=cy/m2*H;cx=cx/m2*H;float h=.80f+n*.075f;shoot(Q,im.data(),P,P,cx-h,cy-h,cx+h,cy+h,4.6f,0);
     for(int y=0;y<P;y++)for(int x=0;x<P;x++){float r=hypotf(x-P/2+.5f,y-P/2+.5f)/(P/2);im[(y*P+x)*4+3]*=1-sm(.80f,.99f,r);}memcpy(&sheet[(size_t)(s*N+n)*P*P*4],im.data(),im.size()*4);n++;}}printf("puff %d\n",s);}
  save(f,sheet);}
}
