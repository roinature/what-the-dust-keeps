import * as THREE from 'three';

export const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
rt.depthTexture = new THREE.DepthTexture(4, 4);
rt.depthTexture.type = THREE.UnsignedIntType;
export const post = new THREE.ShaderMaterial({
  depthTest: false,
  depthWrite: false,
  uniforms: {
    tC: { value: rt.texture },
    tD: { value: rt.depthTexture },
    px: { value: new THREE.Vector2() },
    t: { value: 0 },
    night: { value: 0 },
    und: { value: 0 },
    fear: { value: 0 },
    nf: { value: new THREE.Vector2(0.15, 420) },
  },
  vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader: `varying vec2 v;uniform sampler2D tC,tD;uniform vec2 px,nf;uniform float t,night,und,fear;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float w(vec2 u){float d=texture2D(tD,u).x;return (nf.y-d*(nf.y-nf.x))/(nf.x*nf.y);} // 1/z is linear across a plane
float lum(vec3 c){return dot(c,vec3(.3,.59,.11));}
vec3 tone(vec2 u){vec3 c=texture2D(tC,u).rgb;return pow(clamp(c,0.,1.),vec3(1./2.2));}
void main(){vec2 fc=v/px;float bt=floor(t*5.);
 vec2 wob=(vec2(n(fc*.055+bt),n(fc*.055+40.-bt))-.5)*px*1.5;vec2 u=v+wob;
 float k=1.15;vec2 dx=vec2(px.x*k,0.),dy=vec2(0.,px.y*k);
 float c0=w(u),a=w(u+dx),b=w(u-dx),c=w(u+dy),d=w(u-dy);float m=max(c0,max(max(a,b),max(c,d)));
 float e=max(abs(a+b-2.*c0),abs(c+d-2.*c0))/max(m,.002);
 float z=1./max(m,.0025);e=smoothstep(.012,.09,e)*exp(-z*.011);
 vec3 col=tone(v);float lu=lum(col);
 float ce=abs(lum(tone(u+dx))-lum(tone(u-dx)))+abs(lum(tone(u+dy))-lum(tone(u-dy)));
 e=max(e,smoothstep(.13,.5,ce)*.5*exp(-z*.02));
 e*=.6+.5*n(fc*.18);
 // sepia, only blue keeps its colour
 float keep=smoothstep(.015,.16,col.b-col.r*.94);
 vec3 sep=mix(vec3(.20,.155,.125),vec3(.955,.895,.815),smoothstep(0.,1.02,lu));
 sep=mix(sep,col,.2);col=mix(sep,col*vec3(.95,1.,1.06),keep*.92);
 col=mix(col,col*vec3(.66,.72,.86),night*.75);
 // pencil hatching in the shade
 float hs=sin((fc.x+fc.y*.8+n(fc*.03)*12.)*.85)*.5+.5,h2=sin((fc.x*.9-fc.y+n(fc*.025)*12.)*.8)*.5+.5;
 float sh=1.-smoothstep(.24,.62,lu);col*=1.-.17*sh*smoothstep(.4,.9,hs*(.55+n(fc*.2)*.7));
 col*=1.-.14*(1.-smoothstep(.12,.4,lu))*smoothstep(.45,.9,h2);
 col=mix(col,mix(vec3(.21,.165,.14),vec3(.03),und*.6+night*.3),e*.8);
 float g=n(fc*.55)*.5+h(fc)*.5+n(fc*vec2(.02,.4))*.35;col*=.94+.09*g;
 col+=(n(v*vec2(5.,3.))-.5)*.035;
 float vg=length((v-.5)*vec2(1.05,1.));col=mix(col,mix(vec3(.93,.87,.79),vec3(.03,.025,.025),max(max(night,und),step(.01,fear))),smoothstep(.42,.86,vg)*(.55+fear*.4));
 gl_FragColor=vec4(col,1.);}`,
});
export const postScene = new THREE.Scene(),
  postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
  pq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post);
pq.frustumCulled = false;
postScene.add(pq);
