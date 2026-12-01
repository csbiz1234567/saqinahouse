import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

export function mountBottle(host) {
  const renderer = new THREE.WebGLRenderer({alpha:true, antialias:true, powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  host.append(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(27, 1, 0.1, 50);
  const generator = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const studio = generator.fromScene(room, 0.04);
  scene.environment = studio.texture;
  room.dispose();
  generator.dispose();
  const body = new THREE.Group();
  const cap = new THREE.Group();
  scene.add(body);
  body.add(cap);
  const surface = (color,roughness,metalness=0) => new THREE.MeshStandardMaterial({color,roughness,metalness});
  const violet = surface(0x55339a,.48,.06);
  const lacquer = surface(0x492588,.18,.15);
  // Project a curved studio reflection in world space so it crosses the moving cap
  // and body continuously. The printed lettering keeps its own material.
  const waveHeight = {value: -0.6};
  const bulb = surface(0x633c9e,.29);
  for (const material of [violet, lacquer, bulb]) {
    material.onBeforeCompile = shader => {
      shader.uniforms.waveHeight = waveHeight;
      shader.vertexShader = 'varying vec3 wavePoint;\n' + shader.vertexShader.replace(
        '#include <project_vertex>',
        'wavePoint = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>'
      );
      shader.fragmentShader = 'varying vec3 wavePoint;\nuniform float waveHeight;\n' +
        shader.fragmentShader.replace('#include <opaque_fragment>', `
          float arc = atan(wavePoint.x, wavePoint.z);
          float d = wavePoint.y - waveHeight + 0.25 * sin(2.4 * arc + waveHeight);
          float crest = exp(-d*d / (0.065*0.065));
          float wake = exp(-(d+0.19)*(d+0.19) / (0.11*0.11));
          float glow = exp(-d*d / (0.32*0.32));
          outgoingLight += vec3(0.64, 0.35, 0.64) * crest
                         + vec3(0.22, 0.12, 0.46) * wake
                         + vec3(0.08, 0.035, 0.12) * glow;
          #include <opaque_fragment>
        `);
    };
  }
  function revolve(parent, points, material) {
    const geometry = new THREE.LatheGeometry(points.map(([x,y])=>new THREE.Vector2(x,y)),80);
    const mesh = new THREE.Mesh(geometry, material);
    parent.add(mesh);
    return mesh;
  }
  revolve(body, [[0,0],[.48,0],[.54,.018],[.575,.06],[.582,.13],[.582,1.68],[.577,1.73],[.55,1.765],[.29,1.78],[.235,1.8],[.23,1.94],[.216,1.965],[.175,1.965],[.17,1.83]], violet);
  for (const y of [1.85,1.91]) revolve(body,[[.23,y],[.244,y+.014],[.24,y+.028],[.225,y+.032]],violet);
  revolve(body,[[.175,1.828],[0,1.828]],surface(0x251331,.75));
  cap.position.y=1.775;
  revolve(cap,[[0,0],[.348,0],[.36,.016],[.36,.535],[.35,.559],[.225,.565],[0,.565]],lacquer);
  revolve(cap,[[.23,.546],[.211,.593],[.179,.67],[.166,.73],[.161,1.08],[.155,1.134],[.133,1.183],[.098,1.218],[.052,1.24],[0,1.246]],bulb);
  const glass=new THREE.MeshPhysicalMaterial({color:0xe4cee7,roughness:.1,metalness:.13,transparent:true,opacity:.59,depthWrite:false});
  revolve(cap,[[0,-.70],[.028,-.682],[.049,-.62],[.054,-.055],[.074,0]],glass);
  revolve(cap,[[0,-.665],[.02,-.65],[.03,-.60],[.031,-.27],[0,-.27]],surface(0xc98c42,.24));
  const bead = revolve(cap,[[0,0],[.035,.015],[.05,.052],[.045,.088],[.018,.126],[0,.15]],surface(0xe3a340,.16,.12));
  bead.position.y=-.82;
  let disposed=false;
  const label=new THREE.TextureLoader().load('/lumiere-lettering.png',()=>{if(!disposed) render()});
  label.colorSpace=THREE.SRGBColorSpace;
  const labelMaterial=new THREE.MeshBasicMaterial({map:label,transparent:true,depthWrite:false,toneMapped:false});
  const lettering=new THREE.Mesh(new THREE.CylinderGeometry(.584,.584,1.43,72,1,true,-1.02,2.04),labelMaterial);
  lettering.position.y=.88;
  body.add(lettering);
  const shade=document.createElement('canvas');
  shade.width=shade.height=128;
  const ctx=shade.getContext('2d');
  const gradient=ctx.createRadialGradient(64,64,0,64,64,64);
  gradient.addColorStop(0,'rgba(62,32,75,.37)');
  gradient.addColorStop(.5,'rgba(62,32,75,.14)');
  gradient.addColorStop(1,'rgba(62,32,75,0)');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
  const shadowMap=new THREE.CanvasTexture(shade);
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(2.8,1.8),new THREE.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=-.012;scene.add(shadow);
  const key=new THREE.DirectionalLight(0xfff3e8,2.1);
  key.position.set(-3,6,4);scene.add(key);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const stage=host.closest('.lumiere-stage');
  let progress=0, target=0, frame=0, last=0, visible=false;
  function render() {
    const lift=progress*progress*(3-2*progress);
    waveHeight.value = -0.6 + 5.25 * progress;
    cap.position.y=1.775+1.07*lift;
    cap.rotation.y=-.46*Math.min(1,progress*3);
    bead.scale.setScalar(THREE.MathUtils.smoothstep(progress,.52,.95));
    const angle=-.14+.43*lift;
    const focalY=1.64+.33*lift;
    camera.position.set(7.7*Math.sin(angle),focalY+1.0,7.7*Math.cos(angle));
    camera.lookAt(0,focalY,0);
    renderer.render(scene,camera);
  }
  function tick(now) {
    frame=0;
    const dt=last?Math.min(now-last,60):16;
    last=now;
    progress+=(target-progress)*(1-Math.exp(-dt/72));
    if(Math.abs(target-progress)<.0003) progress=target;
    render();
    if(progress!==target) frame=requestAnimationFrame(tick);
    else last=0;
  }
  function update() {
    const rect=stage.getBoundingClientRect();
    const start=Math.max(0,scrollY+rect.top-innerHeight*.55);
    target=reduced.matches?0:THREE.MathUtils.clamp((scrollY-start)/(Math.min(innerHeight,rect.height)*.92),0,1);
    if(visible&&!frame) frame=requestAnimationFrame(tick);
  }
  function resize() {
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    renderer.setSize(w,h,false);camera.aspect=w/h;
    camera.zoom=.84;camera.updateProjectionMatrix();update();
  }
  const resizer=new ResizeObserver(resize);resizer.observe(host);
  const observer=new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    if(!visible){cancelAnimationFrame(frame);frame=0;last=0}
    update();
  });observer.observe(host);
  window.addEventListener('scroll',update,{passive:true});
  reduced.addEventListener('change',update);
  resize();update();progress=target;render();
  return ()=>{
    disposed=true;cancelAnimationFrame(frame);resizer.disconnect();observer.disconnect();
    window.removeEventListener('scroll',update);reduced.removeEventListener('change',update);
    scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
    label.dispose();shadowMap.dispose();studio.dispose();renderer.dispose();renderer.domElement.remove();
  };
}
