import * as THREE from 'three'
import * as dat from 'lil-gui'
import gsap from 'gsap'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import * as CANNON from 'cannon-es'

/**
 * Debug GUI
 */
const gui = new dat.GUI()

const parameters = {
    materialColor: '#ff9172',
    particleColor: '#ff6030',
    particleSize: 0.5,
    particleCount: 500,
    lightIntensity: 1,
    lightColor: '#ffffff',
    animationSpeed: 0.1,
    autoRotate: true,
    rotationSpeed: 0.12,
    particleSpeed: 0.05,
    hoverColor: '#ff0000',
    clickColor: '#ff00ff',
    galaxyCount: 100000,
    galaxySize: 0.01,
    galaxyRadius: 6,
    galaxyBranches: 5,
    galaxySpin: 1.2,
    galaxyRandomness: 0.2,
    galaxyRandomnessPower: 3,
    galaxyInsideColor: '#ff6030',
    galaxyOutsideColor: '#1b3984',
    galaxyTiltX: 0.3,
    galaxyTiltZ: 0,
    galaxyAutoRotate: true
}

let galaxyElapsedTime = 0
let galaxyClicked = false
const animatedSections = new Set()

// Texture
const textureLoader = new THREE.TextureLoader()
const gradientTexture = textureLoader.load('textures/gradients/3.jpg')
const particleTexture = textureLoader.load('textures/4.png')
gradientTexture.magFilter = THREE.NearestFilter

/**
 * Base
 */
const canvas = document.querySelector('canvas.webgl')
const scene = new THREE.Scene()

// Distance between objects
const objectsDistance = 4

/**
 * Materials
 */
const material = new THREE.MeshStandardMaterial({
    color: parameters.materialColor,
    gradientMap: gradientTexture,
    roughness: 0.2,
    metalness: 0.5
})

/**
 * Galaxy Generation
 */
let galaxyGeometry = null
let galaxyMaterial = null
let galaxyPoints = null

const generateGalaxy = () => {
    if(galaxyPoints !== null) {
        galaxyGeometry.dispose()
        galaxyMaterial.dispose()
        scene.remove(galaxyPoints)
    }

    galaxyGeometry = new THREE.BufferGeometry()
    const positions = new Float32Array(parameters.galaxyCount * 3)
    const colors = new Float32Array(parameters.galaxyCount * 3)

    for(let i = 0; i < parameters.galaxyCount; i++) {
        const i3 = i * 3
        const radius = Math.random() * parameters.galaxyRadius
        const spinAngle = radius * parameters.galaxySpin
        const branchAngle = (i % parameters.galaxyBranches) / parameters.galaxyBranches * Math.PI * 2

        const randomX = Math.pow(Math.random(), parameters.galaxyRandomnessPower) * (Math.random() < 0.5 ? 1 : - 1) * parameters.galaxyRandomness * radius
        const randomY = Math.pow(Math.random(), parameters.galaxyRandomnessPower) * (Math.random() < 0.5 ? 1 : - 1) * parameters.galaxyRandomness * radius
        const randomZ = Math.pow(Math.random(), parameters.galaxyRandomnessPower) * (Math.random() < 0.5 ? 1 : - 1) * parameters.galaxyRandomness * radius

        positions[i3 ] = Math.cos(branchAngle + spinAngle) * radius + randomX
        positions[i3 + 1] = randomY
        positions[i3 + 2] = Math.sin(branchAngle + spinAngle) * radius + randomZ

        const colorInside = new THREE.Color(parameters.galaxyInsideColor)
        const colorOutside = new THREE.Color(parameters.galaxyOutsideColor)
        const mixedColor = colorInside.clone()
        mixedColor.lerp(colorOutside, radius / parameters.galaxyRadius)

        colors[i3 ] = mixedColor.r
        colors[i3 + 1] = mixedColor.g
        colors[i3 + 2] = mixedColor.b
    }

    galaxyGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    galaxyGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))

    galaxyMaterial = new THREE.PointsMaterial({
        size: parameters.galaxySize,
        sizeAttenuation: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexColors: true
    })

    galaxyPoints = new THREE.Points(galaxyGeometry, galaxyMaterial)
    galaxyPoints.position.y = -objectsDistance * 0 + 0.3
    galaxyPoints.position.x = 2
    galaxyPoints.position.z = -3
    galaxyPoints.userData.name = 'Galaxy'
    galaxyPoints.userData.originalColor = null
    galaxyPoints.rotation.x = Math.sin(galaxyElapsedTime * 0.1) * 0.02
    galaxyPoints.rotation.y = galaxyElapsedTime * 0.05
    galaxyPoints.scale.set(1, 1, 1)

    scene.add(galaxyPoints)
}

