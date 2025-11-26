import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// --- Configuration ---
const CONFIG = {
    particleCount: 15000,
    baseSize: 0.05,
    color: 0xff0055,
    currentShape: 'heart'
};

// --- Global Variables ---
let scene, camera, renderer, particles, geometry, material;
let targetPositions = []; 
let handScaling = 1.0;
let handSpread = 0.0;

// --- Initialization ---
initThree();
initParticles();
initMediaPipe();
initUI();
animate();

function initThree() {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.z = 30;

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    document.getElementById('canvas-container').appendChild(renderer.domElement);

    new OrbitControls(camera, renderer.domElement);

    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });
}

function initParticles() {
    geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(CONFIG.particleCount * 3);
    
    // Initialize random positions
    for (let i = 0; i < CONFIG.particleCount * 3; i++) {
        positions[i] = (Math.random() - 0.5) * 50;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    material = new THREE.PointsMaterial({
        color: CONFIG.color,
        size: CONFIG.baseSize,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending
    });

    particles = new THREE.Points(geometry, material);
    scene.add(particles);

    // Generate initial target
    generateShape(CONFIG.currentShape);
}

// --- Shape Generation Logic ---
function generateShape(type) {
    const positions = [];
    const count = CONFIG.particleCount;

    for (let i = 0; i < count; i++) {
        let x, y, z;

        if (type === 'heart') {
            // Parametric Heart
            const t = Math.random() * Math.PI * 2;
            const r = Math.random() * Math.PI * 2; // Add volume
            // Basic 2D heart extrusion
            x = 16 * Math.pow(Math.sin(t), 3);
            y = 13 * Math.cos(t) - 5 * Math.cos(2*t) - 2 * Math.cos(3*t) - Math.cos(4*t);
            z = (Math.random() - 0.5) * 5; // Thickness
            // Scale down
            x *= 0.5; y *= 0.5;
        } else if (type === 'saturn') {
            const isRing = Math.random() > 0.6;
            if (isRing) {
                const angle = Math.random() * Math.PI * 2;
                const radius = 10 + Math.random() * 5;
                x = Math.cos(angle) * radius;
                z = Math.sin(angle) * radius;
                y = (Math.random() - 0.5) * 0.5;
            } else {
                // Planet sphere
                const phi = Math.acos( -1 + ( 2 * i ) / count );
                const theta = Math.sqrt( count * Math.PI ) * phi;
                const r = 6;
                x = r * Math.cos(theta) * Math.sin(phi);
                y = r * Math.sin(theta) * Math.sin(phi);
                z = r * Math.cos(phi);
            }
        } else if (type === 'flower') {
            const u = Math.random() * Math.PI * 2;
            const v = Math.random() * Math.PI;
            const r = 5 + 2 * Math.sin(5 * u); // Petal modulation
            x = r * Math.sin(v) * Math.cos(u);
            y = r * Math.sin(v) * Math.sin(u);
            z = r * Math.cos(v);
        } else if (type === 'fireworks') {
             const r = Math.random() * 15;
             const theta = Math.random() * Math.PI * 2;
             const phi = Math.random() * Math.PI;
             x = r * Math.sin(phi) * Math.cos(theta);
             y = r * Math.sin(phi) * Math.sin(theta);
             z = r * Math.cos(phi);
        } else { // Spiral/Abstract
            const t = i * 0.01;
            x = t * 0.1 * Math.cos(t);
            y = t * 0.1 * Math.sin(t);
            z = (i / count) * 20 - 10;
        }

        positions.push(x, y, z);
    }
    targetPositions = positions;
}

// --- MediaPipe Integration ---
function initMediaPipe() {
    const videoElement = document.getElementById('input-video');
    const statusElement = document.getElementById('status');

    const hands = new Hands({locateFile: (file) => {
        return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
    }});

    hands.setOptions({
        maxNumHands: 2,
        modelComplexity: 1,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5
    });

    hands.onResults(onHandsResults);

    const camera = new Camera(videoElement, {
        onFrame: async () => {
            await hands.send({image: videoElement});
        },
        width: 640,
        height: 480
    });
    camera.start().then(() => {
        statusElement.innerText = "Hand Tracking: Active";
    });
}

function onHandsResults(results) {
    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        // Simple Logic: 
        // 1. Calculate distance between Index (8) and Thumb (4) for Pinch
        // 2. Calculate bounding box area for "open/close" overall scale
        
        const landmarks = results.multiHandLandmarks[0];
        const thumb = landmarks[4];
        const index = landmarks[8];
        
        // Calculate distance (approximate in 2D screen space for simplicity)
        const dist = Math.sqrt(Math.pow(thumb.x - index.x, 2) + Math.pow(thumb.y - index.y, 2));
        
        // Map distance to scaling (Pinch to zoom out, Open to zoom in)
        // Normalizing dist approx 0.02 to 0.3
        const targetScale = 0.5 + (dist * 5); 
        
        // Smooth interpolation
        handScaling = THREE.MathUtils.lerp(handScaling, targetScale, 0.1);

        // Spread based on palm position variance or simple constant if hand detected
        handSpread = THREE.MathUtils.lerp(handSpread, dist * 2, 0.1);
        
    } else {
        // Reset if no hand
        handScaling = THREE.MathUtils.lerp(handScaling, 1.0, 0.05);
        handSpread = THREE.MathUtils.lerp(handSpread, 0.0, 0.05);
    }
}

// --- UI Logic ---
function initUI() {
    document.getElementById('shape-select').addEventListener('change', (e) => {
        CONFIG.currentShape = e.target.value;
        generateShape(CONFIG.currentShape);
    });

    document.getElementById('color-picker').addEventListener('input', (e) => {
        material.color.set(e.target.value);
    });

    document.getElementById('fullscreen-btn').addEventListener('click', () => {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen();
        } else {
            if (document.exitFullscreen) {
                document.exitFullscreen();
            }
        }
    });
}

// --- Animation Loop ---
function animate() {
    requestAnimationFrame(animate);

    const positions = geometry.attributes.position.array;

    for (let i = 0; i < CONFIG.particleCount; i++) {
        const ix = i * 3;
        const iy = i * 3 + 1;
        const iz = i * 3 + 2;

        // Get Target
        const tx = targetPositions[ix] || 0;
        const ty = targetPositions[iy] || 0;
        const tz = targetPositions[iz] || 0;

        // Current
        const cx = positions[ix];
        const cy = positions[iy];
        const cz = positions[iz];

        // Apply Hand Scaling and Spread (Explosion effect)
        const noiseX = (Math.random() - 0.5) * handSpread * 5;
        const noiseY = (Math.random() - 0.5) * handSpread * 5;
        const noiseZ = (Math.random() - 0.5) * handSpread * 5;

        const finalTx = tx * handScaling + noiseX;
        const finalTy = ty * handScaling + noiseY;
        const finalTz = tz * handScaling + noiseZ;

        // Lerp towards target
        positions[ix] += (finalTx - cx) * 0.05;
        positions[iy] += (finalTy - cy) * 0.05;
        positions[iz] += (finalTz - cz) * 0.05;
    }

    geometry.attributes.position.needsUpdate = true;
    particles.rotation.y += 0.002; // Gentle global rotation

    renderer.render(scene, camera);
}