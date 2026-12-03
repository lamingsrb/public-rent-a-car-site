// One directed world and one scroll playhead. The CC BY licensed 2019 Karoq is
// not a reconstruction of the client's individual 2021 Sportline vehicle.
// Provenance: /assets/models/karoq-LICENSE.txt and karoq-manifest.json.
export const DRIVE_JOURNEY = Object.freeze({ start: .16, end: 1, distance: 36 })
export function driveTravelDistance(progress) {
  const t = Math.max(0, Math.min(1, (progress - DRIVE_JOURNEY.start) / (DRIVE_JOURNEY.end - DRIVE_JOURNEY.start)))
  return DRIVE_JOURNEY.distance * t * t * (3 - 2 * t)
}
export async function mountDriveScene(host, options = {}) {
  if (!host) throw new Error('A drive scene host is required')
  const { Scene, PerspectiveCamera, WebGLRenderer, Group, Mesh, Vector3, Box3, Color, Matrix4,
    PlaneGeometry, BoxGeometry, CatmullRomCurve3, BufferGeometry,
    Float32BufferAttribute, MeshStandardMaterial, MeshBasicMaterial, CanvasTexture,
    HemisphereLight, DirectionalLight, PMREMGenerator, FogExp2, DoubleSide,
    ACESFilmicToneMapping, SRGBColorSpace, RepeatWrapping } = await import('three')
  const [{ GLTFLoader }, { MeshoptDecoder }, { RoomEnvironment }, { mergeGeometries }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
    import('three/examples/jsm/environments/RoomEnvironment.js'),
    import('three/examples/jsm/utils/BufferGeometryUtils.js'),
  ])
  const MODEL_URL = '/assets/models/karoq.glb'
  const phone = () => window.matchMedia('(max-width: 767px), (max-height: 500px) and (pointer: coarse)').matches
  const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n))
  const smooth = (a, b, n) => { const t = clamp((n - a) / (b - a)); return t * t * (3 - 2 * t) }
  let dead = false, lost = false, inView = true, visible = !document.hidden
  let width = 0, height = 0, frame = 0, rendered = 0, ready = false
  let progress = 0, lastSignature = '', lastRenderMs = 0, view = 'story'
  let quality = 0, slowFrames = 0, meshcount = 0, modelTriangles = 0
  let travelDistance = 0, carScreenBounds = null, plateScreenBounds = [], structureScreenBounds = []
  let renderer, resizeObserver, intersectionObserver, environment
  const scene = new Scene()
  scene.background = new Color(0xffffff)
  scene.fog = new FogExp2(0xffffff, 0.032)
  const camera = new PerspectiveCamera(28, 1, 0.1, 180)
  const car = new Group(), world = new Group(), route = new Group()
  scene.add(world, car, route)
  function fallback(reason) {
    if (renderer) renderer.domElement.style.opacity = '0'
    host.classList.remove('is-scene-ready')
    options.onFallback?.(reason)
    host.dispatchEvent(new CustomEvent('prc:drive-fallback', { bubbles: true, detail: { reason } }))
  }
  try { renderer = new WebGLRenderer({ alpha: false, antialias: true, powerPreference: 'high-performance' }) }
  catch (error) { fallback('webgl-unavailable'); throw error }
  renderer.outputColorSpace = SRGBColorSpace
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = .93
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, phone() ? 1.25 : 1.5))
  const canvas = renderer.domElement
  canvas.className = 'drive-scene__canvas'
  canvas.setAttribute('aria-hidden', 'true')
  canvas.tabIndex = -1
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;opacity:0;transition:opacity .4s ease'
  host.appendChild(canvas)
  const pmrem = new PMREMGenerator(renderer)
  function makeEnvironment() {
    environment?.dispose()
    const room = new RoomEnvironment()
    environment = pmrem.fromScene(room, 0.05)
    scene.environment = environment.texture
    room.dispose()
  }
  makeEnvironment()
  // A broad key and restrained fill retain the silver paint's form on white.
  const ambient = new HemisphereLight(0xffffff, 0x48505b, .72)
  const key = new DirectionalLight(0xfffdf8, 2.35); key.position.set(4, 6, 4)
  const rim = new DirectionalLight(0xe3eaf3, 1.65); rim.position.set(-4, 4, -5)
  const fill = new DirectionalLight(0xf1f5fa, .42); fill.position.set(8, 3, -3)
  scene.add(ambient, key, rim, fill)
  const add = (geometry, material, parent, position) => {
    const mesh = new Mesh(geometry, material)
    if (position) mesh.position.set(...position)
    parent.add(mesh); return mesh
  }
  const floorMaterial = new MeshStandardMaterial({ color: 0xf6f7f8, roughness: 0.94, metalness: 0.04 })
  const floor = add(new PlaneGeometry(180, 180), floorMaterial, world, [10, -0.018, 0])
  floor.rotation.x = -Math.PI / 2
  const shadowCanvas = document.createElement('canvas')
  shadowCanvas.width = shadowCanvas.height = 128
  const context = shadowCanvas.getContext('2d')
  const gradient = context.createRadialGradient(64, 64, 4, 64, 64, 64)
  gradient.addColorStop(0, 'rgba(0,0,0,.93)')
  gradient.addColorStop(.45, 'rgba(0,0,0,.80)')
  gradient.addColorStop(1, 'rgba(0,0,0,0)')
  context.fillStyle = gradient; context.fillRect(0, 0, 128, 128)
  const shadowTexture = new CanvasTexture(shadowCanvas)
  const shadow = add(new PlaneGeometry(5.6, 3.25), new MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false, opacity: .56 }), world, [0, .029, 0])
  shadow.rotation.x = -Math.PI / 2
  shadow.renderOrder = 2
  // This continuous ribbon and its architecture are abstract world geometry,
  // never a claim to depict an actual Belgrade road, building or pickup address.
  const roadCurve = new CatmullRomCurve3([
    new Vector3(-8, .012, 0), new Vector3(0, .012, 0), new Vector3(8, .012, -1.2),
    new Vector3(18, .012, -4.8), new Vector3(34, .012, -7), new Vector3(55, .012, -7),
  ], false, 'centripetal')
  roadCurve.arcLengthDivisions = 1000
  const roadDistances = roadCurve.getLengths(1000)
  const roadStartDistance = roadDistances[200]
  const roadLength = roadDistances[roadDistances.length - 1]
  // Two ordinary lanes: the car follows the middle of its own 3.3 m lane.
  const laneWidth = 3.3, roadOffsets = [-laneWidth * 1.5, laneWidth * .5]
  const roadVertices = [], roadIndices = [], roadUVs = [], edgeVertices = [[], []]
  for (let i = 0; i <= 160; i++) {
    const t = i / 160, point = roadCurve.getPoint(t), tangent = roadCurve.getTangent(t)
    const side = new Vector3(-tangent.z, 0, tangent.x).normalize()
    for (let edgeIndex = 0; edgeIndex < 2; edgeIndex++) {
      const offset = roadOffsets[edgeIndex]
      const edge = point.clone().addScaledVector(side, offset)
      roadVertices.push(edge.x, edge.y, edge.z)
      roadUVs.push(edgeIndex, t * roadLength / (laneWidth * 2))
      const paintOffset = offset + (edgeIndex === 0 ? .18 : -.18)
      for (const across of [-.045, .045]) {
        const paint = point.clone().addScaledVector(side, paintOffset + across)
        edgeVertices[edgeIndex].push(paint.x, .025, paint.z)
      }
    }
    if (i < 160) { const a = i * 2; roadIndices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
  }
  const roadGeometry = new BufferGeometry()
  roadGeometry.setAttribute('position', new Float32BufferAttribute(roadVertices, 3))
  roadGeometry.setAttribute('uv', new Float32BufferAttribute(roadUVs, 2))
  roadGeometry.setIndex(roadIndices); roadGeometry.computeVertexNormals()
  // Subtle repeatable aggregate, generated locally without a new asset request.
  const asphaltCanvas = document.createElement('canvas')
  asphaltCanvas.width = asphaltCanvas.height = 256
  const asphaltContext = asphaltCanvas.getContext('2d')
  const aggregate = asphaltContext.createImageData(256, 256)
  let seed = 1947
  for (let i = 0; i < aggregate.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const grain = 206 + (seed >>> 26) * .7
    aggregate.data[i] = grain; aggregate.data[i + 1] = grain; aggregate.data[i + 2] = grain; aggregate.data[i + 3] = 255
  }
  asphaltContext.putImageData(aggregate, 0, 0)
  const asphaltTexture = new CanvasTexture(asphaltCanvas)
  asphaltTexture.colorSpace = SRGBColorSpace
  asphaltTexture.wrapS = asphaltTexture.wrapT = RepeatWrapping
  asphaltTexture.repeat.set(3, 3)
  asphaltTexture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
  const roadMaterial = new MeshStandardMaterial({ color: 0x303438, map: asphaltTexture, bumpMap: asphaltTexture, bumpScale: .008, roughness: .97, metalness: .01, side: DoubleSide, transparent: true, opacity: 0 })
  add(roadGeometry, roadMaterial, route)
  const roadPaint = new MeshStandardMaterial({ color: 0xe6e5df, roughness: .94, metalness: 0, transparent: true, opacity: 0, side: DoubleSide })
  for (const positions of edgeVertices) {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
    geometry.setIndex(roadIndices); geometry.computeVertexNormals()
    add(geometry, roadPaint, route)
  }
  const dashGeometries = []
  for (let i = 2; i < 40; i++) {
    const t = i / 42, point = roadCurve.getPoint(t), tangent = roadCurve.getTangent(t)
    const side = new Vector3(-tangent.z, 0, tangent.x).normalize()
    point.addScaledVector(side, -laneWidth * .5)
    const geometry = new BoxGeometry(.9, .006, .095)
    geometry.rotateY(Math.atan2(-tangent.z, tangent.x)); geometry.translate(point.x, .026, point.z)
    dashGeometries.push(geometry)
  }
  add(mergeGeometries(dashGeometries), roadPaint, route)
  dashGeometries.forEach(g => g.dispose())
  const steel = new MeshStandardMaterial({ color: 0x4b5158, roughness: .42, metalness: .78, envMapIntensity: .85, transparent: true, opacity: 0 })
  const structures = []
  const portalWidth = 5.2, portalHeight = 2.6, portalAngle = -.95
  for (const [index, t] of [.24, .40, .6655, .8111].entries()) {
    const point = roadCurve.getPoint(t), tangent = roadCurve.getTangent(t)
    const temp = new Group()
    temp.position.copy(point); temp.rotation.y = Math.atan2(-tangent.z, tangent.x) + portalAngle
    const offsets = [-portalWidth / 2, portalWidth / 2]
    for (const offset of offsets) add(new BoxGeometry(.12, portalHeight, .12), steel, temp, [0, portalHeight / 2, offset])
    add(new BoxGeometry(.12, .12, portalWidth + .12), steel, temp, [0, portalHeight, 0])
    temp.updateMatrixWorld(true)
    const geometries = [], segments = []
    temp.traverse(object => {
      if (!object.isMesh) return
      const geometry = object.geometry.clone().applyMatrix4(object.matrixWorld)
      object.geometry.computeBoundingBox()
      const box = object.geometry.boundingBox, corners = []
      for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) corners.push(new Vector3(x, y, z).applyMatrix4(object.matrixWorld))
      segments.push({ kind: ['post-left', 'post-right', 'crossbar'][segments.length], corners })
      geometries.push(geometry)
      object.geometry.dispose()
    })
    const material = steel.clone()
    const mesh = add(mergeGeometries(geometries), material, route)
    structures.push({ index, mesh, material, segments, distance: roadDistances[Math.round(t * 1000)] })
    geometries.forEach(g => g.dispose())
  }
  steel.dispose()
  let gltf
  try { gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(MODEL_URL) }
  catch (error) { fallback('model-load-failed'); dispose(); throw error }
  const model = gltf.scene
  model.updateMatrixWorld(true)
  // The source contains two identical rear bumper/glass groups. Rendering both
  // coplanar copies makes their rear surfaces fight for the same depth value.
  // Suppress exact duplicates at runtime; source vertices, UVs and asset stay intact.
  const sourceMeshes = gltf.parser.json.meshes
  const seenMeshes = new Set()
  let duplicateMeshes = 0
  model.traverse(object => {
    if (!object.isMesh) return
    const association = gltf.parser.associations.get(object)
    const primitive = sourceMeshes[association?.meshes]?.primitives[association?.primitives]
    if (!primitive) return
    const fingerprint = JSON.stringify(primitive) + '|' + object.matrixWorld.elements.join(',')
    if (seenMeshes.has(fingerprint)) { object.visible = false; duplicateMeshes++ }
    else seenMeshes.add(fingerprint)
  })
  const originalBox = new Box3().setFromObject(model)
  const size = originalBox.getSize(new Vector3()), center = originalBox.getCenter(new Vector3())
  model.position.x -= center.x; model.position.y -= originalBox.min.y; model.position.z -= center.z
  const normalized = new Group()
  normalized.rotation.y = -Math.PI / 2; normalized.scale.setScalar(4.38 / size.z)
  normalized.add(model); car.add(normalized)
  const materials = new Set(), wheels = [], originalPlates = []
  let bodyMaterial
  model.traverse(object => {
    // Each of these four source groups owns a single centred wheel. Their
    // shared wheel_rf_dummy is deliberately excluded: rotating it orbits all four.
    if (!object.isMesh && /^wheel\d*$/.test(object.name)) wheels.push({ object, restX: object.rotation.x })
    if (!object.isMesh) return
    if ([].concat(object.material).some(material => material.name === 'boot_ok.0')) originalPlates.push(object)
    meshcount++
    modelTriangles += object.geometry.index ? object.geometry.index.count / 3 : object.geometry.attributes.position.count / 3
    for (const material of [].concat(object.material)) {
      if (materials.has(material)) continue
      materials.add(material)
      if (material.name === 'primary') {
        bodyMaterial = material
        material.color.set(0xb6bec4); material.metalness = .58; material.roughness = .30; material.envMapIntensity = .85
      } else if (/glass/.test(material.name) && material.transparent) {
        material.color.set(0x24313a); material.roughness = .10; material.metalness = .08
        material.opacity = Math.max(.32, material.opacity); material.depthWrite = false; material.envMapIntensity = .8
      } else { material.roughness = Math.max(.24, material.roughness); material.envMapIntensity = .65 }
    }
  })
  car.updateMatrixWorld(true)
  // Two runtime overlays replace the source SO plates. GLB vertices and UVs
  // remain unchanged; this graphic is not the client's actual registration.
  const plateText = 'BG 099-ST'
  const plateCanvas = document.createElement('canvas')
  plateCanvas.width = 1024; plateCanvas.height = 224
  const plateContext = plateCanvas.getContext('2d')
  plateContext.fillStyle = '#f5f3ed'; plateContext.fillRect(0, 0, 1024, 224)
  plateContext.strokeStyle = '#20252a'; plateContext.lineWidth = 12
  plateContext.strokeRect(8, 8, 1008, 208)
  plateContext.fillStyle = '#173977'; plateContext.fillRect(16, 16, 78, 192)
  plateContext.fillStyle = '#ffffff'; plateContext.font = 'bold 31px Arial, sans-serif'
  plateContext.fillText('SRB', 22, 190)
  plateContext.fillStyle = '#bb2632'
  plateContext.beginPath(); plateContext.moveTo(337, 53); plateContext.lineTo(385, 53)
  plateContext.lineTo(382, 132); plateContext.quadraticCurveTo(361, 160, 340, 132)
  plateContext.closePath(); plateContext.fill()
  plateContext.fillStyle = '#ffffff'; plateContext.fillRect(357, 61, 9, 79); plateContext.fillRect(342, 91, 38, 10)
  plateContext.strokeStyle = '#d4a546'; plateContext.lineWidth = 6
  plateContext.beginPath(); plateContext.moveTo(340, 45); plateContext.lineTo(345, 29)
  plateContext.lineTo(359, 41); plateContext.lineTo(375, 29); plateContext.lineTo(382, 45); plateContext.stroke()
  plateContext.fillStyle = '#11171c'
  plateContext.font = 'bold 147px "Arial Narrow", "Liberation Sans Narrow", Arial, sans-serif'
  plateContext.fillText('BG', 111, 168, 214)
  plateContext.fillText('099-ST', 407, 168, 585)
  plateContext.fillStyle = '#8b9196'
  for (const x of [118, 960]) for (const y of [26, 197]) {
    plateContext.beginPath(); plateContext.arc(x, y, 4, 0, Math.PI * 2); plateContext.fill()
  }
  const plateTexture = new CanvasTexture(plateCanvas)
  plateTexture.colorSpace = SRGBColorSpace
  plateTexture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
  const plateMaterial = new MeshStandardMaterial({ map: plateTexture, roughness: .58, metalness: .08, side: DoubleSide })
  const plates = [], plateUp = new Vector3(0, 1, 0)
  for (const original of originalPlates) {
    const box = new Box3().setFromObject(original), plateSize = box.getSize(new Vector3()), plateCenter = box.getCenter(new Vector3())
    if (plateSize.z < .3 || plateSize.z > .7 || plateSize.y < .05 || plateSize.y > .2) continue
    const end = plateCenter.x > 0 ? 'front' : 'rear'
    const outward = new Vector3(end === 'front' ? 1 : -1, 0, 0)
    const positions = original.geometry.attributes.position, indices = original.geometry.index
    const a = new Vector3(), b = new Vector3(), c = new Vector3(), ab = new Vector3(), ac = new Vector3(), candidate = new Vector3()
    let area = 0
    for (let i = 0; i < (indices ? indices.count : positions.count); i += 3) {
      a.fromBufferAttribute(positions, indices ? indices.getX(i) : i).applyMatrix4(original.matrixWorld)
      b.fromBufferAttribute(positions, indices ? indices.getX(i + 1) : i + 1).applyMatrix4(original.matrixWorld)
      c.fromBufferAttribute(positions, indices ? indices.getX(i + 2) : i + 2).applyMatrix4(original.matrixWorld)
      candidate.crossVectors(ab.subVectors(b, a), ac.subVectors(c, a))
      const triangleArea = candidate.length()
      if (triangleArea <= area || Math.abs(candidate.dot(outward)) < triangleArea * .8) continue
      if (candidate.dot(outward) < 0) candidate.negate()
      outward.copy(candidate).normalize(); area = triangleArea
    }
    const right = new Vector3().crossVectors(plateUp, outward).normalize()
    const up = new Vector3().crossVectors(outward, right).normalize()
    const overlay = add(new PlaneGeometry(plateSize.z * 1.015, plateSize.y * 1.025), plateMaterial, car)
    overlay.position.copy(plateCenter).addScaledVector(outward, .0045)
    overlay.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(right, up, outward))
    original.visible = false
    plates.push({ object: overlay, end, normal: outward.clone(), width: plateSize.z * 1.015, height: plateSize.y * 1.025 })
  }
  car.updateMatrixWorld(true)
  const carBox = new Box3().setFromObject(car), corners = []
  for (const x of [carBox.min.x, carBox.max.x]) for (const y of [carBox.min.y, carBox.max.y]) for (const z of [carBox.min.z, carBox.max.z]) corners.push(new Vector3(x, y, z))
  // Reserve the portal's complete opening as well as the car in every wide shot.
  // A stable composition budget avoids a jump when the copy changes chapter.
  const frameCorners = []
  for (const side of [-1, 1]) for (const y of [0, portalHeight + .06]) {
    frameCorners.push(new Vector3(0, y, side * (portalWidth / 2 + .06)).applyAxisAngle(new Vector3(0, 1, 0), portalAngle))
  }
  // Four authored station holds, joined by smooth camera travel through one world.
  const stops = [
    { p: 0, eye: [7, 2.2, 6.8], target: [0, .78, 0], detail: 0, road: 0 },
    { p: .12, eye: [7, 2.2, 6.8], target: [0, .78, 0], detail: 0, road: 0 },
    { p: .19, eye: [5.4, 1.5, 6.3], target: [.5, .62, .2], detail: .35, road: .35 },
    { p: .27, eye: [2.8, 1.05, 4.9], target: [.95, .57, .4], detail: 1, road: .75 },
    { p: .42, eye: [2.8, 1.05, 4.9], target: [.95, .57, .4], detail: 1, road: 1 },
    { p: .49, eye: [6.3, 4.2, 8.6], target: [2, .75, -.15], detail: .2, road: 1 },
    { p: .55, eye: [9, 6.7, 9.3], target: [3.7, .65, -.35], detail: 0, road: 1 },
    { p: .70, eye: [9, 6.7, 9.3], target: [3.7, .65, -.35], detail: 0, road: 1 },
    // Keep the low-poly source's faceted rear out of the final showcase angle.
    // A level side/front view preserves the journey without altering its geometry.
    { p: .80, eye: [6.5, 3, 10], target: [.2, .8, 0], detail: 0, road: 1 },
    { p: .85, eye: [5.2, 2.4, 10.8], target: [0, .78, 0], detail: 0, road: 1 },
    { p: 1, eye: [5, 2.35, 11], target: [0, .78, 0], detail: 0, road: 1 },
  ]
  function poseAt(p) {
    let index = 0
    while (index < stops.length - 2 && p > stops[index + 1].p) index++
    const a = stops[index], b = stops[index + 1], t = smooth(a.p, b.p, p)
    return { eye: a.eye.map((v, i) => v + (b.eye[i] - v) * t), target: a.target.map((v, i) => v + (b.target[i] - v) * t),
      detail: a.detail + (b.detail - a.detail) * t, road: a.road + (b.road - a.road) * t }
  }
  const target = new Vector3(), projectionPoint = new Vector3(), identity = new Matrix4()
  const worldUp = new Vector3(0, 1, 0), travelPoint = new Vector3(), travelTangent = new Vector3()
  const baseBackground = new Color(0xffffff), roadBackground = new Color(0xf6f7f8)
  function applyPose() {
    const pose = poseAt(progress)
    travelDistance = driveTravelDistance(progress)
    const routeProgress = clamp((roadStartDistance + travelDistance) / roadLength)
    roadCurve.getPointAt(routeProgress, travelPoint); roadCurve.getTangentAt(routeProgress, travelTangent)
    car.position.set(travelPoint.x, .014, travelPoint.z)
    car.rotation.y = Math.atan2(-travelTangent.z, travelTangent.x)
    const wheelRoll = -travelDistance / .345
    for (const wheel of wheels) wheel.object.rotation.x = wheel.restX + wheelRoll
    shadow.position.set(car.position.x, .029, car.position.z); shadow.rotation.z = car.rotation.y
    camera.position.set(...pose.eye).applyAxisAngle(worldUp, car.rotation.y).add(car.position)
    target.set(...pose.target).applyAxisAngle(worldUp, car.rotation.y).add(car.position)
    if (view !== 'story') {
      const angle = { front: .04, side: 1.48, rear: 2.65, 'three-quarter': .81 }[view]
      camera.position.set(Math.cos(angle) * 8, 2.1, Math.sin(angle) * 8).add(car.position)
      target.copy(car.position); target.y += .75
    }
    camera.lookAt(target); camera.zoom = 1; camera.clearViewOffset(); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); car.updateMatrixWorld(true)
    const copyBudget = parseFloat(getComputedStyle(host.closest('[data-drive-stage]')).getPropertyValue('--drive-copy-budget')) || height * .5
    const safe = width <= 700 ? { l: .045, r: .955, t: Math.max(.50, Math.min(.76, (copyBudget + 28) / height)), b: .90 } : { l: .435, r: .965, t: .16, b: .84 }
    function projected() {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
      const points = view === 'story' ? [...corners, ...frameCorners] : corners
      for (const [index, original] of points.entries()) {
        projectionPoint.copy(original)
        if (index >= corners.length) projectionPoint.lerp(new Vector3(0, .8, 0), pose.detail)
        else if (view === 'story' && pose.detail > 0) {
          const clippedX = Math.max(-.1, projectionPoint.x)
          projectionPoint.x += (clippedX - projectionPoint.x) * pose.detail
        }
        projectionPoint.applyMatrix4(car.matrixWorld).project(camera)
        minX = Math.min(minX, projectionPoint.x); maxX = Math.max(maxX, projectionPoint.x)
        minY = Math.min(minY, projectionPoint.y); maxY = Math.max(maxY, projectionPoint.y)
      }
      return { minX, maxX, minY, maxY }
    }
    let bounds = projected()
    camera.zoom = Math.min(1, (safe.r - safe.l) * 2 / (bounds.maxX - bounds.minX), (safe.b - safe.t) * 2 / (bounds.maxY - bounds.minY))
    camera.updateProjectionMatrix(); bounds = projected()
    const shiftX = safe.l + safe.r - 1 - (bounds.minX + bounds.maxX) / 2
    const shiftY = 1 - safe.t - safe.b - (bounds.minY + bounds.maxY) / 2
    camera.setViewOffset(width, height, -shiftX * width / 2, shiftY * height / 2, width, height)
    function screenBox(points, matrix) {
      let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity
      for (const point of points) {
        projectionPoint.copy(point).applyMatrix4(matrix).project(camera)
        const x = (projectionPoint.x + 1) * width / 2, y = (1 - projectionPoint.y) * height / 2
        left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y)
      }
      return { left: +left.toFixed(1), right: +right.toFixed(1), top: +top.toFixed(1), bottom: +bottom.toFixed(1) }
    }
    carScreenBounds = screenBox(corners, car.matrixWorld)
    roadMaterial.opacity = pose.road; roadPaint.opacity = pose.road * .9
    for (const structure of structures) {
      const clearance = Math.abs(structure.distance - roadStartDistance - travelDistance)
      structure.material.opacity = pose.road * (structure.index >= 2 ? 1 : smooth(1.5, 3.2, clearance)) * (1 - smooth(.35, .85, pose.detail))
      structure.mesh.visible = structure.material.opacity > .005
    }
    const overlaps = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
    structureScreenBounds = structures.map(structure => {
      const segments = structure.segments.map(segment => {
        const bounds = screenBox(segment.corners, identity)
        const depthVisible = segment.corners.every(point => {
          projectionPoint.copy(point).project(camera)
          return projectionPoint.z >= -1 && projectionPoint.z <= 1
        })
        const area = Math.max(1, (bounds.right - bounds.left) * (bounds.bottom - bounds.top))
        const shown = Math.max(0, Math.min(width, bounds.right) - Math.max(0, bounds.left)) * Math.max(0, Math.min(height, bounds.bottom) - Math.max(0, bounds.top))
        return { kind: segment.kind, ...bounds, depthVisible, inFrame: depthVisible && bounds.left >= 0 && bounds.top >= 0 && bounds.right <= width && bounds.bottom <= height, visibleFraction: depthVisible ? +(shown / area).toFixed(3) : 0, overlapsCar: depthVisible && overlaps(bounds, carScreenBounds) }
      })
      const bounds = { left: Math.min(...segments.map(s => s.left)), right: Math.max(...segments.map(s => s.right)), top: Math.min(...segments.map(s => s.top)), bottom: Math.max(...segments.map(s => s.bottom)) }
      const opacity = +structure.material.opacity.toFixed(3)
      return { index: structure.index, opacity, ...bounds, inFrame: segments.every(s => s.inFrame), nearWhole: opacity >= .4 && segments.every(s => s.visibleFraction >= .9), segments }
    })
    plateScreenBounds = plates.map(plate => {
      const points = []
      for (const x of [-plate.width / 2, plate.width / 2]) for (const y of [-plate.height / 2, plate.height / 2]) points.push(new Vector3(x, y, 0))
      const normal = plate.normal.clone().transformDirection(car.matrixWorld)
      const position = plate.object.getWorldPosition(new Vector3())
      return { end: plate.end, ...screenBox(points, plate.object.matrixWorld), facingCamera: normal.dot(camera.position.clone().sub(position)) > 0 }
    })
    route.visible = pose.road > .001
    const opening = smooth(.78, 1, progress)
    scene.background.copy(baseBackground).lerp(roadBackground, opening); scene.fog.color.copy(scene.background); scene.fog.density = .032 - .012 * pose.road
    fill.intensity = .42; rim.intensity = 1.65 + opening * .15; key.intensity = 2.35
    canvas.dataset.progress = progress.toFixed(4); canvas.dataset.chapter = String(progress < .19 ? 1 : progress < .49 ? 2 : progress < .80 ? 3 : 4)
    canvas.dataset.camera = camera.position.toArray().map(v => v.toFixed(3)).join(',')
    return [...camera.position.toArray(), ...target.toArray(), camera.zoom, ...car.position.toArray(), car.rotation.y, pose.road, opening, width, height, view, safe.t].join('|')
  }
  function canRender() { return !dead && !lost && visible && inView && width > 1 && height > 1 }
  function schedule() { if (canRender() && !frame) frame = requestAnimationFrame(render) }
  function render() {
    frame = 0
    if (!canRender()) return
    const signature = applyPose()
    if (signature === lastSignature && ready) return
    const start = performance.now()
    try { renderer.render(scene, camera) } catch { lost = true; fallback('render-failed'); return }
    lastRenderMs = performance.now() - start; lastSignature = signature; rendered++
    if (rendered > 8 && lastRenderMs > 24) slowFrames++
    else slowFrames = 0
    if (slowFrames >= 3 && !quality) { quality = 1; renderer.setPixelRatio(1); renderer.setSize(width, height, false); lastSignature = ''; schedule() }
    if (!ready) { ready = true; canvas.style.opacity = '1'; host.classList.add('is-scene-ready'); options.onReady?.() }
  }
  function resize() {
    if (dead) return
    width = Math.round(host.clientWidth); height = Math.round(host.clientHeight)
    if (width < 2 || height < 2) return
    camera.aspect = width / height
    renderer.setPixelRatio(quality ? 1 : Math.min(window.devicePixelRatio || 1, phone() ? 1.25 : 1.5))
    renderer.setSize(width, height, false); lastSignature = ''; schedule()
  }
  function onVisibility() {
    visible = !document.hidden
    if (!visible && frame) { cancelAnimationFrame(frame); frame = 0 }
    if (visible) schedule()
  }
  function onLost(event) {
    event.preventDefault(); lost = true; ready = false
    if (frame) cancelAnimationFrame(frame)
    frame = 0; lastSignature = ''; fallback('context-lost')
  }
  function onRestored() {
    if (dead) return
    try { lost = false; makeEnvironment(); resize() } catch { lost = true; fallback('context-restore-failed') }
  }
  function dispose() {
    if (dead) return
    dead = true
    if (frame) cancelAnimationFrame(frame)
    frame = 0; resizeObserver?.disconnect(); intersectionObserver?.disconnect()
    document.removeEventListener('visibilitychange', onVisibility)
    canvas.removeEventListener('webglcontextlost', onLost); canvas.removeEventListener('webglcontextrestored', onRestored)
    host.classList.remove('is-scene-ready'); scene.environment = null; environment?.dispose(); pmrem.dispose()
    window.removeEventListener('prc:drive-copyfit', schedule)
    const geometries = new Set(), materials = new Set(), textures = new Set()
    scene.traverse(object => {
      if (object.geometry) geometries.add(object.geometry)
      for (const material of [].concat(object.material || [])) {
        materials.add(material)
        for (const value of Object.values(material)) if (value?.isTexture) textures.add(value)
      }
    })
    for (const geometry of geometries) geometry.dispose()
    for (const material of materials) material.dispose()
    for (const texture of textures) { texture.source?.data?.close?.(); texture.dispose() }
    renderer.dispose(); renderer.forceContextLoss(); canvas.remove()
  }
  intersectionObserver = new IntersectionObserver(entries => {
    inView = entries[entries.length - 1].isIntersecting
    if (!inView && frame) { cancelAnimationFrame(frame); frame = 0 }
    if (inView) schedule()
  }, { threshold: .01 })
  intersectionObserver.observe(host)
  resizeObserver = new ResizeObserver(resize); resizeObserver.observe(host)
  window.addEventListener('prc:drive-copyfit', schedule)
  document.addEventListener('visibilitychange', onVisibility)
  canvas.addEventListener('webglcontextlost', onLost); canvas.addEventListener('webglcontextrestored', onRestored)
  resize()
  function convexHull(points) {
    points.sort((a, b) => a.x - b.x || a.y - b.y)
    const unique = points.filter((point, i) => !i || point.x !== points[i - 1].x || point.y !== points[i - 1].y)
    if (unique.length <= 2) return unique
    const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
    const lower = [], upper = []
    for (const point of unique) {
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0) lower.pop()
      lower.push(point)
    }
    for (let i = unique.length - 1; i >= 0; i--) {
      const point = unique[i]
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0) upper.pop()
      upper.push(point)
    }
    lower.pop(); upper.pop()
    return lower.concat(upper)
  }
  function qaProjectionGeometry() {
    // Called only by stats(), never by rendering or the scroll playhead.
    // Traverse visibility through parents so source duplicates and old plates
    // cannot expand the QA outline. The GLB and all production transforms stay intact.
    const start = performance.now(), point = new Vector3(), points = []
    let vertices = 0
    function record() {
      if (point.z < -1 || point.z > 1 || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return
      points.push({ x: Math.round((point.x + 1) * width * 5) / 10, y: Math.round((1 - point.y) * height * 5) / 10 })
    }
    car.traverseVisible(object => {
      if (!object.isMesh || ![].concat(object.material).some(material => material.visible !== false && (!material.transparent || material.opacity > .01))) return
      const positions = object.geometry.getAttribute('position')
      if (!positions) return
      for (let i = 0; i < positions.count; i++) {
        object.getVertexPosition(i, point)
        point.applyMatrix4(object.matrixWorld).project(camera)
        vertices++; record()
      }
    })
    const carScreenHull = convexHull(points)
    const screenBounds = structureScreenBounds.map((bounds, index) => ({
      ...bounds,
      segments: bounds.segments.map((segment, segmentIndex) => {
        points.length = 0
        for (const corner of structures[index].segments[segmentIndex].corners) {
          point.copy(corner).project(camera); record()
        }
        return { ...segment, screenHull: convexHull(points) }
      }),
    }))
    return { carScreenHull, screenBounds, projectionStats: { vertices, hullVertices: carScreenHull.length, computeMs: +((performance.now() - start).toFixed(2)) } }
  }
  return {
    setProgress(value) { progress = clamp(Number(value) || 0); view = 'story'; canvas.dataset.progress = progress.toFixed(4); schedule() },
    setView(value) { if (!['story', 'front', 'side', 'rear', 'three-quarter'].includes(value)) return; view = value; schedule() },
    stats() {
      const projected = qaProjectionGeometry()
      return { progress, chapter: progress < .19 ? 1 : progress < .49 ? 2 : progress < .80 ? 3 : 4,
        camera: camera.position.toArray().map(n => +n.toFixed(4)), target: target.toArray().map(n => +n.toFixed(4)),
        model: 'Skoda Karoq 2019', modelUrl: MODEL_URL, meshcount, tris: Math.round(modelTriangles),
        rendered, running: !!frame, inView, visible, lost, view, dpr: renderer.getPixelRatio(),
        calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, lastRenderMs: Math.round(lastRenderMs * 100) / 100,
        car: car.position.toArray().map(n => +n.toFixed(4)), lens: +camera.zoom.toFixed(4),
        wheels: wheels.length, wheelRoll: +(wheels[0]?.object.rotation.x || 0).toFixed(4), duplicateMeshes,
        plateText, BGplateCount: plates.length, plateScreenBounds, carScreenBounds, carScreenHull: projected.carScreenHull, projectionStats: projected.projectionStats,
        palette: { background: `#${scene.background.getHexString()}`, road: `#${roadMaterial.color.getHexString()}`, structure: `#${structures[0].material.color.getHexString()}`, markings: `#${roadPaint.color.getHexString()}`, body: `#${bodyMaterial?.color.getHexString() ?? '000000'}` },
        lighting: { exposure: renderer.toneMappingExposure, ambient: ambient.intensity, key: key.intensity, rim: rim.intensity, fill: fill.intensity },
        structures: { total: structures.length, visible: structures.filter(s => s.mesh.visible).length, meaningfulVisible: structureScreenBounds.filter(s => s.nearWhole).length, screenBounds: projected.screenBounds, opacities: structures.map(s => +s.material.opacity.toFixed(3)) },
        travelDistance: +travelDistance.toFixed(4), journeyStart: DRIVE_JOURNEY.start, journeyEnd: DRIVE_JOURNEY.end }
    },
    dispose,
  }
}