generateGalaxy()

/**
 * Room Model Loading - Interactive Features
 */
let mesh2 = null
let mesh2Meshes = []
let isDraggingRoom = false
let roomPreviousMouseX = 0
let roomRotationY = 0
let dragDistance = 0 

const gltfLoader = new GLTFLoader()

gltfLoader.load('textures/low_poly_room.glb', (gltf) => {
    if (mesh2 && scene.children.includes(mesh2)) {
        scene.remove(mesh2)
    }

    mesh2 = gltf.scene
    mesh2.position.y = -objectsDistance * 1 - 0.9
    mesh2.position.x = 0
    mesh2.userData.originalColor = '#ff6030'
    mesh2.userData.name = 'Room'
    mesh2.userData.isRoom = true
    mesh2.userData.excludeFromAutoRotate = true
    mesh2.scale.set(0.01, 0.01, 0.01)

    mesh2Meshes = []

    mesh2.traverse((node) => {
        if (node.isMesh) {
            if (!node.material) {
                node.material = new THREE.MeshStandardMaterial({
                    color: 0xcccccc,
                    metalness: 0.3,
                    roughness: 0.7
                })
            }

            node.material.emissive = new THREE.Color(0x000000)
            node.material.emissiveIntensity = 0

            node.castShadow = true
            node.receiveShadow = true

            mesh2Meshes.push(node)
            node.userData.parentCrystal = mesh2
            node.userData.isRoom = true
        }
    })

    scene.add(mesh2)

    sectionMeshes[1] = mesh2
    regularMeshes[0] = mesh2
    clickableMeshes[0] = mesh2

    console.log('Low poly room loaded!')
})

/**
 * Meshes
 */
const mesh3 = new THREE.Mesh(
    new THREE.TorusKnotGeometry(0.7, 0.25, 300, 26),
    material.clone()
)
// Start in the physics section (section 2) - don't follow scroll
mesh3.position.set(0, -objectsDistance * 2, 0)
mesh3.castShadow = true
mesh3.userData.originalColor = parameters.materialColor
mesh3.userData.name = 'Torus Knot'
mesh3.userData.fixedInSection = 2 // Mark as fixed in physics section

const mesh4 = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.8, 0),
    material.clone()
)
mesh4.position.y = -objectsDistance * 2.94
mesh4.position.x = -2
mesh4.userData.originalColor = parameters.materialColor
mesh4.userData.name = 'Octahedron'

scene.add(mesh3, mesh4)

let sectionMeshes = [galaxyPoints, null, mesh3, mesh4]
let regularMeshes = [null, mesh3, mesh4]
let clickableMeshes = [null, mesh3, mesh4]

/**
 * 🔹 PHYSICS SETUP - Only for torus knot in physics section
 */
const world = new CANNON.World()
world.gravity.set(0, -9.82, 0)
world.broadphase = new CANNON.SAPBroadphase(world)
world.allowSleep = true

const defaultMaterial = new CANNON.Material('default')
const defaultContactMaterial = new CANNON.ContactMaterial(
    defaultMaterial,
    defaultMaterial,
    {
        friction: 0.3,
        restitution: 1 // slight bounce
    }
)
world.defaultContactMaterial = defaultContactMaterial

