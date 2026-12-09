# Laboratorio de Adobes — Simulador 3D (HTML, CSS y JS puro)

Simulador web interactivo de **una sola página** (sin pestañas ni formularios largos) diseñado para estudiantes de 2.º de Secundaria en celular o computadora.

## Estructura de archivos (sin compilación ni dependencias)

```text
laboratorio-adobes-web/
├── index.html        # Página única
├── css/styles.css    # Diseño mobile-first y escritorio
├── js/math.js        # Análisis visual de mezcla, validación para 300 adobes y pistas
├── js/scene3d.js     # Escena 3D en Three.js (adobera, barro reactivo, agua, paja ichu) + respaldo 2D
└── js/app.js         # Controles táctiles y persistencia local
```

## Cómo publicarlo en GitHub Pages en 1 minuto

1. Crea un repositorio en GitHub (por ejemplo, `laboratorio-adobes`).
2. Sube todos los archivos de esta carpeta directamente a la raíz de la rama `main`.
3. Ve a **Settings → Pages → Build and deployment → Source: Deploy from a branch**, elige `main` y `/ (root)` y guarda.
4. En ~1 minuto GitHub te mostrará tu enlace público listo para convertir en código QR.

## Probarlo localmente

Puedes abrir `index.html` directamente en tu navegador o iniciar un servidor local simple:

```bash
python3 -m http.server 8080
```
