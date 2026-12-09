(function (global) {
  function createAdobeScene3D(container) {
    let webglOk = false;
    let renderer, scene, camera;
    let moldGroup, clayMesh, puddleMesh, strawGroup, crackOverlay;
    let clayMat, crackMat;
    let particles = [];
    let unmolded = false;
    let currentVisual = {
      state: 'ok',
      wetness: 0,
      dryness: 0,
      crackLevel: 0,
      strawDensity: 1,
      fillRatio: 0.45
    };
    let yaw = 0.62, pitch = 0.52, radius = 5.2;
    let targetYaw = 0.62, targetPitch = 0.52, targetRadius = 5.2;
    let dragging = false, lastX = 0, lastY = 0;
    let pinchDist = 0;

    function makeWoodTexture() {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 128;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#7e5434';
      ctx.fillRect(0, 0, 256, 128);
      for (let i = 0; i < 45; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(60,34,16,0.22)' : 'rgba(170,126,84,0.18)';
        ctx.fillRect(0, i * 3, 256, 2);
      }
      return new THREE.CanvasTexture(c);
    }

    function makeClayTexture(dryness, wetness, crackLevel) {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');

      // Mezcla de color base según humedad
      const r = Math.round(166 + dryness * 34 - wetness * 48);
      const g = Math.round(104 + dryness * 34 - wetness * 38);
      const b = Math.round(64 + dryness * 24 - wetness * 28);
      ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
      ctx.fillRect(0, 0, 256, 256);

      // Granulado natural de tierra arcillosa
      for (let i = 0; i < 1800; i++) {
        const x = (i * 73) % 256;
        const y = (i * 137) % 256;
        const sz = dryness > 0.3 ? 3 : 2;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(55,28,14,0.20)' : 'rgba(225,190,148,0.18)';
        ctx.fillRect(x, y, sz, sz);
      }

      // Grietas visibles cuando falta agua o falta paja
      if (crackLevel > 0.25) {
        ctx.strokeStyle = 'rgba(48,25,14,' + Math.min(0.88, crackLevel * 0.9) + ')';
        ctx.lineWidth = 1.6 + crackLevel * 1.4;
        const lines = Math.round(4 + crackLevel * 10);
        for (let i = 0; i < lines; i++) {
          let x = ((i * 53) % 210) + 20;
          let y = ((i * 89) % 190) + 20;
          ctx.beginPath();
          ctx.moveTo(x, y);
          for (let s = 0; s < 4; s++) {
            x += (((i + s) % 2 === 0 ? 1 : -1) * (14 + (i % 9)));
            y += 12 + (s * 4);
            ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }

      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    }

    function updateCamera() {
      if (!camera) return;
      yaw += (targetYaw - yaw) * 0.14;
      pitch += (targetPitch - pitch) * 0.14;
      radius += (targetRadius - radius) * 0.14;
      camera.position.x = radius * Math.cos(pitch) * Math.sin(yaw);
      camera.position.y = radius * Math.sin(pitch);
      camera.position.z = radius * Math.cos(pitch) * Math.cos(yaw);
      camera.lookAt(0, -0.15, 0);
    }

    function rebuildStraw(density, clayTopY, scaleX, scaleZ) {
      if (!strawGroup) return;
      while (strawGroup.children.length) {
        const ch = strawGroup.children.pop();
        ch.geometry.dispose();
        ch.material.dispose();
      }
      const count = Math.round(Math.min(72, density * 38));
      if (count <= 0) return;

      const geo = new THREE.BoxGeometry(0.32, 0.024, 0.028);
      for (let i = 0; i < count; i++) {
        const col = i % 3 === 0 ? 0xe0b956 : (i % 3 === 1 ? 0xc89a38 : 0xb38227);
        const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 });
        const m = new THREE.Mesh(geo.clone(), mat);
        const px = ((((i * 73) % 200) / 100) - 1) * 1.05 * scaleX;
        const pz = ((((i * 41) % 200) / 100) - 1) * 0.52 * scaleZ;
        const py = clayTopY + 0.015 + ((i % 4) * 0.012);
        m.position.set(px, py, pz);
        m.rotation.set(((i % 5) - 2) * 0.12, (i * 0.85) % Math.PI, ((i % 3) - 1) * 0.14);
        strawGroup.add(m);
      }
      geo.dispose();
    }

    function applyVisuals() {
      if (!webglOk || !clayMesh || !puddleMesh) return;
      const v = currentVisual;

      // Altura y deformación del barro según cantidad de tierra y exceso de agua
      const slump = v.wetness * 0.34;
      const hScale = Math.max(0.14, v.fillRatio * (1 - slump * 0.55));
      const xzSpread = 1 + slump * 0.22;

      clayMesh.visible = v.state !== 'empty';
      clayMesh.scale.set(xzSpread, hScale, xzSpread);
      const clayHeight = 0.88 * hScale;
      clayMesh.position.y = -0.62 + clayHeight / 2;

      // Actualizar textura procedural y brillo
      if (clayMat.map) clayMat.map.dispose();
      clayMat.map = makeClayTexture(v.dryness, v.wetness, v.crackLevel);
      clayMat.roughness = Math.max(0.18, Math.min(0.98, 0.82 + v.dryness * 0.16 - v.wetness * 0.62));
      clayMat.metalness = v.wetness * 0.08;
      clayMat.needsUpdate = true;

      // Charco de agua cuando la mezcla está aguada
      puddleMesh.visible = v.wetness > 0.12;
      const pScale = 0.75 + v.wetness * 0.9;
      puddleMesh.scale.set(pScale, 1, pScale);
      puddleMesh.material.opacity = Math.min(0.75, 0.25 + v.wetness * 0.55);

      // Hebras 3D de paja (ichu)
      const topY = -0.62 + clayHeight;
      rebuildStraw(v.state === 'empty' ? 0 : v.strawDensity, topY, xzSpread, xzSpread);
    }

    function spawnParticles(matKey) {
      if (!webglOk || !scene) return;
      const col = matKey === 'tierra' ? 0x8f4d28 : (matKey === 'agua' ? 0x2b8ac2 : 0xdcb244);
      for (let i = 0; i < 10; i++) {
        const geo = matKey === 'paja'
          ? new THREE.BoxGeometry(0.26, 0.026, 0.028)
          : new THREE.SphereGeometry(matKey === 'agua' ? 0.055 : 0.075, 8, 8);
        const mat = new THREE.MeshStandardMaterial({
          color: col,
          roughness: matKey === 'agua' ? 0.15 : 0.8,
          transparent: matKey === 'agua',
          opacity: matKey === 'agua' ? 0.82 : 1
        });
        const m = new THREE.Mesh(geo, mat);
        m.position.set((Math.random() - 0.5) * 2.0, 1.35 + Math.random() * 0.55, (Math.random() - 0.5) * 1.0);
        if (matKey === 'paja') m.rotation.set(Math.random(), Math.random() * 3, Math.random());
        scene.add(m);
        particles.push({ mesh: m, vy: -0.05 - Math.random() * 0.025, life: 0 });
      }
    }

    function renderFallback2D() {
      const v = currentVisual;
      const fillCol = v.wetness > 0.3 ? '#6d3e24' : (v.dryness > 0.3 ? '#c99364' : '#a45d36');
      container.innerHTML =
        '<div class="fallback-2d" role="img" aria-label="Vista 2D del bloque de adobe">' +
        '<svg viewBox="0 0 320 170" style="width:100%;max-width:300px;height:auto;display:block;">' +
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

      const w = Math.max(260, container.clientWidth || 340);
      const h = Math.max(240, container.clientHeight || 320);

      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      scene = new THREE.Scene();
      scene.background = new THREE.Color('#efe2cf');

      camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 60);
      updateCamera();

      // Iluminación cálida del altiplano
      scene.add(new THREE.AmbientLight(0xfff1dc, 0.72));
      const sun = new THREE.DirectionalLight(0xffe9c8, 1.05);
      sun.position.set(5, 8.5, 5.5);
      sun.castShadow = true;
      sun.shadow.mapSize.width = 1024;
      sun.shadow.mapSize.height = 1024;
      scene.add(sun);

      const skyFill = new THREE.DirectionalLight(0xbcdbf0, 0.42);
      skyFill.position.set(-5, 4, -4);
      scene.add(skyFill);

      // Base / suelo de tierra del patio de trabajo
      const ground = new THREE.Mesh(
        new THREE.CylinderGeometry(3.4, 3.6, 0.18, 40),
        new THREE.MeshStandardMaterial({ color: 0xd9c2a5, roughness: 0.96 })
      );
      ground.position.y = -0.71;
      ground.receiveShadow = true;
      scene.add(ground);

      // Charco dinámico de exceso de agua
      puddleMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.85, 1.95, 0.02, 32),
        new THREE.MeshStandardMaterial({
          color: 0x357ea8,
          roughness: 0.12,
          metalness: 0.1,
          transparent: true,
          opacity: 0.55
        })
      );
      puddleMesh.position.y = -0.61;
      puddleMesh.visible = false;
      scene.add(puddleMesh);

      // Adobera (molde tradicional rectangular de madera con asas laterales)
      moldGroup = new THREE.Group();
      const woodMat = new THREE.MeshStandardMaterial({
        map: makeWoodTexture(),
        roughness: 0.86
      });
      // Lados largos con asas sobresalientes
      const longSideGeo = new THREE.BoxGeometry(3.45, 0.92, 0.14);
      const frontWall = new THREE.Mesh(longSideGeo, woodMat);
      frontWall.position.set(0, -0.16, 0.78);
      frontWall.castShadow = true;
      const backWall = new THREE.Mesh(longSideGeo, woodMat);
      backWall.position.set(0, -0.16, -0.78);
      backWall.castShadow = true;

      // Lados cortos internos
      const shortSideGeo = new THREE.BoxGeometry(0.14, 0.92, 1.68);
      const leftWall = new THREE.Mesh(shortSideGeo, woodMat);
      leftWall.position.set(-1.38, -0.16, 0);
      leftWall.castShadow = true;
      const rightWall = new THREE.Mesh(shortSideGeo, woodMat);
      rightWall.position.set(1.38, -0.16, 0);
      rightWall.castShadow = true;

      moldGroup.add(frontWall, backWall, leftWall, rightWall);
      scene.add(moldGroup);

      // Masa / bloque de adobe reactivo
      clayMat = new THREE.MeshStandardMaterial({
        map: makeClayTexture(0, 0, 0),
        roughness: 0.85,
        metalness: 0.02
      });
      clayMesh = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.88, 1.4), clayMat);
      clayMesh.castShadow = true;
      clayMesh.receiveShadow = true;
      scene.add(clayMesh);

      // Grupo de fibras 3D de paja (ichu)
      strawGroup = new THREE.Group();
      scene.add(strawGroup);

      // Controles táctiles y de ratón suaves
      const dom = renderer.domElement;
      dom.style.touchAction = 'none';

      dom.addEventListener('pointerdown', (e) => {
        dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
      });
      window.addEventListener('pointerup', () => { dragging = false; });
      window.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        targetYaw -= (e.clientX - lastX) * 0.0085;
        targetPitch = Math.max(0.16, Math.min(1.28, targetPitch + (e.clientY - lastY) * 0.0065));
        lastX = e.clientX;
        lastY = e.clientY;
      });

      dom.addEventListener('touchstart', (e) => {
        if (e.touches.length === 2) {
          const dx = e.touches[0].clientX - e.touches[1].clientX;
          const dy = e.touches[0].clientY - e.touches[1].clientY;
          pinchDist = Math.hypot(dx, dy);
        }
      }, { passive: true });
      dom.addEventListener('touchmove', (e) => {
        if (e.touches.length === 2 && pinchDist > 0) {
          const dx = e.touches[0].clientX - e.touches[1].clientX;
          const dy = e.touches[0].clientY - e.touches[1].clientY;
          const nextDist = Math.hypot(dx, dy);
          targetRadius = Math.max(3.3, Math.min(7.8, targetRadius - (nextDist - pinchDist) * 0.012));
          pinchDist = nextDist;
        }
      }, { passive: true });

      dom.addEventListener('wheel', (e) => {
        e.preventDefault();
        targetRadius = Math.max(3.3, Math.min(7.8, targetRadius + e.deltaY * 0.0038));
      }, { passive: false });

      window.addEventListener('resize', () => {
        if (!renderer || !camera) return;
        const nw = Math.max(240, container.clientWidth);
        const nh = Math.max(220, container.clientHeight);
        camera.aspect = nw / nh;
        camera.updateProjectionMatrix();
        renderer.setSize(nw, nh);
      });

      webglOk = true;
      applyVisuals();

      (function loop() {
        requestAnimationFrame(loop);
        // Animación suave al levantar/bajar la adobera
        if (moldGroup) {
          const goalY = unmolded ? 1.55 : 0;
          moldGroup.position.y += (goalY - moldGroup.position.y) * 0.12;
          moldGroup.visible = moldGroup.position.y < 1.48;
        }
        // Partículas cayendo al agregar insumos
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.mesh.position.y += p.vy;
          p.life++;
          if (p.life > 38 || p.mesh.position.y <= -0.3) {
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
      setUnmolded(flag) {
        unmolded = Boolean(flag);
      },
      resetCamera() {
        targetYaw = 0.62;
        targetPitch = 0.52;
        targetRadius = 5.2;
      }
    };
  }

  global.createAdobeScene3D = createAdobeScene3D;
})(typeof window !== 'undefined' ? window : globalThis);
