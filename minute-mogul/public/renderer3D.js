/**
 * Minute Mogul - 3D Isometric Renderer
 * Handles all Three.js rendering, camera controls, and 3D scene management
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

class MinuteMogul3DRenderer {
    // Model manifest for cache-busted 3D model paths
    static modelManifest = null;

    // Load model manifest for cache busting
    static async loadModelManifest() {
        if (this.modelManifest) {
            return this.modelManifest;
        }

        try {
            const response = await fetch('/model-manifest.json');
            if (response.ok) {
                this.modelManifest = await response.json();
                console.log('Loaded model manifest:', this.modelManifest);
                return this.modelManifest;
            }
        } catch (error) {
            console.warn('Could not load model manifest, using fallback paths:', error);
        }

        // Fallback: create manifest from original paths if manifest doesn't exist
        this.modelManifest = {
            'cityhall_1': '/models/cityhall_1.glb',
            'cityhall_2': '/models/cityhall_2.glb',
            'cityhall_3': '/models/cityhall_3.glb',
            'cityhall_4': '/models/cityhall_4.glb',
            'cityhall_5': '/models/cityhall_5.glb',
            'home_1': '/models/home_1.glb',
            'home_2': '/models/home_2.glb',
            'home_3': '/models/home_3.glb',
            'home_4': '/models/home_4.glb',
            'home_5': '/models/home_5.glb',
            'store_1': '/models/store_1.glb',
            'store_2': '/models/store_2.glb',
            'store_3': '/models/store_3.glb',
            'store_4': '/models/store_4.glb',
            'store_5': '/models/store_5.glb',
            'workplace_1': '/models/workplace_1.glb',
            'workplace_2': '/models/workplace_2.glb',
            'workplace_3': '/models/workplace_3.glb',
            'workplace_4': '/models/workplace_4.glb',
            'workplace_5': '/models/workplace_5.glb',
            'apartment_1': '/models/apartment_1.glb',
            'apartment_2': '/models/apartment_2.glb',
            'apartment_3': '/models/apartment_3.glb',
            'apartment_4': '/models/apartment_4.glb',
            'apartment_5': '/models/apartment_5.glb'
        };

        return this.modelManifest;
    }

    // Get hashed model path for a given base name
    static getModelPath(baseName) {
        return this.modelManifest ? this.modelManifest[baseName] : `/models/${baseName}.glb`;
    }

    constructor(containerElement) {
        this.container = containerElement;
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.composer = null; // Post-processing composer
        this.pixelSize = null; // Pixel size for retro effect (null = disabled, higher = more pixelated)
        this.floatingIconsEnabled = false; // Enable/disable floating status icons (disabled by default)
        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();
        
        // Grid and tile objects
        this.gridSize = 10; // Default size, will be updated when game state is loaded
        this.tileSize = 1;
        this.tileMap = new Map(); // Maps tile.id to 3D mesh
        this.tileDecorationSeeds = new Map(); // Store decoration seeds for persistent decorations
        this.selectedTile = null;
        this.hoveredTile = null;
        this.stickyTile = null; // Currently highlighted sticky tile
        this.stickyTileId = null; // ID of the tile with sticky tooltip
        this.gridLabels = []; // Store grid label sprites for scale updates
        
        // Camera controls
        this.cameraDistance = 15; // Initial zoom, will be adjusted for grid size
        this.cameraTarget = new THREE.Vector3(this.gridSize / 2, 0, this.gridSize / 2);
        this.cameraTargetDestination = new THREE.Vector3(this.gridSize / 2, 0, this.gridSize / 2); // Target destination for smooth transitions
        this.cameraTransitioning = false; // Whether camera is currently transitioning to a new target
        this.cameraTransitionSpeed = 0.08; // Speed of camera transitions (0.08 = smooth, higher = faster)
        this.cameraRotation = Math.PI / 4; // 45 degrees
        this.cameraElevation = Math.PI / 3.5; // ~40 degrees
        this.minZoom = 3;
        // Set initial max zoom based on default grid size (10x10 = 20)
        this.maxZoom = 20 * (this.gridSize / 10);
        
        // Default camera position (isometric diagonal view)
        this.defaultCameraRotation = Math.PI / 4; // 45 degrees
        this.defaultCameraElevation = Math.PI / 3.5; // ~40 degrees
        
        // Bird's eye camera position
        this.birdEyeCameraRotation = 2 * Math.PI / 4; // 135 - 15 = 120 deg (rotate 15 deg clockwise)
        this.birdEyeCameraElevation = Math.PI / 2.1; // ~86 degrees (nearly straight down)
        
        // Camera view toggle state
        this.isBirdEyeView = false;
        
        // Camera movement speed
        this.cameraPanSpeed = 0.15; // Units per frame for WASD
        this.cameraRotationSpeed = 0.02; // Radians per frame
        
        // Keyboard state
        this.keysPressed = new Set();
        
        // Interaction state
        this.isDragging = false;
        this.isRotating = false; // Right mouse button for camera rotation
        this.isPinching = false;
        this.isMouseDown = false; // Track actual mouse button state
        this.wasDragging = false; // Track if user actually performed a drag operation
        this.wasRotating = false; // Track if user actually performed a rotation operation
        this.lastMousePos = { x: 0, y: 0 };
        this.mouseDownPos = { x: 0, y: 0 }; // Store initial mouse down position
        this.lastTouchDistance = 0;
        this.lastTouchMidpoint = null; // Store midpoint for two-finger gestures
        this.lastTouchAngle = null; // Store angle between fingers for rotation (Google Maps style)
        this.touches = [];
        
        // Double-right-click detection
        this.lastRightClickTime = 0;
        this.doubleClickDelay = 300; // milliseconds
        
        // Hotspot effect system
        this.hotspotEffects = []; // Array of hotspot effect objects
        this.hotspotOverlays = new Map(); // Maps tile key to overlay mesh
        
        // Tutorial highlighting system
        this.tutorialHighlightedTiles = new Set(); // Set of tile IDs that are tutorial-highlighted
        this.tutorialHighlightedMeshes = new Map(); // Maps tile ID to mesh for tutorial highlights
        
        // Floating icon system
        this.floatingIcons = new Map(); // Maps tile key to {sprite, type, baseY, time}
        this.iconAnimationTime = 0; // Global time for animation
        
        // Model loading
        this.gltfLoader = new GLTFLoader();
        this.modelCache = new Map(); // Cache loaded models
        this.modelsPreloaded = false; // Track if models are preloaded
        
        // Callbacks
        this.onTileClick = null;
        this.onTileHover = null;
        
        this.init();
    }
    
    /**
     * Preload all 3D models before game starts
     */
    async preloadModels(onProgress) {
        console.log('Preloading 3D models...');

        // Load the model manifest first
        await MinuteMogul3DRenderer.loadModelManifest();

        const modelPaths = [
            // City Hall models
            MinuteMogul3DRenderer.getModelPath('cityhall_1'),
            MinuteMogul3DRenderer.getModelPath('cityhall_2'),
            MinuteMogul3DRenderer.getModelPath('cityhall_3'),
            MinuteMogul3DRenderer.getModelPath('cityhall_4'),
            MinuteMogul3DRenderer.getModelPath('cityhall_5'),
            // Home models
            MinuteMogul3DRenderer.getModelPath('home_1'),
            MinuteMogul3DRenderer.getModelPath('home_2'),
            MinuteMogul3DRenderer.getModelPath('home_3'),
            MinuteMogul3DRenderer.getModelPath('home_4'),
            MinuteMogul3DRenderer.getModelPath('home_5'),
            // Store models
            MinuteMogul3DRenderer.getModelPath('store_1'),
            MinuteMogul3DRenderer.getModelPath('store_2'),
            MinuteMogul3DRenderer.getModelPath('store_3'),
            MinuteMogul3DRenderer.getModelPath('store_4'),
            MinuteMogul3DRenderer.getModelPath('store_5'),
            // Workplace models
            MinuteMogul3DRenderer.getModelPath('workplace_1'),
            MinuteMogul3DRenderer.getModelPath('workplace_2'),
            MinuteMogul3DRenderer.getModelPath('workplace_3'),
            MinuteMogul3DRenderer.getModelPath('workplace_4'),
            MinuteMogul3DRenderer.getModelPath('workplace_5'),
            // Apartment models
            MinuteMogul3DRenderer.getModelPath('apartment_1'),
            MinuteMogul3DRenderer.getModelPath('apartment_2'),
            MinuteMogul3DRenderer.getModelPath('apartment_3'),
            MinuteMogul3DRenderer.getModelPath('apartment_4'),
            MinuteMogul3DRenderer.getModelPath('apartment_5')
        ];
        
        const totalModels = modelPaths.length;
        let loadedCount = 0;
        
        // Load all models in parallel
        const loadPromises = modelPaths.map(async (path) => {
            try {
                await this.loadModel(path);
                loadedCount++;
                if (onProgress) {
                    onProgress(loadedCount, totalModels);
                }
                //console.log(`Loaded: ${path} (${loadedCount}/${totalModels})`);
            } catch (error) {
                console.error(`Failed to preload ${path}:`, error);
                loadedCount++;
                if (onProgress) {
                    onProgress(loadedCount, totalModels);
                }
            }
        });
        
        await Promise.all(loadPromises);
        this.modelsPreloaded = true;
        console.log('All 3D models preloaded successfully!');
    }
    
    init() {
        try {
            // Create scene
            this.scene = new THREE.Scene();
            this.scene.background = new THREE.Color(0x4a5f6a); // Blue-gray sky that complements the ground
            this.scene.fog = new THREE.Fog(0x4a5f6a, 30, 50); // Subtle fog for depth
            
            // Create orthographic camera for isometric view
            const aspect = this.container.clientWidth / this.container.clientHeight;
            const frustumSize = 15;
            this.camera = new THREE.OrthographicCamera(
                frustumSize * aspect / -2,
                frustumSize * aspect / 2,
                frustumSize / 2,
                frustumSize / -2,
                0.1,
                1000
            );
            
            this.updateCameraPosition();
            
            // Create renderer with error handling
            this.renderer = new THREE.WebGLRenderer({ 
                antialias: true,
                alpha: false,
                powerPreference: 'high-performance',
                failIfMajorPerformanceCaveat: false // Allow on less capable devices
            });
            
            // Check if WebGL is available
            const gl = this.renderer.getContext();
            if (!gl) {
                throw new Error('WebGL not supported');
            }
            
            this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
            this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); // Optimize for mobile
            this.renderer.shadowMap.enabled = true;
            this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
            
            this.container.appendChild(this.renderer.domElement);
            
            // Setup post-processing with pixelizer effect
            this.setupPostProcessing();
            
            // Add lights
            this.setupLighting();
            
            // Create the grid base
            this.createGridBase();
            
            // Setup event listeners
            this.setupEventListeners();
            
            // Start render loop
            this.animate();
            
            console.log('3D Renderer initialized successfully');
        } catch (error) {
            console.error('Failed to initialize 3D renderer:', error);
            // Display error message to user
            this.container.innerHTML = `
                <div style="display: flex; align-items: center; justify-content: center; height: 100%; color: #ef4444; text-align: center; padding: 20px;">
                    <div>
                        <h3>3D Rendering Error</h3>
                        <p>Your device may not support WebGL.</p>
                        <p style="font-size: 0.85em; color: #94a3b8;">${error.message}</p>
                    </div>
                </div>
            `;
            throw error;
        }
    }
    
    /**
     * Update grid size and adjust camera accordingly
     */
    setGridSize(newGridSize) {
        if (this.gridSize === newGridSize) return; // No change needed

        const oldGridSize = this.gridSize;
        this.gridSize = newGridSize;

        // Adjust max zoom based on grid size
        // 15x15: max zoom 25, 20x20: max zoom 30, other sizes scale proportionally
        if (newGridSize === 15) {
            this.maxZoom = 25;
        } else if (newGridSize === 20) {
            this.maxZoom = 30;
        } else {
            // Scale proportionally: 20 for 10x10, so for other sizes: 20 * (newGridSize / 10)
            this.maxZoom = 20 * (newGridSize / 10);
        }

        // Adjust camera distance based on grid size
        // Larger grids need more distance to see everything
        // Base distance: 15 for 10x10, scale proportionally
        this.cameraDistance = 15 * (newGridSize / 10);

        // Ensure current camera distance doesn't exceed new max zoom
        this.cameraDistance = Math.max(this.minZoom, Math.min(this.maxZoom, this.cameraDistance));

        // Update camera target to center of new grid
        this.cameraTarget.set(newGridSize / 2, 0, newGridSize / 2);
        this.updateCameraPosition();
        
        // Clear and recreate grid base if scene exists
        if (this.scene) {
            // Remove old grid base, grid helper, borders, and posts
            const objectsToRemove = [];
            this.scene.traverse((child) => {
                if (child instanceof THREE.Mesh && 
                    (child.geometry instanceof THREE.PlaneGeometry || 
                     child.geometry instanceof THREE.BoxGeometry ||
                     child.geometry instanceof THREE.CylinderGeometry ||
                     child.geometry instanceof THREE.SphereGeometry)) {
                    // Check if it's part of the grid infrastructure (not a tile)
                    // Border elements and posts are directly added to scene, not in tileMap
                    if (!this.tileMap.has(child.userData.tileId)) {
                        objectsToRemove.push(child);
                    }
                } else if (child instanceof THREE.GridHelper) {
                    objectsToRemove.push(child);
                }
            });
            objectsToRemove.forEach(obj => this.scene.remove(obj));
            
            // Recreate grid base with new size
            this.createGridBase();
        }
        
        console.log(`Grid size updated from ${oldGridSize}x${oldGridSize} to ${newGridSize}x${newGridSize}`);
    }
    
    /**
     * Setup post-processing pipeline with pixelizer effect
     */
    setupPostProcessing() {
        // Only setup if pixelization is enabled
        if (this.pixelSize === null) {
            console.log('Pixelizer disabled - using standard rendering');
            return;
        }
        
        // Create effect composer
        this.composer = new EffectComposer(this.renderer);
        
        // Add render pass
        const renderPass = new RenderPass(this.scene, this.camera);
        this.composer.addPass(renderPass);
        
        // Create custom pixelizer shader
        const PixelizerShader = {
            uniforms: {
                'tDiffuse': { value: null },
                'resolution': { value: new THREE.Vector2(this.container.clientWidth, this.container.clientHeight) },
                'pixelSize': { value: this.pixelSize }
            },
            vertexShader: `
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                uniform sampler2D tDiffuse;
                uniform vec2 resolution;
                uniform float pixelSize;
                varying vec2 vUv;
                
                void main() {
                    // Calculate pixelated coordinates
                    vec2 dxy = pixelSize / resolution;
                    vec2 coord = dxy * floor(vUv / dxy);
                    
                    // Sample the texture at pixelated coordinates
                    gl_FragColor = texture2D(tDiffuse, coord);
                }
            `
        };
        
        // Add pixelizer pass
        this.pixelizerPass = new ShaderPass(PixelizerShader);
        this.pixelizerPass.renderToScreen = true;
        this.composer.addPass(this.pixelizerPass);
        
        console.log('Post-processing pixelizer effect initialized with pixel size:', this.pixelSize);
    }
    
    /**
     * Update pixelizer settings
     * @param {number|null} size - Pixel size (1-20) or null to disable
     */
    setPixelSize(size) {
        const oldPixelSize = this.pixelSize;
        
        // Allow null to disable, or clamp between 1 and 20
        if (size === null) {
            this.pixelSize = null;
        } else {
            this.pixelSize = Math.max(1, Math.min(20, size));
        }
        
        // If toggling between enabled/disabled, need to rebuild post-processing
        const wasEnabled = oldPixelSize !== null;
        const isEnabled = this.pixelSize !== null;
        
        if (wasEnabled !== isEnabled) {
            // State changed - rebuild post-processing pipeline
            if (this.composer) {
                this.composer.dispose();
                this.composer = null;
                this.pixelizerPass = null;
            }
            this.setupPostProcessing();
            console.log(isEnabled ? 'Pixelizer enabled' : 'Pixelizer disabled');
        } else if (this.pixelizerPass && this.pixelSize !== null) {
            // Just update the pixel size value
            this.pixelizerPass.uniforms.pixelSize.value = this.pixelSize;
        }
    }
    
    setupLighting() {
        // Ambient light for overall illumination
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
        this.scene.add(ambientLight);
        
        // Directional light for shadows and depth
        const dirLight = new THREE.DirectionalLight(0xffffff, 1.0);
        dirLight.position.set(10, 20, 10);
        dirLight.castShadow = true;
        dirLight.shadow.camera.left = -20;
        dirLight.shadow.camera.right = 20;
        dirLight.shadow.camera.top = 20;
        dirLight.shadow.camera.bottom = -20;
        dirLight.shadow.mapSize.width = 2048;
        dirLight.shadow.mapSize.height = 2048;
        this.scene.add(dirLight);
        
        // Hemisphere light for natural sky/ground lighting
        const hemiLight = new THREE.HemisphereLight(0x87ceeb, 0x545454, 0.6);
        this.scene.add(hemiLight);
    }
    
    createGridBase() {
        // Create a textured ground plane with subtle pattern
        const planeGeometry = new THREE.PlaneGeometry(this.gridSize, this.gridSize);
        
        // Create a gradient-like effect with custom shader material (optional, using standard for simplicity)
        const planeMaterial = new THREE.MeshStandardMaterial({
            color: 0x3b5249, // Darker green-gray for grass/ground
            roughness: 0.9,
            metalness: 0.0
        });
        const plane = new THREE.Mesh(planeGeometry, planeMaterial);
        plane.rotation.x = -Math.PI / 2;
        plane.position.set(this.gridSize / 2, -0.05, this.gridSize / 2);
        plane.receiveShadow = true;
        this.scene.add(plane);
        
        // Add enhanced grid lines with different colors for center and edges
        const gridHelper = new THREE.GridHelper(
            this.gridSize,
            this.gridSize,
            0x94a3b8, // Lighter color for major grid lines
            0x475569  // Darker color for minor grid lines
        );
        gridHelper.position.set(this.gridSize / 2, 0.001, this.gridSize / 2);
        this.scene.add(gridHelper);
        
        // Add a subtle border around the grid
        this.createGridBorder();
        
        // Add column and row indicators
        this.createGridLabels();
    }
    
    /**
     * Create a decorative border around the grid
     */
    createGridBorder() {
        const borderHeight = 0.15;
        const borderWidth = 0.08;
        const borderColor = 0x334155;
        
        // Create border segments
        const borderMaterial = new THREE.MeshStandardMaterial({
            color: borderColor,
            roughness: 0.7,
            metalness: 0.3
        });
        
        // Top border
        const topBorder = new THREE.Mesh(
            new THREE.BoxGeometry(this.gridSize + borderWidth * 2, borderHeight, borderWidth),
            borderMaterial
        );
        topBorder.position.set(this.gridSize / 2, borderHeight / 2 - 0.05, -borderWidth / 2);
        topBorder.castShadow = true;
        this.scene.add(topBorder);
        
        // Bottom border
        const bottomBorder = new THREE.Mesh(
            new THREE.BoxGeometry(this.gridSize + borderWidth * 2, borderHeight, borderWidth),
            borderMaterial
        );
        bottomBorder.position.set(this.gridSize / 2, borderHeight / 2 - 0.05, this.gridSize + borderWidth / 2);
        bottomBorder.castShadow = true;
        this.scene.add(bottomBorder);
        
        // Left border
        const leftBorder = new THREE.Mesh(
            new THREE.BoxGeometry(borderWidth, borderHeight, this.gridSize),
            borderMaterial
        );
        leftBorder.position.set(-borderWidth / 2, borderHeight / 2 - 0.05, this.gridSize / 2);
        leftBorder.castShadow = true;
        this.scene.add(leftBorder);
        
        // Right border
        const rightBorder = new THREE.Mesh(
            new THREE.BoxGeometry(borderWidth, borderHeight, this.gridSize),
            borderMaterial
        );
        rightBorder.position.set(this.gridSize + borderWidth / 2, borderHeight / 2 - 0.05, this.gridSize / 2);
        rightBorder.castShadow = true;
        this.scene.add(rightBorder);
        
        // Add corner posts for visual interest
        const postGeometry = new THREE.CylinderGeometry(0.08, 0.1, 0.3, 8);
        const postMaterial = new THREE.MeshStandardMaterial({
            color: 0x1e293b,
            roughness: 0.6,
            metalness: 0.4
        });
        
        const corners = [
            [0, 0],
            [this.gridSize, 0],
            [0, this.gridSize],
            [this.gridSize, this.gridSize]
        ];
        
        corners.forEach(([x, z]) => {
            const post = new THREE.Mesh(postGeometry, postMaterial);
            post.position.set(x, 0.1, z);
            post.castShadow = true;
            this.scene.add(post);
            
            // Add a small decorative cap on top
            const capGeometry = new THREE.SphereGeometry(0.1, 8, 8);
            const cap = new THREE.Mesh(capGeometry, postMaterial);
            cap.position.set(x, 0.28, z);
            cap.castShadow = true;
            this.scene.add(cap);
        });
    }
    
    /**
     * Create column (letters) and row (numbers) indicators
     */
    createGridLabels() {
        const labelHeight = 0.1; // Height above ground
        const offset = -0.5; // Distance from grid edge

        // Clear existing labels
        this.clearGridLabels();

        // Column letters (A-J) along the top
        for (let col = 0; col < this.gridSize; col++) {
            const letter = String.fromCharCode(65 + col); // A=65 in ASCII
            const sprite = this.createTextSprite(letter);
            sprite.position.set(col + 0.5, labelHeight, offset);
            this.scene.add(sprite);
            this.gridLabels.push(sprite);
        }

        // Row numbers (1-10) down the left side
        for (let row = 0; row < this.gridSize; row++) {
            const number = (row + 1).toString();
            const sprite = this.createTextSprite(number);
            sprite.position.set(offset, labelHeight, row + 0.5);
            this.scene.add(sprite);
            this.gridLabels.push(sprite);
        }
    }

    /**
     * Clear grid labels
     */
    clearGridLabels() {
        this.gridLabels.forEach(sprite => {
            this.scene.remove(sprite);
            sprite.material.map.dispose();
            sprite.material.dispose();
        });
        this.gridLabels = [];
    }
    
    /**
     * Create a text sprite using canvas
     */
    createTextSprite(text, size = 1) {
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        const fontSize = 128;
        
        canvas.width = 256;
        canvas.height = 256;
        
        // Configure text style
        context.font = `bold ${fontSize}px Arial`;
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        
        // Draw text with outline for better visibility
        context.strokeStyle = '#000000';
        context.lineWidth = 8;
        context.strokeText(text, canvas.width / 2, canvas.height / 2);
        
        context.fillStyle = '#e2e8f0'; // Lighter gray for better visibility
        context.fillText(text, canvas.width / 2, canvas.height / 2);
        
        // Create sprite from canvas
        const texture = new THREE.CanvasTexture(canvas);
        texture.needsUpdate = true;
        
        const spriteMaterial = new THREE.SpriteMaterial({ 
            map: texture,
            transparent: true,
            depthTest: false, // Always render on top
            depthWrite: false
        });
        
        const sprite = new THREE.Sprite(spriteMaterial);

        // Set scale based on camera distance for constant screen size
        this.updateSpriteScale(sprite, size);

        return sprite;
    }

    /**
     * Update sprite scale to maintain constant screen size
     */
    updateSpriteScale(sprite, baseSize = 1) {
        // For orthographic camera, scale is proportional to frustum size
        // We want the sprite to maintain a constant screen size
        const frustumSize = this.cameraDistance * 0.75;
        const scale = baseSize * (frustumSize / 15); // 15 is our base frustum size

        sprite.scale.set(scale, scale, 1);
    }

    /**
     * Update all grid label scales when camera distance changes
     */
    updateAllGridLabelScales() {
        // Update scale for all stored grid label sprites
        this.gridLabels.forEach(sprite => {
            this.updateSpriteScale(sprite, 1);
        });
    }

    /**
     * Create an icon sprite for floating markers
     * @param {string} iconType - Type of icon: 'for-sale', 'closed', 'unoccupied'
     * @param {number} size - Size of the sprite
     */
    createIconSprite(iconType, size = 0.5) {
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        const canvasSize = 256;
        
        canvas.width = canvasSize;
        canvas.height = canvasSize;
        
        // Draw background circle
        const centerX = canvasSize / 2;
        const centerY = canvasSize / 2;
        const radius = canvasSize / 2.5;
        
        // Set background color based on icon type
        let bgColor, symbolColor, symbol;
        
        switch(iconType) {
            case 'for-sale':
                bgColor = '#10b981'; // Green
                symbolColor = '#ffffff';
                symbol = '$'; // Dollar sign
                break;
            case 'closed':
                bgColor = '#ef4444'; // Red
                symbolColor = '#ffffff';
                symbol = '✕'; // X mark
                break;
            case 'unoccupied':
                bgColor = '#f59e0b'; // Orange
                symbolColor = '#ffffff';
                symbol = '⌂'; // House symbol
                break;
            default:
                bgColor = '#6b7280'; // Gray
                symbolColor = '#ffffff';
                symbol = '?';
        }
        
        // Draw outer glow
        const gradient = context.createRadialGradient(centerX, centerY, radius * 0.8, centerX, centerY, radius * 1.2);
        gradient.addColorStop(0, bgColor + 'ff');
        gradient.addColorStop(1, bgColor + '00');
        context.fillStyle = gradient;
        context.fillRect(0, 0, canvasSize, canvasSize);
        
        // Draw main circle
        context.beginPath();
        context.arc(centerX, centerY, radius, 0, Math.PI * 2);
        context.fillStyle = bgColor;
        context.fill();
        
        // Draw border
        context.strokeStyle = '#ffffff';
        context.lineWidth = 6;
        context.stroke();
        
        // Draw symbol
        context.font = `bold ${radius * 1.4}px Arial`;
        context.fillStyle = symbolColor;
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(symbol, centerX, centerY);
        
        // Create sprite from canvas
        const texture = new THREE.CanvasTexture(canvas);
        texture.needsUpdate = true;
        
        const spriteMaterial = new THREE.SpriteMaterial({ 
            map: texture,
            transparent: true,
            depthTest: true,
            depthWrite: false,
            opacity: 0.9
        });
        
        const sprite = new THREE.Sprite(spriteMaterial);
        
        // Set scale based on camera distance
        this.updateSpriteScale(sprite, size);
        
        return sprite;
    }

    /**
     * Update floating icons based on tile state
     * @param {Object} tileData - Tile data object
     */
    updateFloatingIcon(tileData) {
        if (!this.floatingIconsEnabled) return;

        const { id, row, col, isListed, closed, occupiedBy, type } = tileData;
        const tileKey = id;

        // Determine which icon should be shown (priority order)
        let iconType = null;

        if (isListed) {
            iconType = 'for-sale';
        } else if (type === 'store' && closed) {
            iconType = 'closed';
        } else if (type === 'home' && !occupiedBy) {
            iconType = 'unoccupied';
        }

        // Get existing icon if any
        const existingIcon = this.floatingIcons.get(tileKey);

        if (iconType) {
            // Icon should be shown
            if (!existingIcon || existingIcon.type !== iconType) {
                // Remove old icon if it exists
                if (existingIcon) {
                    this.scene.remove(existingIcon.sprite);
                    existingIcon.sprite.material.map.dispose();
                    existingIcon.sprite.material.dispose();
                }

                // Create new icon
                const sprite = this.createIconSprite(iconType, 0.4);
                const baseY = 1.5; // Height above tile
                sprite.position.set(col + 0.5, baseY, row + 0.5);
                this.scene.add(sprite);

                this.floatingIcons.set(tileKey, {
                    sprite: sprite,
                    type: iconType,
                    baseY: baseY,
                    time: 0
                });
            }
        } else {
            // No icon should be shown, remove if exists
            if (existingIcon) {
                this.scene.remove(existingIcon.sprite);
                existingIcon.sprite.material.map.dispose();
                existingIcon.sprite.material.dispose();
                this.floatingIcons.delete(tileKey);
            }
        }
    }

    /**
     * Remove floating icon for a specific tile
     * @param {string} tileKey - Tile identifier
     */
    removeFloatingIcon(tileKey) {
        const icon = this.floatingIcons.get(tileKey);
        if (icon) {
            this.scene.remove(icon.sprite);
            icon.sprite.material.map.dispose();
            icon.sprite.material.dispose();
            this.floatingIcons.delete(tileKey);
        }
    }

    /**
     * Animate all floating icons (called each frame)
     */
    animateFloatingIcons() {
        if (!this.floatingIconsEnabled) return;

        this.iconAnimationTime += 0.02; // Increment animation time

        this.floatingIcons.forEach((iconData, tileKey) => {
            const { sprite, baseY, time } = iconData;

            // Create a unique phase offset for each icon based on its position
            const phaseOffset = (sprite.position.x + sprite.position.z) * 0.5;

            // Floating animation: smooth sine wave
            const floatOffset = Math.sin(this.iconAnimationTime + phaseOffset) * 0.15;
            sprite.position.y = baseY + floatOffset;

            // Slight rotation for visual interest
            sprite.material.rotation = Math.sin(this.iconAnimationTime * 0.5 + phaseOffset) * 0.1;
        });
    }

    /**
     * Update all floating icons when camera distance changes
     */
    updateAllFloatingIconScales() {
        if (!this.floatingIconsEnabled) return;

        this.floatingIcons.forEach((iconData) => {
            this.updateSpriteScale(iconData.sprite, 0.4);
        });
    }

    /**
     * Enable or disable floating icons
     * @param {boolean} enabled - Whether to enable floating icons
     */
    setFloatingIconsEnabled(enabled) {
        if (this.floatingIconsEnabled === enabled) return;

        this.floatingIconsEnabled = enabled;

        if (!enabled) {
            // Clear all existing floating icons
            this.floatingIcons.forEach((iconData) => {
                this.scene.remove(iconData.sprite);
                iconData.sprite.material.map.dispose();
                iconData.sprite.material.dispose();
            });
            this.floatingIcons.clear();
        } else {
            // Re-create floating icons for all existing tiles
            this.tileMap.forEach((mesh, tileId) => {
                const tileData = mesh.userData.tileData;
                if (tileData) {
                    this.updateFloatingIcon(tileData);
                }
            });
        }
    }

    /**
     * Toggle floating icons on/off
     */
    toggleFloatingIcons() {
        this.setFloatingIconsEnabled(!this.floatingIconsEnabled);
    }

    updateCameraPosition() {
        const x = this.cameraTarget.x + Math.cos(this.cameraRotation) * this.cameraDistance * Math.cos(this.cameraElevation);
        const y = this.cameraTarget.y + Math.sin(this.cameraElevation) * this.cameraDistance;
        const z = this.cameraTarget.z + Math.sin(this.cameraRotation) * this.cameraDistance * Math.cos(this.cameraElevation);
        
        this.camera.position.set(x, y, z);
        this.camera.lookAt(this.cameraTarget);
    }

    /**
     * Update smooth camera transitions (lerp towards target destination)
     */
    updateCameraTransition() {
        if (this.cameraTransitioning) {
            // Calculate distance to target
            const distance = this.cameraTarget.distanceTo(this.cameraTargetDestination);
            
            // If we're close enough, snap to final position and stop transitioning
            if (distance < 0.01) {
                this.cameraTarget.copy(this.cameraTargetDestination);
                this.cameraTransitioning = false;
                this.updateCameraPosition();
            } else {
                // Smoothly interpolate towards target using lerp
                this.cameraTarget.lerp(this.cameraTargetDestination, this.cameraTransitionSpeed);
                this.updateCameraPosition();
            }
        }
    }
    
    /**
     * Toggle between bird's eye view and default isometric view
     */
    toggleCameraView() {
        this.isBirdEyeView = !this.isBirdEyeView;
        
        // Center camera on grid
        this.cameraTarget.set(this.gridSize / 2, 0, this.gridSize / 2);
        this.cameraTargetDestination.copy(this.cameraTarget);
        this.cameraTransitioning = false;
        
        if (this.isBirdEyeView) {
            // Switch to bird's eye view
            this.cameraRotation = this.birdEyeCameraRotation;
            this.cameraElevation = this.birdEyeCameraElevation;
        } else {
            // Switch to default isometric view
            this.cameraRotation = this.defaultCameraRotation;
            this.cameraElevation = this.defaultCameraElevation;
        }
        
        this.updateCameraPosition();
    }
    
    /**
     * Create or update a tile in the 3D scene
     */
    async createOrUpdateTile(tileData, ownerColor) {
        const { id, row, col, type, level, ownerId } = tileData;
        const key = id;
        
        // Remove old mesh if it exists - must be done completely before creating new one
        if (this.tileMap.has(key)) {
            const oldMesh = this.tileMap.get(key);
            
            //console.log(`Removing old tile ${key} (${type} level ${level}) from scene`);
            
            // Remove from scene immediately
            this.scene.remove(oldMesh);
            
            // Remove from tileMap immediately to prevent any race conditions
            this.tileMap.delete(key);
            
            // Remove floating icon if exists
            this.removeFloatingIcon(key);
            
            // Clear any highlight state on the old mesh
            if (this.hoveredTile === oldMesh) {
                this.hoveredTile = null;
            }
            if (this.stickyTile === oldMesh) {
                this.stickyTile = null;
            }
            
            // Recursively dispose of all geometries, materials, and textures
            const disposeNode = (node) => {
                if (node.geometry) {
                    node.geometry.dispose();
                }
                if (node.material) {
                    if (Array.isArray(node.material)) {
                        node.material.forEach(mat => {
                            // Dispose of textures
                            if (mat.map) mat.map.dispose();
                            if (mat.normalMap) mat.normalMap.dispose();
                            if (mat.emissiveMap) mat.emissiveMap.dispose();
                            if (mat.aoMap) mat.aoMap.dispose();
                            if (mat.roughnessMap) mat.roughnessMap.dispose();
                            if (mat.metalnessMap) mat.metalnessMap.dispose();
                            mat.dispose();
                        });
                    } else {
                        // Dispose of textures
                        if (node.material.map) node.material.map.dispose();
                        if (node.material.normalMap) node.material.normalMap.dispose();
                        if (node.material.emissiveMap) node.material.emissiveMap.dispose();
                        if (node.material.aoMap) node.material.aoMap.dispose();
                        if (node.material.roughnessMap) node.material.roughnessMap.dispose();
                        if (node.material.metalnessMap) node.material.metalnessMap.dispose();
                        node.material.dispose();
                    }
                }
            };
            
            // Traverse and dispose
            oldMesh.traverse(disposeNode);
            
            // Recursively remove all children
            const removeChildren = (node) => {
                while (node.children.length > 0) {
                    const child = node.children[0];
                    removeChildren(child); // Recursively remove children of children
                    node.remove(child);
                }
            };
            removeChildren(oldMesh);
            
            // Clear userData to prevent any lingering references
            oldMesh.userData = {};
        }
        
        // Create new mesh based on tile type
        const mesh = await this.createTileMesh(tileData, ownerColor);
        mesh.userData = { tileData, id: key };
        mesh.position.set(col + 0.5, 0, row + 0.5);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        
        // Add to scene and map
        this.scene.add(mesh);
        this.tileMap.set(key, mesh);
        
        // Update floating icon based on tile state
        this.updateFloatingIcon(tileData);
        
        //console.log(`Added new tile ${key} (${type} level ${level}) to scene`);
        
        return mesh;
    }
    
    /**
     * Create 3D mesh for a specific tile type
     */
    async createTileMesh(tileData, ownerColor) {
        const { id, type, level = 1, ownerId } = tileData;
        
        // Get or create a persistent seed for this tile
        if (!this.tileDecorationSeeds.has(id)) {
            // Create a seed based on tile ID using hash function for better distribution
            const seedValue = this.hashString(id);
            this.tileDecorationSeeds.set(id, seedValue);
        }
        const tileSeed = this.tileDecorationSeeds.get(id);
        const rng = (offset = 0) => this.seededRandom(tileSeed + offset);
        
        // Base tile (ground) - ALL tiles now have grass
        const baseHeight = 0.05;
        const baseGeometry = new THREE.BoxGeometry(0.95, baseHeight, 0.95);
        
        // All tiles get grass color variations for natural look
        const grassColors = [0x6b8e6f, 0x7a9f7e, 0x5f7d63, 0x698c6d];
        const baseColor = grassColors[Math.floor(rng(0) * grassColors.length)];
        
        const baseMaterial = new THREE.MeshStandardMaterial({
            color: baseColor,
            roughness: 0.7,
            metalness: 0.1
        });
        
        const group = new THREE.Group();
        const base = new THREE.Mesh(baseGeometry, baseMaterial);
        base.position.y = baseHeight / 2;
        group.add(base);
        
        // Add building on top based on type
        if (type === 'home') {
            const building = await this.createHomeBuilding(tileData);
            building.position.y = baseHeight;
            group.add(building);
        } else if (type === 'store') {
            const building = await this.createStoreBuilding(tileData);
            building.position.y = baseHeight;
            group.add(building);
        } else if (type === 'workplace') {
            const building = await this.createWorkplaceBuilding(level);
            building.position.y = baseHeight;
            group.add(building);
        } else if (type === 'apartment') {
            const building = await this.createApartmentBuilding(level);
            building.position.y = baseHeight;
            group.add(building);
        } else if (type.startsWith('city_hall')) {
            const building = await this.createCityHallBuilding(type);
            building.position.y = baseHeight;
            group.add(building);
        } else if (type === 'natural') {
            // Natural tiles get a different appearance (using seed)
            const tree = this.createNaturalDecoration(tileSeed + 1000);
            tree.position.y = baseHeight;
            group.add(tree);
        } else {
            // Empty tiles get random decorations (60% chance, using seed)
            if (rng(999) < 0.6) {
                const decoration = this.createGroundDecoration(tileSeed + 2000);
                decoration.position.y = baseHeight;
                group.add(decoration);
            }
        }
        
        // Add ownership flag if tile is owned by a player (not city/natural)
        if (ownerId && ownerColor && ownerId !== 'city' && ownerId !== 'natural') {
            const flag = this.createOwnershipFlag(ownerColor);
            flag.position.set(0.35, baseHeight, -0.35); // Near the corner of the tile
            group.add(flag);
        }
        
        return group;
    }
    
    /**
     * Create a home building by loading the appropriate level model
     */
    async createHomeBuilding(tileData) {
        const { level = 1, occupiedBy } = tileData;
        
        // Clamp level to 1-5 range for model selection
        const modelLevel = Math.max(1, Math.min(5, level));
        const modelPath = MinuteMogul3DRenderer.getModelPath(`home_${modelLevel}`);
        
        const group = new THREE.Group();
        
        try {
            const model = await this.loadModel(modelPath);
            
            // Calculate bounding box to determine model size
            const box = new THREE.Box3().setFromObject(model);
            const size = new THREE.Vector3();
            box.getSize(size);
            
            // Target size - fit within tile with margin, scale up slightly with level
            const targetSize = 0.4 * (1 + (modelLevel - 1) * 0.1); // 0.4 for level 1, up to 0.56 for level 5
            
            // Calculate scale factor based on the largest horizontal dimension
            const maxDimension = Math.max(size.x, size.z);
            const scaleFactor = maxDimension > 0 ? targetSize / maxDimension : 1;
            
            // Apply uniform scale
            model.scale.set(scaleFactor, scaleFactor, scaleFactor);
            
            // Update matrices to ensure transforms are applied
            model.updateMatrixWorld(true);
            
            // Recalculate bounding box after scaling
            const scaledBox = new THREE.Box3().setFromObject(model);
            const scaledSize = new THREE.Vector3();
            scaledBox.getSize(scaledSize);
            
            // Get the center point and min Y
            const center = new THREE.Vector3();
            scaledBox.getCenter(center);
            const minY = scaledBox.min.y;
            
            // Position the model so it's centered and bottom is at y=0
            model.position.x = -center.x;
            model.position.z = -center.z;
            model.position.y = -minY;
            
            // Ensure model has proper materials and shadows
            model.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                }
            });
            
            group.add(model);
            
            // Add driveway - position based on scaled model size
            const houseSize = Math.max(scaledSize.x, scaledSize.z);
            const driveway = this.createDriveway(houseSize);
            group.add(driveway);
            
            // Add car if occupied
            if (occupiedBy) {
                const car = this.createCar(occupiedBy);
                // Place car along the right side of the house
                car.position.set(houseSize / 2 + 0.09, 0.01, 0);
                car.rotation.y = Math.PI / 2;
                group.add(car);
            }
            
            //console.log(`Home Level ${modelLevel}: size=${houseSize.toFixed(3)}, scale=${scaleFactor.toFixed(3)}`);
            
        } catch (error) {
            console.error(`Failed to load home model for level ${modelLevel}, using fallback geometry`);
            
            // Fallback to simple geometry
            const fallbackSize = 0.4 + (level * 0.05);
            const fallbackHeight = 0.3 + (level * 0.15);
            
            const geometry = new THREE.BoxGeometry(fallbackSize, fallbackHeight, fallbackSize);
        const material = new THREE.MeshStandardMaterial({
            color: this.getLevelColor('home', level),
            roughness: 0.6,
            metalness: 0.2
        });
        
        const building = new THREE.Mesh(geometry, material);
            building.position.y = fallbackHeight / 2;
            building.castShadow = true;
            building.receiveShadow = true;
        group.add(building);
        
        // Add driveway
            const driveway = this.createDriveway(fallbackSize);
        group.add(driveway);
        
        // Add car if occupied
        if (occupiedBy) {
            const car = this.createCar(occupiedBy);
                car.position.set(fallbackSize / 2 + 0.09, 0.01, 0);
                car.rotation.y = Math.PI / 2;
            group.add(car);
            }
        }
        
        return group;
    }
    
    /**
     * Create a driveway for a home
     */
    createDriveway(houseSize) {
        // Driveway is now along the right side of the house, parallel to the house wall (along Z axis)
        const drivewayWidth = 0.25;  // Width along X (out from house)
        const drivewayLength = 0.35; // Length along Z (along house wall)
        const drivewayHeight = 0.02;
        
        const geometry = new THREE.BoxGeometry(drivewayWidth, drivewayHeight, drivewayLength);
        const material = new THREE.MeshStandardMaterial({
            color: 0x4a4a4a,
            roughness: 0.9,
            metalness: 0.1
        });
        
        // Position driveway so it sits flush with the right wall of the house, running along Z
        // X: right edge of house + half driveway width, Z: centered
        const driveway = new THREE.Mesh(geometry, material);
        driveway.position.set(houseSize / 2 + drivewayWidth / 2, drivewayHeight / 2, 0);
        // No rotation needed, as geometry is already aligned along Z
        
        return driveway;
    }
    
    /**
     * Create a simple car with color determined by citizen ID
     */
    createCar(citizenId) {
        const carColors = [
            0xff0000, // Red
            //0x0000ff, // Blue
            0xffff00, // Yellow
            0xff5e00, // Neon Orange
            0xff6600, // Orange
            //0x9900ff, // Purple
            0x00ffff, // Cyan
            0x39ff14, // Neon Green
            0xff00ff, // Neon Magenta
            //0xff1493, // Deep Pink
            //0x333333, // Dark Gray
            0xffffff, // White
            //0x8b0000, // Dark Red
            //0x000080, // Navy
        ];
        
        // Use citizen ID to deterministically select a color
        const colorIndex = this.hashStringToIndex(citizenId, carColors.length);
        const carColor = carColors[colorIndex];
        
        const group = new THREE.Group();
        
        // Car body
        const bodyGeometry = new THREE.BoxGeometry(0.12, 0.06, 0.08);
        const bodyMaterial = new THREE.MeshStandardMaterial({
            color: carColor,
            roughness: 0.4,
            metalness: 0.6
        });
        const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
        body.position.y = 0.03;
        group.add(body);
        
        // Car cabin (top part)
        const cabinGeometry = new THREE.BoxGeometry(0.08, 0.04, 0.07);
        const cabin = new THREE.Mesh(cabinGeometry, bodyMaterial);
        cabin.position.set(0, 0.08, 0);
        group.add(cabin);
        
        // Wheels
        const wheelGeometry = new THREE.CylinderGeometry(0.02, 0.02, 0.015, 8);
        const wheelMaterial = new THREE.MeshStandardMaterial({
            color: 0x1a1a1a,
            roughness: 0.8
        });
        
        const wheelPositions = [
            { x: -0.04, z: -0.035 },
            { x: 0.04, z: -0.035 },
            { x: -0.04, z: 0.035 },
            { x: 0.04, z: 0.035 }
        ];
        
        wheelPositions.forEach(pos => {
            const wheel = new THREE.Mesh(wheelGeometry, wheelMaterial);
            wheel.rotation.z = Math.PI / 2;
            wheel.position.set(pos.x, 0.015, pos.z);
            group.add(wheel);
        });
        
        return group;
    }
    
    /**
     * Hash a string to an index within a range (for consistent color selection)
     */
    hashStringToIndex(str, range) {
        if (!str) return 0;
        
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // Convert to 32-bit integer
        }
        
        return Math.abs(hash) % range;
    }
    
    /**
     * Create a store building by loading the appropriate level model
     */
    async createStoreBuilding(tileData) {
        const { level = 1, closed } = tileData;
        
        // Clamp level to 1-5 range for model selection
        const modelLevel = Math.max(1, Math.min(5, level));
        const modelPath = MinuteMogul3DRenderer.getModelPath(`store_${modelLevel}`);
        
        const group = new THREE.Group();
        
        try {
            const model = await this.loadModel(modelPath);
            
            // Calculate bounding box to determine model size
            const box = new THREE.Box3().setFromObject(model);
            const size = new THREE.Vector3();
            box.getSize(size);
            
            // Target size - fit within tile with margin, scale up slightly with level
            const targetSize = modelLevel === 1 ? 0.3 : 0.5 * (1 + (modelLevel - 1) * 0.1); // 0.3 for level 1, 0.5-0.7 for levels 2-5
            
            // Calculate scale factor based on the largest horizontal dimension
            const maxDimension = Math.max(size.x, size.z);
            const scaleFactor = maxDimension > 0 ? targetSize / maxDimension : 1;
            
            // Apply uniform scale
            model.scale.set(scaleFactor, scaleFactor, scaleFactor);
            
            // Update matrices to ensure transforms are applied
            model.updateMatrixWorld(true);
            
            // Recalculate bounding box after scaling
            const scaledBox = new THREE.Box3().setFromObject(model);
            const scaledSize = new THREE.Vector3();
            scaledBox.getSize(scaledSize);
            
            // Get the center point and min Y
            const center = new THREE.Vector3();
            scaledBox.getCenter(center);
            const minY = scaledBox.min.y;
            
            // Position the model so it's centered and bottom is at y=0
            model.position.x = -center.x;
            model.position.z = -center.z;
            model.position.y = -minY;
            
            // Apply closed store effect - desaturate and darken
            if (closed) {
                model.traverse((child) => {
                    if (child.isMesh && child.material) {
                        child.material.color.multiplyScalar(0.5); // Darken
                        child.material.emissiveIntensity = 0; // Remove any glow
                        child.castShadow = true;
                        child.receiveShadow = true;
                    }
                });
                
                // Add "CLOSED" overlay effect
                const overlaySize = Math.max(scaledSize.x, scaledSize.z) * 0.8;
                const overlayGeometry = new THREE.PlaneGeometry(overlaySize, overlaySize * 0.3);
                const overlayMaterial = new THREE.MeshStandardMaterial({
                    color: 0x000000,
                    transparent: true,
                    opacity: 0.7,
                    side: THREE.DoubleSide
                });
                const overlay = new THREE.Mesh(overlayGeometry, overlayMaterial);
                overlay.position.set(0, scaledSize.y * 0.5, scaledSize.z * 0.5 + 0.02);
                overlay.rotation.y = 0;
                model.add(overlay);
                
                // Add "CLOSED" text indicator (simple red X)
                const xSize = overlaySize * 0.8;
                const xThickness = 0.04;
                const xGeometry = new THREE.BoxGeometry(xSize, xThickness, 0.02);
                const xMaterial = new THREE.MeshStandardMaterial({
                    color: 0xff0000,
                    emissive: 0xff0000,
                    emissiveIntensity: 0.3
                });
                
                const x1 = new THREE.Mesh(xGeometry, xMaterial);
                x1.position.set(0, scaledSize.y * 0.5, scaledSize.z * 0.5 + 0.03);
                x1.rotation.z = Math.PI / 4;
                model.add(x1);
                
                const x2 = new THREE.Mesh(xGeometry, xMaterial);
                x2.position.set(0, scaledSize.y * 0.5, scaledSize.z * 0.5 + 0.03);
                x2.rotation.z = -Math.PI / 4;
                model.add(x2);
            } else {
                // Ensure model has proper materials and shadows for open stores
                model.traverse((child) => {
                    if (child.isMesh) {
                        child.castShadow = true;
                        child.receiveShadow = true;
                    }
                });
            }
            
            group.add(model);
            
            //console.log(`Store Level ${modelLevel} (${closed ? 'CLOSED' : 'OPEN'}): size=${Math.max(scaledSize.x, scaledSize.z).toFixed(3)}, scale=${scaleFactor.toFixed(3)}`);
            
        } catch (error) {
            console.error(`Failed to load store model for level ${modelLevel}, using fallback geometry`);
            
            // Fallback to simple geometry
            const fallbackWidth = 0.5 + (level * 0.05);
            const fallbackHeight = 0.4 + (level * 0.12);
            const fallbackDepth = 0.4 + (level * 0.04);
            
            const geometry = new THREE.BoxGeometry(fallbackWidth, fallbackHeight, fallbackDepth);
            const material = new THREE.MeshStandardMaterial({
                color: closed ? 0x666666 : this.getLevelColor('store', level),
                roughness: 0.5,
                metalness: 0.3
            });
            
            const building = new THREE.Mesh(geometry, material);
            building.position.y = fallbackHeight / 2;
            building.castShadow = true;
            building.receiveShadow = true;
            group.add(building);
        }
        
        return group;
    }
    
    /**
     * Create a workplace building by loading the model for the specified level
     */
    async createWorkplaceBuilding(level) {
        // Load the appropriate workplace model based on level
        const modelPath = MinuteMogul3DRenderer.getModelPath(`workplace_${level}`);
        
        const group = new THREE.Group();
        
        try {
            const model = await this.loadModel(modelPath);
            
            // Calculate bounding box to determine model size
            const box = new THREE.Box3().setFromObject(model);
            const size = new THREE.Vector3();
            box.getSize(size);
            
            // Target size - fit within tile
            const targetSize = 0.6;
            
            // Calculate scale factor based on the largest horizontal dimension
            const maxDimension = Math.max(size.x, size.z);
            const scaleFactor = maxDimension > 0 ? targetSize / maxDimension : 1;
            
            // Apply uniform scale
            model.scale.set(scaleFactor, scaleFactor, scaleFactor);
            
            // Update matrices to ensure transforms are applied
            model.updateMatrixWorld(true);
            
            // Recalculate bounding box after scaling
            const scaledBox = new THREE.Box3().setFromObject(model);
            
            // Get the center point and min Y
            const center = new THREE.Vector3();
            scaledBox.getCenter(center);
            const minY = scaledBox.min.y;
            
            // Position the model so it's centered and bottom is at y=0
            model.position.x = -center.x;
            model.position.z = -center.z;
            model.position.y = -minY;
            
            // Ensure model has proper materials and shadows
            model.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                }
            });
            
            group.add(model);
            
            //console.log(`Workplace: size=${Math.max(scaledSize.x, scaledSize.z).toFixed(3)}, scale=${scaleFactor.toFixed(3)}`);
            
        } catch (error) {
            console.error(`Failed to load workplace level ${level} model, using fallback geometry:`, error);
            
            // Fallback to simple geometry
            const fallbackSize = 0.45 + (level * 0.05);
            const fallbackHeight = 0.5 + (level * 0.2);
            
            const geometry = new THREE.BoxGeometry(fallbackSize, fallbackHeight, fallbackSize);
            const material = new THREE.MeshStandardMaterial({
                color: this.getLevelColor('workplace', level),
                roughness: 0.4,
                metalness: 0.5
            });
            
            const building = new THREE.Mesh(geometry, material);
            building.position.y = fallbackHeight / 2;
            building.castShadow = true;
            building.receiveShadow = true;
            group.add(building);
        }
        
        return group;
    }
    
    /**
     * Create an apartment building by loading the appropriate level model
     */
    async createApartmentBuilding(level) {
        // Clamp level to 1-5 range for model selection
        const modelLevel = Math.max(1, Math.min(5, level));
        const modelPath = MinuteMogul3DRenderer.getModelPath(`apartment_${modelLevel}`);
        
        const group = new THREE.Group();
        
        try {
            const model = await this.loadModel(modelPath);
            
            // Calculate bounding box to determine model size
            const box = new THREE.Box3().setFromObject(model);
            const size = new THREE.Vector3();
            box.getSize(size);
            
            // Target size - apartments are taller, fit within tile
            const targetSize = 0.6 * (1 + (modelLevel - 1) * 0.08); // 0.6 for level 1, up to ~0.79 for level 5
            
            // Calculate scale factor based on the largest horizontal dimension
            const maxDimension = Math.max(size.x, size.z);
            const scaleFactor = maxDimension > 0 ? targetSize / maxDimension : 1;
            
            // Apply uniform scale
            model.scale.set(scaleFactor, scaleFactor, scaleFactor);
            
            // Update matrices to ensure transforms are applied
            model.updateMatrixWorld(true);
            
            // Recalculate bounding box after scaling
            const scaledBox = new THREE.Box3().setFromObject(model);
            
            // Get the center point and min Y
            const center = new THREE.Vector3();
            scaledBox.getCenter(center);
            const minY = scaledBox.min.y;
            
            // Position the model so it's centered and bottom is at y=0
            model.position.x = -center.x;
            model.position.z = -center.z;
            model.position.y = -minY;
            
            // Ensure model has proper materials and shadows
            model.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                }
            });
            
            group.add(model);
            
            //console.log(`Apartment Level ${modelLevel}: scale=${scaleFactor.toFixed(3)}`);
            
        } catch (error) {
            console.error(`Failed to load apartment model for level ${modelLevel}, using fallback geometry`);
            
            // Fallback to simple geometry
            const fallbackHeight = 0.8 + (level * 0.25);
            const fallbackWidth = 0.6;
            const fallbackDepth = 0.5;
            
            const geometry = new THREE.BoxGeometry(fallbackWidth, fallbackHeight, fallbackDepth);
            const material = new THREE.MeshStandardMaterial({
                color: this.getLevelColor('apartment', level),
                roughness: 0.5,
                metalness: 0.4
            });
            
            const building = new THREE.Mesh(geometry, material);
            building.position.y = fallbackHeight / 2;
            building.castShadow = true;
            building.receiveShadow = true;
            group.add(building);
        }
        
        return group;
    }
    
    /**
     * Load a GLTF model from file with caching
     */
    async loadModel(path) {
        // Check cache first
        if (this.modelCache.has(path)) {
            const cached = this.modelCache.get(path);
            return this.deepCloneModel(cached.scene);
        }
        
        // Load model
        return new Promise((resolve, reject) => {
            this.gltfLoader.load(
                path,
                (gltf) => {
                    this.modelCache.set(path, gltf);
                    resolve(this.deepCloneModel(gltf.scene));
                },
                undefined,
                (error) => {
                    console.error(`Error loading model ${path}:`, error);
                    reject(error);
                }
            );
        });
    }
    
    /**
     * Deep clone a model including materials to avoid shared references
     */
    deepCloneModel(model) {
        const cloned = model.clone();
        
        // Clone materials to prevent shared references between instances
        cloned.traverse((child) => {
            if (child.isMesh && child.material) {
                // Handle both single materials and material arrays
                if (Array.isArray(child.material)) {
                    child.material = child.material.map(mat => mat.clone());
                } else {
                    child.material = child.material.clone();
                }
            }
        });
        
        return cloned;
    }
    
    /**
     * Create a city hall building by loading the appropriate tier model
     */
    async createCityHallBuilding(type) {
        // Extract tier from type string (e.g., "city_hall_tier_3" -> 3)
        const tier = type.includes('tier') ? parseInt(type.split('_')[3]) : 1;
        let tierAdjusted = (type.includes('tier') ? parseInt(type.split('_')[3]) : 0) + 1;
        if (tierAdjusted > 5) tierAdjusted = 5;
        
        // Load the appropriate model based on tier
        const modelPath = MinuteMogul3DRenderer.getModelPath(`cityhall_${tierAdjusted}`);
        
        try {
            const model = await this.loadModel(modelPath);
            
            // Calculate bounding box to determine model size
            const box = new THREE.Box3().setFromObject(model);
            const size = new THREE.Vector3();
            box.getSize(size);
            
            // Target size - fit within tile with margin, scale up slightly with tier
            const targetSize = 0.8 * (1 + (tier - 1) * 0.1); // 0.8 for tier 1, up to 1.2 for tier 5
            
            // Calculate scale factor based on the largest dimension
            const maxDimension = Math.max(size.x, size.z); // Use x and z (horizontal dimensions)
            const scaleFactor = maxDimension > 0 ? targetSize / maxDimension : 1;
            
            // Apply uniform scale
            model.scale.set(scaleFactor, scaleFactor, scaleFactor);
            
            // Update matrices to ensure transforms are applied before measuring
            model.updateMatrixWorld(true);
            
            // Recalculate bounding box after scaling to get accurate dimensions
            const scaledBox = new THREE.Box3().setFromObject(model);
            
            // Get the center point and min Y
            const center = new THREE.Vector3();
            scaledBox.getCenter(center);
            const minY = scaledBox.min.y;
            
            // Create a container group for proper positioning
            const container = new THREE.Group();
            
            // Position the model within the container so:
            // - Horizontally centered (x, z)
            // - Bottom sits at y=0 in container's local space
            model.position.x = -center.x;
            model.position.z = -center.z;
            model.position.y = -minY; // Lift model so its bottom is at y=0
            
            // Log for debugging
            //console.log(`City Hall Tier ${tier}: minY=${minY.toFixed(3)}, offset=${(-minY).toFixed(3)}, scale=${scaleFactor.toFixed(3)}`);
            
            // Ensure model has proper materials and shadows
            model.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                }
            });
            
            container.add(model);
            return container;
        } catch (error) {
            console.error(`Failed to load city hall model for tier ${tier}, using fallback geometry`);
            
            // Fallback to simple geometry if model fails to load
            const fallbackGroup = new THREE.Group();
            const geometry = new THREE.BoxGeometry(0.8, 0.6, 0.8);
            const material = new THREE.MeshStandardMaterial({
                color: 0xa0a0a0,
                    roughness: 0.5,
                metalness: 0.3
            });
            const mesh = new THREE.Mesh(geometry, material);
            mesh.position.y = 0.3;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            fallbackGroup.add(mesh);
            
            return fallbackGroup;
        }
    }
    
    /**
     * Hash a string to a number for seed generation
     * Uses a simple but effective hash algorithm for better distribution
     */
    hashString(str) {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // Convert to 32bit integer
        }
        // Make it positive and in a reasonable range
        return Math.abs(hash) % 100000;
    }
    
    /**
     * Seeded random number generator for consistent decorations
     * Uses multiple sine operations for better randomness
     */
    seededRandom(seed) {
        // Use multiple operations to break up patterns
        const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
        return x - Math.floor(x);
    }
    
    /**
     * Create natural decoration (tree/park)
     */
    createNaturalDecoration(seed = Math.random() * 10000) {
        const rng = (offset = 0) => this.seededRandom(seed + offset);
        // For natural type tiles, create a more elaborate park scene
        const group = new THREE.Group();
        
        // Add 1-2 trees
        const treeCount = rng(1) > 0.5 ? 2 : 1;
        for (let i = 0; i < treeCount; i++) {
            const tree = this.createTree(seed + 10 + i * 100);
            tree.position.set(
                (rng(2 + i * 2) - 0.5) * 0.4,
                0,
                (rng(3 + i * 2) - 0.5) * 0.4
            );
            group.add(tree);
        }
        
        // Add 2-4 bushes
        const bushCount = Math.floor(rng(4) * 3) + 2;
        for (let i = 0; i < bushCount; i++) {
            const bush = this.createBush(seed + 500 + i * 100);
            bush.position.set(
                (rng(5 + i * 2) - 0.5) * 0.7,
                0,
                (rng(6 + i * 2) - 0.5) * 0.7
            );
            group.add(bush);
        }
        
        return group;
    }
    
    /**
     * Create a single tree
     */
    createTree(seed = Math.random() * 10000) {
        const rng = (offset = 0) => this.seededRandom(seed + offset);
        const group = new THREE.Group();
        
        // Tree trunk
        const trunkGeometry = new THREE.CylinderGeometry(0.05, 0.08, 0.3, 8);
        const trunkMaterial = new THREE.MeshStandardMaterial({
            color: 0x8b4513,
            roughness: 0.9
        });
        const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
        trunk.position.y = 0.15;
        trunk.castShadow = true;
        group.add(trunk);
        
        // Tree foliage (2-3 spheres for more volume)
        const foliageColors = [0x22c55e, 0x16a34a, 0x15803d];
        const foliageColor = foliageColors[Math.floor(rng(1) * foliageColors.length)];
        
        for (let i = 0; i < 3; i++) {
            const foliageGeometry = new THREE.SphereGeometry(0.15 + rng(2 + i) * 0.1, 8, 8);
            const foliageMaterial = new THREE.MeshStandardMaterial({
                color: foliageColor,
                roughness: 0.8
            });
            const foliage = new THREE.Mesh(foliageGeometry, foliageMaterial);
            foliage.position.set(
                (rng(3 + i * 2) - 0.5) * 0.1,
                0.35 + i * 0.1,
                (rng(4 + i * 2) - 0.5) * 0.1
            );
            foliage.castShadow = true;
            group.add(foliage);
        }
        
        return group;
    }
    
    /**
     * Create a bush
     */
    createBush(seed = Math.random() * 10000) {
        const rng = (offset = 0) => this.seededRandom(seed + offset);
        const group = new THREE.Group();
        const bushColors = [0x22c55e, 0x16a34a, 0x4ade80];
        const bushColor = bushColors[Math.floor(rng(1) * bushColors.length)];
        
        // Create multiple small spheres to form a bush
        const sphereCount = Math.floor(rng(2) * 3) + 2;
        for (let i = 0; i < sphereCount; i++) {
            const geometry = new THREE.SphereGeometry(0.08 + rng(3 + i) * 0.05, 6, 6);
            const material = new THREE.MeshStandardMaterial({
                color: bushColor,
                roughness: 0.9
            });
            const sphere = new THREE.Mesh(geometry, material);
            sphere.position.set(
                (rng(4 + i * 3) - 0.5) * 0.15,
                0.05 + rng(5 + i * 3) * 0.08,
                (rng(6 + i * 3) - 0.5) * 0.15
            );
            sphere.castShadow = true;
            group.add(sphere);
        }
        
        return group;
    }
    
    /**
     * Create a decorative rock
     */
    createRock(seed = Math.random() * 10000) {
        const rng = (offset = 0) => this.seededRandom(seed + offset);
        const group = new THREE.Group();
        const rockColors = [0x78716c, 0x57534e, 0x44403c];
        const rockColor = rockColors[Math.floor(rng(1) * rockColors.length)];
        
        // Create an irregular rock shape
        const geometry = new THREE.DodecahedronGeometry(0.08 + rng(2) * 0.05, 0);
        const material = new THREE.MeshStandardMaterial({
            color: rockColor,
            roughness: 0.95,
            metalness: 0.1
        });
        const rock = new THREE.Mesh(geometry, material);
        rock.position.y = 0.04;
        rock.rotation.set(
            rng(3) * Math.PI,
            rng(4) * Math.PI,
            rng(5) * Math.PI
        );
        rock.castShadow = true;
        group.add(rock);
        
        return group;
    }
    
    /**
     * Create decorative flowers
     */
    createFlowers(seed = Math.random() * 10000) {
        const rng = (offset = 0) => this.seededRandom(seed + offset);
        const group = new THREE.Group();
        const flowerColors = [0xef4444, 0xf59e0b, 0xeab308, 0xec4899, 0xa855f7, 0xffffff];
        
        // Create 3-5 small flowers
        const flowerCount = Math.floor(rng(1) * 3) + 3;
        for (let i = 0; i < flowerCount; i++) {
            // Flower stem (very thin cylinder)
            const stemGeometry = new THREE.CylinderGeometry(0.01, 0.01, 0.1, 4);
            const stemMaterial = new THREE.MeshStandardMaterial({
                color: 0x22c55e,
                roughness: 0.8
            });
            const stem = new THREE.Mesh(stemGeometry, stemMaterial);
            stem.position.set(
                (rng(2 + i * 2) - 0.5) * 0.2,
                0.05,
                (rng(3 + i * 2) - 0.5) * 0.2
            );
            group.add(stem);
            
            // Flower head (small sphere)
            const flowerColor = flowerColors[Math.floor(rng(4 + i) * flowerColors.length)];
            const flowerGeometry = new THREE.SphereGeometry(0.03, 6, 6);
            const flowerMaterial = new THREE.MeshStandardMaterial({
                color: flowerColor,
                roughness: 0.4
            });
            const flower = new THREE.Mesh(flowerGeometry, flowerMaterial);
            flower.position.copy(stem.position);
            flower.position.y = 0.1;
            group.add(flower);
        }
        
        return group;
    }
    
    /**
     * Create a decorative bench (50% smaller)
     */
    createBench(seed = Math.random() * 10000) {
        const group = new THREE.Group();
        const woodColor = 0x8b4513;

        // Bench seat (50% smaller)
        const seatGeometry = new THREE.BoxGeometry(0.2, 0.015, 0.075);
        const seatMaterial = new THREE.MeshStandardMaterial({
            color: woodColor,
            roughness: 0.8
        });
        const seat = new THREE.Mesh(seatGeometry, seatMaterial);
        seat.position.y = 0.05;
        seat.castShadow = true;
        group.add(seat);

        // Bench backrest (50% smaller)
        const backrestGeometry = new THREE.BoxGeometry(0.2, 0.075, 0.015);
        const backrestMaterial = new THREE.MeshStandardMaterial({
            color: woodColor,
            roughness: 0.8
        });
        const backrest = new THREE.Mesh(backrestGeometry, backrestMaterial);
        backrest.position.set(0, 0.075, -0.03);
        backrest.castShadow = true;
        group.add(backrest);

        // Bench legs (4) (50% smaller)
        const legGeometry = new THREE.CylinderGeometry(0.01, 0.01, 0.05, 6);
        const legMaterial = new THREE.MeshStandardMaterial({
            color: 0x57534e,
            roughness: 0.9
        });

        const legPositions = [
            [-0.075, 0.025, 0.025],
            [0.075, 0.025, 0.025],
            [-0.075, 0.025, -0.025],
            [0.075, 0.025, -0.025]
        ];
        
        legPositions.forEach(pos => {
            const leg = new THREE.Mesh(legGeometry, legMaterial);
            leg.position.set(...pos);
            leg.castShadow = true;
            group.add(leg);
        });
        
        return group;
    }
    
    /**
     * Create a simple lamp post
     */
    createLampPost(seed = Math.random() * 10000) {
        const group = new THREE.Group();
        
        // Lamp post pole
        const poleGeometry = new THREE.CylinderGeometry(0.02, 0.025, 0.5, 8);
        const poleMaterial = new THREE.MeshStandardMaterial({
            color: 0x404040,
            roughness: 0.7,
            metalness: 0.6
        });
        const pole = new THREE.Mesh(poleGeometry, poleMaterial);
        pole.position.y = 0.25;
        pole.castShadow = true;
        group.add(pole);
        
        // Lamp head
        const lampGeometry = new THREE.SphereGeometry(0.06, 8, 8);
        const lampMaterial = new THREE.MeshStandardMaterial({
            color: 0xfef3c7,
            roughness: 0.3,
            emissive: 0xfef3c7,
            emissiveIntensity: 0.3
        });
        const lamp = new THREE.Mesh(lampGeometry, lampMaterial);
        lamp.position.y = 0.5;
        group.add(lamp);
        
        return group;
    }
    
    /**
     * Create random ground decoration for empty tiles
     */
    createGroundDecoration(seed = Math.random() * 10000) {
        const rng = (offset = 0) => this.seededRandom(seed + offset);
        const decorationTypes = [
            { type: 'bush', weight: 0.3 },
            { type: 'rock', weight: 0.25 },
            { type: 'flowers', weight: 0.25 },
            { type: 'tree', weight: 0.15 },
            { type: 'bench', weight: 0.03 },
            { type: 'lamp', weight: 0.02 }
        ];
        
        // Select decoration type based on weights
        const random = rng(1);
        let cumulativeWeight = 0;
        let selectedType = 'bush';
        
        for (const decoration of decorationTypes) {
            cumulativeWeight += decoration.weight;
            if (random <= cumulativeWeight) {
                selectedType = decoration.type;
                break;
            }
        }
        
        const group = new THREE.Group();
        
        // Create the selected decoration type
        switch (selectedType) {
            case 'tree':
                group.add(this.createTree(seed + 100));
                break;
            case 'bush':
                // Add 1-2 bushes
                const bushCount = rng(2) > 0.6 ? 2 : 1;
                for (let i = 0; i < bushCount; i++) {
                    const bush = this.createBush(seed + 200 + i * 100);
                    bush.position.set(
                        (rng(3 + i * 2) - 0.5) * 0.4,
                        0,
                        (rng(4 + i * 2) - 0.5) * 0.4
                    );
                    group.add(bush);
                }
                break;
            case 'rock':
                // Add 1-3 rocks
                const rockCount = Math.floor(rng(5) * 3) + 1;
                for (let i = 0; i < rockCount; i++) {
                    const rock = this.createRock(seed + 300 + i * 100);
                    rock.position.set(
                        (rng(6 + i * 2) - 0.5) * 0.5,
                        0,
                        (rng(7 + i * 2) - 0.5) * 0.5
                    );
                    group.add(rock);
                }
                break;
            case 'flowers':
                group.add(this.createFlowers(seed + 400));
                break;
            case 'bench':
                const bench = this.createBench(seed + 500);
                bench.rotation.y = rng(8) * Math.PI * 2;
                group.add(bench);
                break;
            case 'lamp':
                group.add(this.createLampPost(seed + 600));
                break;
        }
        
        return group;
    }
    
    /**
     * Create an ownership flag with player color
     */
    createOwnershipFlag(ownerColor) {
        const group = new THREE.Group();
        
        // Parse the owner color
        const flagColor = this.parseColor(ownerColor) || 0xff0000;
        
        // Flag pole (thin cylinder)
        const poleHeight = 0.45;
        const poleGeometry = new THREE.CylinderGeometry(0.015, 0.015, poleHeight, 8);
        const poleMaterial = new THREE.MeshStandardMaterial({
            color: 0x303030,
            roughness: 0.6,
            metalness: 0.7
        });
        const pole = new THREE.Mesh(poleGeometry, poleMaterial);
        pole.position.y = poleHeight / 2;
        pole.castShadow = true;
        group.add(pole);
        
        // Create 3D triangular pennant flag using custom geometry
        const flagWidth = 0.18;
        const flagHeight = 0.12;
        const flagThickness = 0.008;
        
        // Create a 3D triangular flag shape
        const shape = new THREE.Shape();
        shape.moveTo(0, 0);
        shape.lineTo(0, flagHeight);
        shape.lineTo(flagWidth, flagHeight / 2);
        shape.lineTo(0, 0);
        
        const extrudeSettings = {
            depth: flagThickness,
            bevelEnabled: true,
            bevelThickness: 0.002,
            bevelSize: 0.002,
            bevelSegments: 2
        };
        
        const flagGeometry = new THREE.ExtrudeGeometry(shape, extrudeSettings);
        const flagMaterial = new THREE.MeshStandardMaterial({
            color: flagColor,
            roughness: 0.5,
            metalness: 0.2
        });
        const flag = new THREE.Mesh(flagGeometry, flagMaterial);
        
        // Position flag at top of pole, centered on thickness
        flag.position.set(0.015, poleHeight - flagHeight / 2, -flagThickness / 2);
        flag.castShadow = true;
        flag.receiveShadow = true;
        group.add(flag);
        
        // Add pole top cap (sphere)
        const capGeometry = new THREE.SphereGeometry(0.02, 8, 8);
        const capMaterial = new THREE.MeshStandardMaterial({
            color: 0x202020,
            roughness: 0.4,
            metalness: 0.8
        });
        const cap = new THREE.Mesh(capGeometry, capMaterial);
        cap.position.y = poleHeight;
        cap.castShadow = true;
        group.add(cap);
        
        // Flag base (small sphere)
        const baseGeometry = new THREE.SphereGeometry(0.025, 8, 8);
        const baseMaterial = new THREE.MeshStandardMaterial({
            color: 0x202020,
            roughness: 0.5,
            metalness: 0.8
        });
        const base = new THREE.Mesh(baseGeometry, baseMaterial);
        base.position.y = 0.01;
        base.castShadow = true;
        group.add(base);
        
        return group;
    }
    
    /**
     * Get color based on building type and level
     */
    getLevelColor(type, level) {
        const colors = {
            home: [0xbfdbfe, 0x93c5fd, 0x60a5fa, 0x3b82f6, 0x2563eb],
            store: [0xa7f3d0, 0x6ee7b7, 0x34d399, 0x10b981, 0x059669],
            workplace: [0xfed7aa, 0xfdba74, 0xfb923c, 0xf97316, 0xea580c],
            apartment: [0xc4b5fd, 0xa78bfa, 0x8b5cf6, 0x7c3aed, 0x6d28d9]
        };
        
        const colorArray = colors[type] || colors.home;
        const index = Math.min(level - 1, colorArray.length - 1);
        return colorArray[index];
    }
    
    /**
     * Parse color string to hex number
     */
    parseColor(colorStr) {
        if (!colorStr) return null;
        if (typeof colorStr === 'number') return colorStr;
        
        // Handle hex colors
        if (colorStr.startsWith('#')) {
            return parseInt(colorStr.substring(1), 16);
        }
        
        // Handle rgb/rgba
        const match = colorStr.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        if (match) {
            const r = parseInt(match[1]);
            const g = parseInt(match[2]);
            const b = parseInt(match[3]);
            return (r << 16) | (g << 8) | b;
        }
        
        return null;
    }
    
    /**
     * Render the entire grid from game state
     */
    async renderGrid(gameState, getOwnerColor) {
        const grid = gameState.grid;
        
        // Update grid size if it changed
        if (gameState.gridSize && gameState.gridSize !== this.gridSize) {
            this.setGridSize(gameState.gridSize);
        }

        // Collect all tile update promises
        const tilePromises = [];
        for (let r = 0; r < grid.length; r++) {
            for (let c = 0; c < grid[r].length; c++) {
                const tile = grid[r][c];
                const ownerColor = getOwnerColor(gameState, tile.ownerId);
                tilePromises.push(this.createOrUpdateTile({ ...tile, row: r, col: c }, ownerColor));
            }
        }

        // Wait for all tiles to be created/updated
        await Promise.all(tilePromises);

        // Update sticky tile highlighting if needed
        if (this.stickyTileId) {
            this.tileMap.forEach((mesh, tileId) => {
                if (tileId === this.stickyTileId && mesh !== this.stickyTile) {
                    this.stickyTile = mesh;
                    this.setTileHighlight(mesh, true);
                }
            });
        }

        // Ensure sticky highlighting is maintained after grid update
        this.maintainStickyHighlighting();

        // Update gentrification hotspot effects
        this.updateHotspotEffect(gameState);
    }
    
    /**
     * Clear all tiles from the scene
     */
    clearGrid() {
        this.tileMap.forEach((mesh, key) => {
            this.scene.remove(mesh);
            mesh.traverse((child) => {
                if (child.geometry) child.geometry.dispose();
                if (child.material) {
                    if (Array.isArray(child.material)) {
                        child.material.forEach(mat => mat.dispose());
                    } else {
                        child.material.dispose();
                    }
                }
            });
        });
        this.tileMap.clear();

        // Clear all floating icons
        if (this.floatingIconsEnabled) {
            this.floatingIcons.forEach((iconData) => {
                this.scene.remove(iconData.sprite);
                iconData.sprite.material.map.dispose();
                iconData.sprite.material.dispose();
            });
            this.floatingIcons.clear();
        }

        // Clear sticky tile state
        this.stickyTile = null;
        this.stickyTileId = null;

        // Clear hotspot effects
        this.clearHotspotEffects();
    }
    
    /**
     * Setup event listeners for interaction
     */
    setupEventListeners() {
        const canvas = this.renderer.domElement;
        
        // Prevent context menu on right click - both on canvas and globally
        canvas.addEventListener('contextmenu', (e) => e.preventDefault());
        window.addEventListener('contextmenu', this.onContextMenu.bind(this));
        
        // Mouse events - attach to window for dragging outside canvas
        canvas.addEventListener('mousedown', this.onMouseDown.bind(this));
        canvas.addEventListener('mouseleave', this.onMouseLeave.bind(this));
        window.addEventListener('mousemove', this.onMouseMove.bind(this));
        window.addEventListener('mouseup', this.onMouseUp.bind(this));
        canvas.addEventListener('wheel', this.onWheel.bind(this), { passive: false });
        canvas.addEventListener('click', this.onClick.bind(this));
        
        // Touch events - MUST be non-passive to allow preventDefault
        canvas.addEventListener('touchstart', this.onTouchStart.bind(this), { passive: false });
        window.addEventListener('touchmove', this.onTouchMove.bind(this), { passive: false });
        window.addEventListener('touchend', this.onTouchEnd.bind(this), { passive: false });
        canvas.addEventListener('touchcancel', this.onTouchCancel.bind(this));
        
        // Keyboard events for desktop camera controls
        window.addEventListener('keydown', this.onKeyDown.bind(this));
        window.addEventListener('keyup', this.onKeyUp.bind(this));
        
        // Window resize
        window.addEventListener('resize', this.onWindowResize.bind(this));
    }
    
    /**
     * Mouse leave handler
     */
    onMouseLeave() {
        hideTooltipIfNotSticky();
    }
    /**
     * Get camera's forward vector projected on the ground plane (for panning)
     */
    getCameraForwardVector() {
        // Use camera rotation angle directly to calculate forward vector
        // This is stable at all elevation angles, including bird's-eye view
        // Forward is the direction the camera is facing in the XZ plane
        // Negated to match expected panning direction
        return { 
            x: -Math.cos(this.cameraRotation), 
            z: -Math.sin(this.cameraRotation) 
        };
    }
    
    /**
     * Get camera's right vector on the ground plane (for strafing)
     */
    getCameraRightVector() {
        // Right vector is perpendicular to forward vector (90 degrees clockwise)
        // In 2D (x,z plane): right is forward rotated 90 degrees
        // Negated to match expected panning direction
        return { 
            x: -Math.cos(this.cameraRotation + Math.PI / 2), 
            z: -Math.sin(this.cameraRotation + Math.PI / 2) 
        };
    }
    
    /**
     * Keyboard down handler
     */
    onKeyDown(event) {
        // Don't capture keys if user is typing in an input
        if (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA') {
            return;
        }
        
        this.keysPressed.add(event.key.toLowerCase());
    }
    
    /**
     * Keyboard up handler
     */
    onKeyUp(event) {
        this.keysPressed.delete(event.key.toLowerCase());
    }
    
    /**
     * Process keyboard input for camera controls
     */
    processKeyboardInput() {
        if (this.keysPressed.size === 0) return;
        
        let cameraChanged = false;
        
        // WASD for panning
        // Calculate movement vectors based on camera's current orientation
        // Pan speed is proportional to camera distance (zoom level)
        // Base speed of 0.15 at distance 15, scales proportionally
        const baseDistance = 15;
        const baseSpeed = 0.15;
        const panSpeed = baseSpeed * (this.cameraDistance / baseDistance);
        
        // Get the camera's right and forward vectors in world space
        // These account for both rotation and elevation
        const forward = this.getCameraForwardVector();
        const right = this.getCameraRightVector();
        
        if (this.keysPressed.has('w')) {
            // Move forward (in direction camera is looking, projected on ground plane)
            this.cameraTarget.x += forward.x * panSpeed;
            this.cameraTarget.z += forward.z * panSpeed;
            cameraChanged = true;
        }
        if (this.keysPressed.has('s')) {
            // Move backward
            this.cameraTarget.x -= forward.x * panSpeed;
            this.cameraTarget.z -= forward.z * panSpeed;
            cameraChanged = true;
        }
        if (this.keysPressed.has('a')) {
            // Move left
            this.cameraTarget.x -= right.x * panSpeed;
            this.cameraTarget.z -= right.z * panSpeed;
            cameraChanged = true;
        }
        if (this.keysPressed.has('d')) {
            // Move right
            this.cameraTarget.x += right.x * panSpeed;
            this.cameraTarget.z += right.z * panSpeed;
            cameraChanged = true;
        }
        
        // Clamp camera target to grid bounds
        if (cameraChanged) {
            this.cameraTarget.x = Math.max(0, Math.min(this.gridSize, this.cameraTarget.x));
            this.cameraTarget.z = Math.max(0, Math.min(this.gridSize, this.cameraTarget.z));
            
            // Cancel any ongoing camera transition when manually moving
            this.cameraTransitioning = false;
            this.cameraTargetDestination.copy(this.cameraTarget);
        }
        
        // Q/E for horizontal rotation
        const rotSpeed = this.cameraRotationSpeed;
        if (this.keysPressed.has('q')) {
            this.cameraRotation -= rotSpeed;
            cameraChanged = true;
        }
        if (this.keysPressed.has('e')) {
            this.cameraRotation += rotSpeed;
            cameraChanged = true;
        }
        
        // R/F for vertical rotation (elevation)
        // Elevation limits: 
        // - Minimum: Math.PI / 6 (30 degrees) - not too low to avoid obscuring grid
        // - Maximum: Math.PI / 2.2 (~82 degrees) - near bird's-eye but avoids gimbal lock at 90°
        const minElevation = Math.PI / 6;  // 30 degrees
        const maxElevation = Math.PI / 2.2;  // ~82 degrees (avoids gimbal lock at 90°)
        
        if (this.keysPressed.has('r')) {
            // Increase elevation (look more downward)
            this.cameraElevation += rotSpeed;
            this.cameraElevation = Math.min(maxElevation, this.cameraElevation);
            cameraChanged = true;
        }
        if (this.keysPressed.has('f')) {
            // Decrease elevation (look more horizontal)
            this.cameraElevation -= rotSpeed;
            this.cameraElevation = Math.max(minElevation, this.cameraElevation);
            cameraChanged = true;
        }
        
        // Arrow keys for rotation (alternative to Q/E and R/F)
        if (this.keysPressed.has('arrowleft')) {
            this.cameraRotation -= rotSpeed;
            cameraChanged = true;
        }
        if (this.keysPressed.has('arrowright')) {
            this.cameraRotation += rotSpeed;
            cameraChanged = true;
        }
        if (this.keysPressed.has('arrowup')) {
            // Increase elevation (look more downward)
            this.cameraElevation += rotSpeed;
            this.cameraElevation = Math.min(maxElevation, this.cameraElevation);
            cameraChanged = true;
        }
        if (this.keysPressed.has('arrowdown')) {
            // Decrease elevation (look more horizontal)
            this.cameraElevation -= rotSpeed;
            this.cameraElevation = Math.max(minElevation, this.cameraElevation);
            cameraChanged = true;
        }
        
        if (cameraChanged) {
            this.updateCameraPosition();
        }
    }
    
    /**
     * Context menu handler - prevent menu if we were rotating
     */
    onContextMenu(event) {
        // Prevent context menu if we were rotating (right-click dragging)
        if (this.wasRotating) {
            event.preventDefault();
            return false;
        }
    }
    
    /**
     * Mouse down handler
     */
    onMouseDown(event) {
        this.isMouseDown = true;
        this.mouseDownPos = { x: event.clientX, y: event.clientY };
        this.lastMousePos = { x: event.clientX, y: event.clientY };
        this.wasDragging = false; // Reset drag flag for new interaction
        this.wasRotating = false; // Reset rotation flag for new interaction

        if (event.button === 0) { // Left click - pan
            this.isDragging = true;
            this.isRotating = false;
            
            // Store the world position under the cursor for pan-under-cursor behavior
            this.dragStartWorldPos = this.getWorldPositionUnderCursor(event.clientX, event.clientY);
        } else if (event.button === 2) { // Right click - rotate or toggle camera view
            // Check for double-right-click
            const currentTime = Date.now();
            const timeSinceLastClick = currentTime - this.lastRightClickTime;
            
            if (timeSinceLastClick < this.doubleClickDelay) {
                // Double-right-click detected - toggle camera view
                this.toggleCameraView();
                this.lastRightClickTime = 0; // Reset to prevent triple-click
                event.preventDefault();
                return;
            }
            
            this.lastRightClickTime = currentTime;
            this.isDragging = false;
            this.isRotating = true;
            event.preventDefault(); // Prevent context menu
        }
    }
    
    /**
     * Mouse move handler
     */
    onMouseMove(event) {
        // Check if mouse button is actually down - fix stuck drag state
        if ((this.isDragging || this.isRotating) && !this.isMouseDown) {
            this.isDragging = false;
            this.isRotating = false;
            return;
        }
        
        // Update mouse position for raycasting (only if over canvas)
        const rect = this.renderer.domElement.getBoundingClientRect();
        const overCanvas = event.clientX >= rect.left && event.clientX <= rect.right &&
                          event.clientY >= rect.top && event.clientY <= rect.bottom;
        
        if (overCanvas) {
            this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
            this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
        }
        
        if (this.isDragging) {
            const deltaX = event.clientX - this.lastMousePos.x;
            const deltaY = event.clientY - this.lastMousePos.y;

            // Mark as actually dragging if there's significant movement
            if (Math.abs(deltaX) > 2 || Math.abs(deltaY) > 2) {
                this.wasDragging = true;
            }

            // Pan-under-cursor behavior: adjust camera so the world point stays under cursor
            if (this.dragStartWorldPos) {
                // Get the world position that would currently be under the cursor
                const currentWorldPos = this.getWorldPositionUnderCursor(event.clientX, event.clientY);
                
                if (currentWorldPos) {
                    // Calculate the offset between where we started and where cursor is now pointing
                    const offsetX = this.dragStartWorldPos.x - currentWorldPos.x;
                    const offsetZ = this.dragStartWorldPos.z - currentWorldPos.z;
                    
                    // Apply the offset to camera target
                    this.cameraTarget.x += offsetX;
                    this.cameraTarget.z += offsetZ;
                    
                    // Clamp to grid bounds
                    this.cameraTarget.x = Math.max(0, Math.min(this.gridSize, this.cameraTarget.x));
                    this.cameraTarget.z = Math.max(0, Math.min(this.gridSize, this.cameraTarget.z));
                    
                    // Cancel any ongoing camera transition when manually dragging
                    this.cameraTransitioning = false;
                    this.cameraTargetDestination.copy(this.cameraTarget);
                    
                    this.updateCameraPosition();
                }
            }

            this.lastMousePos = { x: event.clientX, y: event.clientY };
        } else if (this.isRotating) {
            const deltaX = event.clientX - this.lastMousePos.x;
            const deltaY = event.clientY - this.lastMousePos.y;

            // Mark as actually rotating if there's significant movement
            if (Math.abs(deltaX) > 2 || Math.abs(deltaY) > 2) {
                this.wasRotating = true;
            }

            // Mouse sensitivity for rotation
            const mouseSensitivity = 0.005;

            // Get canvas center and check if mouse is above or below it
            const canvasRect = this.renderer.domElement.getBoundingClientRect();
            const canvasCenterY = canvasRect.top + canvasRect.height / 2;
            const isAboveCenter = event.clientY < canvasCenterY;

            // Horizontal movement = rotate around Y axis (reverse direction if below center)
            if (isAboveCenter) {
                this.cameraRotation -= deltaX * mouseSensitivity;
            } else {
                this.cameraRotation += deltaX * mouseSensitivity; // Reverse direction
            }

            // Vertical movement = change elevation (unchanged)
            this.cameraElevation += deltaY * mouseSensitivity;

            // Clamp elevation (avoid gimbal lock at 90°)
            const minElevation = Math.PI / 6;  // 30 degrees
            const maxElevation = Math.PI / 2.2;  // ~82 degrees (avoids gimbal lock)
            this.cameraElevation = Math.max(minElevation, Math.min(maxElevation, this.cameraElevation));

            this.updateCameraPosition();

            this.lastMousePos = { x: event.clientX, y: event.clientY };
        } else if (overCanvas) {
            // Check for hover only when over canvas
            this.checkHover();
        }
    }
    
    /**
     * Mouse up handler
     */
    onMouseUp() {
        this.isMouseDown = false;
        this.isDragging = false;
        this.isRotating = false;
        
        // Clear wasRotating flag after a short delay to allow context menu handler to run first
        setTimeout(() => {
            this.wasRotating = false;
        }, 50);
    }
    
    /**
     * Mouse wheel handler for zooming
     */
    onWheel(event) {
        event.preventDefault();
        
        const zoomSpeed = 0.5;
        // Reversed: scroll down (positive deltaY) = zoom in (decrease distance)
        this.cameraDistance += event.deltaY * 0.01 * zoomSpeed;
        this.cameraDistance = Math.max(this.minZoom, Math.min(this.maxZoom, this.cameraDistance));

        this.updateCameraPosition();

        // Update camera frustum for orthographic
        const aspect = this.container.clientWidth / this.container.clientHeight;
        const frustumSize = this.cameraDistance * 0.75;
        this.camera.left = frustumSize * aspect / -2;
        this.camera.right = frustumSize * aspect / 2;
        this.camera.top = frustumSize / 2;
        this.camera.bottom = frustumSize / -2;
        this.camera.updateProjectionMatrix();

        // Update grid label scales to maintain constant screen size
        this.updateAllGridLabelScales();
        this.updateAllFloatingIconScales();
    }
    
    /**
     * Project 3D world position to screen coordinates
     */
    worldToScreen(worldX, worldY, worldZ) {
        const vector = new THREE.Vector3(worldX, worldY, worldZ);
        vector.project(this.camera);

        // Convert normalized device coordinates to screen space
        const widthHalf = this.container.clientWidth / 2;
        const heightHalf = this.container.clientHeight / 2;

        const rect = this.renderer.domElement.getBoundingClientRect();

        return {
            x: (vector.x * widthHalf) + widthHalf + rect.left,
            y: -(vector.y * heightHalf) + heightHalf + rect.top
        };
    }

    /**
     * Click handler
     */
    onClick(event) {
        // Don't trigger click if user was actually dragging
        if (this.wasDragging) {
            return; // Was dragging, not a click
        }

        const intersectedTile = this.raycastTiles();
        if (intersectedTile && this.onTileClick) {
            const tileData = intersectedTile.userData.tileData;

            // Set target destination for smooth camera transition
            this.cameraTargetDestination.set(tileData.col + 0.5, 0, tileData.row + 0.5);
            this.cameraTransitioning = true;

            // Calculate screen position of the tile after camera move
            // Use a slightly elevated Y position to avoid positioning at ground level
            const screenPos = this.worldToScreen(tileData.col + 0.5, 0.3, tileData.row + 0.5);

            // Create a modified event with updated screen coordinates
            const modifiedEvent = {
                ...event,
                clientX: screenPos.x,
                clientY: screenPos.y,
                screenX: screenPos.x,
                screenY: screenPos.y
            };

            // Call the original click callback with updated coordinates
            this.onTileClick(tileData, modifiedEvent);
        }
    }
    
    /**
     * Touch start handler
     */
    onTouchStart(event) {
        // Prevent default to stop scrolling interference
        if (event.cancelable) {
            event.preventDefault();
        }

        this.touches = Array.from(event.touches);
        this.wasDragging = false; // Reset drag flag for new touch interaction
        
        if (this.touches.length === 1) {
            this.isDragging = true;
            this.lastMousePos = { 
                x: this.touches[0].clientX, 
                y: this.touches[0].clientY 
            };
            
            // Store the world position under the touch for pan-under-cursor behavior
            this.dragStartWorldPos = this.getWorldPositionUnderCursor(this.touches[0].clientX, this.touches[0].clientY);
        } else if (this.touches.length === 2) {
            this.isDragging = false;
            this.isPinching = true;
            const dx = this.touches[0].clientX - this.touches[1].clientX;
            const dy = this.touches[0].clientY - this.touches[1].clientY;
            this.lastTouchDistance = Math.sqrt(dx * dx + dy * dy);
            
            // Store angle between fingers for rotation (Google Maps style)
            this.lastTouchAngle = Math.atan2(dy, dx);
            
            // Store midpoint for potential pan during two-finger gesture
            this.lastTouchMidpoint = {
                x: (this.touches[0].clientX + this.touches[1].clientX) / 2,
                y: (this.touches[0].clientY + this.touches[1].clientY) / 2
            };
        }
    }
    
    /**
     * Touch move handler
     */
    onTouchMove(event) {
        // Only prevent default if over canvas to allow page scrolling elsewhere
        const rect = this.renderer.domElement.getBoundingClientRect();
        const firstTouch = event.touches[0];
        const overCanvas = firstTouch && 
                          firstTouch.clientX >= rect.left && firstTouch.clientX <= rect.right &&
                          firstTouch.clientY >= rect.top && firstTouch.clientY <= rect.bottom;
        
        if (event.cancelable && (this.isDragging || this.isPinching || overCanvas)) {
            event.preventDefault();
        }
        
        this.touches = Array.from(event.touches);
        
        if (this.touches.length === 1 && this.isDragging) {
            const deltaX = this.touches[0].clientX - this.lastMousePos.x;
            const deltaY = this.touches[0].clientY - this.lastMousePos.y;

            // Mark as actually dragging if there's significant movement
            if (Math.abs(deltaX) > 2 || Math.abs(deltaY) > 2) {
                this.wasDragging = true;
            }

            // Pan-under-cursor behavior: adjust camera so the world point stays under touch
            if (this.dragStartWorldPos) {
                // Get the world position that would currently be under the touch
                const currentWorldPos = this.getWorldPositionUnderCursor(this.touches[0].clientX, this.touches[0].clientY);
                
                if (currentWorldPos) {
                    // Calculate the offset between where we started and where touch is now pointing
                    const offsetX = this.dragStartWorldPos.x - currentWorldPos.x;
                    const offsetZ = this.dragStartWorldPos.z - currentWorldPos.z;
                    
                    // Apply the offset to camera target
                    this.cameraTarget.x += offsetX;
                    this.cameraTarget.z += offsetZ;
                    
                    // Clamp to grid bounds
                    this.cameraTarget.x = Math.max(0, Math.min(this.gridSize, this.cameraTarget.x));
                    this.cameraTarget.z = Math.max(0, Math.min(this.gridSize, this.cameraTarget.z));
                    
                    // Cancel any ongoing camera transition when manually dragging
                    this.cameraTransitioning = false;
                    this.cameraTargetDestination.copy(this.cameraTarget);
                    
                    this.updateCameraPosition();
                }
            }
            
            this.lastMousePos = { 
                x: this.touches[0].clientX, 
                y: this.touches[0].clientY 
            };
        } else if (this.touches.length === 2 && this.isPinching) {
            const dx = this.touches[0].clientX - this.touches[1].clientX;
            const dy = this.touches[0].clientY - this.touches[1].clientY;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            // Calculate current angle between the two fingers (Google Maps style)
            const currentAngle = Math.atan2(dy, dx);
            
            // Calculate current midpoint between the two fingers
            const midpoint = {
                x: (this.touches[0].clientX + this.touches[1].clientX) / 2,
                y: (this.touches[0].clientY + this.touches[1].clientY) / 2
            };
            
            // Handle pinch-to-zoom
            const delta = distance - this.lastTouchDistance;
            this.cameraDistance -= delta * 0.05;
            this.cameraDistance = Math.max(this.minZoom, Math.min(this.maxZoom, this.cameraDistance));

            // Handle rotation based on angle change between fingers (Google Maps style)
            if (this.lastTouchAngle !== undefined) {
                let angleDelta = currentAngle - this.lastTouchAngle;
                
                // Handle angle wraparound (from π to -π)
                if (angleDelta > Math.PI) angleDelta -= 2 * Math.PI;
                if (angleDelta < -Math.PI) angleDelta += 2 * Math.PI;
                
                // Apply rotation - negate to match Google Maps direction
                this.cameraRotation -= angleDelta;
            }
            
            // Handle camera angle and pan based on midpoint movement
            if (this.lastTouchMidpoint) {
                const midpointDeltaX = midpoint.x - this.lastTouchMidpoint.x;
                const midpointDeltaY = midpoint.y - this.lastTouchMidpoint.y;
                
                // Vertical movement adjusts camera elevation (tilt up/down) - Google Maps style
                // Sensitivity for elevation control
                const elevationSensitivity = 0.003;
                this.cameraElevation += midpointDeltaY * elevationSensitivity;
                
                // Clamp elevation to reasonable bounds
                const minElevation = Math.PI / 6;  // 30 degrees
                const maxElevation = Math.PI / 2.2;  // ~82 degrees (not quite top-down)
                this.cameraElevation = Math.max(minElevation, Math.min(maxElevation, this.cameraElevation));
                
                // Horizontal movement pans the camera left/right
                if (Math.abs(midpointDeltaX) > 2) {
                    // Calculate zoom-adjusted pan speed
                    const frustumSize = this.cameraDistance * 0.75;
                    const viewportHeight = this.container.clientHeight;
                    const worldUnitsPerPixel = frustumSize / viewportHeight;
                    
                    // Pan the camera using camera-aware right vector (horizontal only)
                    const right = this.getCameraRightVector();
                    
                    // Transform screen-space movement to world-space
                    const moveRight = -midpointDeltaX * worldUnitsPerPixel;
                    
                    this.cameraTarget.x += right.x * moveRight;
                    this.cameraTarget.z += right.z * moveRight;
                    
                    this.cameraTarget.x = Math.max(0, Math.min(this.gridSize, this.cameraTarget.x));
                    this.cameraTarget.z = Math.max(0, Math.min(this.gridSize, this.cameraTarget.z));
                    
                    // Cancel any ongoing camera transition when manually panning
                    this.cameraTransitioning = false;
                    this.cameraTargetDestination.copy(this.cameraTarget);
                }
            }

            this.updateCameraPosition();

            // Update camera frustum
            const aspect = this.container.clientWidth / this.container.clientHeight;
            const frustumSize = this.cameraDistance * 0.75;
            this.camera.left = frustumSize * aspect / -2;
            this.camera.right = frustumSize * aspect / 2;
            this.camera.top = frustumSize / 2;
            this.camera.bottom = frustumSize / -2;
            this.camera.updateProjectionMatrix();

            // Update grid label scales to maintain constant screen size
            this.updateAllGridLabelScales();
            this.updateAllFloatingIconScales();

            this.lastTouchDistance = distance;
            this.lastTouchAngle = currentAngle;
            this.lastTouchMidpoint = midpoint;
        }
    }
    
    /**
     * Touch end handler
     */
    onTouchEnd(event) {
        // Prevent default to stop scrolling interference
        if (event.cancelable) {
            event.preventDefault();
        }
        
        // Handle single tap (only if we weren't dragging much)
        const wasDragging = this.isDragging;
        const changedTouch = event.changedTouches[0];
        
        // Check if this was a tap (not a drag)
        if (wasDragging && this.touches.length === 1 && changedTouch && !this.wasDragging) {
                const rect = this.renderer.domElement.getBoundingClientRect();
                this.mouse.x = ((changedTouch.clientX - rect.left) / rect.width) * 2 - 1;
                this.mouse.y = -((changedTouch.clientY - rect.top) / rect.height) * 2 + 1;

                const intersectedTile = this.raycastTiles();
                if (intersectedTile && this.onTileClick) {
                    const tileData = intersectedTile.userData.tileData;

                    // Move camera to center on the tapped tile
                    this.cameraTarget.set(tileData.col + 0.5, 0, tileData.row + 0.5);
                    this.updateCameraPosition();

                    // Calculate screen position of the tile after camera move
                    const screenPos = this.worldToScreen(tileData.col + 0.5, 0.3, tileData.row + 0.5);

                    // Create a modified event with updated screen coordinates
                    const modifiedEvent = {
                        ...event,
                        clientX: screenPos.x,
                        clientY: screenPos.y,
                        screenX: screenPos.x,
                        screenY: screenPos.y,
                        touches: event.touches,
                        changedTouches: event.changedTouches
                    };

                    // Call the original click callback with updated coordinates
                    this.onTileClick(tileData, modifiedEvent);
                }
        }
        
        this.touches = Array.from(event.touches);
        if (this.touches.length === 0) {
            this.isDragging = false;
            this.isPinching = false;
            this.wasDragging = false; // Reset drag flag when touch ends
            this.lastTouchMidpoint = null; // Reset midpoint tracking
        }
    }
    
    /**
     * Touch cancel handler - cancel drag when touch is interrupted
     */
    onTouchCancel(event) {
        this.isDragging = false;
        this.isPinching = false;
        this.wasDragging = false; // Reset drag flag when touch is cancelled
        this.lastTouchMidpoint = null; // Reset midpoint tracking
        this.touches = [];
    }
    
    /**
     * Check for tile hover
     */
    checkHover() {
        const intersectedTile = this.raycastTiles();
        
        if (intersectedTile !== this.hoveredTile) {
            // Reset previous hover
            if (this.hoveredTile) {
                this.setTileHighlight(this.hoveredTile, false);
            }
            
            this.hoveredTile = intersectedTile;
            
            // Highlight new hover
            if (this.hoveredTile) {
                this.setTileHighlight(this.hoveredTile, true);
                
                if (this.onTileHover) {
                    this.onTileHover(this.hoveredTile.userData.tileData);
                }
            }
        }
    }
    
    /**
     * Raycast to find intersected tiles
     */
    raycastTiles() {
        this.raycaster.setFromCamera(this.mouse, this.camera);
        
        const objects = Array.from(this.tileMap.values());
        const intersects = this.raycaster.intersectObjects(objects, true);
        
        if (intersects.length > 0) {
            // Find the parent group
            let object = intersects[0].object;
            while (object.parent && !object.userData.tileData) {
                object = object.parent;
            }
            return object.userData.tileData ? object : null;
        }
        
        return null;
    }
    
    /**
     * Get world position under cursor by raycasting to ground plane
     * This enables "pan under cursor" behavior where the world point stays under the cursor
     * @param {number} clientX - Screen X coordinate
     * @param {number} clientY - Screen Y coordinate
     * @returns {Object|null} - {x, z} world position or null if no intersection
     */
    getWorldPositionUnderCursor(clientX, clientY) {
        // Convert screen coordinates to normalized device coordinates
        const rect = this.renderer.domElement.getBoundingClientRect();
        const mouseX = ((clientX - rect.left) / rect.width) * 2 - 1;
        const mouseY = -((clientY - rect.top) / rect.height) * 2 + 1;
        
        // Create a raycaster from the mouse position
        const tempMouse = new THREE.Vector2(mouseX, mouseY);
        this.raycaster.setFromCamera(tempMouse, this.camera);
        
        // Create a ground plane at y=0
        const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
        const intersectionPoint = new THREE.Vector3();
        
        // Raycast to the ground plane
        const ray = this.raycaster.ray;
        const didIntersect = ray.intersectPlane(groundPlane, intersectionPoint);
        
        if (didIntersect) {
            return {
                x: intersectionPoint.x,
                z: intersectionPoint.z
            };
        }
        
        return null;
    }
    
    /**
     * Set sticky tile ID for highlighting
     */
    setStickyTileId(stickyTileId) {
        // If the sticky tile ID is changing
        if (this.stickyTileId !== stickyTileId) {
            // Remove highlight from previous sticky tile
            if (this.stickyTile) {
                this.setTileHighlight(this.stickyTile, false);
            }

            this.stickyTileId = stickyTileId;
            this.stickyTile = null;

            // Apply highlight to new sticky tile if it exists
            if (stickyTileId) {
                this.tileMap.forEach((mesh, tileId) => {
                    if (tileId === stickyTileId) {
                        this.stickyTile = mesh;
                        this.setTileHighlight(mesh, true);
                    }
                });
            }
        }
    }

    /**
     * Ensure sticky tile highlighting is maintained
     */
    maintainStickyHighlighting() {
        if (this.stickyTileId && this.stickyTile) {
            // Check if the sticky tile still needs highlighting
            let needsHighlight = false;
            this.stickyTile.traverse((child) => {
                if (child.isMesh && child.material) {
                    const currentEmissive = child.material.emissive.getHexString();
                    const highlightColor = new THREE.Color(0x10b981).getHexString();
                    if (currentEmissive !== highlightColor) {
                        needsHighlight = true;
                    }
                }
            });

            // Re-apply highlighting if needed
            if (needsHighlight) {
                this.setTileHighlight(this.stickyTile, true);
            }
        } else if (this.stickyTileId) {
            // If we have a sticky tile ID but no tile reference, try to find it
            this.tileMap.forEach((mesh, tileId) => {
                if (tileId === this.stickyTileId && mesh !== this.stickyTile) {
                    this.stickyTile = mesh;
                    this.setTileHighlight(mesh, true);
                }
            });
        }
    }

    /**
     * Set highlight on a tile
     */
    setTileHighlight(tile, highlighted) {
        tile.traverse((child) => {
            if (child.isMesh && child.material) {
                if (highlighted) {
                    // Store original emissive properties only if not already stored for this highlight session
                    if (!child.userData.originalEmissive) {
                        // Some materials might not have emissive properties initially, so we need to handle that
                        child.userData.originalEmissive = child.material.emissive ? child.material.emissive.clone() : new THREE.Color(0x000000);
                        child.userData.originalEmissiveIntensity = child.material.emissiveIntensity || 0;
                        child.userData.isHighlighted = true;
                    }

                    // Apply highlight - use different colors for hover vs sticky
                    const isSticky = this.stickyTile && tile === this.stickyTile;
                    child.material.emissive = new THREE.Color(isSticky ? 0x10b981 : 0x3b82f6); // Green for sticky, blue for hover
                    child.material.emissiveIntensity = isSticky ? 0.5 : 0.3; // Stronger for sticky
                } else {
                    // Only restore if this mesh was actually highlighted in the current session
                    if (child.userData.isHighlighted && child.userData.originalEmissive !== undefined) {
                        // Check if the current emissive is a highlight color
                        const currentEmissive = child.material.emissive.getHexString();
                        const highlightColors = [
                            new THREE.Color(0x3b82f6).getHexString(), // Blue (hover)
                            new THREE.Color(0x10b981).getHexString()  // Green (sticky)
                        ];

                        if (highlightColors.includes(currentEmissive)) {
                            // Only restore if the current emissive is one of our highlight colors
                            child.material.emissive.copy(child.userData.originalEmissive);
                            child.material.emissiveIntensity = child.userData.originalEmissiveIntensity;

                            // Clear the stored values to allow fresh storage on next highlight
                            delete child.userData.originalEmissive;
                            delete child.userData.originalEmissiveIntensity;
                            delete child.userData.isHighlighted;
                        }
                    }
                }
            }
        });
    }
    
    /**
     * Set tutorial highlight on a tile (yellow/orange highlight for tutorials)
     */
    setTutorialHighlight(tileId, highlighted) {
        const mesh = this.tileMap.get(tileId);
        if (!mesh) return;
        
        if (highlighted) {
            this.tutorialHighlightedTiles.add(tileId);
            this.tutorialHighlightedMeshes.set(tileId, mesh);
            
            // Apply tutorial highlight
            mesh.traverse((child) => {
                if (child.isMesh && child.material) {
                    // Store original if not already stored
                    if (!child.userData.originalEmissiveTutorial) {
                        child.userData.originalEmissiveTutorial = child.material.emissive ? child.material.emissive.clone() : new THREE.Color(0x000000);
                        child.userData.originalEmissiveIntensityTutorial = child.material.emissiveIntensity || 0;
                        child.userData.isTutorialHighlighted = true;
                    }
                    
                    // Apply yellow/orange tutorial highlight
                    child.material.emissive = new THREE.Color(0xfbbf24); // Amber yellow
                    child.material.emissiveIntensity = 0.6; // Strong highlight
                }
            });
        } else {
            this.tutorialHighlightedTiles.delete(tileId);
            this.tutorialHighlightedMeshes.delete(tileId);
            
            // Remove tutorial highlight
            mesh.traverse((child) => {
                if (child.isMesh && child.material && child.userData.isTutorialHighlighted) {
                    // Check if current emissive is the tutorial highlight color
                    const currentEmissive = child.material.emissive.getHexString();
                    const tutorialColor = new THREE.Color(0xfbbf24).getHexString();
                    
                    if (currentEmissive === tutorialColor) {
                        // Restore original
                        if (child.userData.originalEmissiveTutorial) {
                            child.material.emissive.copy(child.userData.originalEmissiveTutorial);
                            child.material.emissiveIntensity = child.userData.originalEmissiveIntensityTutorial;
                        }
                        
                        // Clear stored values
                        delete child.userData.originalEmissiveTutorial;
                        delete child.userData.originalEmissiveIntensityTutorial;
                        delete child.userData.isTutorialHighlighted;
                    }
                }
            });
        }
    }
    
    /**
     * Clear all tutorial highlights
     */
    clearTutorialHighlights() {
        // Remove highlights from all tutorial-highlighted tiles
        this.tutorialHighlightedTiles.forEach(tileId => {
            this.setTutorialHighlight(tileId, false);
        });
        
        this.tutorialHighlightedTiles.clear();
        this.tutorialHighlightedMeshes.clear();
    }
    
    /**
     * Check if a tile is tutorial-highlighted
     */
    isTileTutorialHighlighted(tileId) {
        return this.tutorialHighlightedTiles.has(tileId);
    }
    
    /**
     * Maintain tutorial highlights after grid updates
     */
    maintainTutorialHighlights() {
        // Re-apply tutorial highlights if tiles were refreshed
        const tilesToReapply = Array.from(this.tutorialHighlightedTiles);
        tilesToReapply.forEach(tileId => {
            const mesh = this.tileMap.get(tileId);
            if (mesh && !this.tutorialHighlightedMeshes.has(tileId)) {
                // Mesh was recreated, need to re-apply highlight
                this.setTutorialHighlight(tileId, false); // Clear old reference
                this.setTutorialHighlight(tileId, true); // Re-apply with new mesh
            }
        });
    }
    
    /**
     * Window resize handler
     */
    onWindowResize() {
        const width = this.container.clientWidth;
        const height = this.container.clientHeight;
        
        const aspect = width / height;
        const frustumSize = this.cameraDistance * 0.75;
        
        this.camera.left = frustumSize * aspect / -2;
        this.camera.right = frustumSize * aspect / 2;
        this.camera.top = frustumSize / 2;
        this.camera.bottom = frustumSize / -2;
        this.camera.updateProjectionMatrix();

        this.renderer.setSize(width, height);
        
        // Update composer size
        if (this.composer) {
            this.composer.setSize(width, height);
        }
        
        // Update pixelizer resolution
        if (this.pixelizerPass) {
            this.pixelizerPass.uniforms.resolution.value.set(width, height);
        }

        // Update grid label scales to maintain constant screen size
        this.updateAllGridLabelScales();
        this.updateAllFloatingIconScales();
    }
    
    /**
     * Animation loop
     */
    animate() {
        requestAnimationFrame(this.animate.bind(this));

        // Process keyboard input for camera controls
        this.processKeyboardInput();

        // Update smooth camera transitions
        this.updateCameraTransition();

        // Maintain sticky tile highlighting
        this.maintainStickyHighlighting();

        // Maintain tutorial tile highlighting
        this.maintainTutorialHighlights();

        // Update hotspot particle effects
        this.animateHotspotEffects();

        // Animate floating icons
        this.animateFloatingIcons();

        // Render with post-processing
        if (this.composer) {
            this.composer.render();
        } else {
            this.renderer.render(this.scene, this.camera);
        }
    }
    
    /**
     * Update gentrification hotspot visual effect
     */
    updateHotspotEffect(gameState) {
        const currentEvent = gameState.currentEvent;
        
        // Check if there's an active hotspot event
        if (currentEvent && currentEvent.type === 'hotspot' && currentEvent.params) {
            const { hotRow, hotCol } = currentEvent.params;
            
            // Check if this is a new hotspot or if it already exists
            const hotspotKey = `${hotRow}-${hotCol}`;
            const alreadyExists = this.hotspotEffects.some(effect => effect.key === hotspotKey);
            
            if (!alreadyExists) {
                // Create new hotspot effect for 2x2 area
                for (let r = hotRow; r < hotRow + 2; r++) {
                    for (let c = hotCol; c < hotCol + 2; c++) {
                        this.createHotspotTileEffect(r, c, hotspotKey);
                    }
                }
            }
        } else {
            // No active hotspot, clear all effects
            this.clearHotspotEffects();
        }
    }
    
    /**
     * Create hotspot effect for a single tile
     */
    createHotspotTileEffect(row, col, hotspotKey) {
        const tileKey = `${row}-${col}`;
        
        // Don't recreate if already exists
        if (this.hotspotOverlays.has(tileKey)) {
            return;
        }
        
        const x = col + 0.5;
        const z = row + 0.5;
        
        // Create glowing blue overlay plane
        const overlayGeometry = new THREE.PlaneGeometry(0.98, 0.98);
        const overlayMaterial = new THREE.MeshBasicMaterial({
            color: 0x00bfff,
            transparent: true,
            opacity: 0.3,
            side: THREE.DoubleSide,
            depthWrite: false
        });
        
        const overlay = new THREE.Mesh(overlayGeometry, overlayMaterial);
        overlay.rotation.x = -Math.PI / 2;
        overlay.position.set(x, 0.15, z);
        this.scene.add(overlay);
        
        this.hotspotOverlays.set(tileKey, overlay);
        
        // Create particle system for sparkles
        const particleCount = 30;
        const particles = [];
        const particleGeometry = new THREE.BufferGeometry();
        const positions = new Float32Array(particleCount * 3);
        
        for (let i = 0; i < particleCount; i++) {
            const particle = {
                x: x + (Math.random() - 0.5) * 0.9,
                y: 0.1 + Math.random() * 1.5,
                z: z + (Math.random() - 0.5) * 0.9,
                velocityY: 0.005 + Math.random() * 0.01,
                phase: Math.random() * Math.PI * 2,
                baseX: x + (Math.random() - 0.5) * 0.9,
                baseZ: z + (Math.random() - 0.5) * 0.9
            };
            
            positions[i * 3] = particle.x;
            positions[i * 3 + 1] = particle.y;
            positions[i * 3 + 2] = particle.z;
            
            particles.push(particle);
        }
        
        particleGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        
        const particleMaterial = new THREE.PointsMaterial({
            color: 0xffffff,
            size: 0.05,
            transparent: true,
            opacity: 0.8,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        
        const particleSystem = new THREE.Points(particleGeometry, particleMaterial);
        this.scene.add(particleSystem);
        
        // Store effect data
        this.hotspotEffects.push({
            key: hotspotKey,
            tileKey: tileKey,
            overlay: overlay,
            overlayMaterial: overlayMaterial,
            particleSystem: particleSystem,
            particles: particles,
            time: 0
        });
    }
    
    /**
     * Animate hotspot effects (called every frame)
     */
    animateHotspotEffects() {
        const deltaTime = 0.016; // Approximate 60fps
        
        for (const effect of this.hotspotEffects) {
            effect.time += deltaTime;
            
            // Pulse the overlay opacity
            const pulseSpeed = 2;
            const pulseAmount = 0.15;
            effect.overlayMaterial.opacity = 0.3 + Math.sin(effect.time * pulseSpeed) * pulseAmount;
            
            // Animate particles
            const positions = effect.particleSystem.geometry.attributes.position.array;
            
            for (let i = 0; i < effect.particles.length; i++) {
                const particle = effect.particles[i];
                
                // Float upward
                particle.y += particle.velocityY;
                
                // Gentle circular motion
                particle.phase += 0.02;
                particle.x = particle.baseX + Math.sin(particle.phase) * 0.05;
                particle.z = particle.baseZ + Math.cos(particle.phase) * 0.05;
                
                // Reset particles that go too high
                if (particle.y > 1.8) {
                    particle.y = 0.1;
                    particle.phase = Math.random() * Math.PI * 2;
                }
                
                // Update buffer
                positions[i * 3] = particle.x;
                positions[i * 3 + 1] = particle.y;
                positions[i * 3 + 2] = particle.z;
            }
            
            effect.particleSystem.geometry.attributes.position.needsUpdate = true;
        }
    }
    
    /**
     * Clear all hotspot effects
     */
    clearHotspotEffects() {
        // Remove all overlays
        this.hotspotOverlays.forEach((overlay) => {
            this.scene.remove(overlay);
            overlay.geometry.dispose();
            overlay.material.dispose();
        });
        this.hotspotOverlays.clear();
        
        // Remove all particle systems
        for (const effect of this.hotspotEffects) {
            this.scene.remove(effect.particleSystem);
            effect.particleSystem.geometry.dispose();
            effect.particleSystem.material.dispose();
        }
        this.hotspotEffects = [];
    }
    
    /**
     * Cleanup
     */
    dispose() {
        this.clearGrid();
        this.clearGridLabels();
        if (this.composer) {
            this.composer.dispose();
        }
        this.renderer.dispose();
        this.container.removeChild(this.renderer.domElement);
    }
}

export default MinuteMogul3DRenderer;
