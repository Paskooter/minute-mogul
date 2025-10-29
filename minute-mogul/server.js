const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const crypto = require('crypto');
require('dotenv').config();

const { createGameState, initializeGameState, addPlayerToGameState, removePlayerFromGameState, getTileById, DEFAULT_VALUES, CITY_HALL_TIERS, CITY_HALL_FOUNDATION_COST, getCityHallTier, getNextCityHallTier, getCityHallStatus, addPlayerIfNotExists, startTutorial, endTutorial, advanceTutorialStep, setTutorialGuidance, completeTutorialStep, WORKPLACE_BASE_CAPACITY, WORKPLACE_BASE_ALLOWANCE_CAP, WORKPLACE_ALLOWANCE_INCREASE, WORKPLACE_CAPACITY_PER_LEVEL, WORKPLACE_ALLOWANCE_CAP_PER_LEVEL, calculatePlayerNetWorth, isEligibleForLoan, getMaxBorrowAmount, calculateDailyInterestRate, calculateDailyInterest, isInForeclosure, seizeAbandonedPlayerAssets, updatePlayerActivity } = require('./game/gameState');
const { startGameLoop, processDayCycle, PERSISTENT_MODE_TICK_MS } = require('./game/gameLoop');

const PORT = process.env.PORT || 3766;

// Room management system
const rooms = {};
const gameLoops = {}; // Store game loop intervals per room

// Persistent mode: Inactivity monitor
const INACTIVITY_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes
const INACTIVITY_CHECK_INTERVAL_MS = 30 * 1000; // Check every 30 seconds

/**
 * Global inactivity monitor for persistent game modes
 * Checks all rooms for inactive players and triggers asset seizure
 */
function checkInactivity() {
	const now = Date.now();
	
	for (const roomId in rooms) {
		const room = rooms[roomId];
		
		// Only check persistent mode rooms that are currently running
		if (!room || !room.isPersistentMode || !room.gameStarted || !room.gameState) {
			continue;
		}
		
		const gameState = room.gameState;
		const inactivePlayers = [];
		
		// Check each player's last activity
		for (const playerId in gameState.players) {
			const player = gameState.players[playerId];
			
			if (player && player.lastActivity) {
				const inactiveTime = now - player.lastActivity;
				
				if (inactiveTime > INACTIVITY_TIMEOUT_MS) {
					inactivePlayers.push(playerId);
				}
			}
		}
		
		// Process each inactive player
		for (const playerId of inactivePlayers) {
			if (process.env.DEBUG === 'TRUE') {
				console.log(`[Inactivity Monitor] Seizing assets for inactive player ${playerId} in room ${roomId}`);
			}
			
			try {
				// Trigger asset seizure & demolition
				const results = seizeAbandonedPlayerAssets(playerId, gameState);
				
				// Log the seizure event
				gameState.actionLog.unshift({
					at: Date.now(),
					type: 'abandoned_player_seizure',
					playerId: playerId,
					demolished: results.demolished,
					seizedByCity: results.seizedByCity,
					totalValue: results.totalValue,
					message: `Player abandoned - ${results.demolished} properties demolished, ${results.seizedByCity} seized by city`
				});
				
				// Broadcast update to all players in the room
				io.to(roomId).emit('gameStateUpdate', gameState);
				io.to(roomId).emit('playerAbandoned', {
					playerId: playerId,
					results: results
				});
				
				if (process.env.DEBUG === 'TRUE') {
					console.log(`[Inactivity Monitor] Seized ${results.demolished} demolished, ${results.seizedByCity} to city for ${playerId}`);
				}
			} catch (err) {
				console.error(`[Inactivity Monitor] Error seizing assets for ${playerId}:`, err);
			}
		}
	}
}

// Start the global inactivity monitor
const inactivityMonitor = setInterval(checkInactivity, INACTIVITY_CHECK_INTERVAL_MS);

/*function generateRandomColorHex() {
	// Generate a pastel-like color for visibility
	const r = Math.floor((Math.random() * 127) + 127);
	const g = Math.floor((Math.random() * 127) + 127);
	const b = Math.floor((Math.random() * 127) + 127);
	return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}*/

function cleanXSS(str) {
    if (typeof str !== 'string') return '';
    // Replace &, <, >, ", ', / for robust XSS protection
    return str
        .replace(/&/g, '')
        .replace(/</g, '')
        .replace(/>/g, '')
        .replace(/"/g, '')
        .replace(/'/g, '')
        .replace(/\//g, '');
}

// Initialize app
const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Map active sockets to persistent playerIds and room IDs
const socketToPlayerId = {};
const socketToRoomId = {};
const socketToIp = {}; // Track IP address for each socket

// IP-based connection tracking
const ipToSockets = {}; // IP -> Set of socket IDs
const ipToRooms = {}; // IP -> Set of room IDs the IP is currently in
const IP_LIMITS = {
    maxSessions: 5, // Maximum 5 sessions per IP
    maxActiveRooms: 1 // Maximum 1 active room/game per IP
};

// Rate limiter storage
const playerActionHistory = {}; // playerId -> array of action timestamps
const RATE_LIMITS = {
    minInterval: 250, // 1 action per 250ms minimum
    maxActions: 10,   // 10 actions per window
    windowSize: 15000 // 15 second window
};

// Rate limiter functions
function isRateLimited(playerId) {
    const now = Date.now();
    const history = playerActionHistory[playerId] || [];

    // Clean old entries first
    const validHistory = history.filter(timestamp => now - timestamp < RATE_LIMITS.windowSize);

    // Check if we're over the max actions in the window
    if (validHistory.length >= RATE_LIMITS.maxActions) {
        return { limited: true, reason: 'MAX_ACTIONS', retryAfter: RATE_LIMITS.windowSize - (now - validHistory[0]) };
    }

    // Check if we're violating the minimum interval (only check recent actions)
    if (validHistory.length > 0) {
        const timeSinceLastAction = now - validHistory[validHistory.length - 1];
        if (timeSinceLastAction < RATE_LIMITS.minInterval) {
            return { limited: true, reason: 'MIN_INTERVAL', retryAfter: RATE_LIMITS.minInterval - timeSinceLastAction };
        }
    }

    return { limited: false };
}

function recordAction(playerId) {
    const now = Date.now();

    if (!playerActionHistory[playerId]) {
        playerActionHistory[playerId] = [];
    }

    // Clean old entries before adding new one
    playerActionHistory[playerId] = playerActionHistory[playerId].filter(timestamp => now - timestamp < RATE_LIMITS.windowSize);

    // Record the action
    playerActionHistory[playerId].push(now);

    // Keep only recent entries to prevent memory bloat
    if (playerActionHistory[playerId].length > RATE_LIMITS.maxActions * 2) {
        playerActionHistory[playerId] = playerActionHistory[playerId].slice(-RATE_LIMITS.maxActions);
    }
}

function rateLimitMiddleware(handler) {
    return function(data) {
        const playerId = socketToPlayerId[this.id];

        if (!playerId) {
            // If not identified yet, allow the action (let the handler deal with it)
            return handler.call(this, data);
        }

        const rateLimitResult = isRateLimited(playerId);

        if (rateLimitResult.limited) {
            const retryAfterSeconds = Math.ceil(rateLimitResult.retryAfter / 1000);
            this.emit('actionError', {
                code: 'RATE_LIMITED',
                message: `Rate limit exceeded. Try again in ${retryAfterSeconds} second(s).`
            });
            return;
        }

        // Record the action and execute handler
        recordAction(playerId);
        return handler.call(this, data);
    };
}

// IP-based limiting functions
function getSocketIP(socket) {
    // Get IP from socket handshake, handling proxies
    const forwarded = socket.handshake.headers['x-forwarded-for'];
    //console.log('socket.handshake.headers', socket.handshake.headers);
    //console.log('socket.handshake.headers.x-forwarded-for', forwarded);
    if (forwarded) {
        return forwarded.split(',')[0].trim();
    }
    return socket.handshake.address;
}

function trackSocketIP(socket) {
    const ip = getSocketIP(socket);
    socketToIp[socket.id] = ip;
    
    if (!ipToSockets[ip]) {
        ipToSockets[ip] = new Set();
    }
    ipToSockets[ip].add(socket.id);
    
    return ip;
}

function untrackSocketIP(socket) {
    const ip = socketToIp[socket.id];
    if (ip && ipToSockets[ip]) {
        ipToSockets[ip].delete(socket.id);
        if (ipToSockets[ip].size === 0) {
            delete ipToSockets[ip];
        }
    }
    delete socketToIp[socket.id];
}

function canIPConnect(socket) {
    const ip = getSocketIP(socket);
    const currentSessions = ipToSockets[ip] ? ipToSockets[ip].size : 0;
    
    if (currentSessions >= IP_LIMITS.maxSessions) {
        return {
            allowed: false,
            reason: `Connection limit exceeded. Maximum ${IP_LIMITS.maxSessions} sessions allowed per IP address.`
        };
    }
    
    return { allowed: true };
}

function canIPJoinRoom(socket, roomId) {
    const ip = socketToIp[socket.id] || getSocketIP(socket);
    
    // Get all rooms this IP is currently in
    const activeRooms = ipToRooms[ip] || new Set();
    
    // Check if already in this room (allowed for reconnection)
    if (activeRooms.has(roomId)) {
        return { allowed: true };
    }
    
    // Check if at max rooms
    if (activeRooms.size >= IP_LIMITS.maxActiveRooms) {
        return {
            allowed: false,
            reason: `You can only be in ${IP_LIMITS.maxActiveRooms} active room at a time. Please leave your current room first.`
        };
    }
    
    return { allowed: true };
}

function trackIPRoom(socket, roomId) {
    const ip = socketToIp[socket.id];
    if (!ip) return;
    
    if (!ipToRooms[ip]) {
        ipToRooms[ip] = new Set();
    }
    ipToRooms[ip].add(roomId);
}

function untrackIPRoom(socket, roomId) {
    const ip = socketToIp[socket.id];
    if (!ip || !ipToRooms[ip]) return;
    
    ipToRooms[ip].delete(roomId);
    if (ipToRooms[ip].size === 0) {
        delete ipToRooms[ip];
    }
}

// Auth helpers
const AUTH_SECRET = (() => {
	const secret = process.env.AUTH_SECRET;
	if (typeof secret !== 'string' || secret.trim().length === 0) {
		console.error('FATAL: AUTH_SECRET environment variable must be set and non-empty.');
		process.exit(1);
	}
	return secret.trim();
})();
function hmac(data) {
	return crypto.createHmac('sha256', AUTH_SECRET).update(data).digest('hex');
}
function issueAuthToken(playerId) {
	const nonce = crypto.randomBytes(8).toString('hex');
	const ts = Date.now().toString();
	const payload = `${playerId}|${nonce}|${ts}`;
	const sig = hmac(payload);
	return `${payload}|${sig}`;
}
function verifyAuthToken(token) {
	if (typeof token !== 'string') return null;
	const parts = token.split('|');
	if (parts.length !== 4) return null;
	const [playerId, nonce, ts, sig] = parts;
	const payload = `${playerId}|${nonce}|${ts}`;
	if (hmac(payload) !== sig) return null;
	// optional: token age check (e.g., 365 days)
	return playerId;
}

// Middleware for parsing JSON
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve the correct client bundle depending on environment
/*app.get('/client.js', (req, res, next) => {
    const isDev = process.env.DEBUG === 'TRUE';
    const bundlePath = isDev ? path.join(__dirname, 'public', 'dist', 'client.min.js') : path.join(__dirname, 'public', 'client.js');
    res.sendFile(bundlePath, err => {
        if (err) next();
    });
});*/
/*app.get('/client.js', (req, res, next) => { //webpack now handles this
    if (process.env.DEBUG === 'TRUE') {
        res.sendFile(path.join(__dirname, 'public', 'client.js'));
    } else {
        res.sendFile(path.join(__dirname, 'public', 'dist', 'client.min.js'));
    }
});*/

// Static files
app.use(express.static(path.join(__dirname, 'public', 'dist'), { index: 'homepage.html' }));

// Routes
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'dist', 'homepage.html'));
});

app.get('/audio/:sound', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'audio', req.params.sound));
});

