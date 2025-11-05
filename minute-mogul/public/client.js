/* global io */

import MinuteMogul3DRenderer from './renderer3D.js';

const socket = io();

// Audio System for UI Sound Effects
class AudioManager {
    constructor() {
        this.sounds = {};
        this.audioContext = null;
        this.masterVolume = 0.3;
        this.isEnabled = true;
        this.isLoading = false;
        this.loadedCount = 0;
        this.totalCount = 0;

        // Initialize sounds asynchronously
        this.initializeSounds();
    }

    async initializeSounds() {
        try {
            await this.loadSounds();
        } catch (error) {
            console.error('Failed to initialize audio system:', error);
        }
    }

    async loadSounds() {
        // List of all available sound files
        const soundFiles = [
            'click1.ogg', 'click2.ogg', 'click3.ogg', 'click4.ogg', 'click5.ogg',
            'rollover1.ogg', 'rollover2.ogg', 'rollover3.ogg', 'rollover4.ogg', 'rollover5.ogg', 'rollover6.ogg',
            'switch1.ogg', 'switch2.ogg', 'switch3.ogg', 'switch4.ogg', 'switch5.ogg',
            'switch6.ogg', 'switch7.ogg', 'switch8.ogg', 'switch9.ogg', 'switch10.ogg',
            'switch11.ogg', 'switch12.ogg', 'switch13.ogg', 'switch14.ogg', 'switch15.ogg',
            'switch16.ogg', 'switch17.ogg', 'switch18.ogg', 'switch19.ogg', 'switch20.ogg',
            'switch21.ogg', 'switch22.ogg', 'switch23.ogg', 'switch24.ogg', 'switch25.ogg',
            'switch26.ogg', 'switch27.ogg', 'switch28.ogg', 'switch29.ogg', 'switch30.ogg',
            'switch31.ogg', 'switch32.ogg', 'switch33.ogg', 'switch34.ogg', 'switch35.ogg',
            'switch36.ogg', 'switch37.ogg', 'switch38.ogg',
            'mouseclick1.ogg', 'mouserelease1.ogg'
        ];

        this.isLoading = true;
        this.loadedCount = 0;
        this.totalCount = soundFiles.length;

        console.log(`Loading ${this.totalCount} audio files...`);

        // Load all sounds concurrently
        const loadPromises = soundFiles.map(sound => this.loadSingleSound(sound));

        try {
            await Promise.all(loadPromises);
            this.isLoading = false;
            console.log(`All ${this.totalCount} audio files loaded successfully`);
        } catch (error) {
            this.isLoading = false;
            console.error('Error loading audio files:', error);
        }
    }

    async loadSingleSound(soundFileName) {
        return new Promise((resolve, reject) => {
            try {
                const audio = new Audio(`/audio/${soundFileName}`);
                audio.volume = this.masterVolume;
                audio.preload = 'auto';

                // Add event listeners for load states
                audio.addEventListener('canplaythrough', () => {
                    this.sounds[soundFileName] = audio;
                    this.loadedCount++;
                    console.log(`Loaded sound: ${soundFileName} (${this.loadedCount}/${this.totalCount})`);
                    resolve(audio);
                });

                audio.addEventListener('error', (error) => {
                    console.warn(`Failed to load sound: ${soundFileName}`, error);
                    this.loadedCount++;
                    reject(new Error(`Failed to load ${soundFileName}`));
                });

                // Start loading
                audio.load();

            } catch (error) {
                console.warn(`Failed to create audio object for: ${soundFileName}`, error);
                reject(error);
            }
        });
    }

    play(soundName, volume = 1.0) {
        if (!this.isEnabled || !this.isReady()) return;

        const sound = this.sounds[soundName];
        if (sound) {
            // Create a new audio instance to allow overlapping sounds
            const audioClone = sound.cloneNode();
            audioClone.volume = Math.min(this.masterVolume * volume, 1.0);
            audioClone.play().catch(error => {
                console.warn(`Failed to play sound: ${soundName}`, error);
            });
        } else {
            console.warn(`Sound not found or not loaded: ${soundName}`);
        }
    }

    playRandom(soundsArray, volume = 1.0) {
        if (!this.isEnabled || !this.isReady() || soundsArray.length === 0) return;

        const randomSound = soundsArray[Math.floor(Math.random() * soundsArray.length)];
        this.play(randomSound, volume);
    }

    playSound(sfxType, number, volume = 1.0) {
        if (!this.isEnabled || !this.isReady()) return;

        const soundName = `${sfxType}${number}.ogg`;
        this.play(soundName, volume);
    }

    setMasterVolume(volume) {
        this.masterVolume = Math.max(0, Math.min(1, volume));
        Object.values(this.sounds).forEach(sound => {
            sound.volume = this.masterVolume;
        });
    }

    toggle() {
        this.isEnabled = !this.isEnabled;
        return this.isEnabled;
    }

    isReady() {
        return !this.isLoading && this.loadedCount === this.totalCount && this.totalCount > 0;
    }

    getLoadingProgress() {
        if (this.totalCount === 0) return 1;
        return this.loadedCount / this.totalCount;
    }
}

// Initialize audio manager
const audioManager = new AudioManager();

// Google Analytics tracking utilities
class GATracker {
    constructor() {
        this.playerId = null;
        this.roomId = null;
        this.gameMode = null;
        this.sessionStart = Date.now();
        this.gameStartTime = null;
    }

    // Track page views and sessions
    trackPageView(pageName, additionalParams = {}) {
        if (typeof gtag === 'function') {
            gtag('event', 'page_view', {
                page_title: pageName,
                player_id: this.playerId,
                room_id: this.roomId,
                game_mode: this.gameMode,
                session_duration: Math.floor((Date.now() - this.sessionStart) / 1000),
                ...additionalParams
            });
        }
    }

    // Track user identification
    setUserProperties(playerId, roomId = null, gameMode = null) {
        this.playerId = playerId;
        this.roomId = roomId;
        this.gameMode = gameMode;

        if (typeof gtag === 'function') {
            gtag('config', 'GA_MEASUREMENT_ID', {
                'custom_map': {
                    'dimension1': 'player_id',
                    'dimension2': 'room_id',
                    'dimension3': 'game_mode'
                },
                'user_properties': {
                    player_id: playerId,
                    room_id: roomId,
                    game_mode: gameMode
                }
            });
        }
    }

    // Track game events
    trackGameEvent(eventName, parameters = {}) {
        if (typeof gtag === 'function') {
            gtag('event', eventName, {
                player_id: this.playerId,
                room_id: this.roomId,
                game_mode: this.gameMode,
                game_duration: this.gameStartTime ? Math.floor((Date.now() - this.gameStartTime) / 1000) : null,
                ...parameters
            });
        }
    }

    // Track building/construction actions
    trackBuildingAction(action, buildingType, cost, tileId) {
        this.trackGameEvent('building_action', {
            event_category: 'building',
            action: action,
            building_type: buildingType,
            cost: cost,
            tile_id: tileId
        });
    }

    // Track marketplace transactions
    trackMarketplaceTransaction(action, propertyType, price, quantity = 1) {
        this.trackGameEvent('marketplace_transaction', {
            event_category: 'marketplace',
            action: action,
            property_type: propertyType,
            price: price,
            quantity: quantity
        });
    }

    // Track chat activity
    trackChatMessage(messageLength, isRoomChat = true) {
        this.trackGameEvent('chat_message', {
            event_category: 'social',
            message_length: messageLength,
            chat_type: isRoomChat ? 'room_chat' : 'waiting_room_chat'
        });
    }

    // Track tutorial interactions
    trackTutorialAction(action, step = null) {
        this.trackGameEvent('tutorial_interaction', {
            event_category: 'tutorial',
            action: action,
            tutorial_step: step
        });
    }

    // Track game lifecycle events
    trackGameLifecycle(event, details = {}) {
        this.trackGameEvent('game_lifecycle', {
            event_category: 'game',
            lifecycle_event: event,
            ...details
        });
    }

    // Track economic events
    trackEconomicEvent(event, amount, propertyType = null) {
        this.trackGameEvent('economic_event', {
            event_category: 'economy',
            economic_event: event,
            amount: amount,
            property_type: propertyType
        });
    }
}

// Initialize GA tracker
const gaTracker = new GATracker();

// Helper function to add sound effects to buttons
function addButtonSounds(button, clickSound = 'click', clickNumber = 1, rolloverSound = 'rollover', rolloverNumber = 1) {
    button.addEventListener('click', () => {
        audioManager.playSound(clickSound, clickNumber);
    });
    button.addEventListener('mouseover', () => {
        audioManager.playSound(rolloverSound, rolloverNumber, 0.2);
    });
}

// Network latency measurement
function measureLatency() {
    const startTime = Date.now();
    socket.emit('ping', { clientTime: startTime });
}

function updateLatencyStats(latency) {
    latencySamples.push(latency);
    if (latencySamples.length > 10) {
        latencySamples.shift(); // Keep only last 10 samples
    }
    // Use median of recent samples for more stable estimate
    const sorted = [...latencySamples].sort((a, b) => a - b);
    networkLatency = sorted[Math.floor(sorted.length / 2)];
}

// Listen for pong responses to measure latency
socket.on('pong', (data) => {
    const now = Date.now();
    const latency = now - data.clientTime;
    updateLatencyStats(latency);

    // Update server time offset
    const serverTime = data.serverTime || now;
    timeOffset = serverTime - now + (latency / 2); // Account for half the round trip
    lastServerTime = serverTime;
});

// Start periodic latency measurements
setInterval(measureLatency, 5000); // Measure every 5 seconds

// Time drift correction - adjust time offset based on server responses
function adjustTimeDrift() {
    if (latencySamples.length >= 3) {
        // Calculate average latency
        const avgLatency = latencySamples.reduce((sum, lat) => sum + lat, 0) / latencySamples.length;

        // If we have consistent latency measurements, we can detect clock drift
        // For now, we'll use a simple approach: gradually adjust timeOffset
        // if it seems consistently off by more than our average latency
        const driftThreshold = avgLatency * 2;

        // This is a simplified drift correction - in production you might want
        // more sophisticated algorithms like NTP-style synchronization
        if (Math.abs(timeOffset) > driftThreshold && lastServerTime > 0) {
            // Gradually adjust the time offset to prevent jarring corrections
            const adjustmentFactor = 0.1; // Adjust by 10% of the difference
            timeOffset = timeOffset * (1 - adjustmentFactor);
        }
    }
}

// Run drift correction every 30 seconds
setInterval(adjustTimeDrift, 30000);

// Debug System - Only active when server has DEBUG=TRUE
const DEBUG = {
    enabled: false,
    gameState() {
        return currentState;
    },
    
    // Initialize debug system
    init() {
        // Check if debug mode is enabled by sending a test command
        socket.emit('debug_getInfo');
        
        // Listen for debug responses
        socket.on('debugResponse', (response) => {
            if (response.success) {
                this.enabled = true;
                console.log(`🐛 [DEBUG] ${response.message}`);
                if (response.data) {
                    console.table(response.data);
                }
            } else {
                console.error(`❌ [DEBUG] ${response.message}`);
            }
        });
        
        // Only setup debug commands if we get a successful response
        setTimeout(() => {
            if (this.enabled) {
                this.setupCommands();
                console.log(`
🐛 DEBUG MODE ENABLED 🐛
Available commands:
- debug.money(amount)          Add money to your account
- debug.setMoney(amount)       Set your money to exact amount
- debug.advanceDay()           Force advance to next day
- debug.addCivic(amount)       Add civic standing
- debug.info()                 Show game state info
- debug.spawnCitizens(count)   Spawn new citizens
- debug.startEvent(type, days) Start an event (boom, recession, hotspot)
- debug.stopEvent()            Stop current event
- debug.getCurrentEvent()      Show current event info
- debug.help()                 Show this help message
                `);
            }
        }, 100);
    },
    
    // Setup debug commands on window object
    setupCommands() {
        window.debug = {
            money: (amount = 1000) => {
                socket.emit('debug_addMoney', { amount: parseInt(amount) });
                console.log(`💰 Adding $${parseInt(amount).toLocaleString()} to your account...`);
            },
            
            setMoney: (amount = 10000) => {
                socket.emit('debug_setMoney', { amount: parseInt(amount) });
                console.log(`💰 Setting money to $${parseInt(amount).toLocaleString()}...`);
            },
            
            advanceDay: () => {
                socket.emit('debug_advanceDay');
                console.log('📅 Advancing to next day...');
            },
            
            addCivic: (amount = 100) => {
                socket.emit('debug_addCivicStanding', { amount: parseInt(amount) });
                console.log(`🏛️ Adding ${parseInt(amount)} civic standing...`);
            },
            
            info: () => {
                socket.emit('debug_getInfo');
                console.log('📊 Retrieving game state info...');
            },
            
            spawnCitizens: (count = 5) => {
                socket.emit('debug_spawnCitizens', { count: parseInt(count) });
                console.log(`👥 Spawning ${parseInt(count)} new citizens...`);
            },

            startEvent: (eventType = 'boom', duration = 3) => {
                const validTypes = ['boom', 'recession', 'hotspot'];
                if (!validTypes.includes(eventType)) {
                    console.error(`❌ Invalid event type. Valid types: ${validTypes.join(', ')}`);
                    return;
                }
                socket.emit('debug_startEvent', { eventType, duration: parseInt(duration) });
                console.log(`🎭 Starting ${eventType} event for ${parseInt(duration)} days...`);
            },

            stopEvent: () => {
                socket.emit('debug_stopEvent');
                console.log('🛑 Stopping current event...');
            },

            getCurrentEvent: () => {
                socket.emit('debug_getCurrentEvent');
                console.log('📋 Retrieving current event information...');
            },

            help: () => {
                console.log(`
🐛 DEBUG COMMANDS HELP 🐛

💰 Money Commands:
  debug.money(1000)        - Add $1000 to your account (default: 1000)
  debug.setMoney(50000)    - Set your money to exactly $50000 (default: 10000)

🎮 Game Commands:
  debug.advanceDay()       - Force advance to the next day
  debug.addCivic(100)      - Add civic standing points (default: 100)
  debug.spawnCitizens(5)   - Spawn new citizens (default: 5)

🎭 Event Commands:
  debug.startEvent(type, duration) - Start an event (types: boom, recession, hotspot)
  debug.stopEvent()        - Stop the current event
  debug.getCurrentEvent()  - Show current event information

📊 Info Commands:
  debug.info()             - Show detailed game state information
  debug.help()             - Show this help message

Examples:
  debug.money()            - Add $1000
  debug.money(5000)        - Add $5000
  debug.setMoney(100000)   - Set money to $100000
  debug.advanceDay()       - Skip to next day
  debug.startEvent('boom') - Start economic boom for 3 days
  debug.startEvent('recession', 5) - Start recession for 5 days
  debug.stopEvent()        - Stop current event
  debug.getCurrentEvent()  - See what event is active
  debug.info()             - See current game stats
                `);
            }
        };
        
        // Also add shortcuts for common commands
        window.addMoney = window.debug.money;
        window.setMoney = window.debug.setMoney;
    }
};

// Expose DEBUG to global scope for console access
window.DEBUG = DEBUG;

// Initialize debug system when page loads
//DEBUG.init();

// Utility functions for tile ID conversion
function internalToUserTileId(internalId) {
	if (typeof internalId !== 'string') return internalId;
	const parts = internalId.split('-');
	if (parts.length !== 2) return internalId;
	const r = parseInt(parts[0]);
	const c = parseInt(parts[1]);
	if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || r >= 20 || c < 0 || c >= 20) return internalId;
	
	const columnLetter = String.fromCharCode(65 + c); // A-J
	const rowNumber = r + 1; // 1-20
	return columnLetter + rowNumber;
}

function userToInternalTileId(userFriendlyId) {
	if (typeof userFriendlyId !== 'string') return userFriendlyId;
	if (userFriendlyId.includes('-')) return userFriendlyId; // Already internal format
	
	const match = userFriendlyId.match(/^([A-J])(\d+)$/);
	if (!match) return userFriendlyId;
	
	const columnLetter = match[1];
	const rowNumber = parseInt(match[2]);
	
	const c = columnLetter.charCodeAt(0) - 65; // A=0, B=1, etc.
	const r = rowNumber - 1; // 1=0, 2=1, etc.
	
	if (r < 0 || r >= 20 || c < 0 || c >= 20) return userFriendlyId;
	
	return `${r}-${c}`;
}

let myPlayerId = null;
let currentState = null;
let countdownInterval = null;
let myDisplayName = '';
let networkLatency = 0; // Estimated round-trip time in milliseconds
let latencySamples = []; // Store recent latency measurements
let lastServerTime = 0; // Last known server time
let timeOffset = 0; // Difference between client and server time
const NAME_STORAGE_KEY = 'minute_mogul_display_name';
const HOME_BUILD_COST = 100;
const STORE_BUILD_COST = 300;
const WORKPLACE_BUILD_COST = 750;
let tooltipHandlersSetup = false;
let gridHandlersSetup = false;
let hoverTileId = null;
let lastMouseX = 0;
let lastMouseY = 0;
let lastToastAtSeen = 0;
let tooltipUpdateTimer = null;
let tooltipInputsActive = false;

// 3D Renderer instance
let renderer3D = null;

// Model loading screen
let modelLoadingOverlay = null;

// Tutorial system
let tutorialActive = false;
let tutorialStep = 0;
let tutorialOverlay = null;
let tutorialText = null;
let tutorialProgressFill = null;
let tutorialProgressText = null;
let tutorialNextBtn = null;
let tutorialCloseBtn = null;
let highlightedElements = [];
let disabledElements = [];

// Model loading screen functions
function showModelLoadingScreen() {
	if (modelLoadingOverlay) return;
	
	modelLoadingOverlay = document.createElement('div');
	modelLoadingOverlay.style.cssText = `
		position: fixed;
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
		background: rgba(0, 0, 0, 0.9);
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		z-index: 10000;
		color: white;
		font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
	`;
	
	const content = document.createElement('div');
	content.style.cssText = `
		text-align: center;
		max-width: 400px;
		padding: 20px;
	`;
	
	const title = document.createElement('h2');
	title.textContent = '🏙️ Loading Minute Mogul';
	title.style.cssText = `
		margin-bottom: 20px;
		font-size: 28px;
	`;
	
	const subtitle = document.createElement('p');
	subtitle.textContent = 'Loading assets...';
	subtitle.style.cssText = `
		margin-bottom: 20px;
		color: #94a3b8;
		font-size: 16px;
	`;
	
	const progressBarContainer = document.createElement('div');
	progressBarContainer.style.cssText = `
		width: 100%;
		height: 8px;
		background: #334155;
		border-radius: 4px;
		overflow: hidden;
		margin-bottom: 10px;
	`;
	
	const progressBar = document.createElement('div');
	progressBar.id = 'model-loading-progress-bar';
	progressBar.style.cssText = `
		width: 0%;
		height: 100%;
		background: linear-gradient(90deg, #3b82f6, #10b981);
		transition: width 0.3s ease;
		border-radius: 4px;
	`;
	
	const progressText = document.createElement('div');
	progressText.id = 'model-loading-progress-text';
	progressText.textContent = '0 / 21 models';
	progressText.style.cssText = `
		color: #94a3b8;
		font-size: 14px;
		margin-top: 10px;
	`;
	
	progressBarContainer.appendChild(progressBar);
	content.appendChild(title);
	content.appendChild(subtitle);
	content.appendChild(progressBarContainer);
	content.appendChild(progressText);
	modelLoadingOverlay.appendChild(content);
	document.body.appendChild(modelLoadingOverlay);
}

function updateModelLoadingProgress(loaded, total) {
	const progressBar = document.getElementById('model-loading-progress-bar');
	const progressText = document.getElementById('model-loading-progress-text');
	
	if (progressBar) {
		const percentage = (loaded / total) * 100;
		progressBar.style.width = `${percentage}%`;
	}
	
	if (progressText) {
		progressText.textContent = `${loaded} / ${total} models`;
	}
}

function hideModelLoadingScreen() {
	if (modelLoadingOverlay && modelLoadingOverlay.parentNode) {
		modelLoadingOverlay.parentNode.removeChild(modelLoadingOverlay);
		modelLoadingOverlay = null;
	}
}

// Initialize tutorial system
function initializeTutorial() {
    // Get tutorial DOM elements
    tutorialOverlay = document.getElementById('tutorial-overlay');
    tutorialText = document.getElementById('tutorial-text');
    tutorialProgressFill = document.getElementById('tutorial-progress-fill');
    tutorialProgressText = document.getElementById('tutorial-progress-text');
    tutorialNextBtn = document.getElementById('tutorial-next');
    tutorialCloseBtn = document.getElementById('tutorial-close');

    console.log('Tutorial elements initialized:', {
        overlay: !!tutorialOverlay,
        text: !!tutorialText,
        progressFill: !!tutorialProgressFill,
        progressText: !!tutorialProgressText,
        nextBtn: !!tutorialNextBtn,
        closeBtn: !!tutorialCloseBtn
    });

    // Set up tutorial event listeners
    if (tutorialNextBtn) {
        tutorialNextBtn.addEventListener('click', () => {
            audioManager.playSound('click', 1);
            handleTutorialNext();
        });
        addButtonSounds(tutorialNextBtn, 'click', 2);
    }
    if (tutorialCloseBtn) {
        tutorialCloseBtn.innerHTML = '▶';
        tutorialCloseBtn.style.display = 'block';
        tutorialCloseBtn.title = 'Collapse/Expand';
        tutorialCloseBtn.addEventListener('click', (e) => {
            e.stopPropagation(); // Prevent triggering panel click
            audioManager.playSound('click', 3);
            // Check if tutorial is completed (completion message is shown)
            if (tutorialOverlay && true || tutorialOverlay.classList.contains('tutorial-completed')) {
                // Toggle collapse state
                const isCollapsed = tutorialOverlay.classList.toggle('tutorial-collapsed');
                // Update button icon
                tutorialCloseBtn.innerHTML = isCollapsed ? '◀' : '▶';
            } else {
                // Tutorial still active, confirm exit
                if (confirm('Are you sure you want to exit the tutorial? Your progress will be lost.')) {
                    hideTutorial();
                    window.location.href = '/';
                }
            }
        });
        addButtonSounds(tutorialCloseBtn, 'click', 4);
    }

    // Make the entire panel clickable when collapsed
    if (tutorialOverlay) {
        tutorialOverlay.addEventListener('click', (e) => {
            if (tutorialOverlay.classList.contains('tutorial-collapsed')) {
                tutorialOverlay.classList.remove('tutorial-collapsed');
                // Update button icon
                if (tutorialCloseBtn) {
                    tutorialCloseBtn.innerHTML = '▶';
                }
            }
        });
    }

    // Listen for tutorial-related socket events
    socket.on('tutorialStarted', handleTutorialStarted);
    socket.on('tutorialStepCompleted', handleTutorialStepCompleted);
    socket.on('gameStateUpdate', handleGameStateUpdateForTutorial);
}

// Tutorial event handlers
function handleTutorialStarted(data) {
    console.log('Tutorial started:', data.gameState.tutorial); // Debug log
    tutorialActive = true;
    tutorialStep = data.gameState.tutorial ? data.gameState.tutorial.currentStep : 0;

    // Update tutorial display first
    updateTutorialDisplay(data.gameState);

    // Show tutorial overlay
    showTutorial();

    // Set up highlights and restrictions
    highlightTutorialElements(data.gameState);
    disableNonTutorialElements(data.gameState);

    console.log('Tutorial should now be visible with content'); // Debug log
}

function handleTutorialStepCompleted(data) {
    // Check if tutorial has been completed

    // Play tutorial step completion sound
    audioManager.playSound('switch', 4);

    tutorialStep = data.gameState.tutorial.currentStep;
    updateTutorialDisplay(data.gameState);
    highlightTutorialElements(data.gameState);
    disableNonTutorialElements(data.gameState);

    // Auto-advance if step is completed
    if (data.gameState.tutorial.canAdvance) {
        setTimeout(() => {
            if (tutorialNextBtn) {
                tutorialNextBtn.style.display = 'block';
            }
        }, 1000);
    }
}

function handleGameStateUpdateForTutorial(gameState) {
    
    console.log('Game state update:', gameState); // Debug log

    // If tutorial is active on client but not in game state, maintain it
    /*if (tutorialActive && (!gameState.tutorial || !gameState.tutorial.active)) {
        console.log('Maintaining tutorial state on client'); // Debug log
        return;
    }*/

    if (gameState.tutorial && gameState.tutorial.active && gameState.tutorial.playerId === myPlayerId) {
        console.log('Updating tutorial from game state update'); // Debug log
        tutorialActive = true;
        tutorialStep = gameState.tutorial.currentStep;
        updateTutorialDisplay(gameState);
        highlightTutorialElements(gameState);
        disableNonTutorialElements(gameState);
        showTutorial();
    }

    // Show tutorial completion message
    /*if (gameState.tutorialCompletionMessage && !tutorialActive) {
        showTutorialCompletionMessage(gameState.tutorialCompletionMessage);
    }*/

    if (!gameState.tutorial.active && gameState.tutorialCompletionMessage) {
        tutorialActive = false;
        clearTutorialHighlights();
        enableAllElements();
        showTutorialCompletionMessage(gameState.tutorialCompletionMessage);
        return;
    }
    // Update current gameState in memory
    currentState = gameState;
}

function handleTutorialNext() {
    socket.emit('tutorialStepCompleted');
}

// Tutorial UI functions
function showTutorial() {
    console.log('Showing tutorial panel'); // Debug log
    if (tutorialOverlay) {
        tutorialOverlay.style.display = 'block';
        tutorialOverlay.style.zIndex = '1000';
        // Don't disable body scroll - allow interaction with game
        console.log('Tutorial panel should be visible now'); // Debug log
    } else {
        console.log('Tutorial overlay element not found'); // Debug log
    }
}

function hideTutorial() {
    tutorialActive = false;
    if (tutorialOverlay) {
        tutorialOverlay.style.display = 'none';
    }
    clearTutorialHighlights();
    enableAllElements();
}