// 🔹 Invisible floor for physics section
const floorShape = new CANNON.Plane()
const floorBody = new CANNON.Body({ mass: 0, material: defaultMaterial })
floorBody.addShape(floorShape)
floorBody.quaternion.setFromAxisAngle(new CANNON.Vec3(-1, 0, 0), Math.PI * 0.5)
floorBody.position.set(0, -objectsDistance * 2 - 1, 0) // Position floor in physics section
world.addBody(floorBody)

// 🔹 Torus Knot body - positioned in physics section
const knotShape = new CANNON.Sphere(0.7)
const knotBody = new CANNON.Body({
    mass: 1,
    position: new CANNON.Vec3(0, -objectsDistance * 2 + 3, 0), // Start above floor in physics section
    shape: knotShape,
    material: defaultMaterial
})
world.addBody(knotBody)

/**
 * Scattered Octahedrons
 */
const octahedronData = [
    { x: -3.3, y: -objectsDistance * 3.03, z: 1, size: 0.4 },
    { x: -3, y: -objectsDistance * 3.3, z: -2, size: 0.6 },
    { x: -1.6, y: -objectsDistance * 3.4, z: -1, size: 0.9 },
    { x: -4.9, y: -objectsDistance * 2.6, z: -1.5, size: 0.5 },
    { x: -3.9, y: -objectsDistance * 2.85, z: -1, size: 0.7 },
    { x: -2.8, y: -objectsDistance * 2.7, z: -0.5, size: 0.4 },
    { x: -3.9, y: -objectsDistance * 3.15, z: -2, size: 0.5 },
    { x: -3.5, y: -objectsDistance * 3.3, z: 0, size: 0.6 },
    { x: -2.6, y: -objectsDistance * 3.5, z: 0, size: 0.8 },
    { x: 3.5, y: -objectsDistance * 2.7, z: 0, size: 0.5 },
    { x: 2.2, y: -objectsDistance * 2.8, z: 0, size: 0.4 },
    { x: 2.99, y: -objectsDistance * 2.9, z: 0, size: 0.6 },
    { x: 1.2, y: -objectsDistance * 2.97, z: 1, size: 0.7 },
    { x: 2.6, y: -objectsDistance * 3.2, z: -0.2, size: 0.9 },
    { x: 3.99, y: -objectsDistance * 3.08, z: -0.5, size: 0.7 },
    { x: 1, y: -objectsDistance * 3.3, z: 1, size: 0.7 },
    { x: 3.5, y: -objectsDistance * 3.4, z: 0, size: 0.6 }
]

const scatteredOctahedrons = []

octahedronData.forEach((data, index) => {
    const mesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(data.size, 0),
        material.clone()
    )
    mesh.position.set(data.x, data.y, data.z)
    mesh.userData.originalColor = parameters.materialColor
    mesh.userData.name = `Octahedron-Scattered-${index + 1}`

    scene.add(mesh)
    scatteredOctahedrons.push(mesh)

    regularMeshes.push(mesh)
    clickableMeshes.push(mesh)
})

console.log(`Created ${scatteredOctahedrons.length} scattered octahedrons!`)

/**
 * Raycaster Setup
 */
const raycaster = new THREE.Raycaster()
const pointer = new THREE.Vector2()
let currentIntersect = null
let clickedMeshes = []

/**
 * Lights
 */
const directionalLight = new THREE.DirectionalLight(parameters.lightColor, parameters.lightIntensity)
directionalLight.position.set(1, 1, 0)
directionalLight.castShadow = true
scene.add(directionalLight)

const ambientLight = new THREE.AmbientLight('#ffffff', 0.3)
scene.add(ambientLight)

/* *
 * Particles
 */
let particlesGeometry = null
let particlesMaterial = null
let particles = null

