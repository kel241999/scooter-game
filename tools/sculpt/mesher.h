/* mesher: turns a solid described by a distance function into a light triangle mesh.
   dual contouring (keeps sharp edges) -> quadric edge collapse (fewer triangles) -> normals straight from the function,
   split along creases. Also bakes occlusion and can draw a quick preview. C++17, no libraries. */
#pragma once
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <cstdint>
#include <vector>
#include <array>
#include <queue>
#include <unordered_map>
#include <functional>
#include <algorithm>
#include <string>
#include <thread>
struct V3{float x,y,z;};
static inline V3 v3(float x,float y,float z){return{x,y,z};}
static inline V3 operator+(V3 a,V3 b){return{a.x+b.x,a.y+b.y,a.z+b.z};}
static inline V3 operator-(V3 a,V3 b){return{a.x-b.x,a.y-b.y,a.z-b.z};}
static inline V3 operator*(V3 a,float k){return{a.x*k,a.y*k,a.z*k};}
static inline float dot(V3 a,V3 b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static inline V3 cross(V3 a,V3 b){return{a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
static inline float len(V3 a){return std::sqrt(dot(a,a));}
static inline V3 norm(V3 a){float l=len(a);return l>1e-12f?a*(1/l):V3{0,1,0};}
static inline float clampf(float x,float a,float b){return x<a?a:x>b?b:x;}
static inline float mixf(float a,float b,float t){return a+(b-a)*t;}
static inline float sstep(float a,float b,float x){float t=clampf((x-a)/(b-a),0,1);return t*t*(3-2*t);}
static inline float smin(float a,float b,float k){if(k<=0)return std::min(a,b);float h=std::max(k-std::fabs(a-b),0.f)/k;return std::min(a,b)-h*h*k*.25f;}
static inline float smax(float a,float b,float k){return -smin(-a,-b,k);}
typedef std::function<float(V3)> SDF;
struct Mesh{std::vector<V3> p;std::vector<std::array<int,3>> t;std::vector<int> g;/* optional area number per triangle, kept through simplify */};
static inline V3 grad(const SDF&f,V3 p,float e){return norm(v3(f(v3(p.x+e,p.y,p.z))-f(v3(p.x-e,p.y,p.z)),f(v3(p.x,p.y+e,p.z))-f(v3(p.x,p.y-e,p.z)),f(v3(p.x,p.y,p.z+e))-f(v3(p.x,p.y,p.z-e))));}

/* symmetric 3x3 eigen (Jacobi) */
static void eig3(double a[3][3],double v[3][3],double w[3]){for(int i=0;i<3;i++)for(int j=0;j<3;j++)v[i][j]=i==j;for(int it=0;it<24;it++){int p=0,q=1;double m=std::fabs(a[0][1]);if(std::fabs(a[0][2])>m){m=std::fabs(a[0][2]);p=0;q=2;}if(std::fabs(a[1][2])>m){m=std::fabs(a[1][2]);p=1;q=2;}if(m<1e-12)break;double th=(a[q][q]-a[p][p])/(2*a[p][q]),t=(th>=0?1:-1)/(std::fabs(th)+std::sqrt(th*th+1)),c=1/std::sqrt(t*t+1),s=t*c;for(int k=0;k<3;k++){double x=a[k][p],y=a[k][q];a[k][p]=c*x-s*y;a[k][q]=s*x+c*y;}for(int k=0;k<3;k++){double x=a[p][k],y=a[q][k];a[p][k]=c*x-s*y;a[q][k]=s*x+c*y;}for(int k=0;k<3;k++){double x=v[k][p],y=v[k][q];v[k][p]=c*x-s*y;v[k][q]=s*x+c*y;}}for(int i=0;i<3;i++)w[i]=a[i][i];}

/* half: the shape is mirrored in x, so only x >= 0 is meshed (lo.x must be 0) and the seam sits exactly on x = 0 */
static Mesh contour(const SDF&f,V3 lo,V3 hi,float h,bool half=false,float sharp=.12f){
  int nx=std::ceil((hi.x-lo.x)/h)+1,ny=std::ceil((hi.y-lo.y)/h)+1,nz=std::ceil((hi.z-lo.z)/h)+1;std::vector<float> d((size_t)nx*ny*nz);
  auto P=[&](int i,int j,int k){return v3(lo.x+i*h,lo.y+j*h,lo.z+k*h);};auto ix=[&](int i,int j,int k){return((size_t)k*ny+j)*nx+i;};
  auto fill=[&](int a,int b){for(int k=a;k<b;k++)for(int j=0;j<ny;j++)for(int i=0;i<nx;){float v=f(P(i,j,k));d[ix(i,j,k)]=v;int sk=(int)((std::fabs(v)*.55f)/h)-1;i++;for(;sk>0&&i<nx;sk--,i++)d[ix(i,j,k)]=v>0?h*9:-h*9;}};
  int nt=std::max(1u,std::thread::hardware_concurrency());std::vector<std::thread> th;for(int t=0;t<nt;t++)th.emplace_back(fill,nz*t/nt,nz*(t+1)/nt);for(auto&t:th)t.join();
  std::vector<int> cell((size_t)nx*ny*nz,-1);Mesh m;
  static const int E[12][2]={{0,1},{2,3},{4,5},{6,7},{0,2},{1,3},{4,6},{5,7},{0,4},{1,5},{2,6},{3,7}};
  for(int k=0;k<nz-1;k++)for(int j=0;j<ny-1;j++)for(int i=0;i<nx-1;i++){float c[8];int s=0;for(int q=0;q<8;q++){c[q]=d[ix(i+(q&1),j+((q>>1)&1),k+(q>>2))];if(c[q]<0)s|=1<<q;}if(s==0||s==255)continue;
    double A[3][3]={{0}},b[3]={0};V3 mp{0,0,0};int n=0;V3 ps[12],ns[12];
    for(auto&e:E){float a=c[e[0]],z=c[e[1]];if((a<0)==(z<0))continue;V3 p0=P(i+(e[0]&1),j+((e[0]>>1)&1),k+(e[0]>>2)),p1=P(i+(e[1]&1),j+((e[1]>>1)&1),k+(e[1]>>2));if(std::fabs(a)>h*8)a=f(p0);if(std::fabs(z)>h*8)z=f(p1);float t0=0,t1=1,fa=a,fb=z;V3 p=p0;for(int it=0;it<7;it++){float t=it<4?t0+(t1-t0)*fa/(fa-fb):.5f*(t0+t1);t=clampf(t,t0+(t1-t0)*.02f,t1-(t1-t0)*.02f);p=p0+(p1-p0)*t;float v=f(p);if((v<0)==(fa<0)){t0=t;fa=v;}else{t1=t;fb=v;}}ps[n]=p;ns[n]=grad(f,p,h*.06f);mp=mp+p;n++;}
    mp=mp*(1.f/n);for(int q=0;q<n;q++){double nn[3]={ns[q].x,ns[q].y,ns[q].z},r=dot(ns[q],ps[q]-mp);for(int u=0;u<3;u++){for(int w=0;w<3;w++)A[u][w]+=nn[u]*nn[w];b[u]+=nn[u]*r;}}
    double V[3][3],W[3];eig3(A,V,W);double mx=std::max(W[0],std::max(W[1],W[2]));double x[3]={0,0,0};for(int q=0;q<3;q++){if(W[q]<mx*sharp)continue;double y=(V[0][q]*b[0]+V[1][q]*b[1]+V[2][q]*b[2])/W[q];for(int u=0;u<3;u++)x[u]+=V[u][q]*y;}
    V3 r=mp+v3(x[0],x[1],x[2]);V3 c0=P(i,j,k);float mg=h*.02f;if(r.x<c0.x-mg||r.y<c0.y-mg||r.z<c0.z-mg||r.x>c0.x+h+mg||r.y>c0.y+h+mg||r.z>c0.z+h+mg){r.x=clampf(r.x,c0.x,c0.x+h);r.y=clampf(r.y,c0.y,c0.y+h);r.z=clampf(r.z,c0.z,c0.z+h);}
    if(half&&i==0)r.x=0;cell[ix(i,j,k)]=m.p.size();m.p.push_back(r);}
  auto quad=[&](int a,int b,int c,int e,bool fl){if(a<0||b<0||c<0||e<0)return;if(fl)std::swap(b,e);V3 n1=norm(cross(m.p[b]-m.p[a],m.p[c]-m.p[a])),n2=norm(cross(m.p[c]-m.p[a],m.p[e]-m.p[a])),n3=norm(cross(m.p[b]-m.p[a],m.p[e]-m.p[a])),n4=norm(cross(m.p[c]-m.p[b],m.p[e]-m.p[b]));if(dot(n1,n2)>=dot(n3,n4)){m.t.push_back({a,b,c});m.t.push_back({a,c,e});}else{m.t.push_back({a,b,e});m.t.push_back({b,c,e});}};
  for(int k=1;k<nz-1;k++)for(int j=1;j<ny-1;j++)for(int i=half?0:1;i<nx-1;i++){bool s=d[ix(i,j,k)]<0;
    if(s!=(d[ix(i+1,j,k)]<0))quad(cell[ix(i,j-1,k-1)],cell[ix(i,j,k-1)],cell[ix(i,j,k)],cell[ix(i,j-1,k)],!s);
    if(!i)continue;if(s!=(d[ix(i,j+1,k)]<0))quad(cell[ix(i-1,j,k-1)],cell[ix(i-1,j,k)],cell[ix(i,j,k)],cell[ix(i,j,k-1)],!s);
    if(s!=(d[ix(i,j,k+1)]<0))quad(cell[ix(i-1,j-1,k)],cell[ix(i,j-1,k)],cell[ix(i,j,k)],cell[ix(i-1,j,k)],!s);}
  return m;}

/* quadric edge collapse down to about `target` triangles. keep(p) > 1 protects detail there */
struct Quad{double a[10]={0};void add(double nx,double ny,double nz,double d,double w){a[0]+=w*nx*nx;a[1]+=w*nx*ny;a[2]+=w*nx*nz;a[3]+=w*nx*d;a[4]+=w*ny*ny;a[5]+=w*ny*nz;a[6]+=w*ny*d;a[7]+=w*nz*nz;a[8]+=w*nz*d;a[9]+=w*d*d;}void add(const Quad&q){for(int i=0;i<10;i++)a[i]+=q.a[i];}double ev(V3 p)const{double x=p.x,y=p.y,z=p.z;return a[0]*x*x+2*a[1]*x*y+2*a[2]*x*z+2*a[3]*x+a[4]*y*y+2*a[5]*y*z+2*a[6]*y+a[7]*z*z+2*a[8]*z+a[9];}
  bool opt(V3&o)const{double m[3][3]={{a[0],a[1],a[2]},{a[1],a[4],a[5]},{a[2],a[5],a[7]}},r[3]={-a[3],-a[6],-a[8]};double D=m[0][0]*(m[1][1]*m[2][2]-m[1][2]*m[2][1])-m[0][1]*(m[1][0]*m[2][2]-m[1][2]*m[2][0])+m[0][2]*(m[1][0]*m[2][1]-m[1][1]*m[2][0]);double s=std::fabs(a[0])+std::fabs(a[4])+std::fabs(a[7]);if(std::fabs(D)<1e-4*s*s*s+1e-30)return false;auto det=[&](int c){double q[3][3];for(int i=0;i<3;i++)for(int j=0;j<3;j++)q[i][j]=j==c?r[i]:m[i][j];return q[0][0]*(q[1][1]*q[2][2]-q[1][2]*q[2][1])-q[0][1]*(q[1][0]*q[2][2]-q[1][2]*q[2][0])+q[0][2]*(q[1][0]*q[2][1]-q[1][1]*q[2][0]);};o=v3(det(0)/D,det(1)/D,det(2)/D);return true;}};
static void simplify(Mesh&m,int target,std::function<float(V3)> keep=nullptr,std::function<int(V3)> tag=nullptr,bool half=false){
  int nv=m.p.size(),nt=m.t.size();std::vector<Quad> Q(nv);std::vector<std::vector<int>> vt(nv);std::vector<char> dead(nt,0),vd(nv,0);std::vector<int> ver(nv,0);
  auto fn=[&](int t){return cross(m.p[m.t[t][1]]-m.p[m.t[t][0]],m.p[m.t[t][2]]-m.p[m.t[t][0]]);};
  std::vector<int> tg(nt,0);if(tag)for(int t=0;t<nt;t++)tg[t]=tag((m.p[m.t[t][0]]+m.p[m.t[t][1]]+m.p[m.t[t][2]])*(1/3.f));
  for(int t=0;t<nt;t++){V3 n=fn(t);float A=len(n);if(A<1e-14f){}n=norm(n);double d=-dot(n,m.p[m.t[t][0]]);V3 c=(m.p[m.t[t][0]]+m.p[m.t[t][1]]+m.p[m.t[t][2]])*(1/3.f);double w=A*.5*(keep?keep(c):1);for(int q=0;q<3;q++){Q[m.t[t][q]].add(n.x,n.y,n.z,d,w);vt[m.t[t][q]].push_back(t);}}
  // open edges and edges between materials hold their line
  {std::unordered_map<uint64_t,std::pair<int,int>> em;for(int t=0;t<nt;t++)for(int q=0;q<3;q++){int a=m.t[t][q],b=m.t[t][(q+1)%3];uint64_t k=(uint64_t)std::min(a,b)<<32|std::max(a,b);auto it=em.find(k);if(it==em.end())em[k]={t,-1};else it->second.second=t;}
   for(auto&e:em){int a=e.first>>32,b=(int)(e.first&0xffffffff);if(e.second.second>=0&&tg[e.second.first]==tg[e.second.second])continue;V3 n=norm(fn(e.second.first)),d=m.p[b]-m.p[a];V3 s=norm(cross(d,n));double w=dot(d,d)*(e.second.second<0?60:14);double dd=-dot(s,m.p[a]);Q[a].add(s.x,s.y,s.z,dd,w);Q[b].add(s.x,s.y,s.z,dd,w);}}
  struct C{double c;int a,b,va,vb;V3 p;bool operator<(const C&o)const{return c>o.c;}};std::priority_queue<C> pq;
  auto push=[&](int a,int b){if(a==b)return;Quad q=Q[a];q.add(Q[b]);V3 p,md=(m.p[a]+m.p[b])*.5f;double e=len(m.p[a]-m.p[b]);if(!q.opt(p)||len(p-md)>e*1.5){double c0=q.ev(m.p[a]),c1=q.ev(m.p[b]),c2=q.ev(md);p=c0<=c1&&c0<=c2?m.p[a]:c1<=c2?m.p[b]:md;}if(half&&(m.p[a].x==0||m.p[b].x==0))p.x=0;double c=std::max(0.,q.ev(p))+e*e*e*e*1e-3*(keep?keep(md):1);pq.push({c,a,b,ver[a],ver[b],p});};
  for(int t=0;t<nt;t++)for(int q=0;q<3;q++){int a=m.t[t][q],b=m.t[t][(q+1)%3];if(a<b)push(a,b);}
  int live=nt;while(live>target&&!pq.empty()){C c=pq.top();pq.pop();if(vd[c.a]||vd[c.b]||ver[c.a]!=c.va||ver[c.b]!=c.vb)continue;
    bool bad=false;for(int s=0;s<2&&!bad;s++){int v=s?c.b:c.a,o=s?c.a:c.b;for(int t:vt[v]){if(dead[t])continue;auto&T=m.t[t];if(T[0]==o||T[1]==o||T[2]==o)continue;V3 n0=fn(t);V3 q[3];for(int k=0;k<3;k++)q[k]=T[k]==v?c.p:m.p[T[k]];V3 n1=cross(q[1]-q[0],q[2]-q[0]);if(dot(norm(n0),norm(n1))<.35f||len(n1)<1e-12f){bad=true;break;}}}
    if(bad)continue;m.p[c.a]=c.p;Q[c.a].add(Q[c.b]);vd[c.b]=1;ver[c.a]++;for(int t:vt[c.b]){if(dead[t])continue;auto&T=m.t[t];bool ha=T[0]==c.a||T[1]==c.a||T[2]==c.a;if(ha){dead[t]=1;live--;continue;}for(int k=0;k<3;k++)if(T[k]==c.b)T[k]=c.a;vt[c.a].push_back(t);}
    std::vector<int> nb;auto&L=vt[c.a];L.erase(std::remove_if(L.begin(),L.end(),[&](int t){return dead[t];}),L.end());for(int t:L)for(int k=0;k<3;k++)if(m.t[t][k]!=c.a)nb.push_back(m.t[t][k]);std::sort(nb.begin(),nb.end());nb.erase(std::unique(nb.begin(),nb.end()),nb.end());for(int b:nb)push(std::min(c.a,b),std::max(c.a,b));}
  std::vector<int> mp(nv,-1);Mesh o;for(int t=0;t<nt;t++)if(!dead[t]){std::array<int,3> T;for(int k=0;k<3;k++){int v=m.t[t][k];if(mp[v]<0){mp[v]=o.p.size();o.p.push_back(m.p[v]);}T[k]=mp[v];}if(T[0]!=T[1]&&T[1]!=T[2]&&T[0]!=T[2]){o.t.push_back(T);if(tag)o.g.push_back(tg[t]);}}m=o;}

/* cut triangles along r(p) = 0, so an area can have a clean edge */
static void cut(Mesh&m,const std::function<float(V3)>&r,float eps=.0012f){int n=m.p.size();std::vector<float> v(n);for(int i=0;i<n;i++){v[i]=r(m.p[i]);if(std::fabs(v[i])<eps)v[i]=0;}
  std::unordered_map<uint64_t,int> E;auto mid=[&](int a,int b){uint64_t k=(uint64_t)std::min(a,b)<<32|std::max(a,b);auto it=E.find(k);if(it!=E.end())return it->second;V3 p0=m.p[a],p1=m.p[b];float f0=v[a],f1=v[b],t0=0,t1=1,t=.5f;for(int i=0;i<7;i++){t=i<4?t0+(t1-t0)*f0/(f0-f1):.5f*(t0+t1);t=clampf(t,t0+(t1-t0)*.03f,t1-(t1-t0)*.03f);float w=r(p0+(p1-p0)*t);if((w<0)==(f0<0)){t0=t;f0=w;}else{t1=t;f1=w;}}int id=m.p.size();V3 q=p0+(p1-p0)*t;if(p0.x==0&&p1.x==0)q.x=0;m.p.push_back(q);v.push_back(0);E[k]=id;return id;};
  std::vector<std::array<int,3>> o;for(auto T:m.t){int s[3];for(int k=0;k<3;k++)s[k]=v[T[k]]>0?1:v[T[k]]<0?-1:0;int hi=std::max({s[0],s[1],s[2]}),lo=std::min({s[0],s[1],s[2]});if(hi<=0||lo>=0){o.push_back(T);continue;}int z=s[0]==0?0:s[1]==0?1:s[2]==0?2:-1;if(z>=0){int a=T[z],b=T[(z+1)%3],c=T[(z+2)%3],q=mid(b,c);o.push_back({a,b,q});o.push_back({a,q,c});continue;}int k=s[0]==s[1]?2:s[1]==s[2]?0:1;int a=T[k],b=T[(k+1)%3],c=T[(k+2)%3],q=mid(a,b),w=mid(a,c);o.push_back({a,q,w});o.push_back({q,b,c});o.push_back({q,c,w});}m.t=o;}
static void drop(Mesh&m,const std::function<bool(V3)>&out){std::vector<std::array<int,3>> o;for(auto&T:m.t)if(!out((m.p[T[0]]+m.p[T[1]]+m.p[T[2]])*(1/3.f)))o.push_back(T);m.t=o;}
static void push(Mesh&m,const SDF&f,float off,float e=.004f){for(auto&p:m.p){bool z=p.x==0;p=p+grad(f,p,e)*off;if(z)p.x=0;}}

struct Vtx{V3 p,n;float ao;int mat;float u,v;uint8_t j[4],w[4];};
struct Out{std::vector<Vtx> v;std::vector<uint16_t> i;};
/* normals from the function, split where a face disagrees; mat(p, n) names the surface per face */
static void dress(const SDF&f,const Mesh&m,float e,std::function<int(V3,V3)> mat,Out&o,float aoR=.25f,float split=.82f,const SDF*aoF=nullptr){
  std::vector<std::vector<int>> at(m.p.size());const SDF&A=aoF?*aoF:f;
  for(size_t ti=0;ti<m.t.size();ti++){auto&T=m.t[ti];V3 a=m.p[T[0]],b=m.p[T[1]],c=m.p[T[2]],fn=norm(cross(b-a,c-a)),ce=(a+b+c)*(1/3.f);int mt=m.g.size()?m.g[ti]&255:mat(ce,fn);uint16_t id[3];
    for(int k=0;k<3;k++){V3 p=m.p[T[k]],q=p+(ce-p)*.22f;V3 n=grad(f,p,e);if(dot(n,fn)<split){n=grad(f,q,e*.6f);if(dot(n,fn)<.5f)n=fn;}
      int f0=-1;for(int i:at[T[k]])if(o.v[i].mat==mt&&dot(o.v[i].n,n)>.94f){f0=i;break;}
      if(f0<0){float ao=0,w=1,tw=0;for(int s=1;s<=5;s++){float h=aoR*s/5;ao+=clampf(A(p+n*h)/h,0,1)*w;tw+=w;w*=.8f;}Vtx v{};v.p=p;v.n=n;v.ao=clampf(ao/tw,0,1);v.mat=mt;f0=o.v.size();o.v.push_back(v);at[T[k]].push_back(f0);}
      id[k]=f0;}
    if(id[0]!=id[1]&&id[1]!=id[2]&&id[0]!=id[2]){o.i.push_back(id[0]);o.i.push_back(id[1]);o.i.push_back(id[2]);}}
  if(o.v.size()>65535)fprintf(stderr,"too many vertices %zu\n",o.v.size());}

/* quick look: orthographic shaded picture */
static void preview(const char*fn,const std::vector<const Out*>&L,V3 lo,V3 hi,int W,int H,int view,std::function<V3(int)> col,float yaw=0,float pitch=0){
  std::vector<float> zb(W*H,-1e9f);std::vector<uint8_t> px(W*H*3,58);V3 c=(lo+hi)*.5f;float cs=std::cos(yaw),sn=std::sin(yaw),cp=std::cos(pitch),sp=std::sin(pitch);
  auto R=[&](V3 p){V3 q{p.x*cs+p.z*sn,p.y,-p.x*sn+p.z*cs};return V3{q.x,q.y*cp-q.z*sp,q.y*sp+q.z*cp};};
  float sc=std::min(W/(len(v3(hi.x-lo.x,0,hi.z-lo.z))*1.02f),H/((hi.y-lo.y)*1.25f+(hi.x-lo.x)*std::fabs(sp)));V3 l=norm(v3(-.45f,.7f,.75f));
  for(auto*o:L)for(size_t i=0;i+2<o->i.size();i+=3){V3 s[3],n[3];float a[3];for(int k=0;k<3;k++){auto&v=o->v[o->i[i+k]];V3 q=R(v.p-c);s[k]=v3(W*.5f+q.x*sc,H*.5f-q.y*sc,q.z);n[k]=R(v.n);a[k]=v.ao;}
    float ar=(s[1].x-s[0].x)*(s[2].y-s[0].y)-(s[2].x-s[0].x)*(s[1].y-s[0].y);if(ar>=0)continue;V3 cl=col(o->v[o->i[i]].mat);int x0=std::max(0.f,std::min({s[0].x,s[1].x,s[2].x})),x1=std::min(W-1.f,std::max({s[0].x,s[1].x,s[2].x})+1),y0=std::max(0.f,std::min({s[0].y,s[1].y,s[2].y})),y1=std::min(H-1.f,std::max({s[0].y,s[1].y,s[2].y})+1);
    for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){float px_=x+.5f,py=y+.5f;float w0=((s[1].x-px_)*(s[2].y-py)-(s[2].x-px_)*(s[1].y-py))/ar,w1=((s[2].x-px_)*(s[0].y-py)-(s[0].x-px_)*(s[2].y-py))/ar,w2=1-w0-w1;if(w0<0||w1<0||w2<0)continue;float z=s[0].z*w0+s[1].z*w1+s[2].z*w2;if(z<zb[y*W+x])continue;zb[y*W+x]=z;V3 N=norm(n[0]*w0+n[1]*w1+n[2]*w2);float ao=a[0]*w0+a[1]*w1+a[2]*w2;float df=std::max(0.f,dot(N,l)),sk=.5f+.5f*N.y;V3 hv=norm(l+v3(0,0,1));float spc=std::pow(std::max(0.f,dot(N,hv)),50.f)*.35f;for(int k=0;k<3;k++){float b=(&cl.x)[k];float q=b*(df*.85f+.35f*sk*ao)+spc;px[(y*W+x)*3+k]=255*std::pow(clampf(q,0,1),1/2.2f);}}}
  FILE*f=fopen(fn,"wb");fprintf(f,"P6\n%d %d\n255\n",W,H);fwrite(px.data(),1,px.size(),f);fclose(f);}
static std::string b64(const std::vector<uint8_t>&d){static const char*T="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";std::string s;s.reserve(d.size()*4/3+4);for(size_t i=0;i<d.size();i+=3){uint32_t v=d[i]<<16|(i+1<d.size()?d[i+1]:0)<<8|(i+2<d.size()?d[i+2]:0);s+=T[v>>18];s+=T[v>>12&63];s+=i+1<d.size()?T[v>>6&63]:'=';s+=i+2<d.size()?T[v&63]:'=';}return s;}
template<class T>static void put(std::vector<uint8_t>&b,T v){uint8_t*p=(uint8_t*)&v;b.insert(b.end(),p,p+sizeof(T));}
/* primitives */
static inline float sdEll(V3 p,V3 c,V3 r){p=p-c;V3 a{p.x/r.x,p.y/r.y,p.z/r.z},b{a.x/r.x,a.y/r.y,a.z/r.z};float k0=len(a),k1=len(b);return k1<1e-9f?-std::min(r.x,std::min(r.y,r.z)):k0*(k0-1)/k1;}
static inline float sdCap(V3 p,V3 a,V3 b,float r0,float r1){V3 pa=p-a,ba=b-a;float h=clampf(dot(pa,ba)/dot(ba,ba),0,1);return len(pa-ba*h)-mixf(r0,r1,h);}
static inline float sdBox(V3 p,V3 c,V3 b,float r){V3 q{std::fabs(p.x-c.x)-b.x+r,std::fabs(p.y-c.y)-b.y+r,std::fabs(p.z-c.z)-b.z+r};return len(v3(std::max(q.x,0.f),std::max(q.y,0.f),std::max(q.z,0.f)))+std::min(std::max(q.x,std::max(q.y,q.z)),0.f)-r;}
struct P2{float x,y;};
static inline float sdPoly(const std::vector<P2>&v,float px,float py){float d=1e9;bool s=false;int n=v.size();for(int i=0,j=n-1;i<n;j=i++){float ex=v[j].x-v[i].x,ey=v[j].y-v[i].y,wx=px-v[i].x,wy=py-v[i].y,t=clampf((wx*ex+wy*ey)/(ex*ex+ey*ey+1e-12f),0,1),bx=wx-ex*t,by=wy-ey*t;d=std::min(d,bx*bx+by*by);if((v[i].y>py)!=(v[j].y>py)&&px<ex*(py-v[i].y)/(ey)+v[i].x)s=!s;}return (s?-1:1)*std::sqrt(d);}
/* smooth closed outline through points (Catmull-Rom), so silhouettes are curves and not straight cuts */
static std::vector<P2> curve(const std::vector<P2>&v,int k=6,const std::vector<int>&hard={}){std::vector<P2> o;int n=v.size();auto H=[&](int i){return std::find(hard.begin(),hard.end(),i)!=hard.end();};for(int i=0;i<n;i++){P2 a=v[(i+n-1)%n],b=v[i],c=v[(i+1)%n],d=v[(i+2)%n];if(H(i))a=b;if(H((i+1)%n))d=c;for(int j=0;j<k;j++){float t=j/(float)k,t2=t*t,t3=t2*t;auto q=[&](float A,float B,float C,float D){return .5f*(2*B+(C-A)*t+(2*A-5*B+4*C-D)*t2+(3*B-A-3*C+D)*t3);};o.push_back({q(a.x,b.x,c.x,d.x),q(a.y,b.y,c.y,d.y)});}}return o;}