function updateTutorialDisplay(gameState) {
    console.log('Updating tutorial display:', gameState.tutorial); // Debug log
    if (!gameState.tutorial || !gameState.tutorial.active) {
        console.log('Tutorial not active or missing'); // Debug log
        return;
    }

    const tutorial = gameState.tutorial;
    tutorialStep = tutorial.currentStep;

    // Update text
    if (tutorialText) {
        console.log('Setting tutorial text:', tutorial.guidanceText); // Debug log
        tutorialText.textContent = tutorial.guidanceText || 'Tutorial content loading...';
    } else {
        console.log('Tutorial text element not found'); // Debug log
    }

    // Update progress
    if (tutorialProgressText) {
        tutorialProgressText.textContent = `Step ${tutorial.currentStep + 1} of 4`;
    }

    if (tutorialProgressFill) {
        const progressPercent = ((tutorial.currentStep + 1) / 4) * 100;
        tutorialProgressFill.style.width = `${Math.min(progressPercent, 100)}%`;
    }

    // Show/hide next button
    if (tutorialNextBtn) {
        tutorialNextBtn.style.display = tutorial.canAdvance ? 'block' : 'none';
    }

    // Show close button always
    if (tutorialCloseBtn) {
        tutorialCloseBtn.style.display = tutorial.currentStep > -1 ? 'block' : 'none';
    }
}