const generateParticles = () => {
    if (particles !== null) {
        particlesGeometry.dispose()
        particlesMaterial.dispose()
        scene.remove(particles)
    }

    particlesGeometry = new THREE.BufferGeometry()
    const positions = new Float32Array(parameters.particleCount * 3)

    for (let i = 0; i < parameters.particleCount; i++) {
        positions[i * 3 + 0] = (Math.random() - 0.5) * 10
        positions[i * 3 + 1] = objectsDistance * 0.5 - Math.random() * objectsDistance * 4
        positions[i * 3 + 2] = (Math.random() - 0.5) * 10
    }

    particlesGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))

    particlesMaterial = new THREE.PointsMaterial({
        color: parameters.particleColor,
        map: particleTexture,
        alphaMap: particleTexture,
        sizeAttenuation: true,
        size: parameters.particleSize,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    })

    particles = new THREE.Points(particlesGeometry, particlesMaterial)
    scene.add(particles)
}

generateParticles()

/**
 * GUI Controls
 */
const objectsFolder = gui.addFolder('Objects')
objectsFolder
    .addColor(parameters, 'materialColor')
    .onChange(() => {
        if (mesh2 && mesh2.material) {
            mesh2.traverse((node) => {
                if (node.isMesh && node.material.color) {
                    node.material.color.set(parameters.materialColor)
                }
            })
        }
        if (mesh3) mesh3.material.color.set(parameters.materialColor)
        if (mesh4) mesh4.material.color.set(parameters.materialColor)
    })
    .name('Color')

objectsFolder
    .add(parameters, 'animationSpeed')
    .min(0)
    .max(1)
    .step(0.01)
    .name('Animation Speed')

objectsFolder
    .add(parameters, 'autoRotate')
    .name('Auto Rotate')

objectsFolder
    .add(parameters, 'rotationSpeed')
    .min(0)
    .max(0.5)
    .step(0.01)
    .name('Rotation Speed')

const galaxyFolder = gui.addFolder('Galaxy')
galaxyFolder
    .add(parameters, 'galaxyCount')
    .min(100)
    .max(1000000)
    .step(100)
    .onFinishChange(generateGalaxy)
    .name('Count')

galaxyFolder
    .add(parameters, 'galaxySize')
    .min(0.001)
    .max(0.1)
    .step(0.001)
    .onFinishChange(generateGalaxy)
    .name('Size')

galaxyFolder
    .add(parameters, 'galaxyRadius')
    .min(0.01)
    .max(20)
    .step(0.01)
    .onFinishChange(generateGalaxy)
    .name('Radius')

galaxyFolder
    .add(parameters, 'galaxyBranches')
    .min(2)
    .max(20)
    .step(1)
    .onFinishChange(generateGalaxy)
    .name('Branches')

galaxyFolder
    .add(parameters, 'galaxySpin')
    .min(-5)
    .max(5)
    .step(0.001)
    .onFinishChange(generateGalaxy)
    .name('Spin')

galaxyFolder
    .add(parameters, 'galaxyRandomness')
    .min(0)
    .max(2)
    .step(0.001)
    .onFinishChange(generateGalaxy)
    .name('Randomness')

galaxyFolder
    .add(parameters, 'galaxyRandomnessPower')
    .min(1)
    .max(10)
    .step(0.001)
    .onFinishChange(generateGalaxy)
    .name('Randomness Power')

galaxyFolder
    .addColor(parameters, 'galaxyInsideColor')
    .onFinishChange(generateGalaxy)
    .name('Inside Color')

galaxyFolder
    .addColor(parameters, 'galaxyOutsideColor')
    .onFinishChange(generateGalaxy)
    .name('Outside Color')

galaxyFolder
    .add(parameters, 'galaxyTiltX')
    .min(-Math.PI)
    .max(Math.PI)
    .step(0.01)
    .name('Tilt X (Front)')

galaxyFolder
    .add(parameters, 'galaxyTiltZ')
    .min(-Math.PI)
    .max(Math.PI)
    .step(0.01)
    .name('Tilt Z (Side)')

galaxyFolder
    .add(parameters, 'galaxyAutoRotate')
    .name('Auto Rotate')

