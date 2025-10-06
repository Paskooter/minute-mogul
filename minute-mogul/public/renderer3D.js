/**
 * Minute Mogul - 3D Isometric Renderer
 * Handles all Three.js rendering, camera controls, and 3D scene management
 */

import * as THREE from 'three';

class MinuteMogul3DRenderer {
    constructor(containerElement) {
        this.container = containerElement;
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();
        
        // Grid and tile objects
        this.gridSize = 10;
        this.tileSize = 1;
        this.tileMap = new Map(); // Maps tile.id to 3D mesh
        this.selectedTile = null;
        this.hoveredTile = null;
        this.gridLabels = []; // Store grid label sprites for scale updates
        
        // Camera controls
        this.cameraDistance = 15; // Closer initial zoom for better view
        this.cameraTarget = new THREE.Vector3(this.gridSize / 2, 0, this.gridSize / 2);
        this.cameraRotation = Math.PI / 4; // 45 degrees
        this.cameraElevation = Math.PI / 3.5; // ~40 degrees
        
        // Interaction state
        this.isDragging = false;
        this.isPinching = false;
        this.isMouseDown = false; // Track actual mouse button state
        this.lastMousePos = { x: 0, y: 0 };
        this.lastTouchDistance = 0;
        this.touches = [];
        
        // Hotspot effect system
        this.hotspotEffects = []; // Array of hotspot effect objects
        this.hotspotOverlays = new Map(); // Maps tile key to overlay mesh
        
        // Callbacks
        this.onTileClick = null;
        this.onTileHover = null;
        
        this.init();
    }
    