function highlightTutorialElements(gameState) {
    clearTutorialHighlights();

    if (!gameState.tutorial || !gameState.tutorial.active) return;

    const tutorial = gameState.tutorial;

    // Highlight specific tile if specified (in 3D canvas)
    if (tutorial.highlightedTileId) {
        //console.log(`[Tutorial] Highlighting tile: ${tutorial.highlightedTileId}`);
        // Use 3D renderer for tile highlighting
        if (renderer3D) {
            renderer3D.setTutorialHighlight(tutorial.highlightedTileId, true);
            //console.log(`[Tutorial] 3D renderer highlighted tiles:`, Array.from(renderer3D.tutorialHighlightedTiles));
        }
        
        // Also highlight in DOM for any legacy tile elements (if they exist)
        const tileElement = document.querySelector(`[data-id="${tutorial.highlightedTileId}"]`);
        if (tileElement) {
            tileElement.classList.add('tutorial-highlight');
            highlightedElements.push(tileElement);
        }
    }

    // Highlight UI elements if specified
    if (tutorial.highlightedElements && tutorial.highlightedElements.length > 0) {
        tutorial.highlightedElements.forEach(elementSelector => {
            let elements = [];
            
            // If selector doesn't start with a CSS selector character, try as ID first, then as class
            if (!elementSelector.match(/^[#.\[:]/) && elementSelector.trim() !== '') {
                // Try as ID first
                const elementById = document.getElementById(elementSelector);
                if (elementById) {
                    elements = [elementById];
                } else {
                    // Try as class
                    elements = Array.from(document.getElementsByClassName(elementSelector));
                }
            } else {
                // Use as-is for proper CSS selectors
                elements = Array.from(document.querySelectorAll(elementSelector));
            }
            
            elements.forEach(element => {
                element.classList.add('tutorial-highlight');
                highlightedElements.push(element);
            });
        });
    }
}

function clearTutorialHighlights() {
    // Clear 3D canvas tutorial highlights
    if (renderer3D) {
        renderer3D.clearTutorialHighlights();
    }
    
    // Clear DOM element highlights
    highlightedElements.forEach(element => {
        element.classList.remove('tutorial-highlight');
    });
    highlightedElements = [];
}

function disableNonTutorialElements(gameState) {
    enableAllElements();

    if (!gameState.tutorial || !gameState.tutorial.active) return;

    const tutorial = gameState.tutorial;

    // Disable elements not in the allowed list
    if (tutorial.highlightedElements && tutorial.highlightedElements.length > 0 && tutorial.highlightedTileId) {
    // Disable all .buy-button buttons except the highlighted one(s)
    const buyButtons = document.querySelectorAll('.buy-button');
    buyButtons.forEach(button => {
        let isHighlighted = false;
        // If the button or an ancestor is tutorial-highlighted, it's allowed
        if (button.closest('.tutorial-highlight')) {
            isHighlighted = true;
        }

        if (!isHighlighted) {
            button.classList.add('tutorial-disabled');
            button.disabled = true;
            disabledElements.push(button);
        }
    });

    } else if (tutorial.pausedActions && tutorial.pausedActions.length > 0) {
        tutorial.pausedActions.forEach(actionType => {
            switch (actionType) {
                case 'buy':
                    // Disable buy buttons except for highlighted tiles
                    const buyButtons = document.querySelectorAll('.buy-button[data-action="buy"]');
                    //console.log(`[Tutorial] Found ${buyButtons.length} buy buttons to check`);
                    buyButtons.forEach(button => {
                        // Check if tile is tutorial-highlighted
                        // For 3D canvas, check the tile ID in the renderer
                        const tileId = button.getAttribute('data-tile-id');
                        const isHighlighted = button.closest('.tutorial-highlight') ||
                            (renderer3D && tileId && renderer3D.isTileTutorialHighlighted(tileId));
                        
                        //console.log(`[Tutorial] Button for tile ${tileId}: highlighted=${isHighlighted}`);
                        
                        if (!isHighlighted) {
                            button.classList.add('tutorial-disabled');
                            disabledElements.push(button);
                        }
                    });
                    break;
                case 'build':
                    // Disable build buttons except for highlighted tiles
                    const buildButtons = document.querySelectorAll('[data-action="build"]');
                    //console.log(`[Tutorial] Found ${buildButtons.length} build buttons to check`);
                    buildButtons.forEach(button => {
                        // Check if tile is tutorial-highlighted
                        // For 3D canvas, check the tile ID in the renderer
                        const tileId = button.getAttribute('data-tile-id');
                        const isHighlighted = button.closest('.tutorial-highlight') ||
                            (renderer3D && tileId && renderer3D.isTileTutorialHighlighted(tileId));
                        
                        if (!isHighlighted) {
                            button.classList.add('tutorial-disabled');
                            disabledElements.push(button);
                        }
                    });
                    break;
                case 'dedicate':
                    // Disable dedicate buttons except for highlighted tiles
                    const dedicateButtons = document.querySelectorAll('[data-action="dedicate"]');
                    //console.log(`[Tutorial] Found ${dedicateButtons.length} dedicate buttons to check`);
                    dedicateButtons.forEach(button => {
                        // Check if tile is tutorial-highlighted
                        // For 3D canvas, check the tile ID in the renderer
                        const tileId = button.getAttribute('data-tile-id');
                        const isHighlighted = button.closest('.tutorial-highlight') ||
                            (renderer3D && tileId && renderer3D.isTileTutorialHighlighted(tileId));
                        
                        if (!isHighlighted) {
                            button.classList.add('tutorial-disabled');
                            disabledElements.push(button);
                        }
                    });
                    break;
            }
        });
    }
    
    // Disable buttons for tiles with types not in allowedTileTypes
    if (Array.isArray(tutorial.allowedTileTypes) && tutorial.allowedTileTypes.length > 0) {
        //console.log(`[Tutorial] Checking allowedTileTypes:`, tutorial.allowedTileTypes);
        
        // Get all buttons with data-tile-id attribute
        const allButtons = document.querySelectorAll('button[data-tile-id]');
        //console.log(`[Tutorial] Found ${allButtons.length} buttons with tile IDs to check against allowedTileTypes`);
        
        allButtons.forEach(button => {
            const tileId = button.getAttribute('data-tile-id');
            if (!tileId) return;
            
            // Find the tile in the game state
            let tile = null;
            if (gameState.grid) {
                const [row, col] = tileId.split('-').map(n => parseInt(n));
                if (gameState.grid[row] && gameState.grid[row][col]) {
                    tile = gameState.grid[row][col];
                }
            }
            
            // If tile found and its type is not in allowed list, disable the button
            if (tile && tile.type && !tutorial.allowedTileTypes.includes(tile.type)) {
                //console.log(`[Tutorial] Disabling button for tile ${tileId} (type: ${tile.type}) - not in allowedTileTypes`);
                button.classList.add('tutorial-disabled');
                button.disabled = true;
                button.title = 'This action is disabled in the tutorial';
                disabledElements.push(button);
            }
        });
    }
}

function enableAllElements() {
    disabledElements.forEach(element => {
        element.classList.remove('tutorial-disabled');
    });
    disabledElements = [];
}

function showTutorialCompletionMessage(message) {
    // Update the tutorial panel to show completion message
    if (!tutorialOverlay || !tutorialText) {
        return;
    }

    // Show tutorial overlay if not visible
    if (tutorialOverlay.style.display === 'none') {
        tutorialOverlay.style.display = 'block';
    }

    // Mark tutorial as completed
    tutorialOverlay.classList.add('tutorial-completed');

    // Update the tutorial text to show completion message
    tutorialText.textContent = message;

    // Hide the progress bar and next button
    if (tutorialProgressFill) {
        tutorialProgressFill.parentElement.style.display = 'none';
    }
    if (tutorialProgressText) {
        tutorialProgressText.style.display = 'none';
    }
    if (tutorialNextBtn) {
        tutorialNextBtn.style.display = 'none';
    }

    // Change the close button to a collapse button
/*    if (tutorialCloseBtn) {
        tutorialCloseBtn.innerHTML = '▶';
        tutorialCloseBtn.style.display = 'block';
        tutorialCloseBtn.title = 'Collapse/Expand';
    }*/
}

// Room and game state
let currentRoomId = null;
let roomInfo = null;
let gameStarted = false;
let gameEnded = false;
let isHost = false;

// Game views
const VIEWS = {
    WAITING_ROOM: 'waiting-room',
    GAME: 'game',
    POST_GAME: 'post-game'
};
let currentView = VIEWS.WAITING_ROOM;

// Toast system
const Toast = (() => {
    let host = null;
    function ensureHost() {
        if (!host) host = document.getElementById('toasts');
        return host;
    }
    function show(message, type = 'info', options = {}) {
        const root = ensureHost();
        if (!root) return;
        const el = document.createElement('div');
        el.className = `toast ${type}`;
        const icon = document.createElement('span');
        icon.className = 'icon';
        icon.textContent = type === 'success' ? '✔' : type === 'error' ? '✖' : type === 'warning' ? '⚠' : 'ℹ';
        const text = document.createElement('span');
        text.className = 'message';
        text.textContent = message;
        const close = document.createElement('button');
        close.className = 'close';
        close.setAttribute('aria-label', 'Close');
        close.textContent = '×';
        close.addEventListener('click', () => {
            el.remove();
        });
        el.appendChild(icon);
        el.appendChild(text);
        el.appendChild(close);
        root.appendChild(el);
        const ttl = Number.isFinite(options.ttl) ? options.ttl : 3000;
        if (ttl > 0) setTimeout(() => el.remove(), ttl);
    }
    return { show };
})();

function getOwnerColor(state, ownerId) {
	if (!ownerId) return '#efefef';
	const owner = state.players[ownerId];
	if (owner && owner.color) return owner.color;
	// 'natural' or unknown owners
	return '#d9d9d9';
}

function getPlayerDisplayName(state, playerId) {
	if (!playerId || !state.players[playerId]) return 'Unknown Player';
	const player = state.players[playerId];
	return player.displayName || player.name || `Player ${playerId.slice(-4)}`;
}

function setInfoPanel(state) {
	const infoPanel = document.getElementById('info-panel');
	const cashValueEl = document.getElementById('cash-value');
	const me = state.players[myPlayerId] || {};
	const myCash = me.cash ?? 0;
	myDisplayName = me.name || myDisplayName || myPlayerId || '';
	
	// Update day display
	if (infoPanel) {
		const dayValue = infoPanel.querySelector('.stat-value');
		if (dayValue) {
			dayValue.textContent = state.day;
		}
	}
	
	// Update cash display
	if (cashValueEl) {
		cashValueEl.textContent = `$${myCash.toLocaleString()}`;
	}

	// Calculate and update tiles owned
	const tilesOwnedEl = document.getElementById('tiles-owned-value');
	if (tilesOwnedEl && state.grid) {
		let tilesOwned = 0;
		for (let r = 0; r < state.grid.length; r++) {
			for (let c = 0; c < state.grid[r].length; c++) {
				const tile = state.grid[r][c];
				if (tile && tile.ownerId === myPlayerId) {
					tilesOwned++;
				}
			}
		}
		tilesOwnedEl.textContent = tilesOwned.toString();
	}

	// Calculate and update net worth (cash + property values + City Hall contributions - debt)
	const networthEl = document.getElementById('networth-value');
	if (networthEl && state.grid) {
		let propertyValue = 0;
		for (let r = 0; r < state.grid.length; r++) {
			for (let c = 0; c < state.grid[r].length; c++) {
				const tile = state.grid[r][c];
				if (tile && tile.ownerId === myPlayerId) {
					propertyValue += tile.value || 0;
				}
			}
		}
		
		// Include City Hall contributions in net worth
		const cityHallContributions = state.cityHall?.contributors?.[myPlayerId]?.totalContributed || 0;
		
		// Subtract debt as liability
		const debt = me.debt || 0;
		
		const netWorth = myCash + propertyValue + cityHallContributions - debt;
		networthEl.textContent = `$${netWorth.toLocaleString()}`;
		
		// Add tooltip showing breakdown
		const breakdown = [
			`Cash: $${myCash.toLocaleString()}`,
			`Property: $${propertyValue.toLocaleString()}`,
		];
		if (cityHallContributions > 0) {
			breakdown.push(`City Hall: $${cityHallContributions.toLocaleString()}`);
		}
		if (debt > 0) {
			breakdown.push(`Debt: -$${debt.toLocaleString()}`);
		}
		networthEl.setAttribute('title', breakdown.join('\n'));
	}
	
	// Update debt display if present
	updateDebtDisplay(state);

    // Event banner
    const banner = document.getElementById('event-banner');
    if (banner) {
        if (state.currentEvent) {
            const t = state.currentEvent.type;
            if (t === 'boom') banner.textContent = 'Economic Boom — citizens earn +$10/day (3 days)';
            else if (t === 'recession') banner.textContent = 'Recession — base allowance -$5, rent tougher (3 days)';
            else if (t === 'hotspot') banner.textContent = 'Gentrification Hotspot — 2x2 area +50% income (5 days)';
            else if (t === 'tax') banner.textContent = 'Tax Day — 5% cash tax applied';
            else banner.textContent = '';
        } else {
            banner.textContent = '';
        }
    }
    
    // Market conditions
    updateMarketConditionsDisplay(state);
}

function updateMarketConditionsDisplay(state) {
    if (!state.marketConditions) return;
    
    const mc = state.marketConditions;
    const housingStatus = document.getElementById('housing-status');
    const retailStatus = document.getElementById('retail-status');
    const homelessCount = document.getElementById('homeless-count');
    
    if (housingStatus) {
        if (mc.housingCrisis) {
            housingStatus.textContent = 'Housing: CRISIS (+10% rent)';
            housingStatus.className = 'market-row crisis';
        } else {
            housingStatus.textContent = 'Housing: Normal';
            housingStatus.className = 'market-row normal';
        }
    }
    
    if (retailStatus) {
        if (mc.retailDrought) {
            retailStatus.textContent = 'Retail: DROUGHT (+20% profit)';
            retailStatus.className = 'market-row crisis';
        } else {
            retailStatus.textContent = 'Retail: Normal';
            retailStatus.className = 'market-row normal';
        }
    }
    
    if (homelessCount) {
        homelessCount.textContent = `Homeless: ${mc.homelessCount}/${mc.totalCitizens}`;
        homelessCount.className = mc.housingCrisis ? 'market-row crisis' : 'market-row normal';
    }
}

function startOrUpdateCountdown() {
	const timerEl = document.getElementById('timer');
	if (!timerEl) return;
	const update = () => {
		const now = Date.now();
		// Use estimated server time to account for network latency
		const estimatedServerTime = now + timeOffset;
		const nextTickAt = (currentState && currentState.nextTickAt) ? currentState.nextTickAt : (estimatedServerTime + 60000);

		// Add network latency compensation to the countdown
		const latencyCompensation = Math.max(0, networkLatency);
		const adjustedNextTickAt = nextTickAt + latencyCompensation;

		const msLeft = Math.max(0, adjustedNextTickAt - estimatedServerTime);
		const seconds = Math.ceil(msLeft / 1000);
		const timerValue = timerEl.querySelector('.timer-value');
		if (timerValue) {
			timerValue.textContent = `${seconds}s`;
		} else {
			timerEl.textContent = `Next day in: ${seconds}s`;
		}
	};
	if (!countdownInterval) {
		countdownInterval = setInterval(update, 250);
	}
	update();
}

function showTileInspector(state, tile) {
	const inspector = document.getElementById('tile-inspector');
	const inspectorContent = inspector.querySelector('.inspector-content');
	
	// Get proper owner name with real nickname
	let ownerLabel = 'Unowned';
	if (tile.ownerId === 'natural') {
		ownerLabel = 'City';
	} else if (tile.ownerId && state.players[tile.ownerId]) {
		const player = state.players[tile.ownerId];
		ownerLabel = player.name || `Player ${tile.ownerId.slice(0, 4)}`;
	} else if (tile.ownerId) {
		ownerLabel = `Player ${tile.ownerId.slice(0, 4)}`;
	}
	
	// Show value breakdown for built tiles
	let valueDisplay = `<div class="property-detail"><strong>Value:</strong> $${tile.value}</div>`;
	if (tile.type !== 'empty' && tile.landValue !== undefined && tile.buildingValue !== undefined) {
		valueDisplay = `
			<div class="property-detail"><strong>Total Value:</strong> $${tile.value}</div>
			<div class="property-detail" style="margin-left: 12px; font-size: 0.9em;">Land: $${tile.landValue}</div>
			<div class="property-detail" style="margin-left: 12px; font-size: 0.9em;">Building: $${tile.buildingValue}</div>
		`;
	}
	
	const content = `
		<div class="property-detail"><strong>Tile:</strong> ${internalToUserTileId(tile.id)}</div>
		<div class="property-detail"><strong>Type:</strong> ${tile.type}</div>
		<div class="property-detail"><strong>Owner:</strong> ${ownerLabel}</div>
		${valueDisplay}
		<div class="property-detail"><strong>Level:</strong> ${tile.level || 0}</div>
		${tile.type === 'home' ? `<div class="property-detail"><strong>Rent:</strong> $${tile.rent}</div>` : ''}
		${tile.type === 'home' ? `<div class="property-detail"><strong>Occupied By:</strong> ${tile.occupiedBy || 'None'}</div>` : ''}
		${tile.type === 'store' ? `<div class="property-detail"><strong>Operation Cost:</strong> $5</div>` : ''}
		${tile.type === 'store' ? `<div class="property-detail"><strong>Markup:</strong> ${tile.markup || 0}%</div>` : ''}
		${tile.type === 'store' ? `<div class="property-detail"><strong>Customers (today):</strong> ${tile.dailyCustomers || 0}/${2 + (tile.level || 1) * 2}</div>` : ''}
		${tile.type === 'store' ? `<div class="property-detail"><strong>Profit (today):</strong> $${tile.dailyProfit || 0}</div>` : ''}
		${tile.type === 'apartment' ? `<div class="property-detail"><strong>Occupancy:</strong> ${tile.units || 0} / ${tile.maxUnits || 0}</div>` : ''}
		${tile.type === 'apartment' ? `<div class="property-detail"><strong>Daily Maintenance:</strong> $${15 + ((tile.level || 1) * 20)}</div>` : ''}
		${tile.type === 'apartment' && tile.unitRents ? `<div class="property-detail"><strong>Unit Rents:</strong> ${tile.unitRents.map((rent, i) => `Unit ${i+1}: $${rent}`).join(', ')}</div>` : ''}
	`;
	
	if (inspectorContent) {
		inspectorContent.innerHTML = content;
		appendTileControls(inspectorContent, state, tile);
	} else {
		inspector.innerHTML = content;
		appendTileControls(inspector, state, tile);
	}
}

function appendTileControls(container, state, tile) {
	// Buy (but not for City Hall tiles)
	if ((tile.ownerId === null || tile.ownerId === 'natural') && !(tile.type && tile.type.startsWith('city_hall'))) {
		const btn = document.createElement('button');
		btn.className = 'buy-button';
		btn.setAttribute('data-action', 'buy');
		btn.setAttribute('data-tile-id', tile.id);
		btn.textContent = tile.ownerId === 'natural' ? 'Buy from City' : 'Buy';
		btn.addEventListener('click', () => {
			if (isInputBlocked()) {
				Toast.show('Game is paused', 'warning', { ttl: 2000 });
				return;
			}
			socket.emit('buyTile', { tileId: tile.id });
			gaTracker.trackBuildingAction('buy', 'tile', tile.value, tile.id);
		});
		btn.addEventListener('click', () => audioManager.playSound('click', 1));
		btn.addEventListener('mouseover', () => audioManager.playSound('rollover', 1, 0.2));
		container.appendChild(btn);
	}

	// Build on empty
	if (tile.ownerId === myPlayerId && tile.type === 'empty') {
		const buildHome = document.createElement('button');
		buildHome.className = 'buy-button';
		buildHome.setAttribute('data-action', 'build');
		buildHome.setAttribute('data-tile-id', tile.id);
		buildHome.style.marginLeft = '8px';
		buildHome.textContent = `Build Home - $${HOME_BUILD_COST}`;
        buildHome.classList.add('build-home-button');
		buildHome.addEventListener('click', () => {
			if (isInputBlocked()) {
				Toast.show('Game is paused', 'warning', { ttl: 2000 });
				return;
			}
			socket.emit('buildOnTile', { tileId: tile.id, buildingType: 'home' });
			gaTracker.trackBuildingAction('build', 'home', HOME_BUILD_COST, tile.id);
		});
		addButtonSounds(buildHome, 'click', 2);

		const buildStore = document.createElement('button');
		buildStore.className = 'buy-button';
		buildStore.setAttribute('data-action', 'build');
		buildStore.setAttribute('data-tile-id', tile.id);
		buildStore.style.marginLeft = '8px';
		buildStore.textContent = `Build Store - $${STORE_BUILD_COST}`;
		buildStore.addEventListener('click', () => {
			if (isInputBlocked()) {
				Toast.show('Game is paused', 'warning', { ttl: 2000 });
				return;
			}
			socket.emit('buildOnTile', { tileId: tile.id, buildingType: 'store' });
			gaTracker.trackBuildingAction('build', 'store', STORE_BUILD_COST, tile.id);
		});
		addButtonSounds(buildStore, 'click', 3);

		const buildWorkplace = document.createElement('button');
		buildWorkplace.className = 'buy-button';
		buildWorkplace.setAttribute('data-action', 'build');
		buildWorkplace.setAttribute('data-tile-id', tile.id);
		buildWorkplace.style.marginLeft = '8px';
		buildWorkplace.textContent = `Build Workplace - $${WORKPLACE_BUILD_COST}`;
		buildWorkplace.addEventListener('click', () => {
			if (isInputBlocked()) {
				Toast.show('Game is paused', 'warning', { ttl: 2000 });
				return;
			}
			socket.emit('buildOnTile', { tileId: tile.id, buildingType: 'workplace' });
			gaTracker.trackBuildingAction('build', 'workplace', WORKPLACE_BUILD_COST, tile.id);
		});
		addButtonSounds(buildWorkplace, 'click', 4);

		const buildApartment = document.createElement('button');
		buildApartment.className = 'buy-button';
		buildApartment.setAttribute('data-action', 'build');
		buildApartment.setAttribute('data-tile-id', tile.id);
		buildApartment.style.marginLeft = '8px';
		buildApartment.style.background = 'var(--accent-orange)';
		buildApartment.textContent = '🏘️ Build Apartment - $2500';
		buildApartment.addEventListener('click', () => {
			if (isInputBlocked()) {
				Toast.show('Game is paused', 'warning', { ttl: 2000 });
				return;
			}
			socket.emit('buildOnTile', { tileId: tile.id, buildingType: 'apartment' });
			gaTracker.trackBuildingAction('build', 'apartment', 2500, tile.id);
		});
		addButtonSounds(buildApartment, 'click', 5);

		container.appendChild(buildHome);
		container.appendChild(buildStore);
		container.appendChild(buildWorkplace);
		container.appendChild(buildApartment);

		// Add City Hall dedication option if no City Hall exists
		const cityHallExists = state.cityHall && state.cityHall.exists;
		if (!cityHallExists) {
			const dedicateBtn = document.createElement('button');
			dedicateBtn.className = 'buy-button';
			dedicateBtn.setAttribute('data-action', 'dedicate');
			dedicateBtn.setAttribute('data-tile-id', tile.id);
			dedicateBtn.style.marginLeft = '8px';
			dedicateBtn.style.background = 'var(--accent-purple)';
			dedicateBtn.textContent = '🏗️ Dedicate for City Hall';
			dedicateBtn.addEventListener('click', () => {
				if (isInputBlocked()) {
					Toast.show('Game is paused', 'warning', { ttl: 2000 });
					return;
				}
				showDedicationModal(tile.id);
				gaTracker.trackBuildingAction('dedicate', 'city_hall', 1000, tile.id);
			});
			addButtonSounds(dedicateBtn, 'click', 1);
			container.appendChild(dedicateBtn);
		}
	}

	// City Hall controls
	if (tile.type && tile.type.startsWith('city_hall')) {
		const cityHallBtn = document.createElement('button');
		cityHallBtn.className = 'buy-button';
		cityHallBtn.setAttribute('data-action', 'city-hall');
		cityHallBtn.style.marginLeft = '8px';
		cityHallBtn.textContent = '🏛️ View City Hall';
		cityHallBtn.addEventListener('click', () => {
			showCityHallModal();
		});
		addButtonSounds(cityHallBtn, 'click', 2);
		container.appendChild(cityHallBtn);
	}

	// Owner controls
	if (tile.ownerId === myPlayerId) {
		if (tile.type === 'home') {
			// Get citizen occupying this home for allowance check
			let citizenAllowance = null;
			if (tile.occupiedBy && Array.isArray(state.citizens)) {
				const citizen = state.citizens.find((c) => c.id === tile.occupiedBy);
				if (citizen) {
					citizenAllowance = citizen.dailyAllowance || 0;
				}
			}

			const rentWrapper = document.createElement('div');
			rentWrapper.style.marginLeft = '8px';

			const rentContainer = document.createElement('div');
			rentContainer.style.display = 'flex';
			rentContainer.style.alignItems = 'center';
			rentContainer.style.gap = '8px';

			const rentSlider = document.createElement('input');
			rentSlider.type = 'range';
			rentSlider.min = '10';
			rentSlider.max = '75';
			rentSlider.step = '1';
			rentSlider.value = String(tile.rent ?? 10);
			rentSlider.style.flex = '1';
			rentSlider.style.minWidth = '100px';

			const rentValue = document.createElement('span');
			rentValue.textContent = `$${tile.rent ?? 10}`;
			rentValue.style.minWidth = '50px';
			rentValue.style.fontSize = '0.85em';
			rentValue.style.fontWeight = '600';

			const rentWarning = document.createElement('div');
			rentWarning.style.fontSize = '0.7em';
			rentWarning.style.color = '#f59e0b';
			rentWarning.style.marginTop = '4px';
			rentWarning.style.fontStyle = 'italic';
			rentWarning.textContent = '⚠️ High rent may cause tenant to leave for cheaper housing';
			
			// Show warning if citizen exists and rent is too high
			if (citizenAllowance !== null) {
				rentWarning.style.display = (citizenAllowance > 20 && (tile.rent ?? 10) > (citizenAllowance - 11)) ? 'block' : 'none';
                if ((tile.rent ?? 10) > citizenAllowance - 1) rentWarning.textContent = '⚠️ Rent is too high, tenant will be evicted.';
			} else {
                rentWarning.textContent = '⚠️ No tenants will be able to move in - they can only afford up to a $19 rent.';
				rentWarning.style.display = (tile.rent ?? 10) > 19 ? 'block' : 'none';
			}

			// Update display while sliding
			rentSlider.addEventListener('input', () => {
				const value = Number(rentSlider.value);
				rentValue.textContent = `$${value}`;
				
				// Update warning visibility based on citizen's allowance
				if (citizenAllowance !== null) {
					rentWarning.style.display = value > (citizenAllowance - 11) ? 'block' : 'none';
				}
			});

			// Track when slider is being actively used
			rentSlider.addEventListener('mousedown', () => {
				tooltipInputsActive = true;
			});
			rentSlider.addEventListener('touchstart', () => {
				tooltipInputsActive = true;
			});

			// Update rent when interaction ends
			rentSlider.addEventListener('change', () => {
				const val = Number(rentSlider.value);
				socket.emit('setHomeRent', { tileId: tile.id, rent: val });
				tooltipInputsActive = false;
			});

			rentContainer.appendChild(rentSlider);
			rentContainer.appendChild(rentValue);
			rentWrapper.appendChild(rentContainer);
			rentWrapper.appendChild(rentWarning);
			container.appendChild(rentWrapper);
		}

		if (tile.type === 'store') {
			const markupWrapper = document.createElement('div');
			markupWrapper.style.marginLeft = '8px';

			const markupContainer = document.createElement('div');
			markupContainer.style.display = 'flex';
			markupContainer.style.alignItems = 'center';
			markupContainer.style.gap = '8px';

			const markupSlider = document.createElement('input');
			markupSlider.type = 'range';
			markupSlider.min = '5';
			markupSlider.max = '100';
			markupSlider.step = '5';
			markupSlider.value = String(tile.markup ?? 5);
			markupSlider.style.flex = '1';
			markupSlider.style.minWidth = '100px';

			const markupValue = document.createElement('span');
			markupValue.textContent = `${tile.markup ?? 5}%`;
			markupValue.style.minWidth = '50px';
			markupValue.style.fontSize = '0.85em';
			markupValue.style.fontWeight = '600';

			const markupWarning = document.createElement('div');
			markupWarning.style.fontSize = '0.7em';
			markupWarning.style.color = '#f59e0b';
			markupWarning.style.marginTop = '4px';
			markupWarning.style.fontStyle = 'italic';
			markupWarning.textContent = '⚠️ High markup may drive customers to competing stores';
			markupWarning.style.display = (tile.markup ?? 5) > 20 ? 'block' : 'none';

			// Update display while sliding
			markupSlider.addEventListener('input', () => {
				const value = Number(markupSlider.value);
				markupValue.textContent = `${value}%`;
				markupWarning.style.display = value > 20 ? 'block' : 'none';
			});

			// Track when slider is being actively used
			markupSlider.addEventListener('mousedown', () => {
				tooltipInputsActive = true;
			});
			markupSlider.addEventListener('touchstart', () => {
				tooltipInputsActive = true;
			});

			// Update markup when interaction ends
			markupSlider.addEventListener('change', () => {
				const val = Number(markupSlider.value);
				socket.emit('setStoreMarkup', { tileId: tile.id, markup: val });
				tooltipInputsActive = false;
			});

			markupContainer.appendChild(markupSlider);
			markupContainer.appendChild(markupValue);
			markupWrapper.appendChild(markupContainer);
			markupWrapper.appendChild(markupWarning);
			container.appendChild(markupWrapper);
		}

		if (tile.type === 'apartment') {
			// Add unit rent controls for each unit
			if (false && tile.unitRents && tile.unitRents.length > 0) { //disable unit rent controls directly form tooltip, user intended to use the modal
				const unitControls = document.createElement('div');
				unitControls.className = 'apartment-units';
				unitControls.style.marginTop = '10px';

				tile.unitRents.forEach((rent, unitIndex) => {
					const unitDiv = document.createElement('div');
					unitDiv.style.display = 'flex';
					unitDiv.style.alignItems = 'center';
					unitDiv.style.marginBottom = '4px';

					const unitLabel = document.createElement('span');
					unitLabel.textContent = `Unit ${unitIndex + 1}:`;
					unitLabel.style.minWidth = '60px';

					const rentInput = document.createElement('input');
					rentInput.type = 'number';
					rentInput.min = '10';
					rentInput.value = String(rent);
					rentInput.style.width = '80px';
					rentInput.style.marginRight = '6px';
					rentInput.addEventListener('click', () => rentInput.select());

					const rentBtn = document.createElement('button');
					rentBtn.className = 'buy-button';
					rentBtn.textContent = 'Set';
					rentBtn.addEventListener('click', () => {
						const val = Number(rentInput.value);
						socket.emit('setApartmentUnitRent', { tileId: tile.id, unitIndex, rent: val });
					});
					addButtonSounds(rentBtn, 'click', 5);

					const occupancyLabel = document.createElement('span');
					occupancyLabel.textContent = tile.unitOccupants[unitIndex] ? 'Occupied' : 'Vacant';
					occupancyLabel.style.marginLeft = '8px';
					occupancyLabel.style.fontSize = '0.9em';
					occupancyLabel.style.color = tile.unitOccupants[unitIndex] ? 'var(--success)' : 'var(--text-secondary)';

					unitDiv.appendChild(unitLabel);
					unitDiv.appendChild(rentInput);
					unitDiv.appendChild(rentBtn);
					unitDiv.appendChild(occupancyLabel);
					unitControls.appendChild(unitDiv);
				});

				container.appendChild(unitControls);
			}
		}

        if (tile.type === 'store' && tile.closed) {
            const reopenBtn = document.createElement('button');
            reopenBtn.className = 'buy-button';
            reopenBtn.setAttribute('data-action', 'reopen');
            reopenBtn.style.marginLeft = '8px';
            const reopenCost = Math.floor((tile.value || 0) * 0.25);
            reopenBtn.textContent = `Reopen ($${reopenCost})`;
            reopenBtn.addEventListener('click', () => {
                socket.emit('reopenStore', { tileId: tile.id });
            });
            addButtonSounds(reopenBtn, 'click', 1);
            container.appendChild(reopenBtn);
        }
		// Upgrade button for buildings - workplace soon
		if (['home', 'store', 'workplace', 'apartment'].includes(tile.type) && tile.level < 5) {
			const upgradeBtn = document.createElement('button');
			upgradeBtn.className = 'buy-button';
			upgradeBtn.setAttribute('data-action', 'upgrade');
			upgradeBtn.style.marginLeft = '8px';
			let upgradeCost = Math.floor((tile.value || 0) * 0.8);
            if (tile.type === 'apartment') {
                //calculate special upgrade cost for apartments
                let assessedValue = tile.value;
                switch (tile.level) {
                    case 1:
                        if (tile.value < 5000) assessedValue = 5000;
                        break;
                    case 2:
                        if (tile.value < 10000) assessedValue = 10000;
                        break;
                    case 3:
                        if (tile.value < 15000) assessedValue = 15000;
                        break;
                    case 4:
                        if (tile.value < 20000) assessedValue = 20000;
                        break;
                    case 5:
                        if (tile.value < 25000) assessedValue = 25000;
                        break;
                }
                upgradeCost = Math.floor(assessedValue * 0.8);
            }
            if (tile.type === 'workplace') {
                // Fixed exponential upgrade costs for workplace
                switch (tile.level) {
                    case 1:
                        upgradeCost = 1000;
                        break;
                    case 2:
                        upgradeCost = 2000;
                        break;
                    case 3:
                        upgradeCost = 4000;
                        break;
                    case 4:
                        upgradeCost = 8000;
                        break;
                    default:
                        upgradeCost = Math.floor((tile.value || 0) * 0.8);
                }
            }
			
			// Check for upgrade restrictions
			const isBuiltToday = tile.builtDay === state.day;
			const isAlreadyUpgradedToday = tile.lastUpgradedDay === state.day;
			const canUpgrade = !isBuiltToday && !isAlreadyUpgradedToday;
			
			upgradeBtn.textContent = `Upgrade (Lv ${tile.level || 0}) - $${upgradeCost}`;
			
			if (!canUpgrade) {
				upgradeBtn.disabled = true;
				upgradeBtn.style.opacity = '0.5';
				upgradeBtn.style.cursor = 'not-allowed';
				
				// Set tooltip explaining why upgrade is disabled
				if (isBuiltToday) {
					upgradeBtn.setAttribute('title', 'Cannot upgrade on same day building was constructed');
				} else if (isAlreadyUpgradedToday) {
					upgradeBtn.setAttribute('title', 'Building can only be upgraded once per day');
				}
			} else {
				upgradeBtn.addEventListener('click', () => {
					socket.emit('upgradeTile', { tileId: tile.id });
				});
				addButtonSounds(upgradeBtn, 'click', 2);
			}
			
			container.appendChild(upgradeBtn);
		}

		// Demolish button for buildings
		if (['home', 'store', 'workplace', 'apartment'].includes(tile.type)) {
			const demolishBtn = document.createElement('button');
			demolishBtn.className = 'buy-button';
			demolishBtn.setAttribute('data-action', 'demolish');
			demolishBtn.style.marginLeft = '8px';
			demolishBtn.textContent = 'Demolish';
			demolishBtn.addEventListener('click', () => {
				if (confirm('Demolish this building? This is irreversible and refunds no money.')) {
					socket.emit('demolishBuilding', { tileId: tile.id });
				}
			});
			addButtonSounds(demolishBtn, 'click', 3);
			container.appendChild(demolishBtn);
		}

		// Sell tile to bank button for empty land only
		if (tile.type === 'empty') {
			const sellTileBtn = document.createElement('button');
			sellTileBtn.className = 'buy-button';
			sellTileBtn.setAttribute('data-action', 'sell');
			sellTileBtn.style.marginLeft = '8px';
			const sellPayout = Math.floor((tile.baseValue || tile.value) * 0.3);
			sellTileBtn.textContent = `Sell Tile to Bank ($${sellPayout})`;
			sellTileBtn.addEventListener('click', () => {
				if (confirm(`Sell this empty tile to the bank for $${sellPayout}? You will lose ownership and it will become purchasable by anyone.`)) {
					socket.emit('sellTileToBank', { tileId: tile.id });
				}
			});
			addButtonSounds(sellTileBtn, 'click', 4);
			container.appendChild(sellTileBtn);
		}
	}
    if (tutorialActive) {
        highlightTutorialElements(currentState);
    }
}

// Tooltip logic
let stickyTileId = null;

function calculateTooltipPosition(tooltip, mouseX, mouseY) {
    // Get tooltip dimensions
    const tooltipRect = tooltip.getBoundingClientRect();
    const tooltipWidth = tooltipRect.width || 280; // fallback to max-width
    const tooltipHeight = tooltipRect.height || 200; // estimated height
    
    // Get viewport dimensions
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    
    // Larger offset to avoid obscuring the clicked tile
    let offsetX = 30;
    let offsetY = 30;
    
    // Calculate initial position (prefer bottom-right to avoid obscuring tile)
    let x = mouseX + offsetX;
    let y = mouseY + offsetY;
    
    // Check right boundary
    if (x + tooltipWidth > viewportWidth - 10) {
        x = mouseX - tooltipWidth - offsetX; // Position to the left of cursor
    }
    
    // Check bottom boundary
    if (y + tooltipHeight > viewportHeight - 10) {
        y = mouseY - tooltipHeight - offsetY; // Position above cursor
    }
    
    // Check left boundary (ensure tooltip stays on screen)
    if (x < 10) {
        // If it doesn't fit on the left, try placing it to the right with reduced offset
        x = mouseX + 10;
        // If still doesn't fit, center it
        if (x + tooltipWidth > viewportWidth - 10) {
            x = Math.max(10, (viewportWidth - tooltipWidth) / 2);
        }
    }
    
    // Check top boundary
    if (y < 10) {
        // If it doesn't fit above, try placing it below with reduced offset
        y = mouseY + 10;
        // If still doesn't fit, center it vertically
        if (y + tooltipHeight > viewportHeight - 10) {
            y = Math.max(10, (viewportHeight - tooltipHeight) / 2);
        }
    }
    
    return { x, y };
}

function updateTooltipPosition(mouseX, mouseY) {
    const tooltip = document.getElementById('tile-tooltip');
    if (!tooltip || stickyTileId || tooltip.getAttribute('aria-hidden') === 'true') return;
    
    // Throttle updates for better performance
    if (tooltipUpdateTimer) {
        clearTimeout(tooltipUpdateTimer);
    }
    
    tooltipUpdateTimer = setTimeout(() => {
        const position = calculateTooltipPosition(tooltip, mouseX, mouseY);
        tooltip.style.left = `${position.x}px`;
        tooltip.style.top = `${position.y}px`;
        tooltipUpdateTimer = null;
    }, 16); // ~60fps
}

function hideTooltipIfNotSticky(e) {
    const tooltip = document.getElementById('tile-tooltip');
    if (!tooltip) return;
    if (stickyTileId) return;
    
    // Clear any pending position updates
    if (tooltipUpdateTimer) {
        clearTimeout(tooltipUpdateTimer);
        tooltipUpdateTimer = null;
    }
    
    tooltip.setAttribute('aria-hidden', 'true');
    tooltip.style.display = 'none';
    tooltip.classList.remove('sticky');
}
globalThis.hideTooltipIfNotSticky = hideTooltipIfNotSticky;

function showTileTooltip(state, tile, x, y, sticky, forcePosition) {
    const tooltip = document.getElementById('tile-tooltip');
    if (!tooltip) return;
    
    // Get proper owner name with real nickname
    let ownerLabel = 'Unowned';
    if (tile.ownerId === 'natural') {
        ownerLabel = 'City';
    } else if (tile.ownerId && state.players[tile.ownerId]) {
        const player = state.players[tile.ownerId];
        ownerLabel = player.name || `Player ${tile.ownerId.slice(0, 4)}`;
    } else if (tile.ownerId) {
        ownerLabel = `Player ${tile.ownerId.slice(0, 4)}`;
    }
    let dailySpend = '';
    let employmentStatus = '';
    if (tile.type === 'home' && tile.occupiedBy && Array.isArray(state.citizens)) {
        const cit = state.citizens.find((c) => c.id === tile.occupiedBy);
        if (cit) {
            const spentAmount = cit.dailySpent || 0;
            const allowanceAmount = cit.dailyAllowance || 0;
            
            // Check if citizen is employed by looking through all workplaces
            let isEmployed = false;
            let employerTile = null;
            if (state.grid) {
                for (const row of state.grid) {
                    for (const gridTile of row) {
                        if (gridTile.type === 'workplace' && gridTile.employees && gridTile.employees.includes(cit.id)) {
                            isEmployed = true;
                            employerTile = gridTile;
                            break;
                        }
                    }
                    if (isEmployed) break;
                }
            }
            
            if (allowanceAmount === 0 && !cit.homeTileId) {
                // This shouldn't happen since homeless citizens don't occupy homes, but just in case
                dailySpend = `<div style="color: #ef4444;"><strong>Status:</strong> Homeless (no income)</div>`;
            } else {
                // Check for economic boom bonus
                let boomBonus = '';
                if (state.currentEvent && state.currentEvent.type === 'boom') {
                    const totalSpendingPower = allowanceAmount + 10;
                    boomBonus = `<div><strong>Boom Bonus:</strong> +$10 <span style="color: #94a3b8; font-size: 11px;">(total: $${totalSpendingPower})</span></div>`;
                }
                
                // Show employment status
                if (isEmployed) {
                    const employerLocation = employerTile ? ` at ${internalToUserTileId(employerTile.id)}` : '';
                    employmentStatus = `<div style="color: #10b981;"><strong>Employment:</strong> ✓ Employed${employerLocation}</div>`;
                } else {
                    employmentStatus = `<div style="color: #94a3b8;"><strong>Employment:</strong> Unemployed</div>`;
                }
                
                dailySpend = `
                    ${employmentStatus}
                    <div><strong>Daily Allowance:</strong> $${allowanceAmount}</div>
                    ${boomBonus}
                    <div><strong>Daily Spend:</strong> $${spentAmount} <span style="color: #94a3b8; font-size: 11px;">(rent + shopping)</span></div>
                `;
            }
        }
    }
    
    // Get heatmap information
    let heatmapInfo = '';
    const [r, c] = tile.id.split('-').map(n => parseInt(n));
    if (state.heatmap && state.heatmap[r] && state.heatmap[r][c]) {
        const heatTile = state.heatmap[r][c];
        const baseValue = tile.baseValue || 50;
        const multiplier = tile.heatmapValue || 1.0;
        
        // Add detailed factor breakdown
        let factorDetails = '';
        if (tile.level > 1) {
            factorDetails += `<div class="factor">• Level ${tile.level}: +${((tile.level - 1) * 30)}% value</div>`;
        }
        if (tile.type === 'store' && tile.earnHistory && tile.earnHistory.length > 0) {
            const avgEarnings = tile.earnHistory.reduce((sum, val) => sum + (val || 0), 0) / tile.earnHistory.length;

            // Calculate the actual profit multiplier using the same logic as backend
            // Linear scaling: base multiplier 1.0 + (avgEarnings - 15) / 50
            // Don't count first $15 in avgEarnings
            const profitMultiplier = 1.0 + Math.max(0, (avgEarnings - 15) / 50);
            const cappedMultiplier = Math.min(5.0, profitMultiplier);
            const profitBonus = ((cappedMultiplier - 1.0) * 100).toFixed(0);

            if (tile.closed) {
                factorDetails += `<div class="factor">• Store Closed: -40% value</div>`;
            } else {
                if (avgEarnings > 15) {
                    factorDetails += `<div class="factor">• Daily Profit ($${avgEarnings.toFixed(1)}): +${profitBonus}% value</div>`;
                } else if (avgEarnings > 0) {
                    factorDetails += `<div class="factor">• Low Profit ($${avgEarnings.toFixed(1)}): +${profitBonus}% value</div>`;
                } else if (avgEarnings < 0) {
                    factorDetails += `<div class="factor">• Losing Money ($${avgEarnings.toFixed(1)}): -20% value</div>`;
                }
            }
        }
        if (tile.type === 'home' && tile.occupiedBy) {
            factorDetails += `<div class="factor">• Occupied Home: +20% value</div>`;
        }
        if (state.marketConditions && state.marketConditions.housingCrisis && tile.type === 'home') {
            factorDetails += `<div class="factor">• Housing Crisis: +5% value</div>`;
        }
        if (state.marketConditions && state.marketConditions.retailDrought && tile.type === 'store') {
            factorDetails += `<div class="factor">• Retail Drought: +15% value</div>`;
        }
        if (tile.type === 'empty') {
            // Calculate empty tile scarcity multiplier (matching backend logic)
            let availableEmptyTiles = 0;
            const totalTiles = 100; // 10x10 grid
            
            if (state.grid) {
                for (let row of state.grid) {
                    for (let gridTile of row) {
                        if (gridTile.type === 'empty' && (!gridTile.ownerId || gridTile.ownerId === 'natural')) {
                            availableEmptyTiles++;
                        }
                    }
                }
            }
            
            const scarcityRatio = availableEmptyTiles / totalTiles;
            const baseScarcity = 0.5;
            const scarcityMultiplier = Math.pow(baseScarcity / Math.max(0.01, scarcityRatio), 1.5);
            const cappedScarcityMultiplier = Math.min(15.0, Math.max(1.0, scarcityMultiplier));
            
            if (cappedScarcityMultiplier > 1.1) {
                const scarcityBonus = ((cappedScarcityMultiplier - 1.0) * 100).toFixed(0);
                factorDetails += `<div class="factor">• Land Scarcity (${availableEmptyTiles}/${totalTiles} available): +${scarcityBonus}% value</div>`;
            }
            
            if (state.marketConditions && state.marketConditions.housingCrisis) {
                factorDetails += `<div class="factor">• Housing Crisis: +5% value</div>`;
            }
        }
        
        heatmapInfo = `
            <div><strong>Base Value:</strong> $${baseValue}</div>
            <div><strong>Market Multiplier:</strong> ${multiplier.toFixed(2)}x</div>
            <div><strong>Trend:</strong> ${heatTile.trend}</div>
            ${factorDetails ? `<div class="factors-title"><strong>Value Factors:</strong></div>${factorDetails}` : ''}
        `;
    }
    
    // Show value breakdown for built tiles
    let valueDisplay = `<div><strong>Value:</strong> $${tile.value}</div>`;
    if (tile.type !== 'empty' && tile.landValue !== undefined && tile.buildingValue !== undefined) {
        valueDisplay = `
            <div><strong>Total Value:</strong> $${tile.value}</div>
            <div style="margin-left: 12px; font-size: 0.9em;">Land: $${tile.landValue}</div>
            <div style="margin-left: 12px; font-size: 0.9em;">Building: $${tile.buildingValue}</div>
        `;
    }
    
    // Display workplace employment info if this is a workplace
    let workplaceInfo = '';
    if (tile.type === 'workplace' && tile.ownerId) {
        const capacity = tile.capacity || 4;
        const allowanceCap = tile.allowanceCap || 60;
        
        // Get actual employed citizens from the workplace's employees array
        const employees = tile.employees || [];
        const employedCount = employees.length;
        
        const capacityColor = employedCount >= capacity ? '#10b981' : '#94a3b8';
        workplaceInfo = `
            <div><strong>Job Slots:</strong> <span style="color: ${capacityColor};">${employedCount}/${capacity}</span></div>
            <div><strong>Allowance Cap:</strong> $${allowanceCap}</div>
            <div><strong>Daily Raise:</strong> +$2</div>
        `;
    }
    
    tooltip.innerHTML = `
        <div><strong>Tile:</strong> ${internalToUserTileId(tile.id)}</div>
        <div><strong>Type:</strong> ${tile.type}</div>
        <div><strong>Owner:</strong> ${ownerLabel}</div>
        ${valueDisplay}
        ${heatmapInfo}
        ${tile.type === 'apartment' ? `<div><strong>Occupancy:</strong> ${tile.units || 0} / ${tile.maxUnits || 0}</div>` : ''}
        ${tile.type === 'apartment' ? `<div><strong>Daily Maintenance:</strong> $${15 + ((tile.level || 1) * 20)}</div>` : ''}
        ${workplaceInfo}
        ${tile.type === 'home' ? `<div><strong>Rent:</strong> $${tile.rent}</div>` : ''}
        ${tile.type === 'home' ? `<div><strong>Occupied By:</strong> ${tile.occupiedBy || 'None'}</div>` : ''}
        ${tile.type === 'apartment' ? `<div><strong>Unit Rents:</strong> ${tile.unitRents ? tile.unitRents.map((rent, i) => `Unit ${i+1}: $${rent}`).join(', ') : 'None'}</div>` : ''}
        ${tile.type === 'store' ? `<div><strong>Operation Cost:</strong> $5</div>` : ''}
        ${tile.type === 'store' ? `<div><strong>Markup:</strong> ${tile.markup || 0}%</div>` : ''}
        ${tile.type === 'store' ? `<div><strong>Status:</strong> <span class="${tile.closed ? 'store-closed' : 'store-open'}">${tile.closed ? 'CLOSED' : 'Open'}</span></div>` : ''}
        ${tile.type === 'store' && !tile.closed ? `<div><strong>Customers (today):</strong> ${tile.dailyCustomers || 0}/${2 + (tile.level || 1) * 2}</div>` : ''}
        ${tile.type === 'store' && !tile.closed ? `<div><strong>Profit (today):</strong> $${tile.dailyProfit || 0}</div>` : ''}
        ${tile.type === 'store' && tile.closed ? `<div class="closed-message">Store is closed and not accepting customers</div>` : ''}
        ${dailySpend}
        ${tile.type === 'apartment' ? `<button class="show-more-btn" onclick="showApartmentModal('${tile.id}')" style="margin-top: 8px; background: var(--accent-blue); color: white; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer;">Show More Details</button>` : ''}
    `;

    // If sticky, append full controls like inspector
    if (sticky) {
        tooltip.classList.add('sticky');
        appendTileControls(tooltip, state, tile);
    } else if (false) { // disable buy button for non sticky tooltips
        tooltip.classList.remove('sticky');
        // For non-sticky tooltips, add buy button for purchasable properties (but not City Hall)
        if ((tile.ownerId === null || tile.ownerId === 'natural') && !(tile.type && tile.type.startsWith('city_hall'))) {
            const buyBtn = document.createElement('button');
            buyBtn.className = 'buy-button';
            buyBtn.setAttribute('data-action', 'buy');
            buyBtn.textContent = tile.ownerId === 'natural' ? 'Buy from City' : 'Buy';
            buyBtn.style.marginTop = '8px';
            buyBtn.addEventListener('click', () => {
                socket.emit('buyTile', { tileId: tile.id });
            });
            addButtonSounds(buyBtn, 'click', 5);
            tooltip.appendChild(buyBtn);
        }
    }

    // Position tooltip with boundary detection
    if (!sticky || forcePosition || tooltip.getAttribute('aria-hidden') === 'true') {
        // First make tooltip visible to get accurate dimensions
        tooltip.style.display = 'block';
        tooltip.style.visibility = 'hidden'; // Hide while measuring
        
        // Calculate optimal position
        const position = calculateTooltipPosition(tooltip, x, y);
        
        // Apply position
        tooltip.style.left = `${position.x}px`;
        tooltip.style.top = `${position.y}px`;
        
        // Make tooltip visible
        tooltip.style.visibility = 'visible';
    }

    // Apply tutorial restrictions if tutorial is active
    if (state.tutorial && state.tutorial.active) {
        disableNonTutorialElements(state);
        
        const allowedTileTypes = state.tutorial.allowedTileTypes;
        // Disable tooltip buttons for tile types not in allowedTileTypes
        if (Array.isArray(allowedTileTypes) && tile.type && !allowedTileTypes.includes(tile.type)) {
            // Disable all buttons inside the tooltip
            const buttons = tooltip.querySelectorAll('button');
            buttons.forEach(btn => {
                btn.disabled = true;
                btn.classList.add('tutorial-disabled');
                btn.title = 'This action is disabled in the tutorial';
            });
        }
    }

    tooltip.setAttribute('aria-hidden', 'false');
    tooltip.style.display = 'block';
}

async function render(state) {
	// Only render if game is started
	if (currentView !== VIEWS.GAME || !gameStarted) {
		return;
	}
	
	currentState = state;
	setInfoPanel(state);
	updatePlayerInfoWithCivicStanding();
	
	// Only show countdown if game hasn't ended
	if (!gameEnded) {
		startOrUpdateCountdown();
	} else {
		// Show game end banner if game has ended
		if (state.leaderboard && state.leaderboard.length > 0) {
			showGameEndBanner(state.leaderboard);
		}
	}

	// Initialize 3D renderer if not already done
	if (!renderer3D) {
		const container = document.getElementById('game-container-3d');
		if (container) {
			// Show loading screen
			showModelLoadingScreen();
			
			renderer3D = new MinuteMogul3DRenderer(container);
            DEBUG.renderer = renderer3D;
			
			// Preload all models before rendering
			await renderer3D.preloadModels((loaded, total) => {
				updateModelLoadingProgress(loaded, total);
			});
			
			// Hide loading screen
			hideModelLoadingScreen();
			
			// Set up callbacks for tile interaction
			renderer3D.onTileClick = (tileData, event) => {
				if (gameEnded) return;
				
				// Use currentState (not state parameter) to get fresh data
				if (!currentState || !currentState.grid) return;
				const tile = currentState.grid[tileData.row][tileData.col];
				
				// Handle sticky tooltip logic
				if (stickyTileId === tile.id) {
					stickyTileId = null;
					if (renderer3D) renderer3D.setStickyTileId(null);
					hideTooltipIfNotSticky();
				} else {
					stickyTileId = tile.id;
					hoverTileId = null;
					if (renderer3D) renderer3D.setStickyTileId(stickyTileId);
					showTileTooltip(currentState, tile, event.clientX || 0, event.clientY || 0, true, true);
				}
			};
			
			renderer3D.onTileHover = (tileData) => {
				if (gameEnded || stickyTileId) return;
				
				// Use currentState (not state parameter) to get fresh data
				if (!currentState || !currentState.grid) return;
				const tile = currentState.grid[tileData.row][tileData.col];
				
				if (hoverTileId !== tile.id) {
					hoverTileId = tile.id;
					showTileTooltip(currentState, tile, lastMouseX, lastMouseY, false);
				}
			};
			
			// Add global click handler to hide tooltips when clicking outside
			document.addEventListener('click', (ev) => {
				const tooltip = document.getElementById('tile-tooltip');
				if (!tooltip) return;

				const insideTooltip = tooltip.contains(ev.target);
				const insideCanvas = renderer3D.renderer.domElement.contains(ev.target);

				// Hide tooltip if clicking outside both tooltip and canvas
				if (!insideTooltip && !insideCanvas) {
					stickyTileId = null;
					if (renderer3D) renderer3D.setStickyTileId(null);
					hoverTileId = null;
					hideTooltipIfNotSticky();
				}
				// Also hide tooltip if clicking inside canvas but outside grid (not on any tile)
				else if (!insideTooltip && insideCanvas) {
					// Use raycasting to check if click is over a tile
					const rect = renderer3D.renderer.domElement.getBoundingClientRect();
					const mouseX = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
					const mouseY = -((ev.clientY - rect.top) / rect.height) * 2 + 1;

					// Temporarily set mouse position for raycasting
					const oldMouse = renderer3D.mouse.clone();
					renderer3D.mouse.set(mouseX, mouseY);

					const intersectedTile = renderer3D.raycastTiles();

					// Restore original mouse position
					renderer3D.mouse.copy(oldMouse);

					// If not over any tile, dismiss tooltip
					if (!intersectedTile) {
						stickyTileId = null;
						if (renderer3D) renderer3D.setStickyTileId(null);
						hoverTileId = null;
						hideTooltipIfNotSticky();
					}
				}
			});

			// Add global touch handler to hide tooltips when touching outside on mobile
			document.addEventListener('touchend', (ev) => {
				// Only handle single touches
				if (ev.touches.length !== 0 || ev.changedTouches.length !== 1) return;

				const tooltip = document.getElementById('tile-tooltip');
				if (!tooltip) return;

				const touch = ev.changedTouches[0];
				const insideTooltip = tooltip.contains(ev.target);
				const insideCanvas = renderer3D.renderer.domElement.contains(ev.target);

				// Hide tooltip if touching outside both tooltip and canvas
				if (!insideTooltip && !insideCanvas) {
					stickyTileId = null;
					if (renderer3D) renderer3D.setStickyTileId(null);
					hoverTileId = null;
					hideTooltipIfNotSticky();
				}
				// Also hide tooltip if touching inside canvas but outside grid (not on any tile)
				else if (!insideTooltip && insideCanvas) {
					// Use raycasting to check if touch is over a tile
					const rect = renderer3D.renderer.domElement.getBoundingClientRect();
					const mouseX = ((touch.clientX - rect.left) / rect.width) * 2 - 1;
					const mouseY = -((touch.clientY - rect.top) / rect.height) * 2 + 1;

					// Temporarily set mouse position for raycasting
					const oldMouse = renderer3D.mouse.clone();
					renderer3D.mouse.set(mouseX, mouseY);

					const intersectedTile = renderer3D.raycastTiles();

					// Restore original mouse position
					renderer3D.mouse.copy(oldMouse);

					// If not over any tile, dismiss tooltip
					if (!intersectedTile) {
						stickyTileId = null;
						if (renderer3D) renderer3D.setStickyTileId(null);
						hoverTileId = null;
						hideTooltipIfNotSticky();
					}
				}
			}, { passive: true });

			if (!tooltipHandlersSetup) {
				tooltipHandlersSetup = true;
			}
		}
	}

	// Render the grid using 3D renderer
	if (renderer3D) {
		await renderer3D.renderGrid(state, getOwnerColor);
	}
	
	// Refresh sticky tooltip if one is showing (after state update)
	if (stickyTileId) {
		// Find the tile by ID in the updated state
		let foundTile = null;
		for (let r = 0; r < state.grid.length; r++) {
			for (let c = 0; c < state.grid[r].length; c++) {
				if (state.grid[r][c].id === stickyTileId) {
					foundTile = state.grid[r][c];
					break;
				}
			}
			if (foundTile) break;
		}
		
		// If tile still exists, refresh the tooltip with updated data
		if (foundTile) {
			showTileTooltip(state, foundTile, lastMouseX, lastMouseY, true, false);
		}
	}

}

// Setup display name functionality
function setupDisplayName() {
    const input = document.getElementById('display-name-input');
    if (input && currentState && currentState.players[myPlayerId]) {
        const storedName = (() => { try { return localStorage.getItem(NAME_STORAGE_KEY) || ''; } catch (_) { return ''; } })();
        const serverName = currentState.players[myPlayerId].name || '';
        if (storedName) {
            input.value = storedName;
            if (storedName !== serverName) {
                socket.emit('setDisplayName', { name: storedName });
            }
        } else {
            input.value = serverName;
        }
    }
    const saveBtn = document.getElementById('display-name-save');
    if (saveBtn) {
        saveBtn.removeEventListener('click', handleDisplayNameSave); // Remove any existing listener
        saveBtn.addEventListener('click', handleDisplayNameSave);
    }
}

function handleDisplayNameSave() {
    const name = (document.getElementById('display-name-input').value || '').trim();
    try { localStorage.setItem(NAME_STORAGE_KEY, name); } catch (_) {}
    socket.emit('setDisplayName', { name });
}

// View management
function showWaitingRoom() {
    currentView = VIEWS.WAITING_ROOM;
    
    // Hide game elements
    const gameElements = ['game-grid', 'info-panel', 'earnings-panel', 'leaderboard', 'action-log'];
    gameElements.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.toggle('hidden', true);
    });
    
    // Show or create waiting room
    let waitingRoom = document.getElementById('waiting-room');
    if (!waitingRoom) {
        waitingRoom = createWaitingRoomHTML();
        document.body.appendChild(waitingRoom);
    }
    waitingRoom.classList.toggle('hidden', false);
    
    updateWaitingRoom();
}