app.post('/api/create-room', (req, res) => {
    try {
        const { roomName, isPublic, maxPlayers, duration, allowMidGameJoins, gridSize, isPersistentMode } = req.body;
        console.log('Creating room:', { roomName, isPublic, maxPlayers, duration, allowMidGameJoins, gridSize, isPersistentMode });
        const cleanRoomName = cleanXSS(roomName || 'Untitled Game');
        
        // Validate and parse grid size (default to 10 if invalid, 20 for persistent mode)
        const parsedGridSize = parseInt(gridSize);
        const defaultGridSize = isPersistentMode ? 20 : 10;
        const validGridSize = [10, 15, 20].includes(parsedGridSize) ? parsedGridSize : defaultGridSize;
        
        // Generate unique room ID
        const roomId = generateRoomId();
        
        // Create new room
        rooms[roomId] = {
            id: roomId,
            name: cleanRoomName,
            isPublic: !!isPublic,
            hostId: null, // Will be set when host joins
            maxPlayers: parseInt(maxPlayers) || 8,
            duration: parseInt(duration) || 0, // 0 for free-play, otherwise number of days
            allowMidGameJoins: !!allowMidGameJoins, // Allow players to join after game starts
            gridSize: validGridSize, // Store grid size for this room
            isPersistentMode: !!isPersistentMode, // Flag for .io-style persistent mode
            players: {},
            playerSlots: {}, // Track all players who have ever joined (permanent slots)
            gameState: createGameState(validGridSize),
            gameStarted: false,
            gameEnded: false,
            gameTimer: null,
            startCountdown: null,
            paused: false, // Track if game loop is paused due to no players
            isPausedByHost: false, // Track if game is paused by host
            pausedBy: null, // Track which player paused the game
            createdAt: Date.now(),
            chatMessages: [], // Store chat messages for the room
            playerLastMessageTime: {} // Track last message time for spam prevention
        };
        
        res.json({ success: true, roomId });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

app.post('/api/create-tutorial-room', (req, res) => {
    try {
        const { roomName, maxPlayers, duration, isTutorial } = req.body;
        const cleanRoomName = cleanXSS(roomName || 'Tutorial Game');

        // Generate unique room ID
        const roomId = generateRoomId();

        // Create new tutorial room (always use 10x10 grid for tutorials)
        const gameState = createGameState(10);
        initializeGameState(gameState);

        // Initialize tutorial state for the room (will be activated when player joins)
        gameState.tutorial = {
            active: false,
            currentStep: 0,
            completed: false,
            playerId: null,
            pausedActions: [],
            highlightedTileId: null,
            highlightedElements: [],
            guidanceText: '',
            canAdvance: false,
        };

        rooms[roomId] = {
            id: roomId,
            name: cleanRoomName,
            isPublic: false, // Tutorial rooms are private
            hostId: null,
            maxPlayers: 1, // Always 1 player for tutorial
            duration: 0, // Free play for tutorial
            allowMidGameJoins: false, // Tutorial is single player only
            gridSize: 10, // Tutorial always uses 10x10 grid
            players: {},
            playerSlots: {},
            gameState: gameState,
            gameStarted: false, // Let the tutorial flow trigger the start
            gameEnded: false,
            gameTimer: null,
            startCountdown: null,
            paused: false, // Track if game loop is paused due to no players
            isPausedByHost: false, // Track if game is paused by host
            pausedBy: null, // Track which player paused the game
            createdAt: Date.now(),
            chatMessages: [],
            playerLastMessageTime: {},
            isTutorialRoom: true // Mark as tutorial room
        };

        console.log(`[Tutorial Room] Created tutorial room: ${roomId}, gameStarted: ${rooms[roomId].gameStarted}, isTutorialRoom: ${rooms[roomId].isTutorialRoom}`);
        res.json({ success: true, roomId });
    } catch (err) {
        console.error(`[Tutorial Room] Failed to create tutorial room:`, err);
        res.status(500).json({ success: false, error: err.message });
    }
});

app.get('/join/:roomId', (req, res) => {
    const { roomId } = req.params;
    const room = rooms[roomId];

    if (!room) {
        return res.redirect('/?error=Room not found');
    }
    
    if (Object.keys(room.playerSlots).length >= room.maxPlayers) {
        return res.redirect('/?error=Room is full');
    }
    
    if (room.gameStarted && !room.allowMidGameJoins) {
        return res.redirect('/?error=Game already started');
    }

    // Serve the main game file - let socket authentication handle room capacity for existing players
    res.sendFile(path.join(__dirname, 'public', 'dist', 'index.html'));
});

app.get('/game/:gameId', (req, res) => {
    const { gameId } = req.params;
    const room = rooms[gameId];
    
    if (!room) {
        return res.redirect('/?error=Game not found');
    }
    
    // Allow access to started games for existing players
    // The client will handle authentication and room joining
    res.sendFile(path.join(__dirname, 'public', 'dist', 'index.html'));
});

app.get('/api/public-rooms', (req, res) => {
    const publicRooms = Object.values(rooms)
        .filter(room => {
            // Include waiting rooms
            if (room.isPublic && !room.gameStarted && Object.keys(room.playerSlots).length < room.maxPlayers) {
                return true;
            }
            // Include started games that allow mid-game joins and aren't full
            if (room.isPublic && room.gameStarted && room.allowMidGameJoins && 
                Object.keys(room.playerSlots).length < room.maxPlayers && !room.gameEnded) {
                return true;
            }
            return false;
        })
        .map(room => ({
            id: room.id,
            name: room.name,
            playerCount: Object.keys(room.players).length,
            totalSlots: Object.keys(room.playerSlots).length,
            maxPlayers: room.maxPlayers,
            duration: room.duration,
            gameStarted: room.gameStarted,
            allowMidGameJoins: room.allowMidGameJoins
        }));
    
    res.json(publicRooms);
});

// Utility functions
function generateRoomId() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    for (let i = 0; i < 6; i++) {
        result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
}

// Room cleanup utility
function cleanupEmptyRooms() {
    const now = Date.now();
    const DEFAULT_CLEANUP_DELAY = 60 * 60 * 1000; // 1 hour
    const TUTORIAL_CLEANUP_DELAY = 5 * 60 * 1000; // 5 minutes

    for (const [roomId, room] of Object.entries(rooms)) {
        // Never clean up the persistent world
        if (room.isPersistentMode) {
            continue;
        }
        
        const playerCount = Object.keys(room.players).length;
        if (playerCount === 0) {
            const cleanupDelay = room.isTutorialRoom ? TUTORIAL_CLEANUP_DELAY : DEFAULT_CLEANUP_DELAY;

            if (!room.emptyAt) {
                room.emptyAt = now;
            } else if (now - room.emptyAt > cleanupDelay) {
                // Clean up empty room
                if (gameLoops[roomId]) {
                    clearInterval(gameLoops[roomId]);
                    delete gameLoops[roomId];
                }
                delete rooms[roomId];
                if (process.env.DEBUG === 'TRUE') console.log(`[Cleanup] Removed empty room: ${roomId}`);
            }
        } else {
            delete room.emptyAt; // Reset empty timer if players joined
        }
    }
}

// Run cleanup every 5 minutes
setInterval(cleanupEmptyRooms, 5 * 60 * 1000);

// Game loop pause/unpause functions
function pauseGameLoop(roomId) {
    const room = rooms[roomId];
    if (!room || !room.gameStarted || room.gameEnded || room.paused) return;

    if (gameLoops[roomId]) {
        clearInterval(gameLoops[roomId]);
        delete gameLoops[roomId];
        room.paused = true;

        if (process.env.DEBUG === 'TRUE') console.log(`[GameLoop] Paused game loop for room ${roomId} - no active players`);

        // Notify remaining players (if any) that the game is paused
        io.to(roomId).emit('gamePaused', {
            reason: 'No active players',
            message: 'Game paused due to all players disconnecting. It will resume when someone rejoins.',
            pausedByHost: false
        });
    }
}

function unpauseGameLoop(roomId) {
    const room = rooms[roomId];
    if (!room || !room.gameStarted || room.gameEnded || !room.paused) return;

    // Restart the game loop with appropriate tick rate
    const tickMs = room.isPersistentMode ? PERSISTENT_MODE_TICK_MS : undefined;
    gameLoops[roomId] = startGameLoop(io, roomId, room.gameState, () => endGame(roomId), tickMs);
    room.paused = false;

    if (process.env.DEBUG === 'TRUE') console.log(`[GameLoop] Unpaused game loop for room ${roomId} - player(s) reconnected`);

    // Notify all players that the game is resuming and send updated game state for timer sync
    io.to(roomId).emit('gameUnpaused', {
        message: 'Game resumed - welcome back!'
    });
    // Send a fresh gameStateUpdate to ensure all clients sync their timers with the new nextTickAt
    io.to(roomId).emit('gameStateUpdate', room.gameState);
}

// Host pause/unpause functions
function pauseGameByHost(roomId, playerId) {
    const room = rooms[roomId];
    if (!room || !room.gameStarted || room.gameEnded) return false;
    
    // Persistent mode cannot be manually paused
    if (room.isPersistentMode) {
        return false;
    }
    
    // Check if player is the host
    if (room.hostId !== playerId) {
        return false;
    }
    
    // Check if already paused
    if (room.isPausedByHost || room.paused) {
        return false;
    }
    
    // Pause the game loop
    if (gameLoops[roomId]) {
        clearInterval(gameLoops[roomId]);
        delete gameLoops[roomId];
        room.isPausedByHost = true;
        room.pausedBy = playerId;
        
        // Add pause state to gameState for client updates
        room.gameState.isPaused = true;
        room.gameState.pausedBy = playerId;
        
        if (process.env.DEBUG === 'TRUE') console.log(`[GameLoop] Paused game loop for room ${roomId} by host ${playerId}`);
        
        const playerName = room.players[playerId]?.displayName || 'Host';
        
        // Notify all players that the game is paused
        io.to(roomId).emit('gamePaused', {
            reason: 'Paused by host',
            message: `Game paused by ${playerName}`,
            pausedByHost: true,
            pausedBy: playerId
        });
        
        return true;
    }
    
    return false;
}

function unpauseGameByHost(roomId, playerId) {
    const room = rooms[roomId];
    if (!room || !room.gameStarted || room.gameEnded) return false;
    
    // Persistent mode cannot be manually paused
    if (room.isPersistentMode) {
        return false;
    }
    
    // Check if player is the host
    if (room.hostId !== playerId) {
        return false;
    }
    
    // Check if paused by host
    if (!room.isPausedByHost) {
        return false;
    }
    
    // Unpause the game loop with appropriate tick rate
    const tickMs = room.isPersistentMode ? PERSISTENT_MODE_TICK_MS : undefined;
    gameLoops[roomId] = startGameLoop(io, roomId, room.gameState, () => endGame(roomId), tickMs);
    room.isPausedByHost = false;
    room.pausedBy = null;
    
    // Remove pause state from gameState
    room.gameState.isPaused = false;
    room.gameState.pausedBy = null;
    
    if (process.env.DEBUG === 'TRUE') console.log(`[GameLoop] Unpaused game loop for room ${roomId} by host ${playerId}`);
    
    const playerName = room.players[playerId]?.displayName || 'Host';
    
    // Notify all players that the game is resuming
    io.to(roomId).emit('gameUnpaused', {
        message: `Game resumed by ${playerName}`
    });
    
    // Send fresh game state to ensure timer sync
    io.to(roomId).emit('gameStateUpdate', room.gameState);
    
    return true;
}

// Socket.io handlers
io.on('connection', (socket) => {
    // Check IP-based connection limit
    const connectionCheck = canIPConnect(socket);
    if (!connectionCheck.allowed) {
        console.log(`[IP Limit] Connection rejected: ${getSocketIP(socket)}`);
        socket.emit('connectionRejected', {
            code: 'IP_LIMIT_EXCEEDED',
            message: connectionCheck.reason
        });
        socket.disconnect(true);
        return;
    }
    
    // Track this socket's IP
    const ip = trackSocketIP(socket);
    if (process.env.DEBUG === 'TRUE') console.log(`Player connected: ${socket.id} from IP: ${ip}`);

    // Handle ping for latency measurement
    socket.on('ping', (data) => {
        socket.emit('pong', {
            clientTime: data.clientTime,
            serverTime: Date.now()
        });
    });

    // Handle starting tutorial mode
    socket.on('startTutorial', (data) => {
        try {
            const roomId = socketToRoomId[socket.id];
            if (!roomId) {
                socket.emit('actionError', { code: 'NO_ROOM', message: 'Must join a room first' });
                return;
            }

            const room = rooms[roomId];
            if (!room) {
                socket.emit('actionError', { code: 'ROOM_NOT_FOUND', message: 'Room not found' });
                return;
            }

            // Start the game if it's not already started
            if (!room.gameStarted) {
                startGame(roomId);
            }

            // Start tutorial for this player
            startTutorial(room.gameState, socketToPlayerId[socket.id]);

            // Set initial tutorial guidance for step 0
            handleTutorialStep(room.gameState, socketToPlayerId[socket.id]);

            // Give the tutorial player some starting cash
            const player = room.gameState.players[socketToPlayerId[socket.id]];
            if (player) {
                player.cash = 1000; // Give tutorial player $1000 to start
            }

            // Emit game state update to ensure client has latest state
            io.to(roomId).emit('gameStateUpdate', room.gameState);

            socket.emit('tutorialStarted', { gameState: room.gameState });

            if (process.env.DEBUG === 'TRUE') console.log(`[Tutorial] Started for player ${socketToPlayerId[socket.id]} in room ${roomId}`);

        } catch (err) {
            socket.emit('actionError', { code: 'TUTORIAL_START_FAILED', message: err.message });
        }
    });

    // Handle tutorial progression logic
    function handleTutorialStep(gameState, playerId) {
        const step = gameState.tutorial.currentStep;

        switch (step) {
            case 0: // Initial step - guide to buy a store
                setTutorialGuidance(
                    gameState,
                    "Welcome to Minute Mogul! Let's start by buying a store. First, check your cash at the top of the screen, then click on any unowned store tile on the grid to buy it.",
                    null,
                    ['.cash-card', '.store'], // Highlight the game grid and cash display
                    ['build', 'dedicate'], // Pause build and dedicate actions, focus on buying
                    ['store'] // only allow interacting with stores
                );
                break;

            case 1: // After buying a store, guide to buy empty tile and build home
                setTutorialGuidance(
                    gameState,
                    "Great! You bought a store. Now let's buy an empty tile and build a home. Click on any empty (white) tile to see its options, then choose 'Buy' to purchase it.",
                    null, // No specific tile to highlight yet
                    ['.empty'], // Highlight the empty tiles
                    ['build', 'dedicate'], // Pause build and dedicate actions, focus on buying empty tile
                    ['empty'] // only allow interacting with empty tiles
                );
                break;

            case 2: // After buying empty tile, guide to build home
                setTutorialGuidance(
                    gameState,
                    "Perfect! Now that you own an empty tile, let's build a home on it. Click on the tile inspector and choose 'Build Home' for $100.",
                    (() => {
                        // Find an empty tile owned by the player
                        const player = gameState.players[playerId];
                        if (!player) return null;
                        const ownedEmptyTile = Object.values(gameState.grid).flat().find(tile =>
                            tile.ownerId === playerId && tile.type === 'empty'
                        );
                        return ownedEmptyTile ? ownedEmptyTile.id : null;
                    })(),
                    ['.build-home-button'], // Highlight the tile inspector
                    ['buy', 'dedicate'], // Pause buy and dedicate actions, focus on building home
                    ['empty'] // only allow interacting with empty tiles
                );
                break;

            case 3: // After building home, give money for City Hall
                // Give player $1500 for City Hall dedication
                const player = gameState.players[playerId];
                if (player) {
                    player.cash += 1500;
                }

                setTutorialGuidance(
                    gameState,
                    "Excellent! You built a home. For tutorial purposes, you have been granted $1500 to dedicate land for City Hall. Buy another empty tile and choose 'Dedicate for City Hall' for $1000.",
                    null,
                    ['.empty'],
                    ['build'], // Pause buy and build actions, focus on dedicating for City Hall
                    ['empty'] // only allow interacting with empty tiles
                );
                break;

            case 4: // After City Hall dedication, end tutorial
                endTutorial(gameState);

                // Set permanent completion message
                gameState.tutorialCompletionMessage = "🎉 Tutorial Complete! If you like you may continue playing from this tutorial alone, but it's more fun with friends. Create a new game from the lobby and invite friends to play together.";
                gameState.allowedTileTypes = null;
                break;

            default:
                // End tutorial if we somehow get here
                if (gameState.tutorial.active) {
                    endTutorial(gameState);
                    gameState.tutorialCompletionMessage = "🎉 Tutorial Complete! If you like you may continue playing from this tutorial alone, but it's more fun with friends. Create a new game from the lobby and invite friends to play together.";
                    gameState.allowedTileTypes = null;
                }
                break;
        }
    }

    // Handle tutorial step completion
    socket.on('tutorialStepCompleted', (data) => {
        try {
            const playerId = socketToPlayerId[socket.id];
            const roomId = socketToRoomId[socket.id];
            if (!roomId) return;

            const room = rooms[roomId];
            if (!room || !room.gameState.tutorial.active || room.gameState.tutorial.playerId !== playerId) {
                return;
            }

            completeTutorialStep(room.gameState);

            // Handle specific tutorial step logic
            handleTutorialStep(room.gameState, playerId);

            socket.emit('tutorialStepCompleted', { gameState: room.gameState });

        } catch (err) {
            socket.emit('actionError', { code: 'TUTORIAL_STEP_FAILED', message: err.message });
        }
    });

    // Handle joining a room
    socket.on('joinRoom', (data) => {
        try {
            const { roomId, allowGameJoin } = data;
            const room = rooms[roomId];

            console.log(`[Join Room] Attempting to join room ${roomId}, allowGameJoin: ${allowGameJoin}, gameStarted: ${room?.gameStarted}`);

            if (!room) {
                socket.emit('actionError', { code: 'ROOM_NOT_FOUND', message: 'Room not found' });
                return;
            }
            
            // Check IP-based room limit
            const roomCheck = canIPJoinRoom(socket, roomId);
            if (!roomCheck.allowed) {
                console.log(`[IP Limit] Room join rejected for IP: ${socketToIp[socket.id]}`);
                socket.emit('actionError', { code: 'IP_ROOM_LIMIT', message: roomCheck.reason });
                return;
            }
            
            // Room capacity will be checked during identification for existing players
            
            // For game URLs, allow joining started games
            if (!allowGameJoin) {
                if (room.gameStarted) {
                    console.log(`[Join Room] Room ${roomId} game already started, rejecting join`);
                    socket.emit('actionError', { code: 'GAME_STARTED', message: 'Game already started' });
                    return;
                }
            } else {
                console.log(`[Join Room] Allowing join to started room ${roomId}`);
            }
            
            // Join the Socket.IO room
            socket.join(roomId);
            socketToRoomId[socket.id] = roomId;
            
            // Track IP to room mapping
            trackIPRoom(socket, roomId);
            
            socket.emit('roomJoined', { roomId, room: {
                id: room.id,
                name: room.name,
                maxPlayers: room.maxPlayers,
                duration: room.duration,
                allowMidGameJoins: room.allowMidGameJoins,
                players: Object.values(room.players),
                gameStarted: room.gameStarted,
                gameEnded: room.gameEnded,
                gridSize: room.gridSize || 10,
                isPersistentMode: room.isPersistentMode || false
            }, gameState: room.gameState });
            //io.to(roomId).emit('gameStateUpdate', room.gameState);
            
        } catch (err) {
            socket.emit('actionError', { code: 'JOIN_ROOM_FAILED', message: err.message });
        }
    });

    // Identify or create persistent player and then welcome
    socket.on('identify', (data) => {
        try {
            const roomId = socketToRoomId[socket.id];
            if (!roomId) {
                socket.emit('actionError', { code: 'NO_ROOM', message: 'Must join a room first' });
                return;
            }
            
            const room = rooms[roomId];
            if (!room) {
                socket.emit('actionError', { code: 'ROOM_NOT_FOUND', message: 'Room not found' });
                return;
            }
            
            const providedToken = data && data.authToken;
            let playerId = verifyAuthToken(providedToken);
            if (!playerId) {
                // fallback to provided id (migration), otherwise create
                const requestedId = data && typeof data.playerId === 'string' ? data.playerId.trim() : '';
                playerId = requestedId && !room.gameState.players[requestedId] ? requestedId : `p_${Math.random().toString(36).slice(2, 10)}`;
            }

            socketToPlayerId[socket.id] = playerId;

            console.log(`[Identify] Player ${playerId} joining room ${roomId}, gameStarted: ${room.gameStarted}, playerInGame: ${!!room.gameState.players[playerId]}, isTutorialRoom: ${room.isTutorialRoom}`);

            // Check if this is a started game and player wasn't originally in it
            // Exception 1: Allow joining tutorial rooms even if game is started (for the tutorial player)
            // Exception 2: Allow new players if host enabled mid-game joins
            if (room.gameStarted && !room.gameState.players[playerId] && !room.isTutorialRoom && !room.allowMidGameJoins) {
                console.log(`[Identify] Rejecting player ${playerId} from started room ${roomId} (not original player, mid-game joins disabled)`);
                socket.emit('actionError', { code: 'NOT_ORIGINAL_PLAYER', message: 'Cannot join a game in progress - mid-game joins are disabled for this room' });
                return;
            } else if (room.gameStarted && !room.gameState.players[playerId] && room.isTutorialRoom) {
                console.log(`[Identify] Allowing tutorial player ${playerId} to join started tutorial room ${roomId}`);
            } else if (room.gameStarted && !room.gameState.players[playerId] && room.allowMidGameJoins) {
                console.log(`[Identify] Allowing new player ${playerId} to join started room ${roomId} (mid-game joins enabled)`);
            }
            
            // Check if all slots are taken (can't join if at max, even for returning players who left)
            if (!room.playerSlots[playerId] && Object.keys(room.playerSlots).length >= room.maxPlayers) {
                console.log(`[Identify] Rejecting player ${playerId} - all slots taken in room ${roomId}`);
                socket.emit('actionError', { code: 'ROOM_FULL', message: 'Room is full - all player slots are taken' });
                return;
            }
            
            // Set host if this is the first player
            if (!room.hostId) {
                room.hostId = playerId;
            }

            if (!room.gameState.players[playerId]) {
                // Assign a color from a fixed palette, avoiding colors already in use
                const colorPalette = [
                    '#FFD1DC',
                    '#A2CFFE',
                    '#BEEF9E',
                    '#C3B1E1',
                    '#FFDAB9',
                    '#FFFACD',
                    '#B2FFFF',
                    '#FF9AA2'
                ];
                const usedColors = new Set(Object.values(room.gameState.players).map(p => p.color));
                const availableColors = colorPalette.filter(color => !usedColors.has(color));
                // If all colors are used, fallback to random from palette
                const playerColor = availableColors.length > 0
                    ? availableColors[Math.floor(Math.random() * availableColors.length)]
                    : colorPalette[Math.floor(Math.random() * colorPalette.length)];
                addPlayerToGameState(playerId, {
                    id: playerId,
                    cash: 500,
                    color: playerColor,
                    name: `Player ${playerId.slice(0, 4)}`,
                    displayName: (data && data.displayName) ? String(data.displayName).trim() : `Player ${playerId.slice(0, 4)}`,
                }, room.gameState);
            }
            
            // Add player to room (active players)
            room.players[playerId] = {
                id: playerId,
                name: room.gameState.players[playerId].name,
                displayName: room.gameState.players[playerId].displayName,
                socketId: socket.id,
                isHost: playerId === room.hostId
            };
            
            // Mark this player slot as permanently taken (even if they disconnect later)
            if (!room.playerSlots[playerId]) {
                room.playerSlots[playerId] = {
                    id: playerId,
                    name: room.gameState.players[playerId].name,
                    displayName: room.gameState.players[playerId].displayName,
                    joinedAt: Date.now()
                };
            }

            const authToken = issueAuthToken(playerId);
            socket.emit('welcome', {
                playerId,
                authToken,
                state: room.gameState,
                roomInfo: {
                    id: room.id,
                    name: room.name,
                    isHost: playerId === room.hostId,
                    maxPlayers: room.maxPlayers,
                    duration: room.duration,
                    allowMidGameJoins: room.allowMidGameJoins,
                    gameStarted: room.gameStarted,
                    gameEnded: room.gameEnded,
                    players: Object.values(room.players),
                    totalSlots: Object.keys(room.playerSlots).length,
                    isTutorialRoom: room.isTutorialRoom || false,
                    gridSize: room.gridSize || 10,
                    isPaused: room.isPausedByHost || false,
                    pausedBy: room.pausedBy || null,
                    isPersistentMode: room.isPersistentMode || false
                }
            });
            
            // Notify other players about new player (exclude the joining player)
            socket.to(roomId).emit('playerJoined', {
                player: room.players[playerId],
                playerCount: Object.keys(room.players).length
            });
            
            // Auto-start if room is full (only for non-started games)
            if (!room.gameStarted && Object.keys(room.playerSlots).length === room.maxPlayers && !room.startCountdown) {
                startGameCountdown(roomId);
            }

            // If game is started and was paused, unpause it when a player rejoins
            if (room.gameStarted && !room.gameEnded && room.paused && Object.keys(room.players).length > 0) {
                unpauseGameLoop(roomId);
            }
            
            // For persistent world: start the game loop on first player join
            if (room.isPersistentMode && room.paused && Object.keys(room.players).length > 0 && !gameLoops[roomId]) {
                console.log(`[Persistent World] Starting game loop as first player joined`);
                const tickMs = PERSISTENT_MODE_TICK_MS;
                gameLoops[roomId] = startGameLoop(io, roomId, room.gameState, null, tickMs);
                room.paused = false;
                
                // Send gameStateUpdate to sync the timer with new nextTickAt
                // Small delay to ensure the welcome message was received first
                setTimeout(() => {
                    io.to(roomId).emit('gameStateUpdate', room.gameState);
                }, 100);
            }

        } catch (err) {
            socket.emit('actionError', { code: 'IDENTIFY_FAILED', message: 'Failed to identify' });
        }
    });

    // Game start countdown
    function startGameCountdown(roomId) {
        const room = rooms[roomId];
        if (!room || room.startCountdown) return;
        
        let countdown = 10;
        room.startCountdown = setInterval(() => {
            io.to(roomId).emit('gameStartingCountdown', { seconds: countdown });
            countdown--;
            
            if (countdown < 0) {
                clearInterval(room.startCountdown);
                room.startCountdown = null;
                startGame(roomId);
            }
        }, 1000);
    }
    
    // Start game for a room
    function startGame(roomId) {
        const room = rooms[roomId];
        if (!room || room.gameStarted) return;
        
        room.gameStarted = true;
        
        // Initialize game state
        initializeGameState(room.gameState);
        
        // Prime the economy: Run 3 silent day cycles to establish fair property values
        // This gives the dynamic value system time to properly calibrate before players start
        if (process.env.DEBUG === 'TRUE') console.log(`[GameStart] Room ${roomId} priming economy with 3 silent days...`);
        const initialDay = room.gameState.day; // Save the starting day (should be 1)
        
        for (let i = 0; i < 3; i++) {
            // Run a full day cycle without emitting to clients
            processDayCycle(io, room.gameState, null, null); // Pass null for roomId to prevent broadcasting
        }
        
        // Reset day counter to starting value so the game begins on day 1
        room.gameState.day = initialDay;
        
        if (process.env.DEBUG === 'TRUE') console.log(`[GameStart] Room ${roomId} economy primed. Day counter reset to ${initialDay}. Property values have been established.`);
        
        // Store the max days for the game loop to use
        room.gameState.maxDays = room.duration > 0 ? room.duration : null;
        
        // Start game loop for this room with endGame callback
        // Use faster tick rate for persistent mode
        const tickMs = room.isPersistentMode ? PERSISTENT_MODE_TICK_MS : undefined;
        gameLoops[roomId] = startGameLoop(io, roomId, room.gameState, () => endGame(roomId), tickMs);
        
        io.to(roomId).emit('gameStarted', { gameState: room.gameState });
        if (process.env.DEBUG === 'TRUE') console.log(`[GameStart] Room ${roomId} game started with ${Object.keys(room.players).length} players`);
    }
    
    // End game for a room
    function endGame(roomId) {
        const room = rooms[roomId];
        if (!room) return;
        
        // Mark game as ended
        room.gameEnded = true;
        
        // Stop game loop
        if (gameLoops[roomId]) {
            clearInterval(gameLoops[roomId]);
            delete gameLoops[roomId];
        }
        
        // Clear game timer
        if (room.gameTimer) {
            clearTimeout(room.gameTimer);
            room.gameTimer = null;
        }
        
        // Calculate final rankings
        const finalRankings = room.gameState.leaderboard || [];
        
        io.to(roomId).emit('gameOver', { 
            rankings: finalRankings,
            gameState: room.gameState 
        });
        
        if (process.env.DEBUG === 'TRUE') console.log(`[GameEnd] Room ${roomId} game ended`);
    }
    
    
    // Manual game start by host
    socket.on('requestStartGame', rateLimitMiddleware(function() {
        try {
            const roomId = socketToRoomId[socket.id];
            const playerId = socketToPlayerId[socket.id];
            
            if (!roomId) {
                socket.emit('actionError', { code: 'NO_ROOM', message: 'Not in a room' });
                return;
            }
            
            const room = rooms[roomId];
            if (!room) {
                socket.emit('actionError', { code: 'ROOM_NOT_FOUND', message: 'Room not found' });
                return;
            }
            
            if (room.hostId !== playerId) {
                socket.emit('actionError', { code: 'NOT_HOST', message: 'Only the host can start the game' });
                return;
            }
            
            if (room.gameStarted) {
                socket.emit('actionError', { code: 'GAME_STARTED', message: 'Game already started' });
                return;
            }
            
            if (Object.keys(room.players).length < 2) {
                socket.emit('actionError', { code: 'NOT_ENOUGH_PLAYERS', message: 'Need at least 2 players to start' });
                return;
            }
            
            startGameCountdown(roomId);

        } catch (err) {
            socket.emit('actionError', { code: 'START_GAME_FAILED', message: err.message });
        }
    }));

    // Listen for buyTile events
	socket.on('buyTile', rateLimitMiddleware(function(data) {
		try {
            const roomId = socketToRoomId[socket.id];
            if (!roomId) {
                socket.emit('actionError', { code: 'NO_ROOM', message: 'Not in a room' });
                return;
            }
            
            const room = rooms[roomId];
            if (!room || !room.gameStarted) {
                socket.emit('actionError', { code: 'GAME_NOT_STARTED', message: 'Game not started' });
                return;
            }
            
            const tileId = data && data.tileId;
            const pid = socketToPlayerId[socket.id];
            const player = room.gameState.players[pid];
			if (!player) return;
			
			// Update player activity timestamp
			updatePlayerActivity(pid, room.gameState);

			const tile = getTileById(tileId, room.gameState);
			if (!tile) throw new Error('Invalid tile');
			if (tile.ownerId !== null && tile.ownerId !== 'natural') throw new Error('Tile is not purchasable');
			// Allow city-owned properties to be bought directly even if they appear in marketplace listings
			if (tile.isListed && tile.ownerId !== 'natural') throw new Error('Listed properties must be purchased through the marketplace');
			
			// Prevent purchasing City Hall tiles
			if (tile.type && tile.type.startsWith('city_hall')) {
				throw new Error('City Hall property cannot be purchased');
			}

			const cost = Number.isFinite(tile.value) ? tile.value : DEFAULT_VALUES.empty.value;
			if (player.cash < cost) throw new Error('Insufficient cash');

			player.cash -= cost;
            tile.ownerId = pid;
            // Remove from marketplace when purchased
            tile.isListed = false;
            tile.askingPrice = 0;
			room.gameState.actionLog.unshift({
				at: Date.now(),
				type: 'buy',
                playerId: pid,
				tileId: tile.id,
				amount: cost,
			});

			// Handle tutorial progression
			if (room.gameState.tutorial.active && room.gameState.tutorial.playerId === pid) {
				if (room.gameState.tutorial.currentStep === 0 && tile.type === 'store') {
					// Player bought a store, advance to step 1
					advanceTutorialStep(room.gameState);
					handleTutorialStep(room.gameState, pid);
				} else if (room.gameState.tutorial.currentStep === 1 && tile.type === 'empty') {
					// Player bought an empty tile, advance to step 2
					advanceTutorialStep(room.gameState);
					handleTutorialStep(room.gameState, pid);
				}
			}

			io.to(roomId).emit('gameStateUpdate', room.gameState);
		} catch (err) {
			socket.emit('actionError', { code: 'BUY_TILE_FAILED', message: err.message || 'Buy failed' });
		}
    }));
    
    // Helper function to get room and player context for socket handlers
    function getRoomContext(socket) {
        const roomId = socketToRoomId[socket.id];
        const playerId = socketToPlayerId[socket.id];
        
        if (!roomId || !playerId) {
            return { error: 'Not in a room or not identified' };
        }
        
        const room = rooms[roomId];
        if (!room) {
            return { error: 'Room not found' };
        }
        
        if (!room.gameStarted) {
            return { error: 'Game not started' };
        }
        
        // Check if game has ended
        if (room.gameEnded) {
            return { error: 'Game has ended' };
        }
        
        const player = room.gameState.players[playerId];
        if (!player) {
            return { error: 'Player not found' };
        }
        
        return { roomId, playerId, room, player, gameState: room.gameState };
    }

    // Listen for buildOnTile events
	socket.on('buildOnTile', rateLimitMiddleware(function(data) {
		try {
            const context = getRoomContext(socket);
            if (context.error) {
                socket.emit('actionError', { code: 'CONTEXT_ERROR', message: context.error });
                return;
            }
            
            const { roomId, playerId, room, player, gameState } = context;
            
            // Update player activity timestamp
            updatePlayerActivity(playerId, gameState);
            
			const tileId = data && data.tileId;
			const buildingType = data && data.buildingType;
            if (!['home', 'store', 'workplace', 'apartment'].includes(buildingType)) throw new Error('Invalid building type');

			const tile = getTileById(tileId, gameState);
			if (!tile) throw new Error('Invalid tile');
            if (tile.ownerId !== playerId) throw new Error('You do not own this tile');
			if (tile.type !== 'empty') throw new Error('Tile is not empty');

            const buildCost = DEFAULT_VALUES[buildingType].value;
			if (player.cash < buildCost) throw new Error('Insufficient cash to build');

		player.cash -= buildCost;
		
		// Preserve the land value (current tile value before building)
		tile.landValue = tile.value || DEFAULT_VALUES.empty.value;
		
		tile.type = buildingType;
		tile.level = 1;
		tile.buildingValue = DEFAULT_VALUES[buildingType].value;
		tile.baseValue = DEFAULT_VALUES[buildingType].value; // Set base value for building
		
		// Total value = land value + building value
		tile.value = tile.landValue + tile.buildingValue;
		
		tile.rent = DEFAULT_VALUES[buildingType].rent;
		
		// Track when building was constructed (for upgrade restrictions)
		tile.builtDay = gameState.day;
		tile.lastUpgradedDay = null; // Reset upgrade tracking
            if (buildingType === 'store') {
				tile.markup = 20;
				tile.closed = false;
				tile.missedRentStreak = 0;
			}
            if (buildingType === 'workplace') {
                // Initialize workplace with capacity-based job system
				tile.capacity = WORKPLACE_BASE_CAPACITY;
				tile.allowanceCap = WORKPLACE_BASE_ALLOWANCE_CAP;
				tile.allowanceIncrease = WORKPLACE_ALLOWANCE_INCREASE;
				tile.employees = []; // Track permanently employed citizens
            }
            if (buildingType === 'apartment') {
				// Initialize apartment with level 1 (2 units capacity)
				tile.units = 0; // Start with no occupants
				tile.maxUnits = 2; // Level 1 has 2 units
				tile.unitRents = [10, 10]; // Default rent per unit
				tile.unitOccupants = [null, null]; // No occupants initially
			}
            gameState.actionLog.unshift({ at: Date.now(), type: 'build', playerId: playerId, tileId: tile.id, buildingType, amount: buildCost });

			// Handle tutorial progression
			if (gameState.tutorial.active && gameState.tutorial.playerId === playerId) {
				if (gameState.tutorial.currentStep === 2 && buildingType === 'home') {
					// Player built a home, advance to step 3
					advanceTutorialStep(gameState);
					handleTutorialStep(gameState, playerId);
				}
			}

			io.to(roomId).emit('gameStateUpdate', gameState);
		} catch (err) {
			socket.emit('actionError', { code: 'BUILD_TILE_FAILED', message: err.message || 'Build failed' });
		}
	}));

    // Pricing updates
	socket.on('setHomeRent', rateLimitMiddleware(function(data) {
		try {
            const context = getRoomContext(socket);
            if (context.error) {
                socket.emit('actionError', { code: 'CONTEXT_ERROR', message: context.error });
                return;
            }
            
            const { roomId, playerId, gameState } = context;
            
            // Update player activity timestamp
            updatePlayerActivity(playerId, gameState);
            
			const tile = getTileById(data && data.tileId, gameState);
			const rent = Number(data && data.rent);
			if (!tile) throw new Error('Invalid tile');
            if (tile.ownerId !== playerId) throw new Error('Not owner');
			if (tile.type !== 'home') throw new Error('Not a home');
			if (!Number.isFinite(rent) || rent < 10) throw new Error('Rent must be >= 10');
			tile.rent = Math.floor(rent);
            gameState.actionLog.unshift({ at: Date.now(), type: 'setRent', playerId: playerId, tileId: tile.id, rent: tile.rent });
			io.to(roomId).emit('gameStateUpdate', gameState);
		} catch (err) {
			socket.emit('actionError', { code: 'SET_RENT_FAILED', message: err.message || 'Set rent failed' });
		}
	}));

	socket.on('setStoreMarkup', rateLimitMiddleware(function(data) {
		try {
            const context = getRoomContext(socket);
            if (context.error) {
                socket.emit('actionError', { code: 'CONTEXT_ERROR', message: context.error });
                return;
            }
            
            const { roomId, playerId, gameState } = context;
            
            // Update player activity timestamp
            updatePlayerActivity(playerId, gameState);
            
			const tile = getTileById(data && data.tileId, gameState);
			const markup = Number(data && data.markup);
			if (!tile) throw new Error('Invalid tile');
            if (tile.ownerId !== playerId) throw new Error('Not owner');
			if (tile.type !== 'store') throw new Error('Not a store');
			if (!Number.isFinite(markup) || markup < 0 || markup > 100) throw new Error('Markup 0-100%');
			tile.markup = Math.floor(markup);
            gameState.actionLog.unshift({ at: Date.now(), type: 'setMarkup', playerId: playerId, tileId: tile.id, markup: tile.markup });
			io.to(roomId).emit('gameStateUpdate', gameState);
		} catch (err) {
			socket.emit('actionError', { code: 'SET_MARKUP_FAILED', message: err.message || 'Set markup failed' });
		}
	}));

	// Set apartment unit rent
	socket.on('setApartmentUnitRent', rateLimitMiddleware(function(data) {
		try {
            const context = getRoomContext(socket);
            if (context.error) {
                socket.emit('actionError', { code: 'CONTEXT_ERROR', message: context.error });
                return;
            }

            const { roomId, playerId, gameState } = context;

            // Update player activity timestamp
            updatePlayerActivity(playerId, gameState);

			const tile = getTileById(data && data.tileId, gameState);
			const unitIndex = Number(data && data.unitIndex);
			const rent = Number(data && data.rent);
			if (!tile) throw new Error('Invalid tile');
            if (tile.ownerId !== playerId) throw new Error('Not owner');
			if (tile.type !== 'apartment') throw new Error('Not an apartment');
			if (!Number.isInteger(unitIndex) || unitIndex < 0 || unitIndex >= tile.unitRents.length) throw new Error('Invalid unit index');
			if (!Number.isFinite(rent) || rent < 10) throw new Error('Rent must be >= 10');

			tile.unitRents[unitIndex] = Math.floor(rent);
            gameState.actionLog.unshift({ at: Date.now(), type: 'setApartmentRent', playerId: playerId, tileId: tile.id, unitIndex, rent: tile.unitRents[unitIndex] });
			io.to(roomId).emit('gameStateUpdate', gameState);
		} catch (err) {
			socket.emit('actionError', { code: 'SET_APARTMENT_RENT_FAILED', message: err.message || 'Set apartment rent failed' });
		}
	}));

    // Reopen or demolish closed stores
	socket.on('reopenStore', rateLimitMiddleware(function(data) {
		try {
            const context = getRoomContext(socket);
            if (context.error) {
                socket.emit('actionError', { code: 'CONTEXT_ERROR', message: context.error });
                return;
            }
            
            const { roomId, playerId, room, player, gameState } = context;
            
			const tile = getTileById(data && data.tileId, gameState);
			if (!tile || tile.type !== 'store') throw new Error('Invalid store');
            if (tile.ownerId !== playerId) throw new Error('Not owner');
            if (!tile.closed) throw new Error('Store is already open');
			const reopenCost = Math.floor((tile.value || 0) * 0.25);
			if (player.cash < reopenCost) throw new Error('Insufficient cash to reopen');
			player.cash -= reopenCost;
			tile.closed = false;
			tile.missedRentStreak = 0;
			io.to(roomId).emit('gameStateUpdate', gameState);
		} catch (err) {
			socket.emit('actionError', { code: 'REOPEN_FAILED', message: err.message || 'Reopen failed' });
		}
	}));

	socket.on('demolishBuilding', rateLimitMiddleware(function(data) {
		try {
            const context = getRoomContext(socket);
            if (context.error) {
                socket.emit('actionError', { code: 'CONTEXT_ERROR', message: context.error });
                return;
            }
            
            const { roomId, playerId, gameState } = context;
            
            // Update player activity timestamp
            updatePlayerActivity(playerId, gameState);
            
			const tile = getTileById(data && data.tileId, gameState);
			if (!tile) throw new Error('Invalid tile');
			if (!['home', 'store', 'workplace', 'apartment'].includes(tile.type)) throw new Error('Cannot demolish this tile type');
            if (tile.ownerId !== playerId) throw new Error('Not owner');
			
			// Evict occupant if any
			if (tile.occupiedBy) {
				const citizen = (gameState.citizens || []).find((c) => c.id === tile.occupiedBy);
				if (citizen) citizen.homeTileId = null;
			}
			
			// Evict apartment occupants if any
			if (tile.type === 'apartment' && tile.unitOccupants) {
				for (const occupantId of tile.unitOccupants) {
					if (occupantId) {
						const citizen = (gameState.citizens || []).find((c) => c.id === occupantId);
						if (citizen) citizen.homeTileId = null;
					}
				}
			}
			
			// Release workplace employees and reset their allowance caps
			if (tile.type === 'workplace' && tile.employees) {
				for (const employeeId of tile.employees) {
					if (employeeId) {
						const citizen = (gameState.citizens || []).find((c) => c.id === employeeId);
						// Note: Allowance caps are applied during daily cycle, not stored on citizens
						// The job assignment system will handle this automatically
					}
				}
			}
			
		// Demolish building to empty land (free, no money returned)
		// Preserve the land value - only remove the building
		const preservedLandValue = tile.landValue || DEFAULT_VALUES.empty.value;
		
		tile.type = 'empty';
		tile.level = 0;
		tile.landValue = undefined; // Clear for empty tiles
		tile.buildingValue = undefined; // Clear building value
		tile.value = preservedLandValue; // Keep the land value
		tile.baseValue = DEFAULT_VALUES.empty.value; // Reset base value
		tile.rent = DEFAULT_VALUES.empty.rent;
		tile.markup = 0;
		tile.closed = false;
		tile.missedRentStreak = 0;
		tile.occupiedBy = null;
		tile.units = 0;
		tile.maxUnits = 0;
		tile.unitRents = [];
		tile.unitOccupants = [];
		tile.capacity = 0;
		tile.allowanceCap = 0;
		tile.allowanceIncrease = 0;
		tile.employees = [];
		
		// Reset building lifecycle tracking
		tile.builtDay = null;
		tile.lastUpgradedDay = null;
			
			gameState.actionLog.unshift({
				at: Date.now(),
				type: 'demolish',
				playerId: playerId,
				tileId: tile.id,
			});
			
			io.to(roomId).emit('gameStateUpdate', gameState);
		} catch (err) {
			socket.emit('actionError', { code: 'DEMOLISH_FAILED', message: err.message || 'Demolish failed' });
		}
	}));

    // Upgrade and sell
	socket.on('upgradeTile', rateLimitMiddleware(function(data) {
		try {
            const context = getRoomContext(socket);
            if (context.error) {
                socket.emit('actionError', { code: 'CONTEXT_ERROR', message: context.error });
                return;
            }
            
            const { roomId, playerId, player, gameState } = context;
            
            // Update player activity timestamp
            updatePlayerActivity(playerId, gameState);
            
		const tile = getTileById(data && data.tileId, gameState);
		if (!tile) throw new Error('Invalid tile');
            if (tile.ownerId !== playerId) throw new Error('Not owner');
		if (!['home', 'store', 'apartment', 'workplace'].includes(tile.type)) throw new Error('Not upgradable');
		if (tile.level >= 5) throw new Error('Max level');
		
		// Restrict upgrades: cannot upgrade on same day built or if already upgraded today
		if (tile.builtDay === gameState.day) throw new Error('Cannot upgrade on same day building was constructed');
		if (tile.lastUpgradedDay === gameState.day) throw new Error('Building can only be upgraded once per day');
			
			// Calculate upgrade cost with civic standing discount
			let upgradeCost = Math.floor(tile.value * 0.8);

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
                // Fixed upgrade costs for workplace (exponential progression)
                // Level 1->2: $1000, 2->3: $2000, 3->4: $4000, 4->5: $8000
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
                        upgradeCost = Math.floor(tile.value * 0.8);
                }
            }
			
			// Apply civic standing discount (5-10% based on standing)
			const civicStanding = player.civicStanding || 0;
			let discountPercent = 0;
			if (civicStanding >= 500) {
				discountPercent = 10; // 10% discount for high civic standing
			} else if (civicStanding >= 100) {
				discountPercent = 5; // 5% discount for moderate civic standing
			}
			
			if (discountPercent > 0) {
				upgradeCost = Math.floor(upgradeCost * (1 - discountPercent / 100));
			}
			
		if (player.cash < upgradeCost) throw new Error('Insufficient cash');
		player.cash -= upgradeCost;
		tile.level += 1;
		
		// Track when building was upgraded (for upgrade restrictions)
		tile.lastUpgradedDay = gameState.day;
		
		// Initialize landValue and buildingValue if not set (for existing tiles)
		if (tile.landValue === undefined) {
			tile.landValue = DEFAULT_VALUES.empty.value;
		}
		if (tile.buildingValue === undefined) {
			tile.buildingValue = tile.baseValue || DEFAULT_VALUES[tile.type]?.value || 0;
		}
		
		// Update base value when upgrading (this represents the inherent improvement)
		tile.baseValue = Math.floor(tile.baseValue * 1.4);
		
		// Only upgrade the building value, preserve land value
		tile.buildingValue = Math.floor(tile.buildingValue * 1.4);
		
		// Total value = land value + building value (land value will be updated by heatmap)
		tile.value = tile.landValue + tile.buildingValue;
			if (tile.type === 'home' && process.env.INCREASE_HOME_RENT_PERCENTAGE) {
				tile.rent = Math.floor(tile.rent * (1 + process.env.INCREASE_HOME_RENT_PERCENTAGE / 100));
			}
			if (tile.type === 'apartment') {
				// Each upgrade increases capacity by 1 and adds $20 to daily maintenance
				const newMaxUnits = tile.maxUnits + 1;
				tile.maxUnits = newMaxUnits;

				// Add a new unit with default rent
				tile.unitRents.push(10); // Default rent for new unit
				tile.unitOccupants.push(null); // No occupant initially

				// Note: Daily maintenance calculation will be handled in gameLoop.js
			}
			if (tile.type === 'workplace') {
				// Each upgrade increases capacity by +1 job slot and allowance cap by +$10
				tile.capacity = WORKPLACE_BASE_CAPACITY + (tile.level - 1) * WORKPLACE_CAPACITY_PER_LEVEL;
				tile.allowanceCap = WORKPLACE_BASE_ALLOWANCE_CAP + (tile.level - 1) * WORKPLACE_ALLOWANCE_CAP_PER_LEVEL;
				// allowanceIncrease stays constant at all levels
			}
            gameState.actionLog.unshift({ 
				at: Date.now(), 
				type: 'upgrade', 
				playerId: playerId, 
				tileId: tile.id, 
				amount: upgradeCost, 
				level: tile.level,
				civicDiscount: discountPercent
			});
			io.to(roomId).emit('gameStateUpdate', gameState);
		} catch (err) {
			socket.emit('actionError', { code: 'UPGRADE_FAILED', message: err.message || 'Upgrade failed' });
		}
	}));

	socket.on('sellTileToBank', rateLimitMiddleware(function(data) {
		try {
            const context = getRoomContext(socket);
            if (context.error) {
                socket.emit('actionError', { code: 'CONTEXT_ERROR', message: context.error });
                return;
            }
            
            const { roomId, playerId, player, gameState } = context;
            
            // Update player activity timestamp
            updatePlayerActivity(playerId, gameState);
            
			const tile = getTileById(data && data.tileId, gameState);
			if (!tile) throw new Error('Invalid tile');
            if (tile.ownerId !== playerId) throw new Error('Not owner');
			if (tile.type !== 'empty') throw new Error('You must demolish any buildings before selling the tile');
			
			// Sell empty tile for fraction of base value (30% of base value)
			const payout = Math.floor(tile.baseValue * 0.3);
			player.cash += payout;
			
			// Tile becomes unowned and purchasable by anyone
			tile.ownerId = null;
			tile.isListed = false;
			tile.askingPrice = 0;
			
            gameState.actionLog.unshift({ 
				at: Date.now(), 
				type: 'sellToBank', 
				playerId: playerId, 
				tileId: tile.id, 
				amount: payout 
			});
			io.to(roomId).emit('gameStateUpdate', gameState);
		} catch (err) {
			socket.emit('actionError', { code: 'SELL_TO_BANK_FAILED', message: err.message || 'Sell to bank failed' });
		}
	}));
    // Display name update
	socket.on('setDisplayName', rateLimitMiddleware(function(data) {
		try {
			const name = String((data && data.name) || '').trim();
			if (!name) throw new Error('Name required');
			if (name.length > 24) throw new Error('Name too long');
            const cleanName = cleanXSS(name);
            if (cleanName === '' || cleanName.length < 3) throw new Error('Name cannot be empty or less than 3 characters');

            const roomId = socketToRoomId[socket.id];
            const playerId = socketToPlayerId[socket.id];
            
            if (!roomId || !playerId) {
                socket.emit('actionError', { code: 'NO_ROOM', message: 'Not in a room' });
                return;
            }
            
            const room = rooms[roomId];
            if (!room) {
                socket.emit('actionError', { code: 'ROOM_NOT_FOUND', message: 'Room not found' });
                return;
            }
            
            const player = room.gameState.players[playerId];
			if (!player) return;
			player.name = cleanName;
			player.displayName = cleanName;

            // Update room player info too
            if (room.players[playerId]) {
                room.players[playerId].name = cleanName;
                room.players[playerId].displayName = cleanName;
            }
            
            if (room.gameStarted) {
                room.gameState.actionLog.unshift({ at: Date.now(), type: 'rename', playerId: playerId, name: cleanName });
                io.to(roomId).emit('gameStateUpdate', room.gameState);
            } else {
                // In waiting room, update player list
                io.to(roomId).emit('playerUpdated', {
                    playerId,
                    name: cleanName,
                    players: Object.values(room.players)
                });
            }
		} catch (err) {
			socket.emit('actionError', { code: 'NAME_FAILED', message: err.message || 'Name update failed' });
		}
	}));

    // Marketplace functionality
    socket.on('listProperty', rateLimitMiddleware(function(data) {
        try {
            const context = getRoomContext(socket);
            if (context.error) {
                socket.emit('actionError', { code: 'CONTEXT_ERROR', message: context.error });
                return;
            }
            
            const { roomId, playerId, gameState } = context;
            
            // Update player activity timestamp
            updatePlayerActivity(playerId, gameState);
            
            const tile = getTileById(data && data.tileId, gameState);
            if (!tile) throw new Error('Invalid tile');
            if (tile.ownerId !== playerId) throw new Error('Not owner');
            if (tile.isListed) throw new Error('Property already listed');
            
            const askingPrice = parseInt(data.askingPrice);
            if (!askingPrice || askingPrice < 1) throw new Error('Invalid asking price');
            
            tile.isListed = true;
            tile.askingPrice = askingPrice;
            
            gameState.actionLog.unshift({ 
                at: Date.now(), 
                type: 'list', 
                playerId: playerId, 
                tileId: tile.id, 
                askingPrice: askingPrice 
            });
            
            io.to(roomId).emit('gameStateUpdate', gameState);
        } catch (err) {
            socket.emit('actionError', { code: 'LIST_FAILED', message: err.message || 'List property failed' });
        }
    }));

    socket.on('unlistProperty', rateLimitMiddleware(function(data) {
        try {
            const context = getRoomContext(socket);
            if (context.error) {
                socket.emit('actionError', { code: 'CONTEXT_ERROR', message: context.error });
                return;
            }
            
            const { roomId, playerId, gameState } = context;
            
            // Update player activity timestamp
            updatePlayerActivity(playerId, gameState);
            
            const tile = getTileById(data && data.tileId, gameState);
            if (!tile) throw new Error('Invalid tile');
            if (tile.ownerId !== playerId) throw new Error('Not owner');
            if (!tile.isListed) throw new Error('Property not listed');
            
            tile.isListed = false;
            tile.askingPrice = 0;
            
            gameState.actionLog.unshift({ 
                at: Date.now(), 
                type: 'unlist', 
                playerId: playerId, 
                tileId: tile.id 
            });
            
            io.to(roomId).emit('gameStateUpdate', gameState);
        } catch (err) {
            socket.emit('actionError', { code: 'UNLIST_FAILED', message: err.message || 'Unlist property failed' });
        }
    }));

    socket.on('buyPropertyFromMarketplace', rateLimitMiddleware(function(data) {
        try {
            const context = getRoomContext(socket);
            if (context.error) {
                socket.emit('actionError', { code: 'CONTEXT_ERROR', message: context.error });
                return;
            }
            
            const { roomId, playerId, player, gameState } = context;
            
            // Update player activity timestamp
            updatePlayerActivity(playerId, gameState);
            
            const tile = getTileById(data && data.tileId, gameState);
            if (!tile) throw new Error('Invalid tile');
            if (!tile.isListed) throw new Error('Property not for sale');
            
            if (tile.ownerId === playerId) throw new Error('Cannot buy your own property');
            
            const price = tile.askingPrice;
            if (player.cash < price) throw new Error('Insufficient funds');
            
            const sellerId = tile.ownerId;
            const seller = gameState.players[sellerId];
            
            // Transfer ownership
            tile.ownerId = playerId;
            tile.isListed = false;
            tile.askingPrice = 0;
            
            // Transfer money
            player.cash -= price;
            if (seller) {
                seller.cash += price;
            }
            
            // Evict any occupants (they become homeless)
            if (tile.occupiedBy) {
                const citizen = (gameState.citizens || []).find((c) => c.id === tile.occupiedBy);
                if (citizen) {
                    citizen.homeTileId = null;
                    citizen.dailyAllowance = 20; // Reset to minimum
                }
                tile.occupiedBy = null;
            }
            
            gameState.actionLog.unshift({ 
                at: Date.now(), 
                type: 'marketplace_buy', 
                buyerId: playerId, 
                sellerId: sellerId, 
                tileId: tile.id, 
                price: price 
            });
            
            io.to(roomId).emit('gameStateUpdate', gameState);
        } catch (err) {
            socket.emit('actionError', { code: 'MARKETPLACE_BUY_FAILED', message: err.message || 'Marketplace purchase failed' });
        }
    }));

    // City Hall: Dedicate land for City Hall construction
    socket.on('dedicateLandForCityHall', rateLimitMiddleware(function(data) {
        try {
            const context = getRoomContext(socket);
            if (context.error) {
                socket.emit('actionError', { code: 'CONTEXT_ERROR', message: context.error });
                return;
            }
            
            const { roomId, playerId, player, gameState } = context;
            
            const tileId = data && data.tileId;
            
            if (gameState.cityHall.exists) throw new Error('City Hall already exists');
            
            const tile = getTileById(tileId, gameState);
            if (!tile) throw new Error('Invalid tile');
            if (tile.ownerId !== playerId) throw new Error('You do not own this tile');
            if (tile.type !== 'empty') throw new Error('Tile must be empty');
            
            if (player.cash < CITY_HALL_FOUNDATION_COST) {
                throw new Error(`Insufficient funds. Need $${CITY_HALL_FOUNDATION_COST}`);
            }
            
            // Deduct foundation cost
            player.cash -= CITY_HALL_FOUNDATION_COST;
            
            // Initialize civic standing for player if not exists
            if (!player.civicStanding) player.civicStanding = 0;
            
            // Give foundational civic standing boost
            player.civicStanding += 50;
            
            // Transfer ownership to city and set up City Hall
            tile.ownerId = 'natural';
            tile.type = 'city_hall_construction';
            tile.value = 0; // City Hall is not purchasable
            
            // Initialize City Hall state
            gameState.cityHall = {
                exists: true,
                tileId: tileId,
                currentTier: 0,
                totalContributions: 0,
                contributors: {
                    [playerId]: { totalContributed: CITY_HALL_FOUNDATION_COST, civicStanding: 50 }
                },
                constructionStartDay: gameState.day,
                tierCompletedDays: {},
            };
            
            gameState.actionLog.unshift({
                at: Date.now(),
                type: 'city_hall_foundation',
                playerId: playerId,
                tileId: tileId,
                amount: CITY_HALL_FOUNDATION_COST
            });
            // Handle tutorial completion
            if (gameState.tutorial.active && gameState.tutorial.playerId === playerId && gameState.tutorial.currentStep === 3) {
                // Player completed City Hall dedication, end tutorial
                advanceTutorialStep(gameState);
                handleTutorialStep(gameState, playerId);
            }

            io.to(roomId).emit('gameStateUpdate', gameState);
        } catch (err) {
            socket.emit('actionError', { code: 'CITY_HALL_DEDICATION_FAILED', message: err.message || 'Failed to dedicate land' });
        }
    }));

    // City Hall: Contribute funds to construction
    socket.on('contributeToCityHall', rateLimitMiddleware(function(data) {
        try {
            const context = getRoomContext(socket);
            if (context.error) {
                socket.emit('actionError', { code: 'CONTEXT_ERROR', message: context.error });
                return;
            }
            
            const { roomId, playerId, player, gameState } = context;
            
            // Update player activity timestamp
            updatePlayerActivity(playerId, gameState);
            
            const amount = data && data.amount;
            
            if (!gameState.cityHall.exists) throw new Error('No City Hall project exists');
            
            if (!amount || amount <= 0) throw new Error('Invalid contribution amount');
            if (player.cash < amount) throw new Error('Insufficient funds');
            
            // Check if City Hall is already fully completed
            const nextTier = getNextCityHallTier(gameState);
            if (!nextTier) throw new Error('City Hall construction is already completed');
            
            // Deduct contribution from player
            player.cash -= amount;
            
            // Initialize civic standing for player if not exists
            if (!player.civicStanding) player.civicStanding = 0;
            
            // Add to total contributions
            gameState.cityHall.totalContributions += amount;
            
            // Track player's contribution
            if (!gameState.cityHall.contributors[playerId]) {
                gameState.cityHall.contributors[playerId] = { totalContributed: 0, civicStanding: 0 };
            }
            gameState.cityHall.contributors[playerId].totalContributed += amount;
            
            // Award civic standing (1 point per $100 contributed)
            const civicGain = Math.floor(amount / 100);
            player.civicStanding += civicGain;
            gameState.cityHall.contributors[playerId].civicStanding += civicGain;
            
            gameState.actionLog.unshift({
                at: Date.now(),
                type: 'city_hall_contribution',
                playerId: playerId,
                tileId: gameState.cityHall.tileId,
                amount: amount,
                civicGain: civicGain
            });
            
            io.to(roomId).emit('gameStateUpdate', gameState);
        } catch (err) {
            socket.emit('actionError', { code: 'CITY_HALL_CONTRIBUTION_FAILED', message: err.message || 'Failed to contribute' });
        }
    }));

    // City Hall: Get current status (no rate limiting needed for status requests)
    socket.on('getCityHallStatus', function() {
        try {
            const context = getRoomContext(socket);
            if (context.error) {
                socket.emit('actionError', { code: 'CONTEXT_ERROR', message: context.error });
                return;
            }
            
            const { gameState } = context;
            
            const status = getCityHallStatus(gameState);
            
            // Add contributor leaderboard (top 5)
            const contributors = Object.entries(gameState.cityHall.contributors || {})
                .map(([playerId, data]) => ({
                    playerId,
                    playerName: gameState.players[playerId]?.displayName || `Player ${playerId.slice(-4)}`,
                    totalContributed: data.totalContributed,
                    civicStanding: data.civicStanding
                }))
                .sort((a, b) => b.totalContributed - a.totalContributed)
                .slice(0, 5);
            
            status.contributors = contributors;
            status.tiers = CITY_HALL_TIERS;
            
            socket.emit('cityHallStatus', status);
        } catch (err) {
            socket.emit('actionError', { code: 'CITY_HALL_STATUS_FAILED', message: err.message || 'Failed to get status' });
        }
    });

    // Host pause/unpause game handlers
    socket.on('pauseGame', rateLimitMiddleware(function() {
        try {
            const context = getRoomContext(socket);
            if (context.error) {
                socket.emit('actionError', { code: 'CONTEXT_ERROR', message: context.error });
                return;
            }
            
            const { roomId, playerId, room } = context;
            
            // Attempt to pause the game
            const success = pauseGameByHost(roomId, playerId);
            
            if (!success) {
                if (room.hostId !== playerId) {
                    socket.emit('actionError', { code: 'NOT_HOST', message: 'Only the host can pause the game' });
                } else if (room.isPausedByHost || room.paused) {
                    socket.emit('actionError', { code: 'ALREADY_PAUSED', message: 'Game is already paused' });
                } else if (!room.gameStarted) {
                    socket.emit('actionError', { code: 'GAME_NOT_STARTED', message: 'Game has not started yet' });
                } else {
                    socket.emit('actionError', { code: 'PAUSE_FAILED', message: 'Failed to pause the game' });
                }
            }
        } catch (err) {
            socket.emit('actionError', { code: 'PAUSE_ERROR', message: err.message || 'Failed to pause game' });
        }
    }));

    socket.on('unpauseGame', rateLimitMiddleware(function() {
        try {
            const context = getRoomContext(socket);
            if (context.error) {
                socket.emit('actionError', { code: 'CONTEXT_ERROR', message: context.error });
                return;
            }
            
            const { roomId, playerId, room } = context;
            
            // Attempt to unpause the game
            const success = unpauseGameByHost(roomId, playerId);
            
            if (!success) {
                if (room.hostId !== playerId) {
                    socket.emit('actionError', { code: 'NOT_HOST', message: 'Only the host can unpause the game' });
                } else if (!room.isPausedByHost) {
                    socket.emit('actionError', { code: 'NOT_PAUSED', message: 'Game is not paused' });
                } else if (!room.gameStarted) {
                    socket.emit('actionError', { code: 'GAME_NOT_STARTED', message: 'Game has not started yet' });
                } else {
                    socket.emit('actionError', { code: 'UNPAUSE_FAILED', message: 'Failed to unpause the game' });
                }
            }
        } catch (err) {
            socket.emit('actionError', { code: 'UNPAUSE_ERROR', message: err.message || 'Failed to unpause game' });
        }
    }));

    // Debug mode handlers (only active when DEBUG=TRUE)
    const DEBUG_MODE = process.env.DEBUG === 'TRUE';
    if (DEBUG_MODE) {
        if (process.env.DEBUG === 'TRUE') console.log('🐛 Debug mode enabled - debug commands available');
        
        // Debug: Add money to player
        socket.on('debug_addMoney', rateLimitMiddleware(function(data) {
            try {
                const context = getRoomContext(socket);
                if (context.error) {
                    socket.emit('debugResponse', { success: false, message: context.error });
                    return;
                }
                
                const { roomId, playerId, player, gameState } = context;
                const amount = parseInt(data.amount) || 1000;
                
                player.cash += amount;
                gameState.actionLog.unshift({
                    at: Date.now(),
                    type: 'debug_money',
                    playerId: playerId,
                    amount: amount
                });
                
                socket.to(roomId).emit('gameStateUpdate', gameState);
                socket.emit('debugResponse', {
                    success: true,
                    message: `Added $${amount.toLocaleString()} to your account. New balance: $${player.cash.toLocaleString()}`
                });
            } catch (err) {
                socket.emit('debugResponse', { success: false, message: err.message });
            }
        }));
        
        // Debug: Set player money to specific amount
        socket.on('debug_setMoney', rateLimitMiddleware(function(data) {
            try {
                const context = getRoomContext(socket);
                if (context.error) {
                    socket.emit('debugResponse', { success: false, message: context.error });
                    return;
                }
                
                const { roomId, playerId, player, gameState } = context;
                const amount = parseInt(data.amount) || 0;
                
                const oldAmount = player.cash;
                player.cash = amount;
                gameState.actionLog.unshift({
                    at: Date.now(),
                    type: 'debug_set_money',
                    playerId: playerId,
                    oldAmount: oldAmount,
                    newAmount: amount
                });
                
                socket.to(roomId).emit('gameStateUpdate', gameState);
                socket.emit('debugResponse', {
                    success: true,
                    message: `Set money to $${amount.toLocaleString()}`
                });
            } catch (err) {
                socket.emit('debugResponse', { success: false, message: err.message });
            }
        }));
        
        // Debug: Force advance day
        socket.on('debug_advanceDay', rateLimitMiddleware(function() {
            try {
                const context = getRoomContext(socket);
                if (context.error) {
                    socket.emit('debugResponse', { success: false, message: context.error });
                    return;
                }
                
                const { roomId, playerId, gameState } = context;
                
                // Process a full day cycle
                processDayCycle(io, gameState, roomId);
                
                gameState.actionLog.unshift({
                    at: Date.now(),
                    type: 'debug_advance_day',
                    playerId: playerId,
                    newDay: gameState.day
                });
                
                socket.to(roomId).emit('gameStateUpdate', gameState);
                socket.emit('debugResponse', {
                    success: true,
                    message: `Advanced to day ${gameState.day} - processed full day cycle`
                });
            } catch (err) {
                socket.emit('debugResponse', { success: false, message: err.message });
            }
        }));
        
        // Debug: Add civic standing
        socket.on('debug_addCivicStanding', rateLimitMiddleware(function(data) {
            try {
                const context = getRoomContext(socket);
                if (context.error) {
                    socket.emit('debugResponse', { success: false, message: context.error });
                    return;
                }
                
                const { roomId, playerId, player, gameState } = context;
                const amount = parseInt(data.amount) || 100;
                
                if (!player.civicStanding) player.civicStanding = 0;
                player.civicStanding += amount;
                
                gameState.actionLog.unshift({
                    at: Date.now(),
                    type: 'debug_civic_standing',
                    playerId: playerId,
                    amount: amount
                });
                
                socket.to(roomId).emit('gameStateUpdate', gameState);
                socket.emit('debugResponse', {
                    success: true,
                    message: `Added ${amount} civic standing. New total: ${player.civicStanding}`
                });
            } catch (err) {
                socket.emit('debugResponse', { success: false, message: err.message });
            }
        }));
        
        // Debug: Get game state info
        socket.on('debug_getInfo', rateLimitMiddleware(function() {
            try {
                const context = getRoomContext(socket);
                if (context.error) {
                    socket.emit('debugResponse', { success: false, message: context.error });
                    return;
                }
                
                const { roomId, playerId, player, gameState } = context;
                
                const info = {
                    roomId: roomId,
                    playerId: playerId,
                    playerCash: player.cash,
                    playerCivicStanding: player.civicStanding || 0,
                    gameDay: gameState.day,
                    totalPlayers: Object.keys(gameState.players).length,
                    totalCitizens: gameState.citizens.length,
                    cityHallExists: gameState.cityHall.exists,
                    marketConditions: gameState.marketConditions
                };
                
                socket.emit('debugResponse', {
                    success: true,
                    message: 'Game state info retrieved',
                    data: info
                });
            } catch (err) {
                socket.emit('debugResponse', { success: false, message: err.message });
            }
        }));
        
        // Debug: Spawn citizens
        socket.on('debug_spawnCitizens', rateLimitMiddleware(function(data) {
            try {
                const context = getRoomContext(socket);
                if (context.error) {
                    socket.emit('debugResponse', { success: false, message: context.error });
                    return;
                }
                
                const { roomId, playerId, gameState } = context;
                const count = parseInt(data.count) || 5;
                const startId = gameState.citizens.length;
                
                for (let i = 0; i < count; i++) {
                    gameState.citizens.push({
                        id: `cit-debug-${startId + i + 1}`,
                        dailyAllowance: 20,
                        homeTileId: null,
                        stayedThisDay: false,
                        dailySpent: 0,
                    });
                }
                
                gameState.marketConditions.totalCitizens = gameState.citizens.length;
                
                gameState.actionLog.unshift({
                    at: Date.now(),
                    type: 'debug_spawn_citizens',
                    playerId: playerId,
                    count: count
                });
                
                socket.to(roomId).emit('gameStateUpdate', gameState);
                socket.emit('debugResponse', {
                    success: true,
                    message: `Spawned ${count} new citizens. Total: ${gameState.citizens.length}`
                });
            } catch (err) {
                socket.emit('debugResponse', { success: false, message: err.message });
            }
        }));

        // Debug: Start event
        socket.on('debug_startEvent', rateLimitMiddleware(function(data) {
            try {
                const context = getRoomContext(socket);
                if (context.error) {
                    socket.emit('debugResponse', { success: false, message: context.error });
                    return;
                }
                const { gameState, playerId, roomId } = context;

                const eventType = data.eventType;
                const duration = data.duration || 3;

                const validTypes = ['boom', 'recession', 'hotspot'];
                if (!validTypes.includes(eventType)) {
                    socket.emit('debugResponse', { success: false, message: `Invalid event type. Valid types: ${validTypes.join(', ')}` });
                    return;
                }

                // Stop current event if one exists
                if (gameState.currentEvent) {
                    gameState.actionLog.unshift({
                        at: Date.now(),
                        type: 'event_end',
                        event: gameState.currentEvent.type,
                        playerId: playerId,
                        reason: 'debug_override'
                    });
                }

                // Start new event
                let eventData = {
                    type: eventType,
                    expiresDay: gameState.day + duration
                };

                if (eventType === 'hotspot') {
                    const rr = Math.max(0, Math.min(10 - 2, Math.floor(Math.random() * 10)));
                    const cc = Math.max(0, Math.min(10 - 2, Math.floor(Math.random() * 10)));
                    eventData.params = { hotRow: rr, hotCol: cc };
                }

                gameState.currentEvent = eventData;
                gameState.nextEventDay = gameState.day + duration + Math.floor(Math.random() * 7) + 3; // Next event in 3-10 days

                gameState.actionLog.unshift({
                    at: Date.now(),
                    type: 'event',
                    event: eventType.charAt(0).toUpperCase() + eventType.slice(1),
                    duration: duration,
                    playerId: playerId,
                    reason: 'debug_start'
                });

                io.to(roomId).emit('gameStateUpdate', gameState);
                socket.emit('debugResponse', { success: true, message: `Started ${eventType} event for ${duration} days` });
            } catch (error) {
                socket.emit('debugResponse', { success: false, message: error.message });
            }
        }));

        // Debug: Stop current event
        socket.on('debug_stopEvent', rateLimitMiddleware(function() {
            try {
                const context = getRoomContext(socket);
                if (context.error) {
                    socket.emit('debugResponse', { success: false, message: context.error });
                    return;
                }
                const { gameState, playerId, roomId } = context;

                if (!gameState.currentEvent) {
                    socket.emit('debugResponse', { success: false, message: 'No active event to stop' });
                    return;
                }

                const eventType = gameState.currentEvent.type;
                gameState.currentEvent = null;
                gameState.nextEventDay = gameState.day + Math.floor(Math.random() * 7) + 3; // Next event in 3-10 days

                gameState.actionLog.unshift({
                    at: Date.now(),
                    type: 'event_end',
                    event: eventType,
                    playerId: playerId,
                    reason: 'debug_stop'
                });

                io.to(roomId).emit('gameStateUpdate', gameState);
                socket.emit('debugResponse', { success: true, message: `Stopped ${eventType} event` });
            } catch (error) {
                socket.emit('debugResponse', { success: false, message: error.message });
            }
        }));

        // Debug: Get current event info
        socket.on('debug_getCurrentEvent', rateLimitMiddleware(function() {
            try {
                const context = getRoomContext(socket);
                if (context.error) {
                    socket.emit('debugResponse', { success: false, message: context.error });
                    return;
                }
                const { gameState } = context;

                if (!gameState.currentEvent) {
                    socket.emit('debugResponse', {
                        success: true,
                        message: 'No active event',
                        data: { currentEvent: null, nextEventDay: gameState.nextEventDay }
                    });
                    return;
                }

                socket.emit('debugResponse', {
                    success: true,
                    message: `Current event: ${gameState.currentEvent.type}`,
                    data: {
                        currentEvent: gameState.currentEvent,
                        nextEventDay: gameState.nextEventDay
                    }
                });
            } catch (error) {
                socket.emit('debugResponse', { success: false, message: error.message });
            }
        }));
    }

    // Chat message handler
    socket.on('sendChatMessage', (data) => {
        try {
            const roomId = socketToRoomId[socket.id];
            const playerId = socketToPlayerId[socket.id];
            
            if (!roomId || !playerId) {
                socket.emit('actionError', { code: 'NO_ROOM', message: 'Not in a room' });
                return;
            }
            
            const room = rooms[roomId];
            if (!room) {
                socket.emit('actionError', { code: 'ROOM_NOT_FOUND', message: 'Room not found' });
                return;
            }
            
            const player = room.gameState.players[playerId];
            if (!player) {
                socket.emit('actionError', { code: 'PLAYER_NOT_FOUND', message: 'Player not found' });
                return;
            }
            
            const message = String(data.message || '').trim();
            if (!message) {
                socket.emit('actionError', { code: 'EMPTY_MESSAGE', message: 'Message cannot be empty' });
                return;
            }
            
            // Character limit check (150 characters)
            if (message.length > 150) {
                socket.emit('actionError', { code: 'MESSAGE_TOO_LONG', message: 'Message cannot exceed 150 characters' });
                return;
            }
            
            // Spam prevention - limit to 1 message per 2 seconds
            const now = Date.now();
            const lastMessageTime = room.playerLastMessageTime[playerId] || 0;
            const timeSinceLastMessage = now - lastMessageTime;
            
            if (timeSinceLastMessage < 2000) { // 2 second cooldown
                const remainingTime = Math.ceil((2000 - timeSinceLastMessage) / 1000);
                socket.emit('actionError', { 
                    code: 'MESSAGE_COOLDOWN', 
                    message: `Please wait ${remainingTime} second(s) before sending another message` 
                });
                return;
            }
            
            // Clean the message for XSS protection
            const cleanMessage = cleanXSS(message);
            if (!cleanMessage) {
                socket.emit('actionError', { code: 'INVALID_MESSAGE', message: 'Message contains invalid characters' });
                return;
            }
            
            // Create chat message object
            const chatMessage = {
                id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
                playerId: playerId,
                playerName: player.name,
                playerColor: player.color,
                message: cleanMessage,
                timestamp: now,
                gameStarted: room.gameStarted
            };
            
            // Add to room's chat history
            room.chatMessages.push(chatMessage);
            
            // Keep only last 100 messages to prevent memory issues
            if (room.chatMessages.length > 100) {
                room.chatMessages = room.chatMessages.slice(-100);
            }
            
            // Update last message time for spam prevention
            room.playerLastMessageTime[playerId] = now;
            
            // Broadcast message to all players in the room
            io.to(roomId).emit('chatMessage', chatMessage);
            
        } catch (err) {
            socket.emit('actionError', { code: 'CHAT_FAILED', message: err.message || 'Failed to send message' });
        }
    });

    // Get chat history when player joins/requests it
    socket.on('getChatHistory', () => {
        try {
            const roomId = socketToRoomId[socket.id];
            if (!roomId) {
                socket.emit('actionError', { code: 'NO_ROOM', message: 'Not in a room' });
                return;
            }
            
            const room = rooms[roomId];
            if (!room) {
                socket.emit('actionError', { code: 'ROOM_NOT_FOUND', message: 'Room not found' });
                return;
            }
            
            // Send chat history to the requesting player
            socket.emit('chatHistory', { messages: room.chatMessages });
            
        } catch (err) {
            socket.emit('actionError', { code: 'CHAT_HISTORY_FAILED', message: err.message || 'Failed to get chat history' });
        }
    });

    // Handle disconnect (keep player state persistent)
    // Bank Loan System - Borrow
    socket.on('borrowLoan', rateLimitMiddleware(function(data) {
        try {
            const roomId = socketToRoomId[socket.id];
            if (!roomId) {
                socket.emit('actionError', { code: 'NO_ROOM', message: 'Not in a room' });
                return;
            }
            
            const room = rooms[roomId];
            if (!room || !room.gameStarted) {
                socket.emit('actionError', { code: 'GAME_NOT_STARTED', message: 'Game not started' });
                return;
            }
            
            const pid = socketToPlayerId[socket.id];
            const player = room.gameState.players[pid];
            if (!player) {
                socket.emit('actionError', { code: 'PLAYER_NOT_FOUND', message: 'Player not found' });
                return;
            }
            
            // Update player activity timestamp
            updatePlayerActivity(pid, room.gameState);
            
            const amount = Number(data && data.amount);
            if (!Number.isFinite(amount) || amount <= 0) {
                throw new Error('Invalid loan amount');
            }
            
            // Check eligibility
            if (!isEligibleForLoan(pid, room.gameState)) {
                throw new Error('Not eligible for loans - need $5,000 net worth');
            }
            
            // Check borrowing limit
            const maxBorrow = getMaxBorrowAmount(pid, room.gameState);
            if (amount > maxBorrow) {
                throw new Error(`Cannot borrow more than $${maxBorrow.toLocaleString()} (5% of net worth minus current debt)`);
            }
            
            // Process the loan
            player.cash += amount;
            player.debt = (player.debt || 0) + amount;
            
            // Log the action
            room.gameState.actionLog.unshift({
                at: Date.now(),
                type: 'loan_borrow',
                playerId: pid,
                amount: amount,
                message: `Borrowed $${amount.toLocaleString()} from the Bank`
            });
            
            // Broadcast updated state
            io.to(roomId).emit('gameStateUpdate', room.gameState);
            
            if (process.env.DEBUG === 'TRUE') {
                console.log(`[Bank] Player ${pid} borrowed $${amount}, new debt: $${player.debt}`);
            }
            
        } catch (err) {
            socket.emit('actionError', { code: 'BORROW_FAILED', message: err.message || 'Failed to borrow' });
        }
    }));
    
    // Bank Loan System - Repay
    socket.on('repayLoan', rateLimitMiddleware(function(data) {
        try {
            const roomId = socketToRoomId[socket.id];
            if (!roomId) {
                socket.emit('actionError', { code: 'NO_ROOM', message: 'Not in a room' });
                return;
            }
            
            const room = rooms[roomId];
            if (!room || !room.gameStarted) {
                socket.emit('actionError', { code: 'GAME_NOT_STARTED', message: 'Game not started' });
                return;
            }
            
            const pid = socketToPlayerId[socket.id];
            const player = room.gameState.players[pid];
            if (!player) {
                socket.emit('actionError', { code: 'PLAYER_NOT_FOUND', message: 'Player not found' });
                return;
            }
            
            // Update player activity timestamp
            updatePlayerActivity(pid, room.gameState);
            
            const amount = Number(data && data.amount);
            if (!Number.isFinite(amount) || amount <= 0) {
                throw new Error('Invalid repayment amount');
            }
            
            // Check if player has debt
            if (!player.debt || player.debt <= 0) {
                throw new Error('You have no debt to repay');
            }
            
            // Check if player has enough cash
            if (player.cash < amount) {
                throw new Error('Insufficient cash to repay loan');
            }
            
            // Can't repay more than the debt
            const actualRepayment = Math.min(amount, player.debt);
            
            // Process the repayment
            player.cash -= actualRepayment;
            player.debt -= actualRepayment;
            
            // Log the action
            room.gameState.actionLog.unshift({
                at: Date.now(),
                type: 'loan_repay',
                playerId: pid,
                amount: actualRepayment,
                message: `Repaid $${actualRepayment.toLocaleString()} to the Bank`
            });
            
            // Broadcast updated state
            io.to(roomId).emit('gameStateUpdate', room.gameState);
            
            if (process.env.DEBUG === 'TRUE') {
                console.log(`[Bank] Player ${pid} repaid $${actualRepayment}, remaining debt: $${player.debt}`);
            }
            
        } catch (err) {
            socket.emit('actionError', { code: 'REPAY_FAILED', message: err.message || 'Failed to repay loan' });
        }
    }));

    socket.on('disconnect', () => {
        if (process.env.DEBUG === 'TRUE') console.log(`Player disconnected: ${socket.id}`);
        
        const roomId = socketToRoomId[socket.id];
        const playerId = socketToPlayerId[socket.id];
        
        if (roomId && playerId) {
            const room = rooms[roomId];
            if (room) {
                // Remove player from room
                delete room.players[playerId];
                
                // Notify other players
                io.to(roomId).emit('playerLeft', {
                    playerId,
                    playerCount: Object.keys(room.players).length
                });
                
                // If host left, assign new host
                if (room.hostId === playerId && Object.keys(room.players).length > 0) {
                    const newHostId = Object.keys(room.players)[0];
                    room.hostId = newHostId;
                    room.players[newHostId].isHost = true;
                    
                    io.to(roomId).emit('newHost', { hostId: newHostId });
                }
                
                // Cancel countdown if not enough players
                if (room.startCountdown && Object.keys(room.players).length < 2) {
                    clearInterval(room.startCountdown);
                    room.startCountdown = null;
                    io.to(roomId).emit('countdownCancelled');
                }

                // If everyone left and game is started, pause the game loop
                if (Object.keys(room.players).length === 0 && room.gameStarted && !room.gameEnded) {
                    pauseGameLoop(roomId);
                }

                // If everyone left and game hasn't started, delete the room immediately (except persistent world)
                if (Object.keys(room.players).length === 0 && !room.gameStarted && !room.isPersistentMode) {
                    // Clean up any game loops
                    if (gameLoops[roomId]) {
                        clearInterval(gameLoops[roomId]);
                        delete gameLoops[roomId];
                    }
                    
                    // Clean up any timers
                    if (room.gameTimer) {
                        clearTimeout(room.gameTimer);
                        room.gameTimer = null;
                    }
                    
                    if (room.startCountdown) {
                        clearInterval(room.startCountdown);
                        room.startCountdown = null;
                    }
                    
                    // Delete the room
                    delete rooms[roomId];
                    if (process.env.DEBUG === 'TRUE') console.log(`[Cleanup] Deleted empty pre-game room: ${roomId}`);
                }
                
                // Clean up IP-to-room tracking
                untrackIPRoom(socket, roomId);
            }
        }
        
        // Clean up IP tracking
        untrackSocketIP(socket);
        
        delete socketToPlayerId[socket.id];
        delete socketToRoomId[socket.id];
    });
});

// No global game loop anymore - games start per room

// Create the persistent world on server startup
const PERSISTENT_WORLD_ID = 'GLOBAL';

function initializePersistentWorld() {
	console.log('[Persistent World] Initializing global persistent world...');
	
	// Create the persistent world room
	rooms[PERSISTENT_WORLD_ID] = {
		id: PERSISTENT_WORLD_ID,
		name: '🌍 Persistent World',
		isPublic: true,
		hostId: null, // No host for persistent world
		maxPlayers: 100, // High player limit
		duration: 0, // No time limit
		allowMidGameJoins: true,
		gridSize: 20,
		isPersistentMode: true,
		players: {},
		playerSlots: {},
		gameState: createGameState(20),
		gameStarted: true, // Auto-start persistent world
		gameEnded: false,
		gameTimer: null,
		startCountdown: null,
		paused: false,
		isPausedByHost: false,
		pausedBy: null,
		createdAt: Date.now(),
		chatMessages: [],
		playerLastMessageTime: {}
	};
	
	// Initialize the game state
	initializeGameState(rooms[PERSISTENT_WORLD_ID].gameState);
	
	// Prime the economy with 3 silent day cycles (same as regular games)
	console.log('[Persistent World] Priming economy with 3 silent day cycles...');
	const initialDay = rooms[PERSISTENT_WORLD_ID].gameState.day; // Save the starting day (should be 1)
	
	for (let i = 0; i < 3; i++) {
		// Run a full day cycle without emitting to clients
		processDayCycle(io, rooms[PERSISTENT_WORLD_ID].gameState, null, null); // Pass null for roomId to prevent broadcasting
	}
	
	// Reset day counter to starting value so the game begins on day 1
	rooms[PERSISTENT_WORLD_ID].gameState.day = initialDay;
	
	// Start paused - will auto-start when first player joins
	rooms[PERSISTENT_WORLD_ID].paused = true;
	
	console.log(`[Persistent World] ✅ Global persistent world ready at room ID: ${PERSISTENT_WORLD_ID} (paused until first player joins)`);
}

// Initialize persistent world on startup
initializePersistentWorld();

// Start server
server.listen(PORT, () => {
	console.log(`Minute Mogul server listening on http://localhost:${PORT}`);
	console.log(`🌍 Persistent World available at: /join/${PERSISTENT_WORLD_ID}`);
});