    init() {
        try {
            // Create scene
            this.scene = new THREE.Scene();
            this.scene.background = new THREE.Color(0x0f172a); // Match CSS --primary-bg
            this.scene.fog = new THREE.Fog(0x0f172a, 25, 40);
            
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
    
    setupLighting() {
        // Ambient light for overall illumination
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
        this.scene.add(ambientLight);
        
        // Directional light for shadows and depth
        const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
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
        const hemiLight = new THREE.HemisphereLight(0x87ceeb, 0x545454, 0.4);
        this.scene.add(hemiLight);
    }
    
    createGridBase() {
        // Create a plane for the grid base
        const planeGeometry = new THREE.PlaneGeometry(this.gridSize, this.gridSize);
        const planeMaterial = new THREE.MeshStandardMaterial({ 
            color: 0x1e293b,
            roughness: 0.8,
            metalness: 0.2
        });
        const plane = new THREE.Mesh(planeGeometry, planeMaterial);
        plane.rotation.x = -Math.PI / 2;
        plane.position.set(this.gridSize / 2, -0.05, this.gridSize / 2);
        plane.receiveShadow = true;
        this.scene.add(plane);
        
        // Add grid lines
        const gridHelper = new THREE.GridHelper(
            this.gridSize, 
            this.gridSize, 
            0x334155, 
            0x334155
        );
        gridHelper.position.set(this.gridSize / 2, 0, this.gridSize / 2);
        this.scene.add(gridHelper);
        
        // Add column and row indicators
        this.createGridLabels();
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
        
        context.fillStyle = '#94a3b8'; // Light gray color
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

    updateCameraPosition() {
        const x = this.cameraTarget.x + Math.cos(this.cameraRotation) * this.cameraDistance * Math.cos(this.cameraElevation);
        const y = this.cameraTarget.y + Math.sin(this.cameraElevation) * this.cameraDistance;
        const z = this.cameraTarget.z + Math.sin(this.cameraRotation) * this.cameraDistance * Math.cos(this.cameraElevation);
        
        this.camera.position.set(x, y, z);
        this.camera.lookAt(this.cameraTarget);
    }
    
    /**
     * Create or update a tile in the 3D scene
     */
    createOrUpdateTile(tileData, ownerColor) {
        const { id, row, col, type, level, ownerId } = tileData;
        const key = id;
        
        // Remove old mesh if it exists
        if (this.tileMap.has(key)) {
            const oldMesh = this.tileMap.get(key);
            this.scene.remove(oldMesh);
            
            // Properly dispose of all geometries and materials in the group
            oldMesh.traverse((child) => {
                if (child.geometry) {
                    child.geometry.dispose();
                }
                if (child.material) {
                    if (Array.isArray(child.material)) {
                        child.material.forEach(mat => mat.dispose());
                    } else {
                        child.material.dispose();
                    }
                }
            });
        }
        
        // Create new mesh based on tile type
        const mesh = this.createTileMesh(tileData, ownerColor);
        mesh.userData = { tileData, id: key };
        mesh.position.set(col + 0.5, 0, row + 0.5);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        
        this.scene.add(mesh);
        this.tileMap.set(key, mesh);
        
        return mesh;
    }
    
    /**
     * Create 3D mesh for a specific tile type
     */
    createTileMesh(tileData, ownerColor) {
        const { type, level = 1, ownerId } = tileData;
        
        // Base tile (ground)
        const baseHeight = 0.05;
        const baseGeometry = new THREE.BoxGeometry(0.95, baseHeight, 0.95);
        const baseMaterial = new THREE.MeshStandardMaterial({
            color: this.parseColor(ownerColor) || 0xf8fafc,
            roughness: 0.7,
            metalness: 0.1
        });
        
        const group = new THREE.Group();
        const base = new THREE.Mesh(baseGeometry, baseMaterial);
        base.position.y = baseHeight / 2;
        group.add(base);
        
        // Add building on top based on type
        if (type === 'home') {
            const building = this.createHomeBuilding(tileData);
            building.position.y = baseHeight;
            group.add(building);
        } else if (type === 'store') {
            const building = this.createStoreBuilding(tileData);
            building.position.y = baseHeight;
            group.add(building);
        } else if (type === 'workplace') {
            const building = this.createWorkplaceBuilding(level);
            building.position.y = baseHeight;
            group.add(building);
        } else if (type === 'apartment') {
            const building = this.createApartmentBuilding(level);
            building.position.y = baseHeight;
            group.add(building);
        } else if (type.startsWith('city_hall')) {
            const building = this.createCityHallBuilding(type);
            building.position.y = baseHeight;
            group.add(building);
        } else if (type === 'natural') {
            // Natural tiles get a different appearance
            const tree = this.createNaturalDecoration();
            tree.position.y = baseHeight;
            group.add(tree);
        }
        
        return group;
    }
    
    /**
     * Create a home building that scales with level
     */
    createHomeBuilding(tileData) {
        const { level, occupiedBy } = tileData;
        const height = 0.3 + (level * 0.15);
        const size = 0.4 + (level * 0.05);
        
        const geometry = new THREE.BoxGeometry(size, height, size);
        const material = new THREE.MeshStandardMaterial({
            color: this.getLevelColor('home', level),
            roughness: 0.6,
            metalness: 0.2
        });
        
        const building = new THREE.Mesh(geometry, material);
        building.position.y = height / 2;
        
        // Add roof
        const roofGeometry = new THREE.ConeGeometry(size * 0.7, 0.3, 4);
        const roofMaterial = new THREE.MeshStandardMaterial({
            color: 0x8b4513,
            roughness: 0.8
        });
        const roof = new THREE.Mesh(roofGeometry, roofMaterial);
        roof.rotation.y = Math.PI / 4;
        roof.position.y = height + 0.15;
        
        const group = new THREE.Group();
        group.add(building);
        group.add(roof);
        
        // Add driveway
        const driveway = this.createDriveway(size);
        group.add(driveway);
        
        // Add car if occupied
        if (occupiedBy) {
            const car = this.createCar(occupiedBy);
            // Move car & driveway to side of house along the wall, and rotate so they go along the house (not into it)

            // Place car along the right side of the house, oriented parallel to the house wall (along Z axis)
            car.position.set(size / 2 + 0.09, 0.01, 0); // X: at side, Z: centered
            car.rotation.y = Math.PI / 2; // Rotate so car is parallel to house wall (along Z)
            group.add(car);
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
     * Create a store building
     */
    createStoreBuilding(tileData) {
        const { level, closed } = tileData;
        const height = 0.4 + (level * 0.12);
        const width = 0.5 + (level * 0.05);
        const depth = 0.4 + (level * 0.04);
        
        const geometry = new THREE.BoxGeometry(width, height, depth);
        const material = new THREE.MeshStandardMaterial({
            color: this.getLevelColor('store', level),
            roughness: 0.5,
            metalness: 0.3
        });
        
        const building = new THREE.Mesh(geometry, material);
        building.position.y = height / 2;
        
        // Add awning
        const awningGeometry = new THREE.BoxGeometry(width + 0.1, 0.05, 0.15);
        const awningMaterial = new THREE.MeshStandardMaterial({
            color: 0x10b981,
            roughness: 0.9
        });
        const awning = new THREE.Mesh(awningGeometry, awningMaterial);
        awning.position.set(0, 0.15, depth / 2);
        
        // Add large front window
        const windowWidth = width * 0.6;
        const windowHeight = height * 0.4;
        const windowGeometry = new THREE.BoxGeometry(windowWidth, windowHeight, 0.02);
        
        if (closed) {
            // Boarded up window for closed stores
            const boardMaterial = new THREE.MeshStandardMaterial({
                color: 0x654321, // Brown wood color
                roughness: 0.9,
                metalness: 0.1
            });
            const window = new THREE.Mesh(windowGeometry, boardMaterial);
            window.position.set(0, height * 0.35, depth / 2 + 0.01);
            
            // Add boarding planks (X pattern)
            const plankGeometry = new THREE.BoxGeometry(windowWidth * 0.9, 0.03, 0.025);
            const plankMaterial = new THREE.MeshStandardMaterial({
                color: 0x4a3419, // Darker brown
                roughness: 0.95
            });
            
            const plank1 = new THREE.Mesh(plankGeometry, plankMaterial);
            plank1.position.set(0, height * 0.35, depth / 2 + 0.02);
            plank1.rotation.z = Math.PI / 6; // Diagonal
            
            const plank2 = new THREE.Mesh(plankGeometry, plankMaterial);
            plank2.position.set(0, height * 0.35, depth / 2 + 0.02);
            plank2.rotation.z = -Math.PI / 6; // Opposite diagonal
            
            building.add(window);
            building.add(plank1);
            building.add(plank2);
        } else {
            // Clear glass window for open stores
            const windowMaterial = new THREE.MeshStandardMaterial({
                color: 0x87ceeb, // Sky blue tint
                roughness: 0.1,
                metalness: 0.9,
                transparent: true,
                opacity: 0.3
            });
            const window = new THREE.Mesh(windowGeometry, windowMaterial);
            window.position.set(0, height * 0.35, depth / 2 + 0.01);
            building.add(window);
            
            // Add window frame
            /*const frameThickness = 0.015;
            const frameMaterial = new THREE.MeshStandardMaterial({
                color: 0x222222,
                roughness: 0.6
            });
            
            // Horizontal frame divider
            const frameHGeometry = new THREE.BoxGeometry(windowWidth, frameThickness, 0.03);
            const frameH = new THREE.Mesh(frameHGeometry, frameMaterial);
            frameH.position.set(0, height * 0.35, depth / 2 + 0.015);
            building.add(frameH);
            
            // Vertical frame divider
            const frameVGeometry = new THREE.BoxGeometry(frameThickness, windowHeight, 0.03);
            const frameV = new THREE.Mesh(frameVGeometry, frameMaterial);
            frameV.position.set(0, height * 0.35, depth / 2 + 0.015);
            building.add(frameV);*/
        }
        
        // Add "OPEN" sign
        const signWidth = 0.15;
        const signHeight = 0.08;
        const signGeometry = new THREE.BoxGeometry(signWidth, signHeight, 0.02);
        const signMaterial = new THREE.MeshStandardMaterial({
            color: closed ? 0x333333 : 0xff0000, // Dark gray when closed, red when open
            roughness: 0.4,
            metalness: 0.2,
            emissive: closed ? 0x000000 : 0xff0000, // No glow when closed, red glow when open
            emissiveIntensity: closed ? 0 : 0.5
        });
        const sign = new THREE.Mesh(signGeometry, signMaterial);
        sign.position.set(width * 0.3, height * 0.7, depth / 2 + 0.01);
        building.add(sign);
        
        // Add "OPEN" text to sign (simple representation with smaller boxes)
        if (!closed) {
            const letterMaterial = new THREE.MeshStandardMaterial({
                color: 0xffffff,
                emissive: 0xffffff,
                emissiveIntensity: 0.8
            });
            
            // Simple letter representation as small boxes
            const letterSize = 0.015;
            const letterGeometry = new THREE.BoxGeometry(letterSize, letterSize * 1.5, 0.01);
            
            // O
            const oGeometry = new THREE.TorusGeometry(letterSize * 0.6, letterSize * 0.3, 8, 12);
            const o = new THREE.Mesh(oGeometry, letterMaterial);
            o.position.set(width * 0.3 - 0.04, height * 0.7, depth / 2 + 0.025);
            o.rotation.y = Math.PI / 2;
            building.add(o);
            
            // P (as rectangle with smaller rectangle on top)
            const p1 = new THREE.Mesh(letterGeometry, letterMaterial);
            p1.position.set(width * 0.3 - 0.015, height * 0.7, depth / 2 + 0.025);
            building.add(p1);
            
            const pTopGeometry = new THREE.BoxGeometry(letterSize * 0.8, letterSize * 0.6, 0.01);
            const pTop = new THREE.Mesh(pTopGeometry, letterMaterial);
            pTop.position.set(width * 0.3 - 0.008, height * 0.7 + letterSize * 0.5, depth / 2 + 0.025);
            building.add(pTop);
            
            // E
            const e1 = new THREE.Mesh(letterGeometry, letterMaterial);
            e1.position.set(width * 0.3 + 0.01, height * 0.7, depth / 2 + 0.025);
            building.add(e1);
            
            const eBarGeometry = new THREE.BoxGeometry(letterSize * 0.8, letterSize * 0.3, 0.01);
            const eTop = new THREE.Mesh(eBarGeometry, letterMaterial);
            eTop.position.set(width * 0.3 + 0.015, height * 0.7 + letterSize * 0.7, depth / 2 + 0.025);
            building.add(eTop);
            
            const eMid = new THREE.Mesh(eBarGeometry, letterMaterial);
            eMid.position.set(width * 0.3 + 0.015, height * 0.7, depth / 2 + 0.025);
            building.add(eMid);
            
            const eBot = new THREE.Mesh(eBarGeometry, letterMaterial);
            eBot.position.set(width * 0.3 + 0.015, height * 0.7 - letterSize * 0.7, depth / 2 + 0.025);
            building.add(eBot);
            
            // N
            const n1 = new THREE.Mesh(letterGeometry, letterMaterial);
            n1.position.set(width * 0.3 + 0.035, height * 0.7, depth / 2 + 0.025);
            building.add(n1);
            
            const n2 = new THREE.Mesh(letterGeometry, letterMaterial);
            n2.position.set(width * 0.3 + 0.045, height * 0.7, depth / 2 + 0.025);
            building.add(n2);
            
            const nDiagGeometry = new THREE.BoxGeometry(letterSize * 0.5, letterSize * 1.6, 0.01);
            const nDiag = new THREE.Mesh(nDiagGeometry, letterMaterial);
            nDiag.position.set(width * 0.3 + 0.04, height * 0.7, depth / 2 + 0.025);
            nDiag.rotation.z = -Math.PI / 8;
            building.add(nDiag);
        }
        
        const group = new THREE.Group();
        group.add(building);
        group.add(awning);
        
        return group;
    }
    
    /**
     * Create a workplace building
     */
    createWorkplaceBuilding(level) {
        const height = 0.5 + (level * 0.2);
        const size = 0.45 + (level * 0.05);
        
        const geometry = new THREE.BoxGeometry(size, height, size);
        const material = new THREE.MeshStandardMaterial({
            color: this.getLevelColor('workplace', level),
            roughness: 0.4,
            metalness: 0.5
        });
        
        const building = new THREE.Mesh(geometry, material);
        building.position.y = height / 2;
        
        // Add antenna for higher levels
        if (level >= 3) {
            const antennaGeometry = new THREE.CylinderGeometry(0.02, 0.02, 0.3, 8);
            const antennaMaterial = new THREE.MeshStandardMaterial({
                color: 0x888888,
                metalness: 0.8
            });
            const antenna = new THREE.Mesh(antennaGeometry, antennaMaterial);
            antenna.position.y = height + 0.15;
            building.add(antenna);
        }
        
        return building;
    }
    
    /**
     * Create an apartment building
     */
    createApartmentBuilding(level) {
        const height = 0.8 + (level * 0.25);
        const width = 0.6;
        const depth = 0.5;
        
        const geometry = new THREE.BoxGeometry(width, height, depth);
        const material = new THREE.MeshStandardMaterial({
            color: this.getLevelColor('apartment', level),
            roughness: 0.5,
            metalness: 0.4
        });
        
        const building = new THREE.Mesh(geometry, material);
        building.position.y = height / 2;
        
        return building;
    }
    
    /**
     * Create a city hall building
     */
    createCityHallBuilding(type) {
        const tier = type.includes('tier') ? parseInt(type.split('_')[3]) : 0;
        const height = 0.6 + (tier * 0.3);
        const size = 0.7 + (tier * 0.05);
        
        const geometry = new THREE.BoxGeometry(size, height, size);
        const material = new THREE.MeshStandardMaterial({
            color: tier === 0 ? 0xf59e0b : 0x3b82f6,
            roughness: 0.3,
            metalness: 0.6
        });
        
        const building = new THREE.Mesh(geometry, material);
        building.position.y = height / 2;
        
        // Add dome for completed city hall
        if (tier === 5) {
            const domeGeometry = new THREE.SphereGeometry(size * 0.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
            const domeMaterial = new THREE.MeshStandardMaterial({
                color: 0xffd700,
                roughness: 0.2,
                metalness: 0.8
            });
            const dome = new THREE.Mesh(domeGeometry, domeMaterial);
            dome.position.y = height + 0.2;
            building.add(dome);
        }
        
        return building;
    }
    
    /**
     * Create natural decoration (tree/park)
     */
    createNaturalDecoration() {
        const trunkGeometry = new THREE.CylinderGeometry(0.05, 0.08, 0.3, 8);
        const trunkMaterial = new THREE.MeshStandardMaterial({
            color: 0x8b4513,
            roughness: 0.9
        });
        const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
        trunk.position.y = 0.15;
        
        const foliageGeometry = new THREE.SphereGeometry(0.2, 8, 8);
        const foliageMaterial = new THREE.MeshStandardMaterial({
            color: 0x22c55e,
            roughness: 0.8
        });
        const foliage = new THREE.Mesh(foliageGeometry, foliageMaterial);
        foliage.position.y = 0.4;
        
        const group = new THREE.Group();
        group.add(trunk);
        group.add(foliage);
        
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
    renderGrid(gameState, getOwnerColor) {
        const grid = gameState.grid;
        
        for (let r = 0; r < grid.length; r++) {
            for (let c = 0; c < grid[r].length; c++) {
                const tile = grid[r][c];
                const ownerColor = getOwnerColor(gameState, tile.ownerId);
                this.createOrUpdateTile({ ...tile, row: r, col: c }, ownerColor);
            }
        }
        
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
        
        // Clear hotspot effects
        this.clearHotspotEffects();
    }
    
    /**
     * Setup event listeners for interaction
     */
    setupEventListeners() {
        const canvas = this.renderer.domElement;
        
        // Mouse events - attach to window for dragging outside canvas
        canvas.addEventListener('mousedown', this.onMouseDown.bind(this));
        window.addEventListener('mousemove', this.onMouseMove.bind(this));
        window.addEventListener('mouseup', this.onMouseUp.bind(this));
        canvas.addEventListener('wheel', this.onWheel.bind(this), { passive: false });
        canvas.addEventListener('click', this.onClick.bind(this));
        
        // Touch events - MUST be non-passive to allow preventDefault
        canvas.addEventListener('touchstart', this.onTouchStart.bind(this), { passive: false });
        window.addEventListener('touchmove', this.onTouchMove.bind(this), { passive: false });
        window.addEventListener('touchend', this.onTouchEnd.bind(this), { passive: false });
        canvas.addEventListener('touchcancel', this.onTouchCancel.bind(this));
        
        // Window resize
        window.addEventListener('resize', this.onWindowResize.bind(this));
    }
    
    /**
     * Mouse down handler
     */
    onMouseDown(event) {
        if (event.button === 0 || event.button === 2) { // Left or right click
            this.isMouseDown = true;
            this.isDragging = true;
            this.lastMousePos = { x: event.clientX, y: event.clientY };
        }
    }
    
    /**
     * Mouse move handler
     */
    onMouseMove(event) {
        // Check if mouse button is actually down - fix stuck drag state
        if (this.isDragging && !this.isMouseDown) {
            this.isDragging = false;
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
            
            // Calculate zoom-adjusted pan speed
            // The frustum size determines how much world space is visible
            const frustumSize = this.cameraDistance * 0.75;
            const viewportHeight = this.container.clientHeight;
            // Convert screen pixels to world units based on current zoom
            const worldUnitsPerPixel = frustumSize / viewportHeight;
            
            // Pan the camera - adjust for camera rotation
            const cos = Math.cos(this.cameraRotation);
            const sin = Math.sin(this.cameraRotation);
            
            // Transform screen-space movement to world-space based on camera angle
            // Drag right = camera target moves left (shows more of right side)
            this.cameraTarget.x -= (deltaX * cos + deltaY * sin) * worldUnitsPerPixel;
            this.cameraTarget.z -= (-deltaX * sin + deltaY * cos) * worldUnitsPerPixel;
            
            // Clamp to grid bounds
            this.cameraTarget.x = Math.max(0, Math.min(this.gridSize, this.cameraTarget.x));
            this.cameraTarget.z = Math.max(0, Math.min(this.gridSize, this.cameraTarget.z));
            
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
    }
    
    /**
     * Mouse wheel handler for zooming
     */
    onWheel(event) {
        event.preventDefault();
        
        const zoomSpeed = 0.5;
        // Reversed: scroll down (positive deltaY) = zoom in (decrease distance)
        this.cameraDistance += event.deltaY * 0.01 * zoomSpeed;
        this.cameraDistance = Math.max(10, Math.min(35, this.cameraDistance));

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
    }
    
    /**
     * Click handler
     */
    onClick(event) {
        if (Math.abs(event.clientX - this.lastMousePos.x) > 5 || 
            Math.abs(event.clientY - this.lastMousePos.y) > 5) {
            return; // Was dragging, not a click
        }
        
        const intersectedTile = this.raycastTiles();
        if (intersectedTile && this.onTileClick) {
            this.onTileClick(intersectedTile.userData.tileData, event);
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
        
        if (this.touches.length === 1) {
            this.isDragging = true;
            this.lastMousePos = { 
                x: this.touches[0].clientX, 
                y: this.touches[0].clientY 
            };
        } else if (this.touches.length === 2) {
            this.isDragging = false;
            this.isPinching = true;
            const dx = this.touches[0].clientX - this.touches[1].clientX;
            const dy = this.touches[0].clientY - this.touches[1].clientY;
            this.lastTouchDistance = Math.sqrt(dx * dx + dy * dy);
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
            
            // Calculate zoom-adjusted pan speed
            // The frustum size determines how much world space is visible
            const frustumSize = this.cameraDistance * 0.75;
            const viewportHeight = this.container.clientHeight;
            // Convert screen pixels to world units based on current zoom
            const worldUnitsPerPixel = frustumSize / viewportHeight;
            
            // Pan the camera - adjust for camera rotation
            const cos = Math.cos(this.cameraRotation);
            const sin = Math.sin(this.cameraRotation);
            
            // Transform screen-space movement to world-space based on camera angle
            // Drag right = camera target moves left (shows more of right side)
            this.cameraTarget.x -= (deltaX * cos + deltaY * sin) * worldUnitsPerPixel;
            this.cameraTarget.z -= (-deltaX * sin + deltaY * cos) * worldUnitsPerPixel;
            
            this.cameraTarget.x = Math.max(0, Math.min(this.gridSize, this.cameraTarget.x));
            this.cameraTarget.z = Math.max(0, Math.min(this.gridSize, this.cameraTarget.z));
            
            this.updateCameraPosition();
            
            this.lastMousePos = { 
                x: this.touches[0].clientX, 
                y: this.touches[0].clientY 
            };
        } else if (this.touches.length === 2 && this.isPinching) {
            const dx = this.touches[0].clientX - this.touches[1].clientX;
            const dy = this.touches[0].clientY - this.touches[1].clientY;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            const delta = distance - this.lastTouchDistance;
            this.cameraDistance -= delta * 0.05;
            this.cameraDistance = Math.max(10, Math.min(35, this.cameraDistance));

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

            this.lastTouchDistance = distance;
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
        
        // Check if this was a tap (minimal movement)
        if (wasDragging && this.touches.length === 1 && changedTouch) {
            const deltaX = Math.abs(changedTouch.clientX - this.lastMousePos.x);
            const deltaY = Math.abs(changedTouch.clientY - this.lastMousePos.y);
            const wasTap = deltaX < 10 && deltaY < 10;
            
            if (wasTap) {
                const rect = this.renderer.domElement.getBoundingClientRect();
                this.mouse.x = ((changedTouch.clientX - rect.left) / rect.width) * 2 - 1;
                this.mouse.y = -((changedTouch.clientY - rect.top) / rect.height) * 2 + 1;
                
                const intersectedTile = this.raycastTiles();
                if (intersectedTile && this.onTileClick) {
                    this.onTileClick(intersectedTile.userData.tileData, event);
                }
            }
        }
        
        this.touches = Array.from(event.touches);
        if (this.touches.length === 0) {
            this.isDragging = false;
            this.isPinching = false;
        }
    }
    
    /**
     * Touch cancel handler - cancel drag when touch is interrupted
     */
    onTouchCancel(event) {
        this.isDragging = false;
        this.isPinching = false;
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
     * Set highlight on a tile
     */
    setTileHighlight(tile, highlighted) {
        tile.traverse((child) => {
            if (child.isMesh && child.material) {
                if (highlighted) {
                    // Store original emissive properties if not already stored
                    if (!child.userData.originalEmissive) {
                        child.userData.originalEmissive = child.material.emissive.clone();
                        child.userData.originalEmissiveIntensity = child.material.emissiveIntensity;
                    }

                    // Apply highlight
                    child.material.emissive = new THREE.Color(0x3b82f6);
                    child.material.emissiveIntensity = 0.3;
                } else {
                    // Restore original emissive properties if they were stored
                    if (child.userData.originalEmissive !== undefined) {
                        child.material.emissive.copy(child.userData.originalEmissive);
                        child.material.emissiveIntensity = child.userData.originalEmissiveIntensity;
                    } else {
                        // Fallback to no emissive if no original was stored
                        child.material.emissive = new THREE.Color(0x000000);
                        child.material.emissiveIntensity = 0;
                    }
                }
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

        // Update grid label scales to maintain constant screen size
        this.updateAllGridLabelScales();
    }
    
    /**
     * Animation loop
     */
    animate() {
        requestAnimationFrame(this.animate.bind(this));
        
        // Update hotspot particle effects
        this.animateHotspotEffects();
        
        this.renderer.render(this.scene, this.camera);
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
        this.renderer.dispose();
        this.container.removeChild(this.renderer.domElement);
    }
}

export default MinuteMogul3DRenderer;