function showGameView() {
    currentView = VIEWS.GAME;
    gameStarted = true;
    
    // Hide waiting room
    const waitingRoom = document.getElementById('waiting-room');
    if (waitingRoom) waitingRoom.style.display = 'none';
    
    // Show game elements
    const gameElements = ['game-grid', 'info-panel', 'earnings-panel', 'leaderboard', 'action-log'];
    gameElements.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.toggle('hidden', false);
    });
}

function showGameEndView() {
    currentView = VIEWS.GAME;
    gameStarted = true;
    
    // Hide waiting room
    const waitingRoom = document.getElementById('waiting-room');
    if (waitingRoom) waitingRoom.style.display = 'none';
    
    // Show game elements
    const gameElements = ['game-grid', 'info-panel', 'earnings-panel', 'leaderboard', 'action-log'];
    gameElements.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.toggle('hidden', false);
    });
    
    // Disable all game interactions
    disableGameInteractions();
    
    // Render the current state
    if (currentState) {
        render(currentState);
    }
}

function showPostGameView(rankings) {
    currentView = VIEWS.POST_GAME;
    
    // Hide other elements
    const gameElements = ['game-grid', 'waiting-room'];
    gameElements.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.toggle('hidden', true);
    });
    
    // Show or create post-game view
    let postGame = document.getElementById('post-game');
    if (!postGame) {
        postGame = createPostGameHTML();
        document.body.appendChild(postGame);
    }
    
    updatePostGameView(rankings);
    postGame.classList.toggle('hidden', false);
}

function createWaitingRoomHTML() {
    const waitingRoom = document.createElement('div');
    waitingRoom.id = 'waiting-room';
    waitingRoom.innerHTML = `
        <div class="waiting-room-backdrop">
            <div class="waiting-room-container">
                <!-- Prominent Countdown Banner (shown when countdown active) -->
                <div id="countdown-display" class="countdown-banner" style="display: none;">
                    <div class="countdown-icon">⏰</div>
                    <div class="countdown-content">
                        <div class="countdown-text">Game Starting In</div>
                        <div class="countdown-number">10</div>
                    </div>
                    <div class="countdown-pulse"></div>
                </div>
                
                <!-- Room Header -->
                <div class="room-header">
                    <div class="room-title-section">
                        <h2 id="room-title">🏢 Loading Room...</h2>
                        <div class="room-code-badge">
                            <span class="code-label">Room Code</span>
                            <span class="code-value" id="room-code-display">Loading...</span>
                        </div>
                    </div>
                </div>
                
                <!-- Main Content Grid -->
                <div class="waiting-room-content">
                    <!-- Left Column: Room Info & Players -->
                    <div class="waiting-room-left">
                        <div class="room-info-card">
                            <h3 class="card-title">📋 Game Settings</h3>
                            <div class="room-info-grid">
                                <div class="info-item">
                                    <span class="info-icon">👥</span>
                                    <div class="info-content">
                                        <span class="info-label">Players</span>
                                        <span class="info-value" id="player-count">0/8</span>
                                    </div>
                                </div>
                                <div class="info-item">
                                    <span class="info-icon">⏱️</span>
                                    <div class="info-content">
                                        <span class="info-label">Duration</span>
                                        <span class="info-value" id="game-duration">Free Play</span>
                                    </div>
                                </div>
                                <div class="info-item hidden">
                                    <span class="info-icon">👑</span>
                                    <div class="info-content">
                                        <span class="info-label">Host</span>
                                        <span class="info-value" id="room-host">Loading...</span>
                                    </div>
                                </div>
                                <div class="info-item" id="mid-game-joins-info" style="display: none;">
                                    <span class="info-icon">🚪</span>
                                    <div class="info-content">
                                        <span class="info-label">Mid-Game Joins</span>
                                        <span class="info-value" id="mid-game-joins-status">No</span>
                                    </div>
                                </div>
                                <div class="info-item">
                                    <span class="info-icon">🎯</span>
                                    <div class="info-content">
                                        <span class="info-label">Grid Size</span>
                                        <span class="info-value" id="grid-size-display">10×10</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                        
                        <div class="players-card">
                            <h3 class="card-title">👥 Players in Lobby</h3>
                            <div id="players-container" class="players-grid"></div>
                        </div>
                    </div>
                    
                    <!-- Right Column: Chat -->
                    <div class="waiting-room-right">
                        <div class="chat-card">
                            <h3 class="card-title">💬 Room Chat</h3>
                            <div id="waiting-room-chat-messages" class="chat-messages"></div>
                            <div class="chat-input-wrapper">
                                <div class="chat-input-container">
                                    <input type="text" id="waiting-room-chat-input" class="chat-input" placeholder="Say hello to your opponents..." maxlength="150">
                                    <button id="waiting-room-chat-send" class="btn btn-primary chat-send-btn">
                                        <span class="btn-text">Send</span>
                                        <span class="btn-icon">📤</span>
                                    </button>
                                </div>
                                <div class="chat-counter">
                                    <span id="waiting-room-char-count">0</span>/150
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
                
                <!-- Bottom Controls -->
                <div class="room-controls">
                    <button id="start-game-btn" class="btn btn-primary btn-large" style="display: none;">
                        <span class="btn-icon">🚀</span>
                        <span class="btn-text">Start Game</span>
                    </button>
                    <button id="leave-room-btn" class="btn btn-secondary btn-large">
                        <span class="btn-icon">🚪</span>
                        <span class="btn-text">Leave Room</span>
                    </button>
                </div>
            </div>
        </div>
    `;
    
    // Add styles
    const style = document.createElement('style');
    style.textContent = `
        #waiting-room {
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            z-index: 1000;
            display: flex;
            align-items: center;
            justify-content: center;
        }
        
        .waiting-room-backdrop {
            position: absolute;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: linear-gradient(135deg, rgba(20, 20, 30, 0.95), rgba(30, 30, 45, 0.95));
            backdrop-filter: blur(10px);
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
        }
        
        .waiting-room-container {
            background: var(--secondary-bg);
            border-radius: 16px;
            padding: 0;
            max-width: 1100px;
            width: 100%;
            max-height: calc(100vh - 40px);
            overflow: hidden;
            border: 2px solid var(--border-color);
            box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
            display: flex;
            flex-direction: column;
        }
        
        /* Prominent Countdown Banner */
        .countdown-banner {
            background: linear-gradient(135deg, #ff6b6b 0%, #ee5a6f 100%);
            padding: 20px 30px;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 20px;
            position: relative;
            overflow: hidden;
            border-bottom: 3px solid rgba(255, 255, 255, 0.3);
            animation: countdownPulse 2s ease-in-out infinite;
        }
        
        @keyframes countdownPulse {
            0%, 100% { box-shadow: 0 0 20px rgba(255, 107, 107, 0.5); }
            50% { box-shadow: 0 0 40px rgba(255, 107, 107, 0.8); }
        }
        
        .countdown-pulse {
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: radial-gradient(circle at center, rgba(255, 255, 255, 0.2) 0%, transparent 70%);
            animation: pulse 2s ease-in-out infinite;
        }
        
        @keyframes pulse {
            0%, 100% { opacity: 0.3; transform: scale(1); }
            50% { opacity: 0.6; transform: scale(1.05); }
        }
        
        .countdown-icon {
            font-size: 48px;
            animation: swing 1s ease-in-out infinite;
            z-index: 1;
        }
        
        @keyframes swing {
            0%, 100% { transform: rotate(-10deg); }
            50% { transform: rotate(10deg); }
        }
        
        .countdown-content {
            z-index: 1;
            text-align: center;
        }
        
        .countdown-text {
            font-size: 20px;
            font-weight: 600;
            color: rgba(255, 255, 255, 0.95);
            text-transform: uppercase;
            letter-spacing: 2px;
            margin-bottom: 5px;
            text-shadow: 0 2px 4px rgba(0, 0, 0, 0.3);
        }
        
        .countdown-number {
            font-size: 64px;
            font-weight: 900;
            color: white;
            line-height: 1;
            text-shadow: 0 4px 8px rgba(0, 0, 0, 0.4);
            font-family: 'Arial Black', sans-serif;
        }
        
        /* Room Header */
        .room-header {
            padding: 25px 30px;
            background: linear-gradient(135deg, var(--primary-bg) 0%, var(--surface-bg) 100%);
            border-bottom: 1px solid var(--border-color);
        }
        
        .room-title-section {
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
            gap: 15px;
        }
        
        .room-header h2 {
            color: var(--text-primary);
            margin: 0;
            font-size: 28px;
            font-weight: 700;
        }
        
        .room-code-badge {
            display: flex;
            align-items: center;
            gap: 10px;
            background: var(--accent-color);
            padding: 8px 20px;
            border-radius: 8px;
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
        }
        
        .code-label {
            color: rgba(255, 255, 255, 0.8);
            font-size: 12px;
            text-transform: uppercase;
            letter-spacing: 1px;
        }
        
        .code-value {
            color: white;
            font-size: 20px;
            font-weight: 900;
            letter-spacing: 2px;
            font-family: 'Courier New', monospace;
        }
        
        /* Main Content Grid */
        .waiting-room-content {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 20px;
            padding: 20px;
            overflow-y: auto;
            flex: 1;
        }
        
        .waiting-room-left,
        .waiting-room-right {
            display: flex;
            flex-direction: column;
            gap: 20px;
        }
        
        /* Card Styles */
        .room-info-card,
        .players-card,
        .chat-card {
            background: var(--primary-bg);
            border-radius: 12px;
            padding: 20px;
            border: 1px solid var(--border-color);
        }
        
        .card-title {
            color: var(--text-primary);
            margin: 0 0 15px 0;
            font-size: 18px;
            font-weight: 600;
        }
        
        /* Room Info Grid */
        .room-info-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 15px;
        }
        
        .info-item {
            display: flex;
            align-items: center;
            gap: 12px;
            padding: 12px;
            background: var(--secondary-bg);
            border-radius: 8px;
            border: 1px solid var(--surface-bg);
        }
        
        .info-icon {
            font-size: 24px;
            flex-shrink: 0;
        }
        
        .info-content {
            display: flex;
            flex-direction: column;
            gap: 2px;
            min-width: 0;
        }
        
        .info-label {
            color: var(--text-muted);
            font-size: 12px;
            text-transform: uppercase;
            letter-spacing: 0.5px;
        }
        
        .info-value {
            color: var(--text-primary);
            font-size: 16px;
            font-weight: 600;
        }

        .info-item:has(#grid-size-display) .info-label {
            color: rgba(255, 255, 255, 0.9);
        }

        .info-item:has(#grid-size-display) .info-value {
            color: white;
            font-weight: 800;
            font-size: 18px;
        }
        
        /* Players Grid */
        .players-card {
            flex: 1;
            display: flex;
            flex-direction: column;
        }
        
        .players-grid {
            display: flex;
            flex-direction: column;
            gap: 8px;
            overflow-y: auto;
            max-height: 300px;
        }
        
        .player-item {
            background: var(--secondary-bg);
            padding: 12px 16px;
            border-radius: 8px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            border: 1px solid var(--surface-bg);
            transition: all 0.2s ease;
        }
        
        .player-item:hover {
            background: var(--surface-bg);
            transform: translateX(2px);
        }
        
        .player-name {
            color: var(--text-primary);
            font-weight: 500;
            font-size: 15px;
        }
        
        .player-host {
            background: var(--accent-color);
            color: white;
            padding: 4px 10px;
            border-radius: 6px;
            font-size: 11px;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.5px;
        }
        
        /* Chat Card */
        .chat-card {
            flex: 1;
            display: flex;
            flex-direction: column;
            min-height: 0;
        }
        
        .chat-input-wrapper {
            margin-top: auto;
        }
        
        /* Room Controls */
        .room-controls {
            display: flex;
            gap: 15px;
            justify-content: center;
            padding: 20px 30px;
            background: var(--primary-bg);
            border-top: 1px solid var(--border-color);
        }
        
        .btn {
            padding: 14px 28px;
            border: none;
            border-radius: 8px;
            font-size: 16px;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.3s ease;
            display: flex;
            align-items: center;
            gap: 8px;
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
        }
        
        .btn-large {
            padding: 16px 32px;
            font-size: 18px;
        }
        
        .btn-icon {
            font-size: 20px;
        }
        
        .btn-primary {
            background: linear-gradient(135deg, var(--accent-color) 0%, #4a9eff 100%);
            color: white;
        }
        
        .btn-primary:hover {
            background: linear-gradient(135deg, var(--accent-hover) 0%, #3a8eef 100%);
            transform: translateY(-2px);
            box-shadow: 0 4px 12px rgba(59, 130, 246, 0.4);
        }
        
        .btn-secondary {
            background: var(--text-muted);
            color: white;
        }
        
        .btn-secondary:hover {
            background: #666;
            transform: translateY(-2px);
        }
        
        /* Scrollbar Styles */
        .waiting-room-content::-webkit-scrollbar,
        .players-grid::-webkit-scrollbar {
            width: 8px;
        }
        
        .waiting-room-content::-webkit-scrollbar-track,
        .players-grid::-webkit-scrollbar-track {
            background: var(--surface-bg);
            border-radius: 4px;
        }
        
        .waiting-room-content::-webkit-scrollbar-thumb,
        .players-grid::-webkit-scrollbar-thumb {
            background: var(--text-muted);
            border-radius: 4px;
        }
        
        .waiting-room-content::-webkit-scrollbar-thumb:hover,
        .players-grid::-webkit-scrollbar-thumb:hover {
            background: var(--text-secondary);
        }
        
        /* Mobile Responsive */
        @media (max-width: 968px) {
            .waiting-room-content {
                grid-template-columns: 1fr;
            }
            
            .countdown-number {
                font-size: 48px;
            }
            
            .countdown-text {
                font-size: 16px;
            }
            
            .room-info-grid {
                grid-template-columns: 1fr;
            }

            .info-item {
                padding: 15px;
            }

            /* Maintain grid size highlight on mobile */
            .info-item:has(#grid-size-display) {
                background: linear-gradient(135deg, var(--accent-color), #4a9eff);
            }
            
            .room-title-section {
                flex-direction: column;
                align-items: flex-start;
            }
        }
        
        @media (max-width: 640px) {
            .waiting-room-container {
                max-height: 100vh;
                border-radius: 0;
                border: none;
            }
            
            .waiting-room-backdrop {
                padding: 0;
            }
            
            .room-header {
                padding: 20px;
            }
            
            .room-header h2 {
                font-size: 22px;
            }
            
            .countdown-banner {
                padding: 15px 20px;
            }
            
            .countdown-icon {
                font-size: 36px;
            }
            
            .countdown-number {
                font-size: 40px;
            }
            
            .room-controls {
                flex-direction: column;
            }
            
            .btn-large {
                width: 100%;
                justify-content: center;
            }
        }
        
        /* Chat Styles */
        .waiting-room-chat {
            margin: 20px 0;
            background: var(--primary-bg);
            border-radius: 8px;
            padding: 15px;
            border: 1px solid var(--card-bg);
        }
        
        .waiting-room-chat h3 {
            margin: 0 0 15px 0;
            color: var(--text-primary);
            font-size: 1rem;
            display: flex;
            align-items: center;
            gap: 8px;
        }
        
        .waiting-room-chat h3:before {
            content: '💬';
            font-size: 1.2rem;
        }
        
        .chat-messages {
            height: 200px;
            overflow-y: auto;
            background: var(--secondary-bg);
            border: 1px solid var(--surface-bg);
            border-radius: 6px;
            padding: 10px;
            margin-bottom: 10px;
            scroll-behavior: smooth;
        }
        
        .chat-message {
            margin-bottom: 8px;
            padding: 6px 0;
            border-bottom: 1px solid rgba(255, 255, 255, 0.05);
            word-wrap: break-word;
            font-size: 0.85rem;
        }
        
        .chat-message:last-child {
            border-bottom: none;
            margin-bottom: 0;
        }
        
        .chat-message-header {
            display: flex;
            align-items: center;
            gap: 8px;
            margin-bottom: 2px;
        }
        
        .chat-player-name {
            font-weight: 600;
            font-size: 0.8rem;
        }
        
        .chat-timestamp {
            font-size: 0.7rem;
            color: var(--text-muted);
        }
        
        .chat-message-text {
            color: var(--text-secondary);
            line-height: 1.4;
        }
        
        .chat-input-container {
            display: flex;
            gap: 8px;
            margin-bottom: 5px;
        }
        
        .chat-input {
            flex: 1;
            padding: 8px 12px;
            border: 1px solid var(--surface-bg);
            border-radius: 6px;
            background: var(--secondary-bg);
            color: var(--text-primary);
            font-size: 0.9rem;
            transition: border-color 0.2s ease;
        }
        
        .chat-input:focus {
            outline: none;
            border-color: var(--accent-blue);
            box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.2);
        }
        
        .chat-input::placeholder {
            color: var(--text-muted);
        }
        
        .chat-send-btn {
            padding: 8px 16px;
            font-size: 0.85rem;
            min-width: 60px;
        }
        
        .chat-counter {
            text-align: right;
            font-size: 0.75rem;
            color: var(--text-muted);
        }
        
        .chat-counter.warning {
            color: var(--accent-orange);
        }
        
        .chat-counter.danger {
            color: var(--accent-red);
        }
        
        .chat-messages::-webkit-scrollbar {
            width: 6px;
        }
        
        .chat-messages::-webkit-scrollbar-track {
            background: var(--primary-bg);
            border-radius: 3px;
        }
        
        .chat-messages::-webkit-scrollbar-thumb {
            background: var(--surface-bg);
            border-radius: 3px;
        }
        
        .chat-messages::-webkit-scrollbar-thumb:hover {
            background: var(--accent-blue);
        }
    `;
    document.head.appendChild(style);
    
    // Add event listeners
    const startGameBtn = waitingRoom.querySelector('#start-game-btn');
    startGameBtn.addEventListener('click', () => {
        socket.emit('requestStartGame');
    });
    addButtonSounds(startGameBtn, 'click', 1);

    const leaveRoomBtn = waitingRoom.querySelector('#leave-room-btn');
    leaveRoomBtn.addEventListener('click', () => {
        window.location.href = '/';
    });
    addButtonSounds(leaveRoomBtn, 'click', 2);
    
    // Chat functionality
    const chatInput = waitingRoom.querySelector('#waiting-room-chat-input');
    const chatSendBtn = waitingRoom.querySelector('#waiting-room-chat-send');
    const charCounter = waitingRoom.querySelector('#waiting-room-char-count');
    
    // Character counter
    chatInput.addEventListener('input', () => {
        const length = chatInput.value.length;
        charCounter.textContent = length;
        
        // Update counter color based on length
        charCounter.parentElement.classList.remove('warning', 'danger');
        if (length > 120) {
            charCounter.parentElement.classList.add('danger');
        } else if (length > 100) {
            charCounter.parentElement.classList.add('warning');
        }
    });
    
    // Send message function
    function sendWaitingRoomMessage() {
        const message = chatInput.value.trim();
        if (message) {
            socket.emit('sendChatMessage', { message });
            chatInput.value = '';
            charCounter.textContent = '0';
            charCounter.parentElement.classList.remove('warning', 'danger');
        }
    }
    
    // Send button click
    chatSendBtn.addEventListener('click', sendWaitingRoomMessage);
    
    // Enter key to send
    chatInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            sendWaitingRoomMessage();
        }
    });
    
    // Request chat history when room is created
    socket.emit('getChatHistory');
    
    return waitingRoom;
}