const particlesFolder = gui.addFolder('Particles')
particlesFolder
    .addColor(parameters, 'particleColor')
    .onChange(() => {
        particlesMaterial.color.set(parameters.particleColor)
    })
    .name('Color')

particlesFolder
    .add(parameters, 'particleSize')
    .min(0.01)
    .max(0.1)
    .step(0.001)
    .onChange(() => {
        particlesMaterial.size = parameters.particleSize
    })
    .name('Size')

particlesFolder
    .add(parameters, 'particleCount')
    .min(100)
    .max(2000)
    .step(100)
    .onFinishChange(generateParticles)
    .name('Count')

particlesFolder
    .add(parameters, 'particleSpeed')
    .min(0)
    .max(0.2)
    .step(0.01)
    .name('Animation Speed')

const lightsFolder = gui.addFolder('Lights')
lightsFolder
    .addColor(parameters, 'lightColor')
    .onChange(() => {
        directionalLight.color.set(parameters.lightColor)
    })
    .name('Color')

lightsFolder
    .add(parameters, 'lightIntensity')
    .min(0)
    .max(3)
    .step(0.1)
    .onChange(() => {
        directionalLight.intensity = parameters.lightIntensity
    })
    .name('Intensity')

const interactionFolder = gui.addFolder('Interaction')
interactionFolder
    .addColor(parameters, 'hoverColor')
    .name('Hover Color')

interactionFolder
    .addColor(parameters, 'clickColor')
    .name('Click Color')

objectsFolder.open()
galaxyFolder.open()

/**
 * Sizes
 */
const sizes = {
    width: window.innerWidth,
    height: window.innerHeight
}

/**
 * Scroll
 */
let scrollY = window.scrollY
let currentSection = 0

window.addEventListener('scroll', () => {
    scrollY = window.scrollY

    const newSection = Math.round(scrollY / sizes.height)

    if (newSection !== currentSection) {
        currentSection = newSection

        if (sectionMeshes[currentSection]) {
            if (!sectionMeshes[currentSection].userData.excludeFromAutoRotate) {
                gsap.to(sectionMeshes[currentSection].rotation, {
                    duration: 1.5,
                    ease: 'power2.inOut',
                    y: '+=1'
                })
            }
        }
            scatteredOctahedrons.forEach((octahedron) => {
            gsap.to(octahedron.rotation, {
                duration: 1.5,
                ease: 'power2.inOut',
                y: '+=1'
            })
        })
    }

    document.querySelectorAll('.section-content').forEach((content, index) => {
        const sectionTop = index * sizes.height
        const sectionBottom = sectionTop + sizes.height

        if (scrollY >= sectionTop - sizes.height / 2 && scrollY < sectionBottom) {
            content.classList.add('visible')
        }
    })
})

/**
 * Cursor
 */
const cursor = { x: 0, y: 0 }

window.addEventListener('mousemove', (event) => {
    cursor.x = event.clientX / sizes.width - 0.5
    cursor.y = event.clientY / sizes.height - 0.5

    pointer.x = (event.clientX / sizes.width) * 2 - 1
    pointer.y = -(event.clientY / sizes.height) * 2 + 1
})

/**
 * Room Drag Start
 */
window.addEventListener('mousedown', (event) => {
    if (currentIntersect && currentIntersect.object.userData.isRoom) {
        isDraggingRoom = true
        roomPreviousMouseX = event.clientX
        dragDistance = 0 
        canvas.style.cursor = 'grabbing'

        document.body.style.userSelect = 'none'
    }
})

/**
 * Room Drag Rotate
 */

window.addEventListener('mousemove', (event) => {
    if (event.target.closest('.lil-gui')) {
        return
    }
    if (event.target.closest('.navbar')) {
        return
    }
    if (event.target.closest('.section-content')) {
        return
    }

    if (isDraggingRoom && mesh2) {
        const deltaX = event.clientX - roomPreviousMouseX
        roomPreviousMouseX = event.clientX

        dragDistance += Math.abs(deltaX)

        const rotationSpeed = 0.005
        roomRotationY += deltaX * rotationSpeed

        const maxRotation = Math.PI / 2
        const minRotation = -Math.PI / 2
        roomRotationY = Math.max(minRotation, Math.min(maxRotation, roomRotationY))

        mesh2.rotation.y = roomRotationY
    }
})

