import * as T from "./three.js";
import { Reflector } from "./lib/reflector.js";

// Original linear-radiance panorama. Keep the bright solar lobe above display
// white so the sky, prefiltered reflections and material highlights agree.
export function skyImage(night){
  const w=256,h=128,data=new Uint16Array(w*h*4),half=T.DataUtils.toHalfFloat;
  const sun=new T.Vector3(...(night?[.42,.40,-.92]:[.34,.235,-1])).normalize();
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const lat=((j+.5)/h-.5)*Math.PI,az=((i+.5)/w-.5)*2*Math.PI;
    const y=Math.sin(lat),x=Math.cos(lat)*Math.cos(az),z=Math.cos(lat)*Math.sin(az);
    const dot=Math.max(0,x*sun.x+y*sun.y+z*sun.z),haze=Math.exp(-Math.abs(y)*5);
    const cloud=.5+.5*Math.sin(az*4+Math.sin(lat*11+az*3))*Math.cos(lat*13-az*2);
    const glow=dot**48+16*dot**1600,sky=y>=0;
    const rgb=night?[.018+.035*haze,.029+.048*haze,.060+.065*haze]:[.13+.82*haze,.24+.29*haze,.43-.13*haze];
    const n=(j*w+i)*4;
    for(let k=0;k<3;k++)data[n+k]=half(sky?rgb[k]*(.78+.3*cloud)+glow*(night?[.14,.22,.35]:[2.5,1.47,.65])[k]:(night?.025:.12)*(1-.13*k));
    data[n+3]=half(1);
  }
  const t=new T.DataTexture(data,w,h,T.RGBAFormat,T.HalfFloatType);
  t.mapping=T.EquirectangularReflectionMapping;t.magFilter=t.minFilter=T.LinearFilter;t.wrapS=T.RepeatWrapping;t.needsUpdate=true;return t;
}
export function water(width,depth,x,y,z){
  const surface=new Reflector(new T.PlaneGeometry(width,depth),{textureWidth:256,textureHeight:256,clipBias:.003,multisample:0});
  surface.rotation.x=-Math.PI/2;surface.position.set(x,y,z);surface.name="reflecting water";
  const m=surface.material;
  m.uniforms.clock={value:0};
  m.fragmentShader=m.fragmentShader.replace('uniform vec3 color;', 'uniform vec3 color; uniform float clock;')
    .replace('vec4 base = texture2DProj( tDiffuse, vUv );','vec2 st=vUv.xy/vUv.w; vec2 ripple=.0015*vec2(sin(st.y*79.+clock),cos(st.x*51.-clock*.8)); vec4 base=texture2D(tDiffuse,clamp(st+ripple,0.,1.));')
    .replace('blendOverlay( base.rgb, color )','mix(vec3(.043,.105,.103),base.rgb,.64)');
  const render=surface.onBeforeRender;
  let previous=-1;
  surface.onBeforeRender=function(...args){
    const now=performance.now()*.001;m.uniforms.clock.value=now;
    if(now-previous>.065){render.apply(this,args);previous=now;}
  };
  return surface;
}