function createPostGameHTML() {
    const postGame = document.createElement('div');
    postGame.id = 'post-game';
    postGame.innerHTML = `
        <div class="post-game-container">
            <h2>🏆 Game Over!</h2>
            <div id="final-rankings" class="rankings"></div>
            <div class="post-game-controls">
                <button id="new-game-btn" class="btn btn-primary">Play Again</button>
                <button id="home-btn" class="btn btn-secondary">Back to Lobby</button>
            </div>
        </div>
    `;
    
    // Add event listeners
    const newGameBtn = postGame.querySelector('#new-game-btn');
    newGameBtn.addEventListener('click', () => {
        window.location.reload();
    });
    addButtonSounds(newGameBtn, 'click', 3);
    
    const homeBtn = postGame.querySelector('#home-btn');
    homeBtn.addEventListener('click', () => {
        window.location.href = '/';
    });
    addButtonSounds(homeBtn, 'click', 4);
    
    return postGame;
}

function updateWaitingRoom() {
    if (!roomInfo) return;
    
    // Ensure players array exists
    if (!roomInfo.players) {
        roomInfo.players = [];
    }
    
    // Update room info
    const roomTitle = document.getElementById('room-title');
    if (roomTitle) {
        roomTitle.textContent = `🏢 ${roomInfo.name || 'Unknown'}`;
    }

    const roomCodeDisplay = document.getElementById('room-code-display');
    if (roomCodeDisplay) {
        roomCodeDisplay.textContent = roomInfo.id || 'Loading...';
    }
    
    const playerCount = document.getElementById('player-count');
    if (playerCount) {
        // Show slots instead of active players if game has started
        if (roomInfo.gameStarted && roomInfo.totalSlots !== undefined) {
            playerCount.textContent = `${roomInfo.totalSlots}/${roomInfo.maxPlayers || 8} slots taken`;
        } else {
            playerCount.textContent = `${roomInfo.players.length}/${roomInfo.maxPlayers || 8}`;
        }
    }
    
    const gameDuration = document.getElementById('game-duration');
    if (gameDuration) {
        gameDuration.textContent = roomInfo.duration === 0 ? 'Free Play' : formatDuration(roomInfo.duration);
    }
    
    // Update mid-game joins info
    const midGameJoinsInfo = document.getElementById('mid-game-joins-info');
    const midGameJoinsStatus = document.getElementById('mid-game-joins-status');
    if (midGameJoinsInfo && midGameJoinsStatus) {
        midGameJoinsInfo.style.display = 'flex';
        midGameJoinsStatus.textContent = roomInfo.allowMidGameJoins ? 'Yes' : 'No';
        midGameJoinsStatus.style.color = roomInfo.allowMidGameJoins ? 'var(--success-color)' : 'var(--text-muted)';
    }

    // Update grid size display
    const gridSizeDisplay = document.getElementById('grid-size-display');
    if (gridSizeDisplay && roomInfo.gridSize) {
        gridSizeDisplay.textContent = `${roomInfo.gridSize}×${roomInfo.gridSize}`;
    }

    // Update room host display
    const roomHost = document.getElementById('room-host');
    if (roomHost) {
        const hostPlayer = roomInfo.players.find(p => p.isHost);
        roomHost.textContent = hostPlayer ? (hostPlayer.displayName || hostPlayer.name || 'Unknown') : 'None';
    }
    
    // Update players list
    const playersContainer = document.getElementById('players-container');
    if (playersContainer) {
        playersContainer.innerHTML = roomInfo.players.map(player => `
            <div class="player-item">
                <span class="player-name">${player.displayName || player.name || 'Unknown'}</span>
                ${player.isHost ? '<span class="player-host">HOST</span>' : ''}
            </div>
        `).join('');
    }
    
    // Show start button for host
    const startBtn = document.getElementById('start-game-btn');
    if (startBtn) {
        startBtn.style.display = isHost ? 'block' : 'none';
    }
    
    // Update host display
    const hostPlayer = roomInfo.players.find(p => p.isHost);
    const hostDisplay = document.getElementById('room-host');
    if (hostDisplay) {
        hostDisplay.textContent = hostPlayer ? hostPlayer.displayName || hostPlayer.name : 'Unknown';
    }
}

function updatePostGameView(rankings) {
    const rankingsEl = document.getElementById('final-rankings');
    if (rankingsEl && rankings) {
        rankingsEl.innerHTML = rankings.map((player, index) => `
            <div class="ranking-item ${player.playerId === myPlayerId ? 'my-ranking' : ''}">
                <span class="rank">#${index + 1}</span>
                <span class="player-name">${player.displayName || player.name || 'Unknown'}</span>
                <span class="net-worth">$${player.netWorth.toLocaleString()}</span>
            </div>
        `).join('');
    }
}

function formatDuration(seconds) {
    if (seconds < 3600) {
        return `${Math.floor(seconds / 60)} minutes`;
    } else {
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        return minutes > 0 ? `${hours}h ${minutes}m` : `${hours} hour${hours > 1 ? 's' : ''}`;
    }
}


// Extract room ID from URL and join room
(function initializeRoom() {
    const path = window.location.pathname;
    const searchParams = new URLSearchParams(window.location.search);
    const joinMatch = path.match(/\/join\/([A-Z0-9]{6})/);
    const gameMatch = path.match(/\/game\/([A-Z0-9]{6})/);
    const isTutorial = searchParams.get('tutorial') === 'true';

    console.log('Room initialization:', {
        path,
        searchParams: Object.fromEntries(searchParams),
        joinMatch,
        gameMatch,
        isTutorial
    });

    if (!joinMatch && !gameMatch) {
        // Not on a room/game page, redirect to homepage
        window.location.href = '/';
        return;
    }

    if (joinMatch) {
        currentRoomId = joinMatch[1];
        console.log(`Joining room ${currentRoomId}, isTutorial: ${isTutorial}`);

        // Join the room (tutorial rooms allow joining started games)
        socket.emit('joinRoom', { roomId: currentRoomId, allowGameJoin: true });

        // If this is a tutorial room, start tutorial after joining
        if (isTutorial) {
            console.log('Detected tutorial room, will start tutorial after joining');
            // Store the tutorial flag for use after room join
            window.isTutorialRoom = true;
        }
    } else if (gameMatch) {
        currentRoomId = gameMatch[1];
        // Join the game (allow started games)
        socket.emit('joinRoom', { roomId: currentRoomId, allowGameJoin: true });
    }
})();

// Handle room joining response
socket.on('roomJoined', (payload) => {
    currentState = payload.gameState;
    gameStateUpdate(currentState);

    roomInfo = payload.room;
    console.log('Joined room:', roomInfo);
    
    // Now identify with persistent playerId
    let pid = '';
    let token = '';
    let storedName = '';
    try { pid = localStorage.getItem('minute_mogul_player_id') || ''; } catch (_) { pid = ''; }
    try { token = localStorage.getItem('minute_mogul_auth') || ''; } catch (_) { token = ''; }
    try { storedName = localStorage.getItem(NAME_STORAGE_KEY) || ''; } catch (_) { storedName = ''; }
    socket.emit('identify', { playerId: pid, authToken: token, displayName: storedName });
    setTimeout(() => {
        DEBUG.init();
    }, 1000);
});

// Handle successful identification
socket.on('welcome', (payload) => {
    myPlayerId = payload.playerId;
    currentState = payload.state;
    
    // Merge roomInfo from welcome with existing roomInfo from roomJoined
    if (roomInfo) {
        roomInfo = { ...roomInfo, ...payload.roomInfo };
    } else {
        roomInfo = payload.roomInfo;
    }
    
    // Ensure players array exists
    if (!roomInfo.players) {
        roomInfo.players = [];
    }
    
    isHost = payload.roomInfo.isHost;
    gameStarted = payload.roomInfo.gameStarted;
    gameEnded = payload.roomInfo.gameEnded;

    console.log('Room info:', {
        isHost,
        gameStarted,
        gameEnded,
        isTutorialRoom: payload.roomInfo.isTutorialRoom || window.isTutorialRoom
    });
    
    // Store player info
    try { localStorage.setItem('minute_mogul_player_id', payload.playerId); } catch (_) {}
    if (payload.authToken) {
        try { localStorage.setItem('minute_mogul_auth', payload.authToken); } catch (_) {}
    }
    
    // Initialize tutorial system
    initializeTutorial();

    // Start tutorial if this is a tutorial room
    if (window.isTutorialRoom) {
        console.log('Starting tutorial for tutorial room');
        // Small delay to ensure everything is initialized
        setTimeout(() => {
            socket.emit('startTutorial');
        }, 100);
        // Clear the flag after starting tutorial
        delete window.isTutorialRoom;
    }

    // Show appropriate view
    if (gameEnded) {
        showGameEndView();
    } else if (gameStarted) {
        showGameView();
        render(currentState);
        
        // Add pause button for host
        setTimeout(addPauseButton, 200);
        
        // Check if game is paused and show overlay if needed
        if (payload.roomInfo.isPaused) {
            isGamePaused = true;
            const pauserName = payload.roomInfo.pausedBy ? 
                (currentState.players[payload.roomInfo.pausedBy]?.displayName || 'Host') : 
                'Host';
            showPauseOverlay(`Game paused by ${pauserName}`, true);
            updatePauseButtonState(true);
        }
    } else {
        showWaitingRoom();
    }
    
    // Setup display name
    setupDisplayName();
});

socket.on('actionError', (payload) => {
	if (!payload || !payload.message) return;
	// simple feedback; could be improved with toasts
	if (payload.code === 'ROOM_NOT_FOUND' || payload.code === 'ROOM_FULL' || payload.code === 'GAME_STARTED' || payload.code === 'NOT_ORIGINAL_PLAYER') {
		// Redirect to homepage with error
		window.location.href = `/?error=${encodeURIComponent(payload.message)}`;
	} else {
		alert(payload.message);
	}
});

// Room event handlers
socket.on('playerJoined', (payload) => {
    if (roomInfo) {
        // Ensure players array exists
        if (!roomInfo.players) {
            roomInfo.players = [];
        }
        
        // Check if player already exists to prevent duplicates
        const existingPlayer = roomInfo.players.find(p => p.id === payload.player.id);
        if (!existingPlayer) {
            roomInfo.players.push(payload.player);
            updateWaitingRoom();
            Toast.show(`${payload.player.name} joined the room`, 'info');
        }
    }
});

socket.on('playerLeft', (payload) => {
    if (roomInfo && roomInfo.players) {
        roomInfo.players = roomInfo.players.filter(p => p.id !== payload.playerId);
        updateWaitingRoom();
        Toast.show('A player left the room', 'info');
    }
});

socket.on('newHost', (payload) => {
    if (roomInfo && roomInfo.players) {
        // Update host status
        roomInfo.players.forEach(p => {
            p.isHost = p.id === payload.hostId;
        });
        isHost = payload.hostId === myPlayerId;
        updateWaitingRoom();
        
        if (isHost) {
            Toast.show('You are now the host!', 'info');
            
            // If game is in progress, add pause button for new host
            if (gameStarted && !gameEnded) {
                setTimeout(() => {
                    addPauseButton();
                    // Update button state if game is paused
                    if (isGamePaused) {
                        updatePauseButtonState(true);
                    }
                }, 100);
            }
        } else {
            // Remove pause button if player is no longer host
            const pauseBtn = document.getElementById('pause-game-btn');
            if (pauseBtn) {
                pauseBtn.remove();
            }
        }
    }
});

socket.on('gameStartingCountdown', (payload) => {
    const countdown = document.getElementById('countdown-display');
    if (countdown) {
        countdown.style.display = 'block';
        countdown.querySelector('.countdown-number').textContent = payload.seconds;
        
        if (payload.seconds <= 3) {
            countdown.style.background = '#dc3545';
        }
    }
});

socket.on('countdownCancelled', () => {
    const countdown = document.getElementById('countdown-display');
    if (countdown) {
        countdown.style.display = 'none';
        countdown.style.background = 'var(--accent-color)';
    }
});

socket.on('gameStarted', async (payload) => {
    currentState = payload.gameState;

    // Wait for audio system to be ready before starting gameplay
    if (!audioManager.isReady()) {
        console.log('Game started but audio is still loading. Waiting for audio...');

        // Show loading message
        Toast.show('Loading audio files...', 'info', { ttl: 2000 });

        // Wait for audio to load
        await new Promise(resolve => {
            const checkAudioReady = () => {
                if (audioManager.isReady()) {
                    resolve();
                } else {
                    setTimeout(checkAudioReady, 100);
                }
            };
            checkAudioReady();
        });

        Toast.show('Audio loaded! Starting game...', 'success', { ttl: 2000 });
    }

    // Redirect to game URL if we're not already there
    const path = window.location.pathname;
    const isOnGameURL = path.match(/\/game\/([A-Z0-9]{6})/);

    if (!isOnGameURL && currentRoomId) {
        // Redirect to the game URL
        window.history.replaceState(null, '', `/game/${currentRoomId}`);
    }

    showGameView();
    render(currentState);

    // Initialize chat system for the game
    setTimeout(initializeChatSystem, 100);
    
    // Add pause button for host
    setTimeout(addPauseButton, 200);

    Toast.show('Game started! Good luck!', 'success', { ttl: 4000 });
});

socket.on('gameOver', (payload) => {
    gameEnded = true;
    
    // Show game end banner with winner information
    showGameEndBanner(payload.rankings);
    
    // Disable all game interactions
    disableGameInteractions();
    
    // Show post game view
    showPostGameView(payload.rankings);
    Toast.show('Game Over!', 'info', { ttl: 5000 });
});

// Handle world reset event (daily reset at 5 AM EST)
socket.on('worldReset', (payload) => {
    console.log('[World Reset] World has been reset:', payload.message);
    Toast.show(payload.message, 'warning', { ttl: 8000 });
});