/**
 * Room Drag End
 */
window.addEventListener('mouseup', () => {
    if (isDraggingRoom) {
        isDraggingRoom = false
        canvas.style.cursor = 'pointer'
    }
})


/**
 * Mouse Click Event
 */
window.addEventListener('click', (event) => {
    if (event.target.closest('.lil-gui')) {
        return
    }
    if (event.target.closest('.navbar')) {
        return
    }
    if (event.target.closest('.section-content')) {
        return
    }

    if (isDraggingRoom) {
        return
    }

    if (dragDistance > 5) {
        dragDistance = 0 
        return
    }
    dragDistance = 0 

    raycaster.setFromCamera(pointer, camera)
    const galaxyIntersects = raycaster.intersectObject(galaxyPoints)

    if (galaxyIntersects.length > 0) {
        galaxyClicked = !galaxyClicked

        if (galaxyClicked) {
            gsap.to(galaxyPoints.scale, {
                duration: 0.8,
                x: '*=1.5',
                y: '*=1.5',
                z: '*=1.5',
                ease: 'elastic.out(1, 0.4)'
            })

            gsap.to(galaxyMaterial, {
                duration: 0.8,
                opacity: 1
            })

            console.log('Galaxy expanded!')
        } else {
            gsap.to(galaxyPoints.scale, {
                duration: 0.8,
                x: '/=1.5',
                y: '/=1.5',
                z: '/=1.5',
                ease: 'elastic.out(1, 0.4)'
            })

            gsap.to(galaxyMaterial, {
                duration: 0.8,
                opacity: 0.8
            })

            console.log('Galaxy shrunk!')
        }

        return
    }

    if (currentIntersect) {
        let clickedMesh = currentIntersect.object

        if (clickedMesh.userData && clickedMesh.userData.parentCrystal) {
            clickedMesh = clickedMesh.userData.parentCrystal
        }

        if (!clickableMeshes.includes(clickedMesh)) {
            return
        }

        const index = clickedMeshes.indexOf(clickedMesh)

        if (index === -1) {
            clickedMeshes.push(clickedMesh)

            gsap.to(clickedMesh.scale, {
                duration: 0.5,
                x: '*=1.3',
                y: '*=1.3',
                z: '*=1.3',
                ease: 'elastic.out(1, 0.3)'
            })

            if (clickedMesh !== mesh2 && clickedMesh.material && clickedMesh.material.color) {
                gsap.to(clickedMesh.material.color, {
                    duration: 0.3,
                    r: new THREE.Color(parameters.clickColor).r,
                    g: new THREE.Color(parameters.clickColor).g,
                    b: new THREE.Color(parameters.clickColor).b
                })
            }

            console.log(`Clicked on: ${clickedMesh.userData.name}`)
        } else {
            clickedMeshes.splice(index, 1)

            gsap.to(clickedMesh.scale, {
                duration: 0.5,
                x: '/=1.3',
                y: '/=1.3',
                z: '/=1.3',
                ease: 'elastic.out(1, 0.3)'
            })

            if (clickedMesh !== mesh2 && clickedMesh.material && clickedMesh.material.color && clickedMesh.userData.originalColor) {
                gsap.to(clickedMesh.material.color, {
                    duration: 0.3,
                    r: new THREE.Color(clickedMesh.userData.originalColor).r,
                    g: new THREE.Color(clickedMesh.userData.originalColor).g,
                    b: new THREE.Color(clickedMesh.userData.originalColor).b
                })
            }

            console.log(`Unclicked: ${clickedMesh.userData.name}`)
        }
    }
})

/**
 * Resizer
 */
