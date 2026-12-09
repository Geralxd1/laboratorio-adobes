(function (global) {
  function createAdobeScene3D(container) {
    let webglOk = false;
    let renderer, scene, camera;
    let moldGroup, clayMesh, clayGeo, basePositions, puddleMesh, strawGroup, crumbsGroup;
    let clayMoundProp, bucketWaterProp, strawBundleProp;
    let clayMat;
    let particles = [];
    let unmolded = false;
    let currentVisual = {
      state: 'ok', wetness: 0, dryness: 0, crackLevel: 0,
      strawDensity: 1, fillRatio: 0.45,
      tierraNorm: 0.15, aguaNorm: 0.15, pajaNorm: 0.15
    };
    let baseRadius = 5.4;
    let yaw = 0.58, pitch = 0.48, radius = 5.4;
    let targetYaw = 0.58, targetPitch = 0.48, targetRadius = 5.4;
    let dragging = false, lastX = 0, lastY = 0, pinchDist = 0;

    function makeGroundTexture() {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
      grad.addColorStop(0, '#c8a680');
      grad.addColorStop(0.72, '#d8bc99');
      grad.addColorStop(1, '#e4d1b5');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 1600; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(92,58,32,0.12)' : 'rgba(255,244,225,0.14)';
        ctx.fillRect((i * 67) % 256, (i * 113) % 256, 2, 2);
      }
      return new THREE.CanvasTexture(c);
    }

    function makeWoodTexture() {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 128;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#855835';
      ctx.fillRect(0, 0, 256, 128);
      for (let i = 0; i < 64; i++) {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(52,29,14,0.24)' : 'rgba(182,135,90,0.16)';
        ctx.fillRect(0, i * 2, 256, 1.5);
      }
      // Nudos sutiles de madera
      ctx.strokeStyle = 'rgba(58,31,14,0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(72, 44, 16, 6, 0.1, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(194, 86, 12, 5, -0.15, 0, Math.PI * 2); ctx.stroke();
      return new THREE.CanvasTexture(c);
    }

    function makeClayMaps(dryness, wetness, crackLevel) {
      const colCanvas = document.createElement('canvas');
      colCanvas.width = 256; colCanvas.height = 256;
      const ctx = colCanvas.getContext('2d');

      const bumpCanvas = document.createElement('canvas');
      bumpCanvas.width = 256; bumpCanvas.height = 256;
      const bctx = bumpCanvas.getContext('2d');

      const r = Math.round(162 + dryness * 36 - wetness * 52);
      const g = Math.round(98 + dryness * 34 - wetness * 40);
      const b = Math.round(58 + dryness * 24 - wetness * 28);
      ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
      ctx.fillRect(0, 0, 256, 256);

      bctx.fillStyle = '#808080';
      bctx.fillRect(0, 0, 256, 256);

      for (let i = 0; i < 2400; i++) {
        const x = (i * 73) % 256;
        const y = (i * 137) % 256;
        const sz = dryness > 0.25 ? 3 : 2;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(52,25,12,0.22)' : 'rgba(232,196,154,0.18)';
        ctx.fillRect(x, y, sz, sz);
        bctx.fillStyle = i % 2 === 0 ? '#555555' : '#aaaaaa';
        bctx.fillRect(x, y, sz, sz);
      }

      // Grietas con relieve real en el bumpMap cuando falta agua o falta paja
      if (crackLevel > 0.22) {
        const alpha = Math.min(0.92, crackLevel * 0.95);
        ctx.strokeStyle = 'rgba(40,20,10,' + alpha + ')';
        ctx.lineWidth = 1.6 + crackLevel * 1.6;
        bctx.strokeStyle = '#111111';
        bctx.lineWidth = 2.4 + crackLevel * 1.6;

        const lines = Math.round(5 + crackLevel * 11);
        for (let i = 0; i < lines; i++) {
          let x = ((i * 53) % 210) + 22;
          let y = ((i * 89) % 190) + 22;
          ctx.beginPath(); ctx.moveTo(x, y);
          bctx.beginPath(); bctx.moveTo(x, y);
          for (let s = 0; s < 4; s++) {
            x += ((i + s) % 2 === 0 ? 1 : -1) * (13 + (i % 10));
            y += 12 + s * 4;
            ctx.lineTo(x, y);
            bctx.lineTo(x, y);
          }
          ctx.stroke();
          bctx.stroke();
        }
      }

      const map = new THREE.CanvasTexture(colCanvas);
      const bumpMap = new THREE.CanvasTexture(bumpCanvas);
      return { map, bumpMap };
    }

    function sculptClayGeometry(dryness, wetness, fillRatio) {
      if (!clayGeo || !basePositions) return;
      const pos = clayGeo.attributes.position;
      const slump = wetness * 0.34;
      const hScale = Math.max(0.22, fillRatio * (1 - slump * 0.48));

      for (let i = 0; i < pos.count; i++) {
        const bx = basePositions[i * 3];
        const by = basePositions[i * 3 + 1];
        const bz = basePositions[i * 3 + 2];

        // Normalizar coordenadas (-1..1)
        const nx = bx / 1.29;
        const ny = by / 0.43;
        const nz = bz / 0.69;

        let x = bx;
        let y = by * hScale;
        let z = bz;

        // Bordes suavizados a mano (como adobe artesanal real)
        const edgeFactor = Math.max(0, Math.abs(nx) - 0.72) + Math.max(0, Math.abs(nz) - 0.72);
        if (ny > 0.5) {
          y -= edgeFactor * 0.09 * hScale;
          // Irregularidad orgánica artesanal en la cara superior
          const wave = Math.sin(bx * 3.4 + bz * 2.1) * 0.022 + Math.cos(bx * 5.2 - bz * 4.3) * 0.015;
          y += wave * (1 + dryness * 1.4);
          // Si está muy aguado, el centro se hunde y los bordes se desparraman
          if (wetness > 0.15) {
            const centerDip = (1 - Math.min(1, nx * nx * 0.6 + nz * nz * 0.6)) * wetness * 0.14;
            y -= centerDip;
          }
        }

        // Abombamiento lateral cuando hay exceso de agua
        if (wetness > 0.12 && ny < 0.6) {
          const bulge = (1 - (ny + 1) * 0.45) * wetness * 0.18;
          x *= 1 + bulge;
          z *= 1 + bulge;
        }

        // Desgranamiento en bordes si está muy seco
        if (dryness > 0.25 && edgeFactor > 0.1) {
          const jitter = Math.sin(bx * 11 + by * 9 + bz * 13) * 0.045 * dryness;
          x += jitter;
          z += jitter;
        }

        pos.setXYZ(i, x, y, z);
      }
      pos.needsUpdate = true;
      clayGeo.computeVertexNormals();
      clayMesh.position.y = -0.60 + (0.43 * hScale);
      return -0.60 + (0.86 * hScale);
    }

    function rebuildStraw(density, topY, wetness) {
      if (!strawGroup) return;
      while (strawGroup.children.length) {
        const ch = strawGroup.children.pop();
        ch.geometry.dispose();
        ch.material.dispose();
      }
      const count = Math.round(Math.min(78, density * 42));
      if (count <= 0) return;

      const geo = new THREE.BoxGeometry(0.30, 0.022, 0.026);
      for (let i = 0; i < count; i++) {
        const col = i % 3 === 0 ? 0xe4be59 : (i % 3 === 1 ? 0xc89a38 : 0xb28125);
        const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.84 });
        const m = new THREE.Mesh(geo.clone(), mat);
        const spread = 1 + wetness * 0.12;
        if (i < count * 0.72) {
          // Hebras incrustadas en la cara superior
          const px = ((((i * 73) % 200) / 100) - 1) * 1.08 * spread;
          const pz = ((((i * 41) % 200) / 100) - 1) * 0.54 * spread;
          m.position.set(px, topY + 0.008 + ((i % 3) * 0.009), pz);
          m.rotation.set(((i % 5) - 2) * 0.1, (i * 0.9) % Math.PI, ((i % 3) - 1) * 0.12);
        } else {
          // Hebras asomando en los costados (visibles al desmoldar)
          const side = i % 2 === 0 ? 1 : -1;
          const px = ((((i * 59) % 200) / 100) - 1) * 1.05;
          const py = -0.52 + ((i * 29) % 100) / 100 * Math.max(0.18, topY + 0.5);
          m.position.set(px, py, side * (0.68 * spread));
          m.rotation.set(0.1, (i * 0.5) % 0.6, ((i % 5) - 2) * 0.2);
        }
        strawGroup.add(m);
      }
      geo.dispose();
    }

    function rebuildDryCrumbs(dryness) {
      if (!crumbsGroup) return;
      while (crumbsGroup.children.length) {
        const ch = crumbsGroup.children.pop();
        ch.geometry.dispose();
        ch.material.dispose();
      }
      if (dryness < 0.25) return;
      const count = Math.round(8 + dryness * 16);
      const geo = new THREE.DodecahedronGeometry(0.065, 0);
      const mat = new THREE.MeshStandardMaterial({ color: 0xb98253, roughness: 0.96 });
      for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(geo.clone(), mat.clone());
        const ang = (i / count) * Math.PI * 2 + 0.3;
        const dist = 1.55 + (i % 4) * 0.16;
        m.position.set(Math.cos(ang) * dist, -0.57, Math.sin(ang) * (dist * 0.68));
        m.scale.setScalar(0.6 + (i % 3) * 0.35);
        crumbsGroup.add(m);
      }
      geo.dispose();
      mat.dispose();
    }

    function applyVisuals() {
      if (!webglOk || !clayMesh || !puddleMesh) return;
      const v = currentVisual;
      clayMesh.visible = v.state !== 'empty';

      const topY = sculptClayGeometry(v.dryness, v.wetness, v.fillRatio);

      if (clayMat.map) clayMat.map.dispose();
      if (clayMat.bumpMap) clayMat.bumpMap.dispose();
      const maps = makeClayMaps(v.dryness, v.wetness, v.crackLevel);
      clayMat.map = maps.map;
      clayMat.bumpMap = maps.bumpMap;
      clayMat.bumpScale = 0.028 + v.dryness * 0.04 + v.crackLevel * 0.035;
      clayMat.roughness = Math.max(0.16, Math.min(0.98, 0.84 + v.dryness * 0.14 - v.wetness * 0.66));
      clayMat.metalness = v.wetness * 0.1;
      clayMat.needsUpdate = true;

      // Charco de agua cuando la mezcla está aguada
      puddleMesh.visible = v.wetness > 0.12;
      const pScale = 0.78 + v.wetness * 0.85;
      puddleMesh.scale.set(pScale, 1, pScale);
      puddleMesh.material.opacity = Math.min(0.75, 0.25 + v.wetness * 0.52);

      // Props contextuales del patio de adobes
      if (clayMoundProp) {
        const s = 0.55 + (v.tierraNorm || 0) * 0.85;
        clayMoundProp.scale.set(s, s, s);
      }
      if (bucketWaterProp) {
        const wn = v.aguaNorm || 0;
        bucketWaterProp.position.y = -0.52 + wn * 0.34;
        const rScale = 0.80 + wn * 0.24;
        bucketWaterProp.scale.set(rScale, rScale, 1);
        bucketWaterProp.visible = wn > 0.02;
      }
      if (strawBundleProp) {
        const sp = 0.55 + (v.pajaNorm || 0) * 0.85;
        strawBundleProp.scale.set(sp, sp, sp);
      }

      rebuildStraw(v.state === 'empty' ? 0 : v.strawDensity, topY || -0.2, v.wetness);
      rebuildDryCrumbs(v.state === 'empty' ? 0 : v.dryness);
    }

    function spawnParticles(matKey) {
      if (!webglOk || !scene) return;
      const col = matKey === 'tierra' ? 0x8f4d28 : (matKey === 'agua' ? 0x2b8ac2 : 0xdcb244);
      for (let i = 0; i < 10; i++) {
        const geo = matKey === 'paja'
          ? new THREE.BoxGeometry(0.24, 0.024, 0.026)
          : new THREE.SphereGeometry(matKey === 'agua' ? 0.055 : 0.075, 8, 8);
        const mat = new THREE.MeshStandardMaterial({
          color: col,
          roughness: matKey === 'agua' ? 0.15 : 0.85,
          transparent: matKey === 'agua',
          opacity: matKey === 'agua' ? 0.82 : 1
        });
        const m = new THREE.Mesh(geo, mat);
        m.position.set((Math.random() - 0.5) * 1.9, 1.35 + Math.random() * 0.55, (Math.random() - 0.5) * 0.95);
        if (matKey === 'paja') m.rotation.set(Math.random(), Math.random() * 3, Math.random());
        scene.add(m);
        particles.push({ mesh: m, vy: -0.052 - Math.random() * 0.025, life: 0 });
      }
    }

    function handleResize() {
      if (!renderer || !camera) return;
      const rect = container.getBoundingClientRect();
      const nw = Math.max(200, Math.floor(rect.width));
      const nh = Math.max(200, Math.floor(rect.height));
      const aspect = nw / nh;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      // updateStyle = false evita anchos fijos en px que rompen el layout móvil
      renderer.setSize(nw, nh, false);
      // Ajustar distancia óptima para pantallas verticales estrechas
      baseRadius = aspect < 1.15 ? 6.4 : 5.3;
      if (!dragging) targetRadius = Math.max(3.6, Math.min(8.2, baseRadius));
    }

    function updateCamera() {
      if (!camera) return;
      yaw += (targetYaw - yaw) * 0.14;
      pitch += (targetPitch - pitch) * 0.14;
      radius += (targetRadius - radius) * 0.14;
      camera.position.x = radius * Math.cos(pitch) * Math.sin(yaw);
      camera.position.y = radius * Math.sin(pitch);
      camera.position.z = radius * Math.cos(pitch) * Math.cos(yaw);
      camera.lookAt(0, -0.22, 0);
    }

    function renderFallback2D() {
      const v = currentVisual;
      const fillCol = v.wetness > 0.3 ? '#6d3e24' : (v.dryness > 0.3 ? '#c99364' : '#a45d36');
      container.innerHTML =
        '<div class="fallback-2d" role="img" aria-label="Vista 2D del bloque de adobe">' +
        '<svg viewBox="0 0 320 170" style="width:100%;max-width:280px;height:auto;display:block;">' +
          (v.wetness > 0.2 ? '<ellipse cx="165" cy="136" rx="115" ry="20" fill="rgba(43,138,194,0.45)"/>' : '') +
          '<polygon points="72,56 244,56 270,80 98,80" fill="' + fillCol + '" stroke="#5d3017" stroke-width="2"/>' +
          '<rect x="72" y="80" width="172" height="52" fill="' + fillCol + '" stroke="#5d3017" stroke-width="2"/>' +
          '<polygon points="244,56 270,80 270,132 244,108" fill="#7c4223" stroke="#5d3017" stroke-width="2"/>' +
          (v.strawDensity > 0.2 ? '<line x1="92" y1="94" x2="116" y2="101" stroke="#e2bc58" stroke-width="2.5"/><line x1="150" y1="112" x2="176" y2="103" stroke="#e2bc58" stroke-width="2.5"/><line x1="200" y1="92" x2="224" y2="99" stroke="#e2bc58" stroke-width="2.5"/>' : '') +
          (v.crackLevel > 0.35 ? '<path d="M120 82 L130 98 L124 118 M192 84 L184 104 L194 124" stroke="#3b1d0d" stroke-width="2" fill="none"/>' : '') +
        '</svg>' +
        '</div>';
    }

    try {
      if (typeof THREE === 'undefined') throw new Error('Three.js no cargado');
      const testCanvas = document.createElement('canvas');
      if (!(testCanvas.getContext('webgl2') || testCanvas.getContext('webgl'))) throw new Error('Sin WebGL');

      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      scene = new THREE.Scene();

      camera = new THREE.PerspectiveCamera(40, 1.3, 0.1, 60);
      handleResize();
      radius = baseRadius;
      targetRadius = baseRadius;
      updateCamera();

      // Iluminación natural del altiplano (cielo azul + rebote cálido de tierra)
      scene.add(new THREE.HemisphereLight(0xdfeeff, 0x8a613c, 0.88));
      const sun = new THREE.DirectionalLight(0xffe9c4, 1.05);
      sun.position.set(5.5, 9, 5);
      sun.castShadow = true;
      sun.shadow.mapSize.width = 1024;
      sun.shadow.mapSize.height = 1024;
      scene.add(sun);

      // Patio de tierra texturizado
      const ground = new THREE.Mesh(
        new THREE.CylinderGeometry(3.8, 4.0, 0.18, 44),
        new THREE.MeshStandardMaterial({ map: makeGroundTexture(), roughness: 0.96 })
      );
      ground.position.y = -0.69;
      ground.receiveShadow = true;
      scene.add(ground);

      // Charco dinámico
      puddleMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.85, 1.98, 0.02, 32),
        new THREE.MeshStandardMaterial({
          color: 0x327ca6, roughness: 0.1, metalness: 0.12,
          transparent: true, opacity: 0.55
        })
      );
      puddleMesh.position.y = -0.59;
      puddleMesh.visible = false;
      scene.add(puddleMesh);

      // Adobera tradicional de madera con asas y clavos metálicos en las esquinas
      moldGroup = new THREE.Group();
      const woodMat = new THREE.MeshStandardMaterial({ map: makeWoodTexture(), roughness: 0.86 });
      const nailMat = new THREE.MeshStandardMaterial({ color: 0x3b3f45, metalness: 0.7, roughness: 0.35 });

      const longWall = new THREE.BoxGeometry(3.46, 0.88, 0.14);
      const fw = new THREE.Mesh(longWall, woodMat); fw.position.set(0, -0.16, 0.77); fw.castShadow = true; fw.receiveShadow = true;
      const bw = new THREE.Mesh(longWall, woodMat); bw.position.set(0, -0.16, -0.77); bw.castShadow = true; bw.receiveShadow = true;

      const shortWall = new THREE.BoxGeometry(0.14, 0.88, 1.66);
      const lw = new THREE.Mesh(shortWall, woodMat); lw.position.set(-1.37, -0.16, 0); lw.castShadow = true;
      const rw = new THREE.Mesh(shortWall, woodMat); rw.position.set(1.37, -0.16, 0); rw.castShadow = true;
      moldGroup.add(fw, bw, lw, rw);

      // Refuerzos/clavos de esquina
      const nailGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.04, 8);
      [[-1.37, 0.77], [1.37, 0.77], [-1.37, -0.77], [1.37, -0.77]].forEach(([nx, nz]) => {
        const nail = new THREE.Mesh(nailGeo, nailMat);
        nail.position.set(nx, 0.29, nz);
        moldGroup.add(nail);
      });
      scene.add(moldGroup);

      // Masa de adobe subdividida para esculpido orgánico en tiempo real
      clayGeo = new THREE.BoxGeometry(2.58, 0.86, 1.38, 18, 8, 10);
      basePositions = new Float32Array(clayGeo.attributes.position.array);
      const initMaps = makeClayMaps(0, 0, 0);
      clayMat = new THREE.MeshStandardMaterial({
        map: initMaps.map,
        bumpMap: initMaps.bumpMap,
        bumpScale: 0.03,
        roughness: 0.85,
        metalness: 0.02
      });
      clayMesh = new THREE.Mesh(clayGeo, clayMat);
      clayMesh.castShadow = true;
      clayMesh.receiveShadow = true;
      scene.add(clayMesh);

      // Props contextuales alrededor de la adobera (montículo de tierra, balde de agua, atado de ichu)
      clayMoundProp = new THREE.Mesh(
        new THREE.ConeGeometry(0.46, 0.44, 16),
        new THREE.MeshStandardMaterial({ color: 0x8f4e2a, roughness: 0.96 })
      );
      clayMoundProp.position.set(-2.35, -0.44, -0.85);
      clayMoundProp.castShadow = true;
      scene.add(clayMoundProp);

      const bucketGroup = new THREE.Group();
      const bucketShell = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.24, 0.56, 20, 1, true),
        new THREE.MeshStandardMaterial({ color: 0x5c6670, metalness: 0.35, roughness: 0.55, side: THREE.DoubleSide })
      );
      bucketShell.position.y = -0.32;
      bucketShell.castShadow = true;
      const bucketBase = new THREE.Mesh(
        new THREE.CircleGeometry(0.24, 20),
        new THREE.MeshStandardMaterial({ color: 0x4b535c, roughness: 0.7 })
      );
      bucketBase.rotation.x = -Math.PI / 2;
      bucketBase.position.y = -0.59;
      bucketWaterProp = new THREE.Mesh(
        new THREE.CircleGeometry(0.28, 20),
        new THREE.MeshStandardMaterial({ color: 0x2f87ba, roughness: 0.12, metalness: 0.1 })
      );
      bucketWaterProp.rotation.x = -Math.PI / 2;
      bucketWaterProp.position.y = -0.22;
      bucketGroup.add(bucketShell, bucketBase, bucketWaterProp);
      bucketGroup.position.set(2.25, 0, -0.95);
      scene.add(bucketGroup);

      strawBundleProp = new THREE.Group();
      const strawMat = new THREE.MeshStandardMaterial({ color: 0xd3a53d, roughness: 0.88 });
      const bMain = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.85, 12), strawMat);
      bMain.rotation.z = Math.PI / 2.2;
      bMain.castShadow = true;
      const twine = new THREE.Mesh(
        new THREE.TorusGeometry(0.21, 0.025, 8, 18),
        new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.9 })
      );
      twine.rotation.y = Math.PI / 2;
      strawBundleProp.add(bMain, twine);
      strawBundleProp.position.set(2.25, -0.44, 0.95);
      scene.add(strawBundleProp);

      strawGroup = new THREE.Group();
      crumbsGroup = new THREE.Group();
      scene.add(strawGroup, crumbsGroup);

      const dom = renderer.domElement;
      dom.style.touchAction = 'none';
      dom.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; lastY = e.clientY; });
      window.addEventListener('pointerup', () => { dragging = false; });
      window.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        targetYaw -= (e.clientX - lastX) * 0.0085;
        targetPitch = Math.max(0.18, Math.min(1.26, targetPitch + (e.clientY - lastY) * 0.0065));
        lastX = e.clientX;
        lastY = e.clientY;
      });
      dom.addEventListener('touchstart', (e) => {
        if (e.touches.length === 2) {
          pinchDist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
        }
      }, { passive: true });
      dom.addEventListener('touchmove', (e) => {
        if (e.touches.length === 2 && pinchDist > 0) {
          const next = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          targetRadius = Math.max(3.6, Math.min(8.5, targetRadius - (next - pinchDist) * 0.012));
          pinchDist = next;
        }
      }, { passive: true });
      dom.addEventListener('wheel', (e) => {
        e.preventDefault();
        targetRadius = Math.max(3.6, Math.min(8.5, targetRadius + e.deltaY * 0.0038));
      }, { passive: false });

      if (typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(handleResize).observe(container);
      }
      window.addEventListener('resize', handleResize);

      webglOk = true;
      applyVisuals();

      (function loop() {
        requestAnimationFrame(loop);
        if (moldGroup) {
          const goalY = unmolded ? 1.65 : 0;
          moldGroup.position.y += (goalY - moldGroup.position.y) * 0.12;
          moldGroup.visible = moldGroup.position.y < 1.56;
        }
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.mesh.position.y += p.vy;
          p.life++;
          if (p.life > 36 || p.mesh.position.y <= -0.3) {
            scene.remove(p.mesh);
            p.mesh.geometry.dispose();
            p.mesh.material.dispose();
            particles.splice(i, 1);
          }
        }
        updateCamera();
        renderer.render(scene, camera);
      })();
    } catch (err) {
      webglOk = false;
      renderFallback2D();
    }

    return {
      updateVisual(visual, addedKey) {
        currentVisual = visual;
        if (!webglOk) return renderFallback2D();
        applyVisuals();
        if (addedKey) spawnParticles(addedKey);
      },
      setUnmolded(flag) { unmolded = Boolean(flag); },
      resetCamera() {
        targetYaw = 0.58;
        targetPitch = 0.48;
        targetRadius = baseRadius;
      }
    };
  }

  global.createAdobeScene3D = createAdobeScene3D;
})(typeof window !== 'undefined' ? window : globalThis);