// Handle force disconnect (used for daily reset)
socket.on('forceDisconnect', (payload) => {
    console.log('[Force Disconnect]', payload.reason);
    
    // Show a modal or overlay to inform the player
    const overlay = document.createElement('div');
    overlay.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: rgba(0, 0, 0, 0.9);
        z-index: 10000;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        backdrop-filter: blur(8px);
    `;
    
    overlay.innerHTML = `
        <div style="text-align: center; color: white; max-width: 600px; padding: 40px;">
            <div style="font-size: 72px; margin-bottom: 20px;">🔄</div>
            <h2 style="font-size: 36px; margin-bottom: 15px; font-weight: 700;">World Reset</h2>
            <p style="font-size: 20px; color: rgba(255, 255, 255, 0.9); margin-bottom: 30px;">${payload.reason}</p>
            ${payload.canRejoin ? `
                <button onclick="window.location.reload()" style="
                    background: linear-gradient(135deg, #ff6b00 0%, #ff0064 100%);
                    color: white;
                    border: none;
                    padding: 15px 40px;
                    border-radius: 50px;
                    font-size: 18px;
                    font-weight: 700;
                    cursor: pointer;
                    box-shadow: 0 6px 25px rgba(255, 107, 0, 0.5);
                    text-transform: uppercase;
                    letter-spacing: 1px;
                ">
                    Rejoin Game
                </button>
            ` : ''}
        </div>
    `;
    
    document.body.appendChild(overlay);
});

// Marketplace functionality
let marketplaceState = {
    listings: [],
    filters: {
        homes: true,
        stores: true,
        workplaces: true,
        empty: true,
        showCityOwned: true
    },
    sortBy: 'value',
    sellFilters: {
        homes: true,
        stores: true,
        workplaces: true,
        empty: true
    },
    sellSortBy: 'value',
    activeTab: 'buy'
};

// Marketplace modal controls
function setupMarketplaceControls() {
    const openBtn = document.getElementById('open-marketplace');
    const closeBtn = document.getElementById('close-marketplace');
    const modal = document.getElementById('marketplace-modal');
    
    if (openBtn) {
        openBtn.addEventListener('click', () => {
            modal.style.display = 'flex';
            audioManager.playSound('switch', 1);
            refreshMarketplace();
        });
        addButtonSounds(openBtn, 'click', 5);
    }
    
    if (closeBtn) {
        closeBtn.addEventListener('click', () => {
            modal.style.display = 'none';
            audioManager.playSound('switch', 2);
        });
        addButtonSounds(closeBtn, 'click', 1);
    }

    // Close modal when clicking outside
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.style.display = 'none';
            audioManager.playSound('switch', 3);
        }
    });
    
    // Setup tab switching
    const buyTab = document.getElementById('buy-tab');
    const sellTab = document.getElementById('sell-tab');
    const buyContent = document.getElementById('buy-tab-content');
    const sellContent = document.getElementById('sell-tab-content');
    
    if (buyTab && sellTab && buyContent && sellContent) {
        buyTab.addEventListener('click', () => {
            marketplaceState.activeTab = 'buy';
            buyTab.classList.add('active');
            sellTab.classList.remove('active');
            buyContent.classList.add('active');
            sellContent.classList.remove('active');
            refreshMarketplace();
        });
        
        sellTab.addEventListener('click', () => {
            marketplaceState.activeTab = 'sell';
            sellTab.classList.add('active');
            buyTab.classList.remove('active');
            sellContent.classList.add('active');
            buyContent.classList.remove('active');
            refreshSellMarketplace();
        });
    }
    
    // Setup buy tab filters
    const filterInputs = [
        'filter-homes', 'filter-stores', 'filter-workplaces', 
        'filter-empty', 'show-city-owned'
    ];
    
    filterInputs.forEach(id => {
        const input = document.getElementById(id);
        if (input) {
            input.addEventListener('change', () => {
                let filterKey;
                if (id === 'show-city-owned') {
                    filterKey = 'showCityOwned';
                } else {
                    filterKey = id.replace('filter-', '').replace('-', '');
                }
                marketplaceState.filters[filterKey] = input.checked;
                refreshMarketplace();
            });
        }
    });
    
    // Setup buy tab sort
    const sortSelect = document.getElementById('marketplace-sort');
    if (sortSelect) {
        sortSelect.addEventListener('change', () => {
            marketplaceState.sortBy = sortSelect.value;
            refreshMarketplace();
        });
    }
    
    // Setup sell tab filters
    const sellFilterInputs = [
        'sell-filter-homes', 'sell-filter-stores', 'sell-filter-workplaces', 
        'sell-filter-empty'
    ];
    
    sellFilterInputs.forEach(id => {
        const input = document.getElementById(id);
        if (input) {
            input.addEventListener('change', () => {
                const filterKey = id.replace('sell-filter-', '');
                marketplaceState.sellFilters[filterKey] = input.checked;
                refreshSellMarketplace();
            });
        }
    });
    
    // Setup sell tab sort
    const sellSortSelect = document.getElementById('sell-marketplace-sort');
    if (sellSortSelect) {
        sellSortSelect.addEventListener('change', () => {
            marketplaceState.sellSortBy = sellSortSelect.value;
            refreshSellMarketplace();
        });
    }
}

// List property modal controls
function setupListPropertyControls() {
    const closeBtn = document.getElementById('close-list-property');
    const modal = document.getElementById('list-property-modal');
    const confirmBtn = document.getElementById('confirm-list-property');
    
    if (closeBtn) {
        closeBtn.addEventListener('click', () => {
            modal.style.display = 'none';
        });
    }
    
    if (modal) {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.style.display = 'none';
            }
        });
    }
    
    if (confirmBtn) {
        confirmBtn.addEventListener('click', () => {
            const priceInput = document.getElementById('asking-price');
            const price = parseInt(priceInput.value);
            const tileId = confirmBtn.dataset.tileId;

            if (price > 0 && tileId) {
                const tile = getTileById(tileId);
                socket.emit('listProperty', { tileId, askingPrice: price });
                modal.style.display = 'none';
                Toast.show('Property listed for sale!', 'success');

                // Track marketplace listing
                gaTracker.trackMarketplaceTransaction('list', tile?.type || 'unknown', price);
            }
        });
    }
}

function refreshMarketplace() {
    if (!currentState) return;
    
    const listings = getMarketplaceListings();
    const filteredListings = filterListings(listings);
    const sortedListings = sortListings(filteredListings);
    renderMarketplaceListings(sortedListings);
}

function getMarketplaceListings() {
    const listings = [];
    
    // Add properties that are listed for sale OR available for purchase (city-owned properties, but exclude unowned empty tiles)
    for (let r = 0; r < currentState.grid.length; r++) {
        for (let c = 0; c < currentState.grid[r].length; c++) {
            const tile = currentState.grid[r][c];
            // Include: 1) Listed properties, 2) City-owned properties, 3) Unowned non-empty properties
            // Exclude: Unowned empty tiles (unless they are listed)
            const shouldInclude = tile && (
                tile.isListed || 
                (tile.ownerId === 'natural' && !['city_hall_construction', 'city_hall_tier_1', 'city_hall_tier_2', 'city_hall_tier_3', 'city_hall_tier_4', 'city_hall_tier_5'].includes(tile.type)) || 
                (tile.ownerId === null && tile.type !== 'empty')
            );
            if (shouldInclude) {
                // Calculate average daily profit for stores
                let avgDailyProfit = null;
                if (tile.type === 'store' && tile.earnHistory && tile.earnHistory.length > 0) {
                    const totalProfit = tile.earnHistory.reduce((sum, val) => sum + (val || 0), 0);
                    avgDailyProfit = Math.round(totalProfit / tile.earnHistory.length);
                }
                
                const listing = {
                    tileId: tile.id,
                    type: tile.type,
                    level: tile.level || 0,
                    value: tile.value,
                    rent: tile.rent || 0,
                    markup: tile.markup || 0,
                    avgDailyProfit: avgDailyProfit,
                    ownerId: tile.ownerId,
                    ownerName: getOwnerName(tile.ownerId),
                    occupiedBy: tile.occupiedBy,
                    closed: tile.closed || false,
                    location: internalToUserTileId(tile.id),
                    isListed: tile.isListed || false,
                    askingPrice: tile.askingPrice || tile.value
                };
                listings.push(listing);
            }
        }
    }
    
    return listings;
}

function getOwnerName(ownerId) {
    if (ownerId === null) return 'Unowned';
    if (ownerId === 'natural') return 'City';
    if (currentState.players[ownerId]) {
        return currentState.players[ownerId].name || `Player ${ownerId.slice(0, 4)}`;
    }
    return `Unknown ${ownerId.slice(0, 4)}`;
}

function filterListings(listings) {
    return listings.filter(listing => {
        // Type filters
        if (!marketplaceState.filters.homes && listing.type === 'home') return false;
        if (!marketplaceState.filters.stores && listing.type === 'store') return false;
        if (!marketplaceState.filters.workplaces && listing.type === 'workplace') return false;
        if (!marketplaceState.filters.empty && listing.type === 'empty') return false;
        
        // City-owned filter
        if (!marketplaceState.filters.showCityOwned && listing.ownerId === 'natural') return false;
        
        return true;
    });
}

function sortListings(listings) {
    return listings.sort((a, b) => {
        switch (marketplaceState.sortBy) {
            case 'value':
                return a.askingPrice - b.askingPrice;
            case 'value-desc':
                return b.askingPrice - a.askingPrice;
            case 'type':
                return a.type.localeCompare(b.type);
            case 'level':
                return b.level - a.level;
            case 'location':
                return a.location.localeCompare(b.location);
            default:
                return 0;
        }
    });
}

function renderMarketplaceListings(listings) {
    const container = document.getElementById('marketplace-list');
    if (!container) return;
    
    if (listings.length === 0) {
        container.innerHTML = '<div class="no-listings">No properties match your filters</div>';
        return;
    }
    
    container.innerHTML = listings.map(listing => {
        const isOwnedByMe = listing.ownerId === myPlayerId;
        const canAfford = currentState.players[myPlayerId]?.cash >= listing.askingPrice;
        
        return `
            <div class="property-listing">
                <div class="property-info">
                    <div class="property-title">
                        ${getPropertyTypeIcon(listing.type)} ${listing.type.charAt(0).toUpperCase() + listing.type.slice(1)} 
                        Level ${listing.level} ${listing.location}
                    </div>
                    <div class="property-details">
                        Owner: ${listing.ownerName} | 
                        ${listing.type === 'home' ? `Rent: $${listing.rent}` : ''}
                        ${listing.type === 'store' ? `Markup: ${listing.markup}%` : ''}
                        ${listing.type === 'store' && listing.avgDailyProfit !== null ? `| Avg Daily Profit: $${listing.avgDailyProfit}` : ''}
                        ${listing.occupiedBy ? `| Occupied` : ''}
                        ${listing.closed ? `| CLOSED` : ''}
                    </div>
                </div>
                <div class="property-price">$${listing.askingPrice}</div>
                <div class="property-actions">
                    ${!isOwnedByMe ? `
                        <button class="buy-listing-btn" 
                                onclick="buyProperty('${listing.tileId}')"
                                ${!canAfford ? 'disabled' : ''}>
                            Buy
                        </button>
                    ` : ''}
                    ${isOwnedByMe ? `
                        ${listing.isListed ? `
                            <button class="unlist-listing-btn" 
                                    onclick="unlistProperty('${listing.tileId}')">
                                Unlist
                            </button>
                        ` : `
                            <button class="list-listing-btn" 
                                    onclick="showListPropertyModal('${listing.tileId}')">
                                List
                            </button>
                        `}
                    ` : ''}
                </div>
            </div>
        `;
    }).join('');
}

function getPropertyTypeIcon(type) {
    const icons = {
        home: '🏠',
        store: '🏪',
        workplace: '🏢',
        empty: '🌱',
        city_hall_construction: '🏗️',
        city_hall_tier_1: '🏤',    // Foundation/early construction
        city_hall_tier_2: '🏛️',   // Under construction
        city_hall_tier_3: '🏛️',    // Small city hall
        city_hall_tier_4: '🏛️',   // Grand city hall
        city_hall_tier_5: '🏰',    // Majestic/fully developed city hall
    };
    return icons[type] || '📦';
}

function buyProperty(tileId) {
    if (isInputBlocked()) {
        Toast.show('Game is paused', 'warning', { ttl: 2000 });
        return;
    }
    
    if (confirm('Are you sure you want to buy this property?')) {
        const tile = getTileById(tileId);
        socket.emit('buyPropertyFromMarketplace', { tileId });

        // Track marketplace purchase
        gaTracker.trackMarketplaceTransaction('buy', tile?.type || 'unknown', tile?.askingPrice || 0);
    }
}

function unlistProperty(tileId) {
    if (isInputBlocked()) {
        Toast.show('Game is paused', 'warning', { ttl: 2000 });
        return;
    }
    
    const tile = getTileById(tileId);
    socket.emit('unlistProperty', { tileId });
    Toast.show('Property unlisted from marketplace', 'info');

    // Track marketplace unlist
    gaTracker.trackMarketplaceTransaction('unlist', tile?.type || 'unknown', tile?.askingPrice || 0);
}

function showListPropertyModal(tileId) {
    const tile = getTileById(tileId);
    if (!tile) return;
    
    const modal = document.getElementById('list-property-modal');
    const detailsDiv = document.getElementById('list-property-details');
    const priceInput = document.getElementById('asking-price');
    const confirmBtn = document.getElementById('confirm-list-property');
    
    // Populate property details
    detailsDiv.innerHTML = `
        <div class="property-listing">
            <div class="property-info">
                <div class="property-title">
                    ${getPropertyTypeIcon(tile.type)} ${tile.type.charAt(0).toUpperCase() + tile.type.slice(1)} 
                    Level ${tile.level || 0} (${internalToUserTileId(tile.id)})
                </div>
                <div class="property-details">
                    Current Value: $${tile.value} | 
                    ${tile.type === 'home' ? `Rent: $${tile.rent || 0}` : ''}
                    ${tile.type === 'store' ? `Markup: ${tile.markup || 0}%` : ''}
                    ${tile.occupiedBy ? `| Occupied` : ''}
                </div>
            </div>
        </div>
    `;
    
    // Set default asking price to current value
    priceInput.value = tile.value;
    confirmBtn.dataset.tileId = tileId;
    
    modal.style.display = 'flex';
}

function getTileById(tileId) {
    if (!currentState || !currentState.grid) return null;
    
    const [r, c] = tileId.split('-').map(n => parseInt(n));
    return currentState.grid[r]?.[c] || null;
}

// Sell marketplace functionality
function refreshSellMarketplace() {
    if (!currentState) return;
    
    const listings = getPlayerProperties();
    const filteredListings = filterSellListings(listings);
    const sortedListings = sortSellListings(filteredListings);
    renderSellMarketplaceListings(sortedListings);
}

function getPlayerProperties() {
    const listings = [];
    
    // Add all properties owned by the current player
    for (let r = 0; r < currentState.grid.length; r++) {
        for (let c = 0; c < currentState.grid[r].length; c++) {
            const tile = currentState.grid[r][c];
            if (tile && tile.ownerId === myPlayerId) {
                // Calculate average daily profit for stores
                let avgDailyProfit = null;
                if (tile.type === 'store' && tile.earnHistory && tile.earnHistory.length > 0) {
                    const totalProfit = tile.earnHistory.reduce((sum, val) => sum + (val || 0), 0);
                    avgDailyProfit = Math.round(totalProfit / tile.earnHistory.length);
                }
                
                const listing = {
                    tileId: tile.id,
                    type: tile.type,
                    level: tile.level || 0,
                    value: tile.value,
                    rent: tile.rent || 0,
                    markup: tile.markup || 0,
                    avgDailyProfit: avgDailyProfit,
                    ownerId: tile.ownerId,
                    ownerName: getOwnerName(tile.ownerId),
                    occupiedBy: tile.occupiedBy,
                    closed: tile.closed || false,
                    location: internalToUserTileId(tile.id),
                    isListed: tile.isListed || false,
                    askingPrice: tile.askingPrice || tile.value
                };
                listings.push(listing);
            }
        }
    }
    
    return listings;
}

function filterSellListings(listings) {
    return listings.filter(listing => {
        // Type filters
        if (!marketplaceState.sellFilters.homes && listing.type === 'home') return false;
        if (!marketplaceState.sellFilters.stores && listing.type === 'store') return false;
        if (!marketplaceState.sellFilters.workplaces && listing.type === 'workplace') return false;
        if (!marketplaceState.sellFilters.empty && listing.type === 'empty') return false;
        
        return true;
    });
}

function sortSellListings(listings) {
    return listings.sort((a, b) => {
        switch (marketplaceState.sellSortBy) {
            case 'value':
                return a.value - b.value;
            case 'value-desc':
                return b.value - a.value;
            case 'type':
                return a.type.localeCompare(b.type);
            case 'level':
                return b.level - a.level;
            case 'location':
                return a.location.localeCompare(b.location);
            default:
                return 0;
        }
    });
}

function renderSellMarketplaceListings(listings) {
    const container = document.getElementById('sell-marketplace-list');
    if (!container) return;
    
    if (listings.length === 0) {
        container.innerHTML = '<div class="no-listings">You don\'t own any properties matching your filters</div>';
        return;
    }
    
    container.innerHTML = listings.map(listing => {
        return `
            <div class="property-listing">
                <div class="property-info">
                    <div class="property-title">
                        ${getPropertyTypeIcon(listing.type)} ${listing.type.charAt(0).toUpperCase() + listing.type.slice(1)} 
                        Level ${listing.level} ${listing.location}
                    </div>
                    <div class="property-details">
                        Value: $${listing.value} | 
                        ${listing.type === 'home' ? `Rent: $${listing.rent}` : ''}
                        ${listing.type === 'store' ? `Markup: ${listing.markup}%` : ''}
                        ${listing.type === 'store' && listing.avgDailyProfit !== null ? `| Avg Daily Profit: $${listing.avgDailyProfit}` : ''}
                        ${listing.occupiedBy ? `| Occupied` : ''}
                        ${listing.closed ? `| CLOSED` : ''}
                        ${listing.isListed ? `| Listed for $${listing.askingPrice}` : ''}
                    </div>
                </div>
                <div class="property-price">$${listing.value}</div>
                <div class="property-actions">
                    ${listing.isListed ? `
                        <button class="unlist-listing-btn" 
                                onclick="unlistProperty('${listing.tileId}')">
                            Unlist
                        </button>
                    ` : `
                        <button class="list-listing-btn" 
                                onclick="showListPropertyModal('${listing.tileId}')">
                            List for Sale
                        </button>
                    `}
                </div>
            </div>
        `;
    }).join('');
}

// Initialize marketplace when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    setupMarketplaceControls();
    setupListPropertyControls();
    setupCityHallControls();
    setupBankControls();
    setupStatisticsControls();

    // Add touch support for mobile devices
    setupTouchSupport();
});

// Touch support for mobile devices
function setupTouchSupport() {
    let touchStartTarget = null;
    let touchStartTime = 0;
    const maxTouchTime = 500; // Maximum time for a tap (ms)
    const maxTouchDistance = 10; // Maximum movement for a tap (px)

    document.addEventListener('touchstart', (event) => {
        // Only handle single touches
        if (event.touches.length === 1) {
            touchStartTarget = event.target;
            touchStartTime = Date.now();

            // Store initial touch position
            touchStartTarget._touchStartX = event.touches[0].clientX;
            touchStartTarget._touchStartY = event.touches[0].clientY;
        }
    }, { passive: true });

    document.addEventListener('touchend', (event) => {
        // Only handle single touches that started on interactive elements
        if (event.touches.length === 0 && touchStartTarget && event.changedTouches.length === 1) {
            const touchEnd = event.changedTouches[0];
            const touchDuration = Date.now() - touchStartTime;
            const touchDistance = Math.sqrt(
                Math.pow(touchEnd.clientX - touchStartTarget._touchStartX, 2) +
                Math.pow(touchEnd.clientY - touchStartTarget._touchStartY, 2)
            );

            // Check if this was a tap (not a drag or scroll)
            if (touchDuration < maxTouchTime && touchDistance < maxTouchDistance) {
                // Don't interfere with canvas interactions (which handle their own touch events)
                if (touchStartTarget.tagName !== 'CANVAS' &&
                    !touchStartTarget.closest('#game-container-3d') &&
                    !touchStartTarget.closest('.game-board-container-3d')) {

                    // Simulate click event on the target element
                    const clickEvent = new MouseEvent('click', {
                        bubbles: true,
                        cancelable: true,
                        clientX: touchEnd.clientX,
                        clientY: touchEnd.clientY
                    });

                    touchStartTarget.dispatchEvent(clickEvent);
                }
            }

            // Clean up
            touchStartTarget = null;
            touchStartTime = 0;
        }
    }, { passive: true });

    // Clean up touch data on touchcancel
    document.addEventListener('touchcancel', () => {
        touchStartTarget = null;
        touchStartTime = 0;
    }, { passive: true });
}

// ===== CITY HALL FUNCTIONALITY =====

function setupCityHallControls() {
    // Close City Hall modal
    document.getElementById('close-city-hall').addEventListener('click', () => {
        document.getElementById('city-hall-modal').style.display = 'none';
    });

    // Close dedication modal
    document.getElementById('close-dedication').addEventListener('click', () => {
        document.getElementById('dedication-modal').style.display = 'none';
    });

    // Close apartment modal
    document.getElementById('close-apartment').addEventListener('click', () => {
        document.getElementById('apartment-modal').style.display = 'none';
    });

    // Cancel dedication
    document.getElementById('cancel-dedication').addEventListener('click', () => {
        document.getElementById('dedication-modal').style.display = 'none';
    });

    // Confirm dedication
    document.getElementById('confirm-dedication').addEventListener('click', () => {
        const tileId = document.getElementById('confirm-dedication').dataset.tileId;
        if (tileId) {
            dedicateLandForCityHall(tileId);
            document.getElementById('dedication-modal').style.display = 'none';
        }
    });

    // Make contribution
    document.getElementById('make-contribution').addEventListener('click', () => {
        const amount = parseInt(document.getElementById('contribution-amount').value);
        if (amount && amount > 0) {
            contributeToCityHall(amount);
            document.getElementById('contribution-amount').value = '';
        } else {
            Toast.show('Please enter a valid contribution amount', 'error');
        }
    });

    // Enter key support for contribution form
    document.getElementById('contribution-amount').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            const amount = parseInt(document.getElementById('contribution-amount').value);
            if (amount && amount > 0) {
                contributeToCityHall(amount);
                document.getElementById('contribution-amount').value = '';
            } else {
                Toast.show('Please enter a valid contribution amount', 'error');
            }
        }
    });

    // Close modals when clicking outside
    document.getElementById('city-hall-modal').addEventListener('click', (e) => {
        if (e.target.id === 'city-hall-modal') {
            document.getElementById('city-hall-modal').style.display = 'none';
        }
    });

    document.getElementById('dedication-modal').addEventListener('click', (e) => {
        if (e.target.id === 'dedication-modal') {
            document.getElementById('dedication-modal').style.display = 'none';
        }
    });

    document.getElementById('apartment-modal').addEventListener('click', (e) => {
        if (e.target.id === 'apartment-modal') {
            document.getElementById('apartment-modal').style.display = 'none';
        }
    });
}

function showDedicationModal(tileId) {
    const tile = getTileById(tileId);
    if (!tile) return;

    const modal = document.getElementById('dedication-modal');
    const tileInfoDiv = document.getElementById('dedication-tile-info');
    const confirmBtn = document.getElementById('confirm-dedication');

    // Play modal open sound
    audioManager.playSound('switch', 5);

    // Populate tile information
    tileInfoDiv.innerHTML = `
        <div class="property-info" style="margin-top: 16px; padding: 16px; background: var(--secondary-bg); border-radius: var(--radius-md);">
            <div class="property-title">
                ${getPropertyTypeIcon(tile.type)} ${tile.type.charAt(0).toUpperCase() + tile.type.slice(1)}
                at ${internalToUserTileId(tile.id)}
            </div>
            <div class="property-details" style="margin-top: 8px; color: var(--text-muted);">
                Current Value: $${tile.value}
            </div>
        </div>
    `;

    confirmBtn.dataset.tileId = tileId;
    modal.style.display = 'flex';
}

function showCityHallModal() {
    const modal = document.getElementById('city-hall-modal');

    // Play modal open sound
    audioManager.playSound('switch', 1);

    // Request current status from server
    socket.emit('getCityHallStatus');

    modal.style.display = 'flex';
}

function dedicateLandForCityHall(tileId) {
    socket.emit('dedicateLandForCityHall', { tileId });
    // Show the City Hall modal after dedication
    setTimeout(() => {
        showCityHallModal();
    }, 500);
}

function contributeToCityHall(amount) {
    socket.emit('contributeToCityHall', { amount });
    // Immediately request updated status to refresh the modal
    setTimeout(() => {
        socket.emit('getCityHallStatus');
    }, 100);
}

function showApartmentModal(tileId) {
    const tile = getTileById(tileId);
    if (!tile || tile.type !== 'apartment') return;

    const modal = document.getElementById('apartment-modal');
    const detailsDiv = document.getElementById('apartment-details');
    const unitsDiv = document.getElementById('apartment-units');

    // Get proper owner name
    let ownerLabel = 'Unowned';
    if (tile.ownerId === 'natural') {
        ownerLabel = 'City';
    } else if (tile.ownerId && currentState.players[tile.ownerId]) {
        const player = currentState.players[tile.ownerId];
        ownerLabel = player.name || `Player ${tile.ownerId.slice(0, 4)}`;
    } else if (tile.ownerId) {
        ownerLabel = `Player ${tile.ownerId.slice(0, 4)}`;
    }

    // Build apartment details
    let upgradeCost = Math.floor((tile.value || 0) * 0.8);
    if (tile.type === 'apartment') {
        //calculate special upgrade cost for apartments
        let assessedValue = tile.value;
        
        switch (tile.level) {
            case 1:
                if (tile.value < 5000) assessedValue = 5000;
                break;
            case 2:
                if (tile.value < 10000) assessedValue = 10000;
                break;
            case 3:
                if (tile.value < 15000) assessedValue = 15000;
                break;
            case 4:
                if (tile.value < 20000) assessedValue = 20000;
                break;
            case 5:
                if (tile.value < 25000) assessedValue = 25000;
                break;
        }
        
        upgradeCost = Math.floor(assessedValue * 0.8);
    }
    const canUpgrade = tile.level < 5;

    detailsDiv.innerHTML = `
        <div class="property-info" style="margin-bottom: 20px; padding: 16px; background: var(--secondary-bg); border-radius: var(--radius-md);">
            <div class="property-title">
                ${getPropertyTypeIcon(tile.type)} Apartment Complex at ${internalToUserTileId(tile.id)}
            </div>
            <div class="property-details" style="margin-top: 12px;">
                <div><strong>Owner:</strong> ${ownerLabel}</div>
                <div><strong>Level:</strong> ${tile.level || 0}</div>
                <div><strong>Current Value:</strong> $${tile.value}</div>
                <div><strong>Occupancy:</strong> ${tile.units || 0} / ${tile.maxUnits || 0}</div>
                <div><strong>Daily Maintenance:</strong> $${15 + ((tile.level || 1) * 20)}</div>
            </div>
            ${canUpgrade ? `
                <div style="margin-top: 16px; padding: 12px; background: var(--primary-bg); border-radius: var(--radius-sm); border-left: 3px solid var(--accent-blue);">
                    <div style="display: flex; align-items: center; justify-content: space-between;">
                        <div>
                            <strong>Upgrade to Level ${tile.level + 1}</strong>
                            <div style="font-size: 0.9em; color: var(--text-muted); margin-top: 4px;">
                                Adds 1 unit capacity • +$20 daily maintenance
                            </div>
                        </div>
                        <button class="buy-button" onclick="upgradeApartment('${tile.id}')" style="background: var(--accent-blue);">
                            Upgrade - $${upgradeCost}
                        </button>
                    </div>
                </div>
            ` : ''}
        </div>
    `;

    // Build unit details with interactive controls
    let unitsHtml = '';
    if (tile.unitRents && tile.unitRents.length > 0) {
        unitsHtml += '<h3 style="margin-top: 20px; color: var(--text-primary);">🏠 Apartment Units</h3>';
        unitsHtml += '<div class="units-grid" style="display: grid; gap: 12px; margin-top: 12px;">';

        tile.unitRents.forEach((rent, unitIndex) => {
            const occupantId = tile.unitOccupants[unitIndex];
            let tenantInfo = '';

            if (occupantId && Array.isArray(currentState.citizens)) {
                const citizen = currentState.citizens.find(c => c.id === occupantId);
                if (citizen) {
                    const spentAmount = citizen.dailySpent || 0;
                    const allowanceAmount = citizen.dailyAllowance || 0;

                    // Check for economic boom bonus
                    let boomBonus = '';
                    if (currentState.currentEvent && currentState.currentEvent.type === 'boom') {
                        const totalSpendingPower = allowanceAmount + 10;
                        boomBonus = `<div style="margin-top: 4px; font-size: 0.9em; color: var(--accent-gold);"><strong>Boom Bonus:</strong> +$10 <span style="color: var(--text-muted);">(total: $${totalSpendingPower})</span></div>`;
                    }

                    tenantInfo = `
                        <div class="tenant-details" style="margin-top: 8px; padding: 8px; background: var(--primary-bg); border-radius: var(--radius-sm); border-left: 3px solid var(--success);">
                            <div><strong>Citizen ID:</strong> ${citizen.id}</div>
                            <div><strong>Daily Allowance:</strong> $${allowanceAmount}</div>
                            ${boomBonus}
                            <div><strong>Daily Spend:</strong> $${spentAmount} <span style="color: var(--text-muted); font-size: 0.85em;">(rent + shopping)</span></div>
                        </div>
                    `;
                }
            }

            unitsHtml += `
                <div class="unit-card" style="padding: 12px; border: 1px solid var(--border-color); border-radius: var(--radius-sm); background: ${occupantId ? 'var(--success-bg)' : 'var(--secondary-bg)'};">
                    <div class="unit-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                        <strong>Unit ${unitIndex + 1}</strong>
                        <span class="unit-status" style="font-size: 0.9em; color: ${occupantId ? 'var(--success)' : 'var(--text-secondary)'};">${occupantId ? 'Occupied' : 'Vacant'}</span>
                    </div>

                    <div style="display: flex; align-items: center; margin-bottom: 8px;">
                        <span style="min-width: 40px;"><strong>Rent:</strong></span>
                        <input type="number" min="10" value="${rent}" style="width: 80px; margin-right: 6px;" id="rent-input-${tile.id}-${unitIndex}" />
                        <button class="buy-button" style="padding: 4px 8px; font-size: 0.9em;" onclick="setApartmentUnitRent('${tile.id}', ${unitIndex})">Set</button>
                    </div>

                    ${tenantInfo}
                </div>
            `;
        });

        unitsHtml += '</div>';
    }

    unitsDiv.innerHTML = unitsHtml;
    modal.style.display = 'flex';
}

function setApartmentUnitRent(tileId, unitIndex) {
    const input = document.getElementById(`rent-input-${tileId}-${unitIndex}`);
    if (!input) return;

    const rent = Number(input.value);
    if (!Number.isFinite(rent) || rent < 10) {
        Toast.show('Rent must be at least $10', 'error');
        return;
    }

    socket.emit('setApartmentUnitRent', { tileId, unitIndex, rent });
    Toast.show(`Unit ${unitIndex + 1} rent set to $${rent}`, 'success');
}

function upgradeApartment(tileId) {
    socket.emit('upgradeTile', { tileId });
    Toast.show('Apartment upgrade initiated', 'success');
}

// Socket event handlers for City Hall
socket.on('cityHallStatus', (status) => {
    updateCityHallModal(status);
});

// Game pause state
let isGamePaused = false;

// Listen for game pause/unpause events
socket.on('gamePaused', (data) => {
    console.log('Game paused:', data.message);
    isGamePaused = true;
    Toast.show(data.message, 'warning', { ttl: 5000 });
    showPauseOverlay(data.message, data.pausedByHost || false);
    
    // Update pause button state if host
    updatePauseButtonState(true);
});

socket.on('gameUnpaused', (data) => {
    console.log('Game unpaused:', data.message);
    isGamePaused = false;
    Toast.show(data.message, 'success', { ttl: 3000 });
    hidePauseOverlay();
    
    // Update pause button state if host
    updatePauseButtonState(false);
});

// Pause overlay functions
function showPauseOverlay(message, pausedByHost) {
    let overlay = document.getElementById('pause-overlay');
    
    if (!overlay) {
        // Create pause overlay
        overlay = document.createElement('div');
        overlay.id = 'pause-overlay';
        overlay.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: rgba(0, 0, 0, 0.85);
            z-index: 9999;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            backdrop-filter: blur(8px);
        `;
        
        overlay.innerHTML = `
            <div style="text-align: center; color: white; max-width: 500px; padding: 40px;">
                <div style="font-size: 72px; margin-bottom: 20px;">⏸️</div>
                <h2 style="font-size: 36px; margin-bottom: 15px; font-weight: 700;">Game Paused</h2>
                <p id="pause-message" style="font-size: 20px; color: rgba(255, 255, 255, 0.9); margin-bottom: 20px;"></p>
                ${pausedByHost ? '<p style="font-size: 16px; color: rgba(255, 255, 255, 0.7);">Waiting for host to resume...</p>' : ''}
            </div>
        `;
        
        document.body.appendChild(overlay);
    }
    
    const messageEl = overlay.querySelector('#pause-message');
    if (messageEl) {
        messageEl.textContent = message;
    }
    
    overlay.style.display = 'flex';
}

function hidePauseOverlay() {
    const overlay = document.getElementById('pause-overlay');
    if (overlay) {
        overlay.style.display = 'none';
    }
}

function updatePauseButtonState(isPaused) {
    const pauseBtn = document.getElementById('pause-game-btn');
    if (pauseBtn && isHost) {
        pauseBtn.textContent = isPaused ? '▶️ Resume' : '⏸️ Pause';
        pauseBtn.style.display = 'block';
    }
}