window.addEventListener('resize', () => {
    sizes.width = window.innerWidth
    sizes.height = window.innerHeight

    camera.aspect = sizes.width / sizes.height
    camera.updateProjectionMatrix()

    renderer.setSize(sizes.width, sizes.height)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
})

/**
 * Camera
 */
const cameraGroup = new THREE.Group()
scene.add(cameraGroup)

const camera = new THREE.PerspectiveCamera(35, sizes.width / sizes.height, 0.1, 100)
camera.position.z = 6
cameraGroup.add(camera)

/**
 * Renderer
 */
const renderer = new THREE.WebGLRenderer({
    canvas: canvas,
    alpha: true,
    antialias: true
})
renderer.setSize(sizes.width, sizes.height)
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))

/**
 * Animate
 */
const clock = new THREE.Clock()
let previousTime = 0

const tick = () => {
    const elapsedTime = clock.getElapsedTime()
    const deltaTime = elapsedTime - previousTime
    previousTime = elapsedTime

    galaxyElapsedTime = elapsedTime

    // 🔹 Step physics world
    world.step(1 / 60, deltaTime, 3)

    // 🔹 Update Torus Knot position & rotation with physics body
    if (mesh3 && knotBody) {
        mesh3.position.copy(knotBody.position)
        mesh3.quaternion.copy(knotBody.quaternion)
    }

    // Existing camera parallax & scroll animation
    camera.position.y = (-scrollY / sizes.height) * objectsDistance

    const parallaxX = cursor.x * 0.5
    const parallaxY = -cursor.y * 0.5
    cameraGroup.position.x += (parallaxX - cameraGroup.position.x) * 5 * deltaTime
    cameraGroup.position.y += (parallaxY - cameraGroup.position.y) * 5 * deltaTime

    // 🔹 Remove mesh3 manual rotation — physics now controls it
    if (parameters.autoRotate) {
        if (mesh2 && !mesh2.userData.excludeFromAutoRotate) {
            mesh2.rotation.y += deltaTime * parameters.rotationSpeed
        }

        // mesh3 rotation handled by physics, so skip this one
        if (mesh4) {
            mesh4.rotation.y += deltaTime * parameters.rotationSpeed
        }

        if (parameters.galaxyAutoRotate && galaxyPoints) {
            galaxyPoints.rotation.y += deltaTime * parameters.rotationSpeed
            galaxyPoints.rotation.x = Math.sin(galaxyElapsedTime * 0.1) * 0.02 + parameters.galaxyTiltX
        }
    }

    // Scattered octahedrons rotation
    scatteredOctahedrons.forEach((mesh, index) => { 
        mesh.rotation.y += deltaTime * parameters.rotationSpeed * (0.9 + index * 0.03)
    })

    // Particle rotation
    if (particles) {
        particles.rotation.y = elapsedTime * parameters.particleSpeed
    }

    /**
     * Raycaster - Hover Detection (unchanged)
     */
    raycaster.setFromCamera(pointer, camera)

    const allMeshes = [mesh2, mesh3, mesh4, ...mesh2Meshes, ...scatteredOctahedrons].filter(m => m !== null && m !== undefined)
    const intersects = raycaster.intersectObjects(allMeshes)

    if (intersects.length > 0) {
        const hoveredMesh = intersects[0].object

        let rootMesh = hoveredMesh
        if (hoveredMesh.userData && hoveredMesh.userData.parentCrystal) {
            rootMesh = hoveredMesh.userData.parentCrystal
        }

        if (!currentIntersect || currentIntersect.object !== hoveredMesh) {
            if (currentIntersect) {
                const prevMesh = currentIntersect.object
                let prevRootMesh = prevMesh
                if (prevMesh.userData && prevMesh.userData.parentCrystal) {
                    prevRootMesh = prevMesh.userData.parentCrystal
                }

                gsap.killTweensOf(prevMesh.material.color)
                gsap.killTweensOf(prevMesh.material)

                if (prevRootMesh !== mesh2 && !clickedMeshes.includes(prevRootMesh) && prevMesh.material && prevMesh.material.color && prevRootMesh.userData.originalColor) {
                    gsap.to(prevMesh.material.color, {
                        duration: 0.3,
                        r: new THREE.Color(prevRootMesh.userData.originalColor).r,
                        g: new THREE.Color(prevRootMesh.userData.originalColor).g,
                        b: new THREE.Color(prevRootMesh.userData.originalColor).b
                    })
                }

                if ((prevRootMesh === mesh2 || (prevRootMesh && prevRootMesh.userData && prevRootMesh.userData.isScatteredCrystal)) && prevMesh.material && prevMesh.material.emissiveIntensity !== undefined) {
                    const originalGlow = prevMesh.userData.originalGlow || 0.3
                    gsap.to(prevMesh.material, {
                        duration: 0.3,
                        emissiveIntensity: originalGlow
                    })
                }
            }

            gsap.killTweensOf(hoveredMesh.material.color)
            gsap.killTweensOf(hoveredMesh.material)

            if (rootMesh !== mesh2 && mesh2 && !clickedMeshes.includes(rootMesh) && hoveredMesh.material && hoveredMesh.material.color) {
                gsap.to(hoveredMesh.material.color, {
                    duration: 0.3,
                    r: new THREE.Color(parameters.hoverColor).r,
                    g: new THREE.Color(parameters.hoverColor).g,
                    b: new THREE.Color(parameters.hoverColor).b
                })
            }

            if (rootMesh.userData.isRoom && hoveredMesh.material && hoveredMesh.material.emissive) {
                mesh2Meshes.forEach((node) => {
                    if (node.material && node.material.emissive) {
                        gsap.to(node.material, {
                            duration: 0.3,
                            emissiveIntensity: 0.2
                        })
                        gsap.to(node.material.emissive, {
                            duration: 0.3,
                            r: 1, g: 0.6, b: 0.2
                        })
                    }
                })
                canvas.style.cursor = isDraggingRoom ? 'grabbing' : 'grab'
            } else if ((rootMesh === mesh2 || (rootMesh && rootMesh.userData)) && hoveredMesh.material && hoveredMesh.material.emissiveIntensity !== undefined) {
                const currentGlow = hoveredMesh.userData.originalGlow || 0.3
                gsap.to(hoveredMesh.material, {
                    duration: 0.3,
                    emissiveIntensity: currentGlow + 0.5
                })
                canvas.style.cursor = 'pointer'
            } else {
                canvas.style.cursor = 'pointer'
            }
        }

        currentIntersect = intersects[0]
    } else {
        if (currentIntersect) {
            const leftMesh = currentIntersect.object

            let rootMesh = leftMesh
            if (leftMesh.userData && leftMesh.userData.parentCrystal) {
                rootMesh = leftMesh.userData.parentCrystal
            }

            gsap.killTweensOf(leftMesh.material.color)
            gsap.killTweensOf(leftMesh.material)

            if (rootMesh !== mesh2 && mesh2 && !clickedMeshes.includes(rootMesh) && leftMesh.material && leftMesh.material.color && rootMesh.userData.originalColor) {
                gsap.to(leftMesh.material.color, {
                    duration: 0.3,
                    r: new THREE.Color(rootMesh.userData.originalColor).r,
                    g: new THREE.Color(rootMesh.userData.originalColor).g,
                    b: new THREE.Color(rootMesh.userData.originalColor).b
                })
            }

            if ((rootMesh === mesh2 || (rootMesh && rootMesh.userData && rootMesh.userData.isScatteredCrystal)) && leftMesh.material && leftMesh.material.emissiveIntensity !== undefined) {
                const originalGlow = leftMesh.userData.originalGlow || 0.3
                gsap.to(leftMesh.material, {
                    duration: 0.3,
                    emissiveIntensity: originalGlow
                })
            }

            canvas.style.cursor = 'default'
        }

        currentIntersect = null
    }

    renderer.render(scene, camera)
    window.requestAnimationFrame(tick)
}

tick()