// Function to add pause button to UI (called after game starts)
function addPauseButton() {
    // Only show for host
    if (!isHost) return;
    
    // Don't show pause button in persistent world
    if (roomInfo && roomInfo.isPersistentMode) {
        console.log('[Pause Button] Skipping pause button for persistent world');
        return;
    }
    
    // Check if button already exists
    if (document.getElementById('pause-game-btn')) return;
    
    const pauseBtn = document.createElement('button');
    pauseBtn.id = 'pause-game-btn';
    pauseBtn.textContent = '⏸️ Pause';
    pauseBtn.className = 'pause-button';
    pauseBtn.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        z-index: 10000;
        padding: 12px 24px;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        color: white;
        border: none;
        border-radius: 8px;
        font-size: 16px;
        font-weight: 600;
        cursor: pointer;
        box-shadow: 0 4px 15px rgba(102, 126, 234, 0.4);
        transition: all 0.3s ease;
        font-family: inherit;
    `;
    
    pauseBtn.addEventListener('mouseover', () => {
        pauseBtn.style.transform = 'translateY(-2px)';
        pauseBtn.style.boxShadow = '0 6px 20px rgba(102, 126, 234, 0.6)';
    });
    
    pauseBtn.addEventListener('mouseout', () => {
        pauseBtn.style.transform = 'translateY(0)';
        pauseBtn.style.boxShadow = '0 4px 15px rgba(102, 126, 234, 0.4)';
    });
    
    pauseBtn.addEventListener('click', () => {
        if (isGamePaused) {
            socket.emit('unpauseGame');
        } else {
            socket.emit('pauseGame');
        }
    });
    
    document.body.appendChild(pauseBtn);
}

// Block all game input when paused
function isInputBlocked() {
    return isGamePaused;
}

// Listen for successful City Hall actions
const gameStateUpdate = (state) => {
    // Check if game has ended (max days reached)
    if (!gameEnded && state.maxDays && state.day >= state.maxDays) {
        gameEnded = true;

        // Track game end event
        gaTracker.trackGameLifecycle('game_ended', {
            final_day: state.day,
            max_days: state.maxDays,
            player_count: Object.keys(state.players || {}).length,
            winner_id: state.leaderboard && state.leaderboard.length > 0 ? state.leaderboard[0].playerId : null,
            winner_net_worth: state.leaderboard && state.leaderboard.length > 0 ? state.leaderboard[0].netWorth : null
        });

        // Show game end banner with current leaderboard
        if (state.leaderboard && state.leaderboard.length > 0) {
            showGameEndBanner(state.leaderboard);
        }
        // Disable all game interactions
        disableGameInteractions();
    }

    // Track game start when transitioning from waiting room to active game
    if (state.day === 1 && !gaTracker.gameStartTime) {
        gaTracker.gameStartTime = Date.now();
        gaTracker.trackGameLifecycle('game_started', {
            day: state.day,
            player_count: Object.keys(state.players || {}).length,
            grid_size: state.grid ? state.grid.length : null,
            max_days: state.maxDays
        });
    }
    
    // Check for pause state in game state (for refreshes/reconnects)
    if (state.isPaused && !isGamePaused) {
        isGamePaused = true;
        const pauserName = state.pausedBy ? 
            (state.players[state.pausedBy]?.displayName || 'Host') : 
            'Host';
        showPauseOverlay(`Game paused by ${pauserName}`, true);
        updatePauseButtonState(true);
    } else if (!state.isPaused && isGamePaused) {
        // Game was unpaused but we didn't get the event (edge case)
        isGamePaused = false;
        hidePauseOverlay();
        updatePauseButtonState(false);
    }
    
    // If City Hall modal is open, refresh it with new data
    const modal = document.getElementById('city-hall-modal');
    if (modal && modal.style.display === 'flex') {
        // Small delay to ensure state is fully updated
        setTimeout(() => {
            socket.emit('getCityHallStatus');
        }, 50);
    }
    
    // Continue with normal game state update
    render(state);

    // Resync countdown timer with new server state
    if (countdownInterval) {
        // Clear existing interval and restart to ensure immediate sync
        clearInterval(countdownInterval);
        countdownInterval = null;
    }
    startOrUpdateCountdown();

    // Update earnings panel and other UI elements as before...
    const panel = document.getElementById('earnings-panel');
    if (panel && state.dailyEarnings) {
        const me = myPlayerId && state.players[myPlayerId] ? state.players[myPlayerId] : null;
        const e = me ? (state.dailyEarnings[me.id] || { rent: 0, storeProfit: 0, storeCosts: 0, homeCosts: 0, loanInterest: 0, total: 0 }) : { rent: 0, storeProfit: 0, storeCosts: 0, homeCosts: 0, loanInterest: 0, total: 0 };
        const total = (e.rent || 0) + (e.storeProfit || 0) - (e.storeCosts || 0) - (e.homeCosts || 0) - (e.loanInterest || 0);
        
        const totalEl = panel.querySelector('.earnings-total');
        if (totalEl) {
        	totalEl.textContent = `$${total}`;
        }
        
        const earnRows = panel.querySelectorAll('.earn-row');
        if (earnRows.length >= 4) {
        	const rentValue = earnRows[0].querySelector('.earn-value');
        	const profitValue = earnRows[2].querySelector('.earn-value');
        	const storeCostsValue = earnRows[3].querySelector('.earn-value');
        	const homeCostsValue = earnRows[1].querySelector('.earn-value');
        	
        	if (rentValue) rentValue.textContent = `$${e.rent || 0}`;
        	if (profitValue) profitValue.textContent = `$${e.storeProfit || 0}`;
        	if (storeCostsValue) storeCostsValue.textContent = `$${e.storeCosts || 0}`;
        	if (homeCostsValue) homeCostsValue.textContent = `$${e.homeCosts || 0}`;
        }
        
        // Show/hide and update loan interest row
        const loanInterestRow = document.getElementById('loan-interest-row');
        if (loanInterestRow) {
        	const loanInterest = e.loanInterest || 0;
        	if (loanInterest > 0) {
        		loanInterestRow.style.display = 'flex';
        		const loanInterestValue = loanInterestRow.querySelector('.earn-value');
        		if (loanInterestValue) {
        			loanInterestValue.textContent = `$${loanInterest}`;
        		}
        	} else {
        		loanInterestRow.style.display = 'none';
        	}
        }
    }
    
    // Update action log
    const logList = document.getElementById('action-log-list');
    if (logList && Array.isArray(state.actionLog)) {
        const recent = state.actionLog.slice(0, 20);
        logList.innerHTML = recent.map((entry) => {
            const time = new Date(entry.at).toLocaleTimeString();
            let desc = '';
            
            if (entry.type === 'city_hall_foundation') {
                desc = `🏗️ ${getPlayerDisplayName(state, entry.playerId)} dedicated land for City Hall ($${entry.amount})`;
            } else if (entry.type === 'city_hall_contribution') {
                desc = `💰 ${getPlayerDisplayName(state, entry.playerId)} contributed $${entry.amount} to City Hall (+${entry.civicGain} civic)`;
            } else if (entry.type === 'city_hall_tier_completed') {
                desc = `🏛️ City Hall upgraded to Tier ${entry.tier}: ${entry.tierName}! (+${entry.citizenIncrease} citizens)`;
            } else if (entry.type === 'buy') {
                desc = `${getPlayerDisplayName(state, entry.playerId)} bought ${internalToUserTileId(entry.tileId)} for $${entry.amount}`;
            } else if (entry.type === 'build') {
                desc = `${getPlayerDisplayName(state, entry.playerId)} built ${entry.buildingType} on ${internalToUserTileId(entry.tileId)} ($${entry.amount})`;
            } else if (entry.type === 'upgrade') {
                const discount = entry.civicDiscount ? ` (${entry.civicDiscount}% civic discount)` : '';
                desc = `${getPlayerDisplayName(state, entry.playerId)} upgraded ${internalToUserTileId(entry.tileId)} to Lv ${entry.level} ($${entry.amount}${discount})`;
            } else if (entry.type === 'setRent') {
                desc = `${getPlayerDisplayName(state, entry.playerId)} set rent on ${internalToUserTileId(entry.tileId)} to $${entry.rent}`;
            } else if (entry.type === 'setMarkup') {
                desc = `${getPlayerDisplayName(state, entry.playerId)} set markup on ${internalToUserTileId(entry.tileId)} to ${entry.markup}%`;
            } else if (entry.type === 'marketplace_buy') {
                desc = `${getPlayerDisplayName(state, entry.buyerId)} bought ${internalToUserTileId(entry.tileId)} from ${getPlayerDisplayName(state, entry.sellerId)} for $${entry.price}`;
            } else if (entry.type === 'list_property') {
                desc = `${getPlayerDisplayName(state, entry.playerId)} listed ${internalToUserTileId(entry.tileId)} for $${entry.price}`;
            } else if (entry.type === 'unlist_property') {
                desc = `${getPlayerDisplayName(state, entry.playerId)} unlisted ${internalToUserTileId(entry.tileId)}`;
            } else if (entry.type === 'setApartmentRent') {
                desc = `${getPlayerDisplayName(state, entry.playerId)} set apartment unit ${entry.unitIndex + 1} rent on ${internalToUserTileId(entry.tileId)} to $${entry.rent}`;
            } else if (entry.type === 'reopen') {
                desc = `${getPlayerDisplayName(state, entry.playerId)} reopened store on ${internalToUserTileId(entry.tileId)}`;
            } else if (entry.type === 'demolish') {
                desc = `${getPlayerDisplayName(state, entry.playerId)} demolished building on ${internalToUserTileId(entry.tileId)}`;
            } else if (entry.type === 'sellToBank') {
                desc = `${getPlayerDisplayName(state, entry.playerId)} sold ${internalToUserTileId(entry.tileId)} to bank (+$${entry.amount})`;
            } else if (entry.type === 'rename') {
                desc = `${getPlayerDisplayName(state, entry.playerId)} changed name to "${entry.name}"`;
            } else if (entry.type === 'list') {
                desc = `${getPlayerDisplayName(state, entry.playerId)} listed ${internalToUserTileId(entry.tileId)} for $${entry.askingPrice}`;
            } else if (entry.type === 'unlist') {
                desc = `${getPlayerDisplayName(state, entry.playerId)} unlisted ${internalToUserTileId(entry.tileId)}`;
            } else if (entry.type === 'debug_money') {
                desc = `🐛 ${getPlayerDisplayName(state, entry.playerId)} debug: +$${entry.amount} cash`;
            } else if (entry.type === 'debug_set_money') {
                desc = `🐛 ${getPlayerDisplayName(state, entry.playerId)} debug: set cash to $${entry.newAmount}`;
            } else if (entry.type === 'debug_advance_day') {
                desc = `🐛 ${getPlayerDisplayName(state, entry.playerId)} debug: advanced to day ${entry.newDay}`;
            } else if (entry.type === 'debug_civic_standing') {
                desc = `🐛 ${getPlayerDisplayName(state, entry.playerId)} debug: +${entry.amount} civic standing`;
            } else if (entry.type === 'debug_spawn_citizens') {
                desc = `🐛 ${getPlayerDisplayName(state, entry.playerId)} debug: spawned ${entry.count} citizens`;
            } else if (entry.type === 'loan_borrow') {
                desc = `🏦 ${getPlayerDisplayName(state, entry.playerId)} borrowed $${entry.amount.toLocaleString()} from the Bank`;
            } else if (entry.type === 'loan_repay') {
                desc = `💰 ${getPlayerDisplayName(state, entry.playerId)} repaid $${entry.amount.toLocaleString()} to the Bank`;
            } else if (entry.type === 'foreclosure') {
                if (entry.cashSeized && entry.propertiesSeized) {
                    desc = `⚠️ Bank foreclosed on ${getPlayerDisplayName(state, entry.playerId)}: seized $${entry.cashSeized.toLocaleString()} cash and ${entry.propertiesSeized} properties`;
                } else if (entry.propertiesSeized) {
                    desc = `⚠️ Bank foreclosed on ${getPlayerDisplayName(state, entry.playerId)}: seized ${entry.propertiesSeized} properties`;
                } else if (entry.cashSeized) {
                    desc = `⚠️ Bank foreclosed on ${getPlayerDisplayName(state, entry.playerId)}: seized $${entry.cashSeized.toLocaleString()} cash`;
                } else {
                    desc = `⚠️ Bank foreclosed on ${getPlayerDisplayName(state, entry.playerId)}`;
                }
            } else if (entry.type === 'foreclosure_avoided') {
                desc = `✅ ${getPlayerDisplayName(state, entry.playerId)} avoided foreclosure by paying $${entry.cashSeized.toLocaleString()} from cash`;
            } else if (entry.type === 'event') {
                if (entry.event === 'Economic Boom') {
                    desc = `📈 Economic Boom begins! Citizens get +$10 spending money for ${entry.duration} days`;
                } else if (entry.event === 'Recession') {
                    desc = `📉 Recession begins! Rents increase by 20% and allowances decrease by $5 for ${entry.duration} days`;
                } else if (entry.event === 'Gentrification Hotspot') {
                    desc = `🏙️ Gentrification Hotspot appears in area ${entry.area}! Stores in this area get 50% profit boost for ${entry.duration} days`;
                } else if (entry.event === 'Tax Day') {
                    desc = `💰 Tax Day! All players lose ${entry.rate} of their cash to taxes`;
                } else {
                    desc = `🎭 ${entry.event} event ${entry.duration ? `for ${entry.duration} days` : ''}`;
                }
            } else {
                desc = `${entry.type}: ${JSON.stringify(entry)}`;
            }
            
            return `<li><span class="log-time">[${time}]</span> ${desc}</li>`;
        }).join('');
    }
    
    // Toasts for events and notable actions
    if (Array.isArray(state.actionLog)) {
        const last = state.actionLog[0];
        if (last && Number.isFinite(last.at) && last.at > lastToastAtSeen) {
            // Only emit toasts once per newest log entry
            if (last.type === 'event') {
                Toast.show(`Event: ${last.event}`, 'warning', { ttl: 3500 });
            }
            if (last.playerId === myPlayerId) {
                if (last.type === 'buy') Toast.show(`Purchased ${internalToUserTileId(last.tileId)} (-$${last.amount})`, 'success', { ttl: 2500 });
                if (last.type === 'demolish') Toast.show(`Demolished building on ${internalToUserTileId(last.tileId)}`, 'info', { ttl: 2500 });
                if (last.type === 'sellToBank') Toast.show(`Sold ${internalToUserTileId(last.tileId)} to bank (+$${last.amount})`, 'info', { ttl: 2500 });
                if (last.type === 'upgrade') {
                    const discount = last.civicDiscount ? ` (${last.civicDiscount}% civic discount)` : '';
                    Toast.show(`Upgraded ${internalToUserTileId(last.tileId)} (-$${last.amount}${discount})`, 'success', { ttl: 2500 });
                }
                if (last.type === 'list') Toast.show(`Listed ${internalToUserTileId(last.tileId)} for $${last.askingPrice}`, 'info', { ttl: 2500 });
                if (last.type === 'unlist') Toast.show(`Unlisted ${internalToUserTileId(last.tileId)}`, 'info', { ttl: 2500 });
                if (last.type === 'setRent') Toast.show(`Rent set on ${internalToUserTileId(last.tileId)} to $${last.rent}`, 'info', { ttl: 2000 });
                if (last.type === 'setMarkup') Toast.show(`Markup set on ${internalToUserTileId(last.tileId)} to ${last.markup}%`, 'info', { ttl: 2000 });
                if (last.type === 'city_hall_foundation') Toast.show(`🏗️ You dedicated land for City Hall! (+50 civic standing)`, 'success', { ttl: 4000 });
                if (last.type === 'city_hall_contribution') Toast.show(`💰 Contributed $${last.amount} to City Hall (+${last.civicGain} civic standing)`, 'success', { ttl: 3000 });
            }
            if (last.type === 'marketplace_buy') {
                if (last.buyerId === myPlayerId) {
                    Toast.show(`Bought ${internalToUserTileId(last.tileId)} for $${last.price}`, 'success', { ttl: 3000 });
                } else if (last.sellerId === myPlayerId) {
                    Toast.show(`Sold ${internalToUserTileId(last.tileId)} for $${last.price}`, 'success', { ttl: 3000 });
                }
            }
            if (last.type === 'city_hall_tier_completed') {
                Toast.show(`🏛️ City Hall upgraded to ${last.tierName}! (+${last.citizenIncrease} citizens)`, 'success', { ttl: 5000 });
            }
            lastToastAtSeen = last.at;
        }
    }
    
    // Update leaderboard
    const lb = document.getElementById('leaderboard-list');
    if (lb && Array.isArray(state.leaderboard)) {
        lb.innerHTML = '';
        state.leaderboard.forEach((row, idx) => {
            const div = document.createElement('div');
            div.className = 'row';
            const p = state.players[row.playerId];
            const who = p ? (p.name || row.playerId) : row.playerId;
            const playerColor = p ? p.color : '#888888';
            
            // Create player name span with color
            const nameSpan = document.createElement('span');
            nameSpan.textContent = `${idx + 1}. ${who}`;
            nameSpan.style.color = playerColor;
            nameSpan.style.fontWeight = '600';
            
            // Create net worth span with breakdown tooltip
            const netWorthSpan = document.createElement('span');
            netWorthSpan.textContent = `$${row.netWorth.toLocaleString()}`;
            
            // Add tooltip showing breakdown if available
            const breakdown = [];
            if (row.cash !== undefined) breakdown.push(`Cash: $${row.cash.toLocaleString()}`);
            if (row.propertyValue !== undefined) breakdown.push(`Property: $${row.propertyValue.toLocaleString()}`);
            if (row.cityHallContributions && row.cityHallContributions > 0) {
                breakdown.push(`City Hall: $${row.cityHallContributions.toLocaleString()}`);
            }
            if (breakdown.length > 0) {
                netWorthSpan.setAttribute('title', breakdown.join('\n'));
                netWorthSpan.style.cursor = 'help';
            }
            
            div.appendChild(nameSpan);
            div.appendChild(netWorthSpan);
            lb.appendChild(div);
        });
    }

    // Live-update tooltip contents if hovering or sticky
    const tooltip = document.getElementById('tile-tooltip');
    if (tooltip && tooltip.getAttribute('aria-hidden') === 'false' && !tooltipInputsActive) {
        // find current tile to refresh
        let tileToShow = null;
        if (stickyTileId) {
            // find tile by id
            for (let r = 0; r < state.grid.length && !tileToShow; r += 1) {
                for (let c = 0; c < state.grid[r].length && !tileToShow; c += 1) {
                    if (state.grid[r][c].id === stickyTileId) tileToShow = state.grid[r][c];
                }
            }
            if (tileToShow) showTileTooltip(state, tileToShow, lastMouseX, lastMouseY, true);
        } else if (hoverTileId) {
            for (let r = 0; r < state.grid.length && !tileToShow; r += 1) {
                for (let c = 0; c < state.grid[r].length && !tileToShow; c += 1) {
                    if (state.grid[r][c].id === hoverTileId) tileToShow = state.grid[r][c];
                }
            }
            if (tileToShow) showTileTooltip(state, tileToShow, lastMouseX, lastMouseY, false);
            else hideTooltipIfNotSticky();
        } else {
            hideTooltipIfNotSticky();
        }
    }
}

socket.on('gameStateUpdate', gameStateUpdate);

function updateCityHallModal(status) {
    const statusDiv = document.getElementById('city-hall-status');
    const contributionSection = document.getElementById('contribution-section');
    const contributorsDiv = document.getElementById('contributors-leaderboard');
    const tiersDiv = document.getElementById('city-hall-tiers');

    // Update status section
    if (status.status === 'none') {
        statusDiv.innerHTML = `
            <div class="city-hall-status">
                <h3>🏗️ No City Hall Project</h3>
                <p>The city is waiting for a generous citizen to dedicate land for a City Hall!</p>
                <p>Find an empty tile you own and select "Dedicate Land for City Hall" to start this community project.</p>
            </div>
        `;
        contributionSection.style.display = 'none';
    } else {
        const isCompleted = status.status === 'completed';
        const progressPercent = isCompleted ? 100 : status.percentComplete;
        
        statusDiv.innerHTML = `
            <div class="city-hall-status">
                <h3>${isCompleted ? '🏛️ City Hall Complete!' : '🏗️ ' + status.message.split(' - ')[0]}</h3>
                <div class="city-hall-progress">
                    <div class="progress-bar">
                        <div class="progress-fill" style="width: ${progressPercent}%"></div>
                    </div>
                    <div class="progress-text">
                        ${isCompleted ? 'Construction Complete!' : `$${status.progress.toLocaleString()} / $${status.goal.toLocaleString()} (${progressPercent}%)`}
                    </div>
                </div>
                <p>Current Citizen Cap: ${currentState?.marketConditions?.totalCitizens || 30}</p>
            </div>
        `;
        contributionSection.style.display = isCompleted ? 'none' : 'block';
    }

    // Update contributors leaderboard
    if (status.contributors && status.contributors.length > 0) {
        contributorsDiv.innerHTML = status.contributors.map((contributor, index) => `
            <div class="contributor-item">
                <div class="contributor-rank">#${index + 1}</div>
                <div class="contributor-name">${contributor.playerName}</div>
                <div class="contributor-amount">$${contributor.totalContributed.toLocaleString()}</div>
                <div class="contributor-civic">${contributor.civicStanding} civic</div>
            </div>
        `).join('');
    } else {
        contributorsDiv.innerHTML = '<p style="text-align: center; color: var(--text-muted);">No contributions yet</p>';
    }

    // Update tiers section
    if (status.tiers) {
        tiersDiv.innerHTML = status.tiers.map(tier => {
            const isCompleted = status.currentTier >= tier.id;
            const isCurrent = !isCompleted && status.currentTier === tier.id - 1;
            
            let tierClass = '';
            let tierStatus = '';
            
            if (isCompleted) {
                tierClass = 'completed';
                tierStatus = '✅ Completed';
            } else if (isCurrent) {
                tierClass = 'current';
                tierStatus = '🔄 In Progress';
            } else {
                tierStatus = '⏳ Pending';
            }

            return `
                <div class="tier-item ${tierClass}">
                    <div class="tier-info">
                        <div class="tier-name">Tier ${tier.id}: ${tier.name}</div>
                        <div class="tier-goal">Goal: $${tier.goal.toLocaleString()}</div>
                    </div>
                    <div>
                        <div class="tier-reward">+${tier.citizenIncrease} Citizens</div>
                        <div class="tier-status">${tierStatus}</div>
                    </div>
                </div>
            `;
        }).join('');
    }
}

// Add City Hall options to tile tooltip
function getCityHallTooltipOptions(tile) {
    if (!tile || !currentState) return '';

    // Check if City Hall already exists
    const cityHallExists = currentState.cityHall && currentState.cityHall.exists;

    // For City Hall tiles, show status and contribute option
    if (tile.type && tile.type.startsWith('city_hall')) {
        return `
            <button class="buy-button" onclick="showCityHallModal()">
                🏛️ View City Hall
            </button>
        `;
    }

    // For owned empty tiles, show dedication option (if no City Hall exists)
    if (!cityHallExists && tile.ownerId === myPlayerId && tile.type === 'empty') {
        return `
            <button class="buy-button" onclick="showDedicationModal('${tile.id}')" style="background: var(--accent-purple);">
                🏗️ Dedicate for City Hall
            </button>
        `;
    }

    return '';
}

// Update the existing tile rendering to include City Hall tiles
function getCityHallTileDisplay(tile) {
    if (!tile.type || !tile.type.startsWith('city_hall')) return '';

    if (tile.type === 'city_hall_construction') {
        return '🏗️'; // Construction site
    } else if (tile.type.startsWith('city_hall_tier_')) {
        const tier = tile.type.split('_')[3];
        return tier === '5' ? '🏛️' : '🏢'; // Full City Hall for tier 5, building for others
    }
    
    return '🏛️';
}

// Add civic standing display to player info
function updatePlayerInfoWithCivicStanding() {
    if (!currentState || !myPlayerId || !currentState.players[myPlayerId]) return;

    const player = currentState.players[myPlayerId];
    const civicStanding = player.civicStanding || 0;

    // Find player cash display and add civic standing
    const cashDisplay = document.querySelector('.player-cash');
    if (cashDisplay && civicStanding > 0) {
        // Check if civic standing display already exists
        let civicDisplay = document.querySelector('.civic-standing-display');
        if (!civicDisplay) {
            civicDisplay = document.createElement('div');
            civicDisplay.className = 'civic-standing-display';
            cashDisplay.parentNode.insertBefore(civicDisplay, cashDisplay.nextSibling);
        }
        civicDisplay.innerHTML = `⭐ ${civicStanding} Civic Standing`;
    }
}

function showGameEndBanner(rankings) {
    const banner = document.getElementById('event-banner');
    if (!banner || !rankings || rankings.length === 0) return;
    
    const winner = rankings[0];
    const winnerName = winner.playerName || `Player ${winner.playerId.slice(-4)}`;
    const winnerNetWorth = winner.netWorth || 0;
    
    banner.innerHTML = `
        <div class="game-end-banner">
            <div class="game-end-icon">🏆</div>
            <div class="game-end-content">
                <div class="game-end-title">GAME OVER!</div>
                <div class="game-end-winner">Winner: ${winnerName} ($${winnerNetWorth.toLocaleString()})</div>
            </div>
        </div>
    `;
    
    // Add special styling for game end banner
    banner.classList.add('game-ended');
}

function disableGameInteractions() {
    // Disable all tile interactions by adding a game-ended class to the grid
    const gameGrid = document.getElementById('game-grid');
    if (gameGrid) {
        gameGrid.classList.add('game-ended');
    }
    
    // Disable marketplace button
    const marketplaceBtn = document.getElementById('open-marketplace');
    if (marketplaceBtn) {
        marketplaceBtn.disabled = true;
        marketplaceBtn.classList.add('disabled');
    }
    
    // Disable display name input
    const nameInput = document.getElementById('display-name-input');
    const nameSaveBtn = document.getElementById('display-name-save');
    if (nameInput) nameInput.disabled = true;
    if (nameSaveBtn) nameSaveBtn.disabled = true;
    
    // Hide tooltip and inspector
    const tooltip = document.getElementById('tile-tooltip');
    const inspector = document.getElementById('tile-inspector');
    if (tooltip) {
        tooltip.style.display = 'none';
        tooltip.setAttribute('aria-hidden', 'true');
    }
    if (inspector) {
        inspector.style.display = 'none';
    }
    
    // Clear any sticky tile selection
    stickyTileId = null;
    if (renderer3D) renderer3D.setStickyTileId(null);
    hoverTileId = null;
}

// ===== CHAT SYSTEM =====

// Chat system variables
let currentPlayerId = null;
let chatHistory = [];

// Initialize chat system
function initializeChatSystem() {
    // Setup game chat (sidebar)
    const gameChatInput = document.getElementById('game-chat-input');
    const gameChatSendBtn = document.getElementById('game-chat-send');
    const gameCharCounter = document.getElementById('game-char-count');
    
    if (gameChatInput && gameChatSendBtn && gameCharCounter) {
        setupChatInput(gameChatInput, gameChatSendBtn, gameCharCounter, 'game');
    }
    
    // Request chat history when initializing
    socket.emit('getChatHistory');
}

// Setup chat input functionality
function setupChatInput(input, sendBtn, charCounter, type) {
    // Character counter
    input.addEventListener('input', () => {
        const length = input.value.length;
        charCounter.textContent = length;
        
        // Update counter color based on length
        const counterContainer = charCounter.parentElement;
        counterContainer.classList.remove('warning', 'danger');
        if (length > 120) {
            counterContainer.classList.add('danger');
        } else if (length > 100) {
            counterContainer.classList.add('warning');
        }
    });
    
    // Send message function
    function sendMessage() {
        const message = input.value.trim();
        if (message) {
            socket.emit('sendChatMessage', { message });

            // Track chat message
            gaTracker.trackChatMessage(message.length, type === 'game');

            input.value = '';
            charCounter.textContent = '0';
            charCounter.parentElement.classList.remove('warning', 'danger');
        }
    }
    
    // Send button click
    sendBtn.addEventListener('click', sendMessage);
    
    // Enter key to send
    input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            sendMessage();
        }
    });
}

// Format timestamp for chat messages
function formatChatTimestamp(timestamp) {
    const date = new Date(timestamp);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// Create chat message HTML
function createChatMessageHTML(message, isOwnMessage = false) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `chat-message${isOwnMessage ? ' own-message' : ''}`;
    messageDiv.innerHTML = `
        <div class="chat-message-header">
            <span class="chat-player-name" style="color: ${message.playerColor || '#ffffff'}">${message.playerName}</span>
            <span class="chat-timestamp">${formatChatTimestamp(message.timestamp)}</span>
        </div>
        <div class="chat-message-text">${message.message}</div>
    `;
    return messageDiv;
}

// Add message to chat container
function addMessageToChat(message, containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;
    
    const isOwnMessage = currentPlayerId && message.playerId === currentPlayerId;
    const messageElement = createChatMessageHTML(message, isOwnMessage);
    
    container.appendChild(messageElement);
    
    // Auto-scroll to bottom
    container.scrollTop = container.scrollHeight;
    
    // Keep only last 50 messages to prevent memory issues
    while (container.children.length > 50) {
        container.removeChild(container.firstChild);
    }
}

// Display chat history
function displayChatHistory(messages) {
    chatHistory = messages;
    
    // Clear existing messages
    const gameMessages = document.getElementById('game-chat-messages');
    const waitingMessages = document.getElementById('waiting-room-chat-messages');
    
    if (gameMessages) gameMessages.innerHTML = '';
    if (waitingMessages) waitingMessages.innerHTML = '';
    
    // Add all messages to appropriate containers
    messages.forEach(message => {
        if (gameMessages) {
            addMessageToChat(message, 'game-chat-messages');
        }
        if (waitingMessages) {
            addMessageToChat(message, 'waiting-room-chat-messages');
        }
    });
}

// Socket event listeners for chat
socket.on('chatMessage', (message) => {
    // Add message to chat history
    chatHistory.push(message);
    
    // Add to both waiting room and game chat if they exist
    addMessageToChat(message, 'game-chat-messages');
    addMessageToChat(message, 'waiting-room-chat-messages');
});

socket.on('chatHistory', (data) => {
    displayChatHistory(data.messages || []);
});

// Update current player ID when we receive welcome message
socket.on('welcome', (payload) => {
    currentPlayerId = payload.playerId;

    // Set up Google Analytics user tracking
    gaTracker.setUserProperties(payload.playerId, currentRoomId, payload.gameMode || 'normal');

    // Track page view based on current view
    if (currentView === VIEWS.WAITING_ROOM) {
        gaTracker.trackPageView('Waiting Room', {
            room_id: currentRoomId,
            is_tutorial: payload.isTutorial || false
        });
    } else if (currentView === VIEWS.GAME) {
        gaTracker.trackPageView('Game View', {
            room_id: currentRoomId,
            game_started: true,
            is_tutorial: payload.isTutorial || false
        });
    }

    // Track game lifecycle event
    gaTracker.trackGameLifecycle('player_joined', {
        room_id: currentRoomId,
        is_tutorial: payload.isTutorial || false,
        player_count: payload.playerCount || 1
    });

    // Initialize chat after we know our player ID
    setTimeout(initializeChatSystem, 100);
});

// Bank Loan System Functions
function updateDebtDisplay(state) {
	const me = state.players[myPlayerId];
	if (!me) return;
	
	const debt = me.debt || 0;
	const debtCard = document.getElementById('debt-card');
	const debtValue = document.getElementById('debt-value');
	
	if (debt > 0) {
		if (debtCard) debtCard.classList.remove('hidden');
		if (debtValue) debtValue.textContent = `$${debt.toLocaleString()}`;
	} else {
		if (debtCard) debtCard.classList.add('hidden');
	}
}

function calculatePlayerNetWorthClient(state) {
	const me = state.players[myPlayerId];
	if (!me) return 0;
	
	const cash = me.cash || 0;
	let propertyValue = 0;
	
	if (state.grid) {
		for (let r = 0; r < state.grid.length; r++) {
			for (let c = 0; c < state.grid[r].length; c++) {
				const tile = state.grid[r][c];
				if (tile && tile.ownerId === myPlayerId) {
					propertyValue += tile.value || 0;
				}
			}
		}
	}
	
	// Note: City Hall contributions are NOT included for loan purposes
	// as they represent illiquid civic investments
	const debt = me.debt || 0;
	
	return cash + propertyValue - debt;
}

function calculateInterestRate(netWorth, debt) {
	if (debt <= 0 || netWorth < 5000) return 0;
	
	const maxBorrow = Math.floor(netWorth * 0.05);
	if (maxBorrow <= 0) return 0.10;
	
	const utilization = debt / maxBorrow;
	const minRate = 0.03;
	const maxRate = 0.10;
	return minRate + (maxRate - minRate) * utilization;
}

function openBankModal() {
	const modal = document.getElementById('bank-modal');
	if (!modal || !currentState) return;
	
	audioManager.playSound('switch', 1);
	
	const me = currentState.players[myPlayerId];
	if (!me) return;
	
	const netWorth = calculatePlayerNetWorthClient(currentState);
	const currentDebt = me.debt || 0;
	const cash = me.cash || 0;
	const eligible = netWorth >= 5000;
	const maxBorrow = eligible ? Math.floor(netWorth * 0.05) : 0;
	const availableBorrow = Math.max(0, maxBorrow - currentDebt);
	const interestRate = calculateInterestRate(netWorth, currentDebt);
	
	// Update info display
	document.getElementById('bank-networth').textContent = `$${netWorth.toLocaleString()}`;
	document.getElementById('bank-current-debt').textContent = `$${currentDebt.toLocaleString()}`;
	document.getElementById('bank-max-borrow').textContent = `$${maxBorrow.toLocaleString()}`;
	document.getElementById('bank-available-borrow').textContent = `$${availableBorrow.toLocaleString()}`;
	document.getElementById('bank-interest-rate').textContent = `${(interestRate * 100).toFixed(1)}%`;
	
	// Show/hide sections based on eligibility
	const actionSection = document.getElementById('bank-action-section');
	const ineligibleSection = document.getElementById('bank-ineligible-section');
	const overlimitWarning = document.getElementById('bank-overlimit-warning');
	
	// Show warning if debt exceeds borrowing limit
	if (overlimitWarning) {
		if (currentDebt > maxBorrow && maxBorrow > 0) {
			overlimitWarning.style.display = 'flex';
		} else {
			overlimitWarning.style.display = 'none';
		}
	}
	
	if (!eligible) {
		actionSection.style.display = 'none';
		ineligibleSection.style.display = 'block';
	} else {
		ineligibleSection.style.display = 'none';
		actionSection.style.display = 'block';
		
		// Setup single loan slider
		const loanSlider = document.getElementById('loan-slider');
		const targetDebtDisplay = document.getElementById('target-debt-display');
		const liveInterestRate = document.getElementById('live-interest-rate');
		const liveDailyInterest = document.getElementById('live-daily-interest');
		const actionInfo = document.getElementById('bank-action-info');
		const actionIcon = document.getElementById('action-icon');
		const actionText = document.getElementById('action-text');
		const confirmButton = document.getElementById('confirm-loan-button');
		const buttonText = document.getElementById('button-text');
		const currentMarker = document.getElementById('current-debt-marker');
		const limitMarker = document.getElementById('limit-marker');
		const maxLabel = document.getElementById('slider-max-label');
		
		// Set slider range and initial value
		// If debt exceeds limit (from interest or net worth decline), allow slider to show current debt
		const sliderMax = Math.max(maxBorrow, currentDebt);
		loanSlider.min = 0;
		loanSlider.max = sliderMax;
		loanSlider.value = currentDebt;
		loanSlider.step = 10;
		
		// Update max label and position it at the actual limit point
		maxLabel.textContent = `Limit: $${maxBorrow.toLocaleString()}`;
		
		// Position max label at the limit point (not necessarily at the end if over-limit)
		const limitPosition = sliderMax > 0 ? Math.min(100, (maxBorrow / sliderMax) * 100) : 100;
		maxLabel.style.right = `${100 - limitPosition}%`;
		maxLabel.style.transform = 'translateX(50%)'; // Center the label on the position
		
		// Position current debt marker
		const markerPosition = sliderMax > 0 ? (currentDebt / sliderMax) * 100 : 0;
		currentMarker.style.left = `${markerPosition}%`;
		
		// Show and position limit marker if debt exceeds limit
		if (limitMarker) {
			if (currentDebt > maxBorrow && maxBorrow > 0) {
				limitMarker.style.display = 'flex';
				limitMarker.style.left = `${limitPosition}%`;
			} else {
				limitMarker.style.display = 'none';
			}
		}
		
		// Update displays with current values
		updateLoanSliderDisplay(currentDebt, currentDebt, netWorth, cash, maxBorrow);
		
		// Slider input handler
		loanSlider.oninput = function() {
			const targetDebt = Number(this.value);
			updateLoanSliderDisplay(targetDebt, currentDebt, netWorth, cash, maxBorrow);
		};
	}
	
	modal.style.display = 'flex';
}

function updateLoanSliderDisplay(targetDebt, currentDebt, netWorth, cash, maxBorrow) {
	const targetDebtDisplay = document.getElementById('target-debt-display');
	const liveInterestRate = document.getElementById('live-interest-rate');
	const liveDailyInterest = document.getElementById('live-daily-interest');
	const actionIcon = document.getElementById('action-icon');
	const actionText = document.getElementById('action-text');
	const confirmButton = document.getElementById('confirm-loan-button');
	const buttonText = document.getElementById('button-text');
	
	// Update target debt display
	targetDebtDisplay.textContent = `$${targetDebt.toLocaleString()}`;
	
	// Calculate interest for target debt
	const targetInterestRate = calculateInterestRate(netWorth, targetDebt);
	const targetDailyInterest = targetDebt > 0 ? Math.floor(targetDebt * targetInterestRate) : 0;
	
	// Update live stats
	liveInterestRate.textContent = `${(targetInterestRate * 100).toFixed(1)}%`;
	liveDailyInterest.textContent = `$${targetDailyInterest.toLocaleString()}`;
	
	// Determine action type
	const difference = targetDebt - currentDebt;
	
	if (Math.abs(difference) < 10) {
		// No change
		actionIcon.textContent = '↔️';
		actionText.textContent = 'No change to debt';
		confirmButton.disabled = true;
		confirmButton.classList.add('disabled');
		buttonText.textContent = 'No Change';
	} else if (difference > 0) {
		// Borrowing more
		const borrowAmount = difference;
		actionIcon.textContent = '📈';
		actionText.textContent = `Borrow $${borrowAmount.toLocaleString()} more`;
		confirmButton.disabled = false;
		confirmButton.classList.remove('disabled');
		buttonText.textContent = `Borrow $${borrowAmount.toLocaleString()}`;
		
		// Check if can afford (always can borrow within limit)
		if (targetDebt > maxBorrow) {
			confirmButton.disabled = true;
			confirmButton.classList.add('disabled');
			actionText.textContent = `Cannot borrow beyond limit`;
		}
	} else {
		// Repaying debt
		const repayAmount = -difference;
		actionIcon.textContent = '📉';
		actionText.textContent = `Repay $${repayAmount.toLocaleString()} of debt`;
		confirmButton.disabled = false;
		confirmButton.classList.remove('disabled');
		buttonText.textContent = `Repay $${repayAmount.toLocaleString()}`;
		
		// Check if can afford repayment
		if (repayAmount > cash) {
			confirmButton.disabled = true;
			confirmButton.classList.add('disabled');
			actionText.textContent = `Insufficient cash (need $${repayAmount.toLocaleString()}, have $${cash.toLocaleString()})`;
		}
	}
}

function closeBankModal() {
	const modal = document.getElementById('bank-modal');
	if (modal) {
		modal.style.display = 'none';
		audioManager.playSound('switch', 2);
	}
}

function confirmLoanAction() {
	if (!currentState) return;
	
	const me = currentState.players[myPlayerId];
	if (!me) return;
	
	const loanSlider = document.getElementById('loan-slider');
	const targetDebt = Number(loanSlider.value);
	const currentDebt = me.debt || 0;
	const difference = targetDebt - currentDebt;
	
	if (Math.abs(difference) < 10) {
		Toast.show('No change to debt', 'info');
		return;
	}
	
	if (difference > 0) {
		// Borrowing more
		const borrowAmount = difference;
		socket.emit('borrowLoan', { amount: borrowAmount });
		audioManager.playSound('click', 1);
		closeBankModal();
	} else {
		// Repaying debt
		const repayAmount = -difference;
		socket.emit('repayLoan', { amount: repayAmount });
		audioManager.playSound('click', 1);
		closeBankModal();
	}
}

function setupBankControls() {
	const bankButton = document.getElementById('bank-button');
	const bankModal = document.getElementById('bank-modal');
	
	if (bankButton) {
		bankButton.addEventListener('click', () => {
			openBankModal();
		});
		addButtonSounds(bankButton, 'click', 5);
	}
	
	// Close modal when clicking outside
	if (bankModal) {
		bankModal.addEventListener('click', (e) => {
			if (e.target === bankModal) {
				closeBankModal();
			}
		});
	}
}

// ===== STATISTICS MODAL =====
let earningsChart = null;
let propertyColorMap = new Map(); // Store colors for each property

// Generate distinct colors for properties
function generateDistinctColor(index, total) {
	// Use HSL color space for distinct, vibrant colors
	const hue = (index * 360 / Math.max(total, 1)) % 360;
	const saturation = 70 + (index % 3) * 10; // Vary saturation for more distinction
	const lightness = 55 + (index % 2) * 10; // Vary lightness
	return `hsl(${hue}, ${saturation}%, ${lightness}%)`;
}

function openStatisticsModal() {
	const modal = document.getElementById('statistics-modal');
	if (!modal || !currentState) return;
	
	audioManager.playSound('switch', 1);
	modal.style.display = 'flex';
	
	// Populate property selector
	populatePropertySelector();
	
	// Render the chart
	renderEarningsChart();
}

function closeStatisticsModal() {
	const modal = document.getElementById('statistics-modal');
	if (modal) {
		modal.style.display = 'none';
		audioManager.playSound('switch', 2);
	}
}

function populatePropertySelector() {
	if (!currentState) return;
	
	const propertySelector = document.getElementById('property-selector');
	if (!propertySelector) return;
	
	// Get all player tiles
	const playerTiles = [];
	if (currentState.grid && currentState.grid.length > 0) {
		for (let r = 0; r < currentState.grid.length; r++) {
			for (let c = 0; c < currentState.grid[r].length; c++) {
				const tile = currentState.grid[r][c];
				if (tile && tile.ownerId === myPlayerId && tile.type !== 'empty') {
					playerTiles.push({ tile, x: c, y: r });
				}
			}
		}
	}
	
	// Clear existing checkboxes and color map
	propertySelector.innerHTML = '';
	propertyColorMap.clear();
	
	if (playerTiles.length === 0) {
		propertySelector.innerHTML = '<div style="color: var(--text-muted); font-size: 12px;">No properties owned</div>';
		return;
	}
	
	// Create checkboxes for each property with distinct colors
	playerTiles.forEach(({ tile, x, y }, index) => {
		const propertyKey = `${x},${y}`;
		const color = generateDistinctColor(index, playerTiles.length);
		propertyColorMap.set(propertyKey, color);
		
		const label = document.createElement('label');
		label.className = 'stats-checkbox-label';
		
		const checkbox = document.createElement('input');
		checkbox.type = 'checkbox';
		checkbox.checked = true;
		checkbox.dataset.x = x;
		checkbox.dataset.y = y;
		checkbox.className = 'stats-property-checkbox';
		checkbox.addEventListener('change', renderEarningsChart);
		
		// Style the checkbox with the property's color
		checkbox.style.accentColor = color;
		
		// Add a color indicator dot
		const colorDot = document.createElement('span');
		colorDot.className = 'property-color-dot';
		colorDot.style.backgroundColor = color;
		
		const span = document.createElement('span');
		const typeEmoji = getTypeEmoji(tile.type);
		const propertyName = `${typeEmoji} ${capitalize(tile.type)} (${x},${y}) Lv.${tile.level || 1}`;
		span.textContent = propertyName;
		
		label.appendChild(checkbox);
		label.appendChild(colorDot);
		label.appendChild(span);
		propertySelector.appendChild(label);
	});
}

function getTypeEmoji(type) {
	const emojis = {
		'home': '🏠',
		'store': '🏪',
		'workplace': '🏢',
		'apartment': '🏘️',
		'cityhall': '🏛️'
	};
	return emojis[type] || '📦';
}

function capitalize(str) {
	return str.charAt(0).toUpperCase() + str.slice(1);
}

function renderEarningsChart() {
	if (!currentState) return;
	
	const ctx = document.getElementById('earnings-chart');
	if (!ctx) return;
	
	// Get control states
	const showTotal = document.getElementById('stats-show-total').checked;
	const showIndividual = document.getElementById('stats-show-individual').checked;
	const groupHomes = document.getElementById('stats-group-homes').checked;
	const groupStores = document.getElementById('stats-group-stores').checked;
	const groupWorkplaces = document.getElementById('stats-group-workplaces').checked;
	const groupApartments = document.getElementById('stats-group-apartments').checked;
	
	// Get selected properties
	const propertyCheckboxes = document.querySelectorAll('#property-selector input[type="checkbox"]:checked');
	const selectedTiles = [];
	
	propertyCheckboxes.forEach(cb => {
		const x = parseInt(cb.dataset.x);
		const y = parseInt(cb.dataset.y);
		const tile = currentState.grid[y][x];
		if (tile && tile.earnHistory) {
			selectedTiles.push({ tile, x, y });
		}
	});
	
	// Determine the number of days from the longest earnHistory
	let maxDays = 0;
	selectedTiles.forEach(({ tile }) => {
		if (tile.earnHistory && tile.earnHistory.length > maxDays) {
			maxDays = tile.earnHistory.length;
		}
	});
	
	if (maxDays === 0) maxDays = 7;
	
	// Create labels for days
	const labels = [];
	for (let i = maxDays - 1; i >= 0; i--) {
		if (i === 0) {
			labels.push('Today');
		} else if (i === 1) {
			labels.push('Yesterday');
		} else {
			labels.push(`${i} days ago`);
		}
	}
	labels.reverse();
	
	const datasets = [];
	
	// Group properties by type if grouping is enabled
	const groupedData = {
		'home': [],
		'store': [],
		'workplace': [],
		'apartment': []
	};
	
	selectedTiles.forEach(({ tile, x, y }) => {
		if (groupHomes && tile.type === 'home') {
			groupedData.home.push({ tile, x, y });
		} else if (groupStores && tile.type === 'store') {
			groupedData.store.push({ tile, x, y });
		} else if (groupWorkplaces && tile.type === 'workplace') {
			groupedData.workplace.push({ tile, x, y });
		} else if (groupApartments && tile.type === 'apartment') {
			groupedData.apartment.push({ tile, x, y });
		}
	});
	
	// Add grouped datasets
	const colors = {
		'home': 'rgb(59, 130, 246)',
		'store': 'rgb(16, 185, 129)',
		'workplace': 'rgb(245, 158, 11)',
		'apartment': 'rgb(139, 92, 246)',
		'total': 'rgb(239, 68, 68)'
	};
	
	Object.keys(groupedData).forEach(type => {
		if (groupedData[type].length > 0) {
			const data = [];
			for (let i = 0; i < maxDays; i++) {
				let sum = 0;
				groupedData[type].forEach(({ tile }) => {
					const history = tile.earnHistory || [];
					const idx = history.length - maxDays + i;
					if (idx >= 0 && idx < history.length) {
						sum += history[idx] || 0;
					}
				});
				data.push(sum);
			}
			
			datasets.push({
				label: `All ${capitalize(type)}s (${groupedData[type].length})`,
				data: data,
				borderColor: colors[type],
				backgroundColor: colors[type].replace('rgb', 'rgba').replace(')', ', 0.1)'),
				borderWidth: 2,
				tension: 0.3,
				fill: false
			});
		}
	});
	
	// Add individual properties if enabled and not grouped
	if (showIndividual) {
		selectedTiles.forEach(({ tile, x, y }) => {
			// Skip if this property is grouped
			const isGrouped = (groupHomes && tile.type === 'home') ||
							  (groupStores && tile.type === 'store') ||
							  (groupWorkplaces && tile.type === 'workplace') ||
							  (groupApartments && tile.type === 'apartment');
			
			if (!isGrouped) {
				const history = tile.earnHistory || [];
				const data = [];
				
				for (let i = 0; i < maxDays; i++) {
					const idx = history.length - maxDays + i;
					if (idx >= 0 && idx < history.length) {
						data.push(history[idx] || 0);
					} else {
						data.push(0);
					}
				}
				
				const typeEmoji = getTypeEmoji(tile.type);
				const propertyKey = `${x},${y}`;
				const color = propertyColorMap.get(propertyKey) || colors[tile.type] || 'rgb(148, 163, 184)';
				
				// Convert HSL to rgba for background if needed
				const bgColor = color.startsWith('hsl') 
					? color.replace('hsl', 'hsla').replace(')', ', 0.1)')
					: color.replace('rgb', 'rgba').replace(')', ', 0.1)');
				
				datasets.push({
					label: `${typeEmoji} ${capitalize(tile.type)} (${x},${y}) Lv.${tile.level || 1}`,
					data: data,
					borderColor: color,
					backgroundColor: bgColor,
					borderWidth: 2,
					tension: 0.3,
					fill: false
				});
			}
		});
	}
	
	// Add total earnings line if enabled
	if (showTotal && selectedTiles.length > 0) {
		const totalData = [];
		for (let i = 0; i < maxDays; i++) {
			let sum = 0;
			selectedTiles.forEach(({ tile }) => {
				const history = tile.earnHistory || [];
				const idx = history.length - maxDays + i;
				if (idx >= 0 && idx < history.length) {
					sum += history[idx] || 0;
				}
			});
			totalData.push(sum);
		}
		
		datasets.push({
			label: '💰 Total Earnings',
			data: totalData,
			borderColor: colors.total,
			backgroundColor: colors.total.replace('rgb', 'rgba').replace(')', ', 0.1)'),
			borderWidth: 3,
			tension: 0.3,
			fill: false,
			borderDash: [5, 5]
		});
	}
	
	// Update summary statistics
	updateStatisticsSummary(selectedTiles, maxDays);
	
	// Destroy existing chart
	if (earningsChart) {
		earningsChart.destroy();
	}
	
	// Create new chart
	earningsChart = new Chart(ctx, {
		type: 'line',
		data: {
			labels: labels,
			datasets: datasets
		},
		options: {
			responsive: true,
			maintainAspectRatio: false,
			aspectRatio: window.innerWidth <= 768 ? 1.5 : 2,
			plugins: {
				legend: {
					display: window.innerWidth <= 768 ? false : true,
					position: window.innerWidth <= 480 ? 'bottom' : 'top',
					labels: {
						color: '#f1f5f9',
						font: {
							size: window.innerWidth <= 480 ? 10 : window.innerWidth <= 768 ? 11 : 12
						},
						padding: window.innerWidth <= 480 ? 8 : 15,
						usePointStyle: true,
						boxWidth: window.innerWidth <= 480 ? 8 : 12
					}
				},
				tooltip: {
					mode: 'index',
					intersect: false,
					titleFont: {
						size: window.innerWidth <= 480 ? 11 : 12
					},
					bodyFont: {
						size: window.innerWidth <= 480 ? 10 : 11
					},
					callbacks: {
						label: function(context) {
							let label = context.dataset.label || '';
							if (label) {
								label += ': ';
							}
							if (context.parsed.y !== null) {
								label += '$' + context.parsed.y.toLocaleString();
							}
							return label;
						}
					}
				}
			},
			scales: {
				x: {
					grid: {
						color: 'rgba(255, 255, 255, 0.1)'
					},
					ticks: {
						color: '#cbd5e1',
						font: {
							size: window.innerWidth <= 480 ? 9 : window.innerWidth <= 768 ? 10 : 11
						},
						maxRotation: window.innerWidth <= 480 ? 45 : 0
					}
				},
				y: {
					beginAtZero: true,
					grid: {
						color: 'rgba(255, 255, 255, 0.1)'
					},
					ticks: {
						color: '#cbd5e1',
						font: {
							size: window.innerWidth <= 480 ? 9 : window.innerWidth <= 768 ? 10 : 11
						},
						callback: function(value) {
							// Abbreviate large numbers on mobile
							if (window.innerWidth <= 480 && Math.abs(value) >= 1000) {
								return '$' + (value / 1000).toFixed(1) + 'K';
							}
							return '$' + value.toLocaleString();
						}
					}
				}
			},
			interaction: {
				mode: 'nearest',
				axis: 'x',
				intersect: false
			}
		}
	});
}

function updateStatisticsSummary(selectedTiles, maxDays) {
	let total = 0;
	let best = -Infinity;
	let worst = Infinity;
	
	// Calculate daily totals
	const dailyTotals = [];
	for (let i = 0; i < maxDays; i++) {
		let dayTotal = 0;
		selectedTiles.forEach(({ tile }) => {
			const history = tile.earnHistory || [];
			const idx = history.length - maxDays + i;
			if (idx >= 0 && idx < history.length) {
				dayTotal += history[idx] || 0;
			}
		});
		dailyTotals.push(dayTotal);
		total += dayTotal;
		if (dayTotal > best) best = dayTotal;
		if (dayTotal < worst) worst = dayTotal;
	}
	
	const average = dailyTotals.length > 0 ? total / dailyTotals.length : 0;
	
	// Update UI
	const totalEl = document.getElementById('summary-total');
	const avgEl = document.getElementById('summary-average');
	const bestEl = document.getElementById('summary-best');
	const worstEl = document.getElementById('summary-worst');
	
	if (totalEl) {
		totalEl.textContent = '$' + Math.round(total).toLocaleString();
		totalEl.className = 'summary-value ' + (total >= 0 ? 'positive' : 'negative');
	}
	if (avgEl) {
		avgEl.textContent = '$' + Math.round(average).toLocaleString();
		avgEl.className = 'summary-value ' + (average >= 0 ? 'positive' : 'negative');
	}
	if (bestEl) {
		bestEl.textContent = '$' + Math.round(best === -Infinity ? 0 : best).toLocaleString();
		bestEl.className = 'summary-value ' + (best >= 0 ? 'positive' : 'negative');
	}
	if (worstEl) {
		worstEl.textContent = '$' + Math.round(worst === Infinity ? 0 : worst).toLocaleString();
		worstEl.className = 'summary-value ' + (worst >= 0 ? 'positive' : 'negative');
	}
}

function setupStatisticsControls() {
	const statsButton = document.getElementById('statistics-button');
	const closeButton = document.getElementById('close-statistics');
	const modal = document.getElementById('statistics-modal');
	
	if (statsButton) {
		statsButton.addEventListener('click', () => {
			openStatisticsModal();
		});
		addButtonSounds(statsButton, 'click', 5);
	}
	
	if (closeButton) {
		closeButton.addEventListener('click', () => {
			closeStatisticsModal();
		});
		addButtonSounds(closeButton, 'click', 1);
	}
	
	// Close modal when clicking outside
	if (modal) {
		modal.addEventListener('click', (e) => {
			if (e.target === modal) {
				closeStatisticsModal();
			}
		});
	}
	
	// Setup control listeners
	const showTotal = document.getElementById('stats-show-total');
	const showIndividual = document.getElementById('stats-show-individual');
	const groupHomes = document.getElementById('stats-group-homes');
	const groupStores = document.getElementById('stats-group-stores');
	const groupWorkplaces = document.getElementById('stats-group-workplaces');
	const groupApartments = document.getElementById('stats-group-apartments');
	
	[showTotal, showIndividual, groupHomes, groupStores, groupWorkplaces, groupApartments].forEach(el => {
		if (el) {
			el.addEventListener('change', renderEarningsChart);
		}
	});
	
	// Handle window resize for mobile responsiveness
	let resizeTimeout;
	window.addEventListener('resize', () => {
		clearTimeout(resizeTimeout);
		resizeTimeout = setTimeout(() => {
			if (earningsChart && modal && modal.style.display !== 'none') {
				// Re-render chart with new dimensions
				renderEarningsChart();
			}
		}, 250);
	});
}

// Make functions available globally for onclick handlers
window.buyProperty = buyProperty;
window.unlistProperty = unlistProperty;
window.showListPropertyModal = showListPropertyModal;
window.upgradeApartment = upgradeApartment;
window.setApartmentUnitRent = setApartmentUnitRent;
window.showApartmentModal = showApartmentModal;
window.showCityHallModal = showCityHallModal;
window.showDedicationModal = showDedicationModal;
window.openBankModal = openBankModal;
window.closeBankModal = closeBankModal;
window.confirmLoanAction = confirmLoanAction;
window.openStatisticsModal = openStatisticsModal;
window.closeStatisticsModal = closeStatisticsModal;

// Initialize chat when page loads
document.addEventListener('DOMContentLoaded', () => {
    // Track initial page view
    gaTracker.trackPageView('Page Load', {
        url: window.location.pathname,
        referrer: document.referrer || 'direct'
    });

    // Small delay to ensure DOM is fully loaded
    setTimeout(() => {
        if (currentView === VIEWS.GAME) {
            initializeChatSystem();
        }
    }, 500);
});