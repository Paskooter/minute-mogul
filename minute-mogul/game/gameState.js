// Singleton game state and initialization helpers

const DEFAULT_VALUES = {
	empty: { value: 50, rent: 0 },
	home: { value: 100, rent: 10 },
	store: { value: 300, rent: 0 },
	workplace: { value: 750, rent: 0 },
	apartment: { value: 2500, rent: 0 }, // Base apartment cost, rent handled per unit
};

// Citizens and economy constants
const ALLOWANCE_MIN = 20;
const ALLOWANCE_MAX = 50;

// Workplace constants - capacity-based job system
const WORKPLACE_BASE_CAPACITY = 4; // Level 1: 4 job slots
const WORKPLACE_BASE_ALLOWANCE_CAP = 60; // Level 1: $60 allowance cap
const WORKPLACE_ALLOWANCE_INCREASE = 2; // Constant +$2 daily allowance increase at all levels
const WORKPLACE_CAPACITY_PER_LEVEL = 1; // +1 job slot per level
const WORKPLACE_ALLOWANCE_CAP_PER_LEVEL = 10; // +$10 allowance cap per level

// Calculate resource counts based on grid size
function calculateResourceCounts(gridSize) {
	const totalTiles = gridSize * gridSize;
	return {
		numHomes: Math.floor(totalTiles / 5), // 1 home per 5 tiles
		numStores: Math.floor(totalTiles / 25), // 1 store per 25 tiles
		citizenCount: Math.floor(totalTiles / 5) * 1.5 // 1.5x citizens compared to homes
	};
}

// City Hall constants
const CITY_HALL_TIERS = [
	{ id: 1, name: 'Lay Foundations', goal: 4000, citizenIncrease: 5 },
	{ id: 2, name: 'Raise Framing', goal: 10000, citizenIncrease: 7 },
	{ id: 3, name: 'Install Infrastructure', goal: 25000, citizenIncrease: 8 },
	{ id: 4, name: 'Grand Inauguration', goal: 60000, citizenIncrease: 10 },
	{ id: 5, name: 'Metropolis Project', goal: 150000, citizenIncrease: 10 },
];
const CITY_HALL_FOUNDATION_COST = 1000;

// Export tutorial functions
/*module.exports = {
	// Existing exports
	createGameState,
	initializeGameState,
	addPlayerToGameState,
	removePlayerFromGameState,
	getTileById,
	DEFAULT_VALUES,
	CITY_HALL_TIERS,
	CITY_HALL_FOUNDATION_COST,
	getCityHallTier,
	getNextCityHallTier,
	getCityHallStatus,
	addPlayerIfNotExists,
	// Tutorial exports
	startTutorial,
	endTutorial,
	advanceTutorialStep,
	setTutorialGuidance,
	completeTutorialStep,
};*/

// Factory function to create a new game state object
function createGameState(gridSize = 10) {
	const resources = calculateResourceCounts(gridSize);
	return {
		day: 1,
		gridSize: gridSize, // Store grid size in state
		players: {},
		grid: [],
		citizens: [],
		actionLog: [],
		dailyEarnings: {},
		leaderboard: [],
		currentEvent: null, // { type: 'boom'|'recession'|'hotspot'|'tax', expiresDay: number, params?: { hotRow: number, hotCol: number } }
		nextEventDay: 0,
		nextTickAt: 0, // For client countdown
		// Dynamic property value system
		marketConditions: {
			housingCrisis: false,
			retailDrought: false,
			homelessCount: 0,
			totalCitizens: resources.citizenCount,
			totalHomes: 0,
			totalStores: 0,
			occupiedHomes: 0,
			crisisThreshold: 0.3, // 30% homeless triggers housing crisis
			droughtThreshold: 8, // more than 8 citizens per store triggers retail drought
		},
		// Property value heatmap data
		heatmap: [],
		// City Hall system
		cityHall: {
			exists: false,
			tileId: null,
			currentTier: 0,
			totalContributions: 0,
			contributors: {}, // playerId -> { totalContributed: number, civicStanding: number }
			constructionStartDay: null,
			tierCompletedDays: {}, // tier -> day completed
		},
		// Tutorial system
		tutorial: {
			active: false,
			currentStep: 0,
			completed: false,
			playerId: null, // Player receiving tutorial
			pausedActions: [], // Actions to prevent during tutorial
			highlightedTileId: null, // Tile to highlight
			highlightedElements: [], // UI elements to highlight
			guidanceText: '', // Current guidance message
			canAdvance: false, // Whether player can proceed to next step
		},
	};
}

// The single game state object (kept for backward compatibility, but deprecated)
const gameState = createGameState();

// Tutorial helper functions
function startTutorial(gameState, playerId) {
	gameState.tutorial.active = true;
	gameState.tutorial.currentStep = 0;
	gameState.tutorial.completed = false;
	gameState.tutorial.playerId = playerId;
	gameState.tutorial.pausedActions = [];
	gameState.tutorial.highlightedTileId = null;
	gameState.tutorial.highlightedElements = [];
	gameState.tutorial.guidanceText = '';
	gameState.tutorial.canAdvance = false;
}

function endTutorial(gameState) {
	gameState.tutorial.active = false;
	gameState.tutorial.completed = true;
	gameState.tutorial.currentStep = -1;
	gameState.tutorial.playerId = null;
	gameState.tutorial.pausedActions = [];
	gameState.tutorial.highlightedTileId = null;
	gameState.tutorial.highlightedElements = [];
	gameState.tutorial.guidanceText = '';
	gameState.tutorial.canAdvance = false;
	gameState.tutorial.allowedTileTypes = null;
}

function advanceTutorialStep(gameState) {
	if (gameState.tutorial.currentStep < 5) { // Assuming 6 steps total (0-5)
		gameState.tutorial.currentStep++;
		gameState.tutorial.canAdvance = false;
		gameState.tutorial.pausedActions = [];
		gameState.tutorial.highlightedTileId = null;
		gameState.tutorial.highlightedElements = [];
		gameState.tutorial.guidanceText = '';
		gameState.tutorial.allowedTileTypes = null;
	}
}

function setTutorialGuidance(gameState, guidanceText, highlightedTileId = null, highlightedElements = [], pausedActions = [], allowedTileTypes = []) {
	gameState.tutorial.guidanceText = guidanceText;
	gameState.tutorial.highlightedTileId = highlightedTileId;
	gameState.tutorial.highlightedElements = highlightedElements;
	gameState.tutorial.pausedActions = pausedActions;
	gameState.tutorial.allowedTileTypes = allowedTileTypes;
	gameState.tutorial.canAdvance = false;
}

function completeTutorialStep(gameState) {
	gameState.tutorial.canAdvance = true;
}

function createEmptyGrid(gridSize) {
	const grid = [];
	for (let r = 0; r < gridSize; r += 1) {
		const row = [];
		for (let c = 0; c < gridSize; c += 1) {
			row.push({
				id: `${r}-${c}`,
				ownerId: null,
				type: 'empty',
				value: DEFAULT_VALUES.empty.value,
				rent: DEFAULT_VALUES.empty.rent,
				level: 0,
				markup: 0, // for stores
				occupiedBy: null, // for homes: citizenId
				dailyCustomers: 0,
				dailyProfit: 0,
				missedRentStreak: 0,
				closed: false,
				dailyRentCollected: 0,
				dailyMaintenancePaid: 0,
				earnHistory: [], // last 7 net earnings per day
				// Dynamic property value fields
				baseValue: DEFAULT_VALUES.empty.value,
				heatmapValue: 1.0, // multiplier from surrounding activity
				lastValueUpdate: 1,
				// Marketplace fields
				isListed: false,
				askingPrice: 0,
				// Apartment-specific fields
				units: 0, // Current number of units (capacity)
				maxUnits: 0, // Maximum units for current level
				unitRents: [], // Array of rent amounts for each unit
				unitOccupants: [], // Array of citizenIds occupying each unit
				// Building lifecycle tracking
				builtDay: null, // Day the building was constructed
				lastUpgradedDay: null, // Day the building was last upgraded
			});
		}
		grid.push(row);
	}
	return grid;
}

function createEmptyHeatmap(gridSize) {
	const heatmap = [];
	for (let r = 0; r < gridSize; r += 1) {
		const row = [];
		for (let c = 0; c < gridSize; c += 1) {
			row.push({
				r,
				c,
				activity: 0, // recent activity score
				successScore: 0, // success of nearby properties
				demandScore: 1.0, // demand multiplier
				trend: 'stable', // 'rising', 'falling', 'stable'
			});
		}
		heatmap.push(row);
	}
	return heatmap;
}

function getRandomIntInclusive(min, max) {
	const low = Math.ceil(min);
	const high = Math.floor(max);
	return Math.floor(Math.random() * (high - low + 1)) + low;
}

function placeTilesRandomly(grid, gridSize, count, type) {
	let placed = 0;
	while (placed < count) {
		const r = getRandomIntInclusive(0, gridSize - 1);
		const c = getRandomIntInclusive(0, gridSize - 1);
		const tile = grid[r][c];
		if (tile.type === 'empty') {
			tile.type = type;
			tile.ownerId = 'natural';
			
			// Initialize land and building values separately
			tile.landValue = DEFAULT_VALUES.empty.value; // Land starts at base empty value
			tile.buildingValue = DEFAULT_VALUES[type].value; // Building has its type value
			tile.value = tile.landValue + tile.buildingValue; // Total value
			
			tile.baseValue = DEFAULT_VALUES[type].value; // Set base value properly
			tile.rent = DEFAULT_VALUES[type].rent;
			tile.level = 1;
			if (type === 'store') {
				tile.markup = 20; // 20%
			}
			// Auto-list city-owned properties for sale at market value
			tile.isListed = true;
			tile.askingPrice = tile.value;
			
			// City-owned buildings are pre-existing (not tracked for upgrade restrictions)
			tile.builtDay = null;
			tile.lastUpgradedDay = null;
			
			placed += 1;
		}
	}
}

// Calculate distance from a position to nearest existing store
function getMinDistanceToStores(grid, gridSize, r, c, existingStores) {
	if (existingStores.length === 0) return Infinity;
	
	let minDist = Infinity;
	for (const store of existingStores) {
		const dist = Math.abs(store.r - r) + Math.abs(store.c - c); // Manhattan distance
		if (dist < minDist) {
			minDist = dist;
		}
	}
	return minDist;
}

// Calculate residential density score for a tile (how many homes are nearby)
function calculateResidentialDensity(grid, gridSize, r, c, searchRadius = 3) {
	let homeCount = 0;
	
	for (let dr = -searchRadius; dr <= searchRadius; dr++) {
		for (let dc = -searchRadius; dc <= searchRadius; dc++) {
			const nr = r + dr;
			const nc = c + dc;
			
			if (nr >= 0 && nr < gridSize && nc >= 0 && nc < gridSize) {
				if (grid[nr][nc].type === 'home') {
					// Weight by distance - closer homes count more
					const dist = Math.abs(dr) + Math.abs(dc);
					const weight = Math.max(0.3, 1.0 - dist * 0.15);
					homeCount += weight;
				}
			}
		}
	}
	
	return homeCount;
}

// Place stores strategically near homes and spread out
function placeStoresStrategically(grid, gridSize, count) {
	const existingStores = [];
	let placed = 0;
	
	// Minimum distance between stores (scales with grid size)
	const minStoreDistance = Math.max(3, Math.floor(gridSize / 4));
	const maxAttempts = gridSize * gridSize * 5; // Prevent infinite loops
	let attempts = 0;
	
	while (placed < count && attempts < maxAttempts) {
		attempts++;
		
		// Generate candidates with varying strategies
		let candidates = [];
		
		// Strategy 1: Find locations near homes (80% of attempts)
		if (Math.random() < 0.8 || attempts < maxAttempts * 0.5) {
			for (let i = 0; i < 20; i++) {
				const r = getRandomIntInclusive(0, gridSize - 1);
				const c = getRandomIntInclusive(0, gridSize - 1);
				const tile = grid[r][c];
				
				if (tile.type === 'empty') {
					const distToNearestStore = getMinDistanceToStores(grid, gridSize, r, c, existingStores);
					const residentialDensity = calculateResidentialDensity(grid, gridSize, r, c);
					
					// Score combines distance from other stores and proximity to homes
					// Higher score is better
					const spreadScore = Math.min(distToNearestStore, minStoreDistance * 2) / minStoreDistance;
					const densityScore = residentialDensity;
					const totalScore = spreadScore * 1.5 + densityScore;
					
					candidates.push({ r, c, score: totalScore, distToNearestStore });
				}
			}
		} else {
			// Strategy 2: Fallback - just find empty spots far from existing stores
			for (let i = 0; i < 20; i++) {
				const r = getRandomIntInclusive(0, gridSize - 1);
				const c = getRandomIntInclusive(0, gridSize - 1);
				const tile = grid[r][c];
				
				if (tile.type === 'empty') {
					const distToNearestStore = getMinDistanceToStores(grid, gridSize, r, c, existingStores);
					candidates.push({ r, c, score: distToNearestStore, distToNearestStore });
				}
			}
		}
		
		// Sort candidates by score (descending)
		candidates.sort((a, b) => b.score - a.score);
		
		// Try to place at best candidate
		for (const candidate of candidates) {
			// Relax minimum distance requirement as attempts increase
			const relaxedMinDistance = attempts > maxAttempts * 0.7 
				? Math.max(2, minStoreDistance * 0.6)
				: minStoreDistance;
			
			if (candidate.distToNearestStore >= relaxedMinDistance) {
				const tile = grid[candidate.r][candidate.c];
				
				// Double-check tile is still empty
				if (tile.type === 'empty') {
					tile.type = 'store';
					tile.ownerId = 'natural';
					
					// Initialize land and building values separately
					tile.landValue = DEFAULT_VALUES.empty.value;
					tile.buildingValue = DEFAULT_VALUES.store.value;
					tile.value = tile.landValue + tile.buildingValue;
					
					tile.baseValue = DEFAULT_VALUES.store.value;
					tile.rent = DEFAULT_VALUES.store.rent;
					tile.level = 1;
					tile.markup = 20; // 20%
					
					// Auto-list city-owned properties for sale at market value
					tile.isListed = true;
					tile.askingPrice = tile.value;
					
					// City-owned buildings are pre-existing
					tile.builtDay = null;
					tile.lastUpgradedDay = null;
					
					existingStores.push({ r: candidate.r, c: candidate.c });
					placed++;
					break;
				}
			}
		}
	}
	
	return placed;
}

function initializeGameState(gameStateObj = null) {
	const state = gameStateObj || gameState;
	
	// Get grid size from state or default to 10
	const gridSize = state.gridSize || 10;
	const resources = calculateResourceCounts(gridSize);
	
	state.day = 1;
	// Preserve existing players instead of clearing them
	// state.players = {}; // This was clearing existing players!
	state.grid = createEmptyGrid(gridSize);
	state.heatmap = createEmptyHeatmap(gridSize);

	// Place homes first, then place stores strategically near residential areas
	placeTilesRandomly(state.grid, gridSize, resources.numHomes, 'home');
	placeStoresStrategically(state.grid, gridSize, resources.numStores);

	// initialize citizens
	state.citizens = [];
	for (let i = 0; i < resources.citizenCount; i += 1) {
		state.citizens.push({
			id: `cit-${i + 1}`,
			dailyAllowance: ALLOWANCE_MIN,
			homeTileId: null,
			stayedThisDay: false,
			dailySpent: 0, // Track actual daily spending
		});
	}

	// Update market conditions with correct citizen count
	state.marketConditions.totalCitizens = resources.citizenCount;

	// Pre-place citizens into available homes (fill cheapest first)
	const availableHomes = [];
	for (let r = 0; r < gridSize; r += 1) {
		for (let c = 0; c < gridSize; c += 1) {
			const t = state.grid[r][c];
			if (t.type === 'home' && !t.occupiedBy) {
				availableHomes.push({ r, c, t });
			}
		}
	}
	availableHomes.sort((a, b) => (a.t.rent || 0) - (b.t.rent || 0));
	let idx = 0;
	for (const citizen of state.citizens) {
		if (idx >= availableHomes.length) break;
		const slot = availableHomes[idx++];
		citizen.homeTileId = `${slot.r}-${slot.c}`;
		slot.t.occupiedBy = citizen.id;
		citizen.stayedThisDay = true;
	}

	// schedule first event
	state.nextEventDay = getRandomIntInclusive(state.day + 10, state.day + 15);
	
	return state;
}

// City Hall utility functions
function getCityHallTier(tierNumber) {
	return CITY_HALL_TIERS.find(t => t.id === tierNumber) || null;
}

function getNextCityHallTier(gameStateObj = null) {
	const state = gameStateObj || gameState;
	const currentTier = state.cityHall.currentTier;
	const nextTier = CITY_HALL_TIERS.find(t => t.id === currentTier + 1) || null;

	// Debug logging
	if (state.cityHall.exists) {
		if (process.env.DEBUG === 'TRUE') console.log(`[getNextCityHallTier] currentTier=${currentTier}, nextTierId=${nextTier ? nextTier.id : 'none'}`);
	}

	return nextTier;
}

function getCityHallStatus(gameStateObj = null) {
	const state = gameStateObj || gameState;
	if (!state.cityHall.exists) {
		return { status: 'none', message: 'No City Hall project exists' };
	}
	
	const nextTier = getNextCityHallTier(state);
	if (!nextTier) {
		return { 
			status: 'completed', 
			message: 'City Hall construction completed!',
			currentTier: state.cityHall.currentTier
		};
	}
	
	const progress = state.cityHall.totalContributions;
	const goal = nextTier.goal;
	const remaining = Math.max(0, goal - progress);
	
	return {
		status: state.cityHall.currentTier === 0 ? 'construction' : 'upgrading',
		message: `${nextTier.name} - $${progress.toLocaleString()} / $${goal.toLocaleString()}`,
		currentTier: state.cityHall.currentTier,
		nextTier: nextTier,
		progress: progress,
		goal: goal,
		remaining: remaining,
		percentComplete: Math.floor((progress / goal) * 100)
	};
}

function addPlayerIfNotExists(playerId, displayName = null, gameStateObj = null) {
	const state = gameStateObj || gameState;
	if (!state.players[playerId]) {
		state.players[playerId] = {
			id: playerId,
			displayName: displayName || `Player ${playerId.slice(-4)}`,
			cash: 500,
			civicStanding: 0,
			// Bank loan system
			debt: 0, // Current outstanding loan amount
			totalInterestPaid: 0, // Track total interest paid over time
			// Activity tracking for persistent mode
			lastActivity: Date.now(), // Track when player last performed an action
		};
	}
	return state.players[playerId];
}

function getTileById(tileId, gameStateObj = null) {
	const state = gameStateObj || gameState;
	if (typeof tileId !== 'string') return null;
	const parts = tileId.split('-');
	if (parts.length !== 2) return null;
	const r = Number(parts[0]);
	const c = Number(parts[1]);
	if (!Number.isInteger(r) || !Number.isInteger(c)) return null;
	const gridSize = state.gridSize || 10;
	if (r < 0 || r >= gridSize || c < 0 || c >= gridSize) return null;
	return state.grid[r][c];
}

function addPlayerToGameState(playerId, details, gameStateObj = null) {
	const state = gameStateObj || gameState;
	state.players[playerId] = {
		id: details.id,
		cash: Number.isFinite(details.cash) ? details.cash : 500,
		color: details.color || '#888888',
		civicStanding: details.civicStanding || 0,
		name: details.name || `Player ${playerId.slice(0, 4)}`,
		displayName: details.displayName || details.name || `Player ${playerId.slice(0, 4)}`,
		// Bank loan system
		debt: details.debt || 0,
		totalInterestPaid: details.totalInterestPaid || 0,
		// Activity tracking for persistent mode
		lastActivity: details.lastActivity || Date.now(),
	};
}

function removePlayerFromGameState(playerId, gameStateObj = null) {
	const state = gameStateObj || gameState;
	delete state.players[playerId];
}

function resetDailyStoreMetrics(gameStateObj = null) {
	const state = gameStateObj || gameState;
	const gridSize = state.gridSize || 10;
	for (let r = 0; r < gridSize; r += 1) {
		for (let c = 0; c < gridSize; c += 1) {
			const tile = state.grid[r][c];
			if (tile.type === 'store') {
				tile.dailyCustomers = 0;
				tile.dailyProfit = 0;
			}
		}
	}
}

// Dynamic property value calculation functions
function calculatePropertySuccessScore(tile) {
	if (!tile || !tile.earnHistory || tile.earnHistory.length === 0) return 0;
	
	// Calculate average earnings over history
	const sum = tile.earnHistory.reduce((acc, val) => acc + (val || 0), 0);
	const avg = sum / tile.earnHistory.length;
	
	// Weight by level and type
	let multiplier = 1;
	if (tile.type === 'home') {
		multiplier = tile.occupiedBy ? 1.5 : 0.5; // occupied homes are more successful
	} else if (tile.type === 'store') {
		multiplier = tile.closed ? 0.1 : 1.0; // closed stores drag down area
	}
	
	return Math.max(0, avg * multiplier * (tile.level || 1));
}

function calculateEmptyTileScarcityMultiplier(gameStateObj = null) {
	const state = gameStateObj || gameState;
	const gridSize = state.gridSize || 10;
	// Count total empty tiles available for purchase (unowned empty tiles)
	let availableEmptyTiles = 0;
	const totalTiles = gridSize * gridSize;
	
	for (let r = 0; r < gridSize; r += 1) {
		for (let c = 0; c < gridSize; c += 1) {
			const tile = state.grid[r][c];
			if (tile.type === 'empty' && (!tile.ownerId || tile.ownerId === 'natural')) {
				availableEmptyTiles += 1;
			}
		}
	}
	
	// Calculate scarcity ratio (0 = no empty tiles, 1 = all tiles are empty)
	const scarcityRatio = availableEmptyTiles / totalTiles;
	
	// Exponential pricing: as scarcity increases (ratio decreases), price multiplier increases exponentially
	// When 50% of tiles are empty: ~1x multiplier
	// When 25% of tiles are empty: ~2x multiplier  
	// When 10% of tiles are empty: ~5x multiplier
	// When 5% of tiles are empty: ~10x multiplier
	const baseScarcity = 0.5; // Reference point where multiplier = 1
	const scarcityMultiplier = Math.pow(baseScarcity / Math.max(0.01, scarcityRatio), 1.5);
	
	// Cap the multiplier to prevent extreme prices while still providing strong incentive
	return Math.min(15.0, Math.max(1.0, scarcityMultiplier));
}

function calculateTileValueMultiplier(tile, r, c, gameStateObj = null) {
	const state = gameStateObj || gameState;
	const gridSize = state.gridSize || 10;
	let multiplier = 1.0;
	
	// Factor 1: Upgrade level bonus (higher levels are more valuable)
	if (tile.level > 1) {
		multiplier *= (1.0 + (tile.level - 1) * 0.3); // +30% per level above 1
	}
	
	// Factor 2: Store profitability (for stores) - Linear scaling with daily average profit
	if (tile.type === 'store' && tile.earnHistory && tile.earnHistory.length > 0) {
		const avgEarnings = tile.earnHistory.reduce((sum, val) => sum + (val || 0), 0) / tile.earnHistory.length;
		
		// Linear scaling: base multiplier 1.0 + (avgEarnings / 50)
		// This means $50 daily profit = 2x value, $100 daily profit = 3x value, etc.
		// Don't count first $15 in avgEarnings
		const profitMultiplier = 1.0 + Math.max(0, (avgEarnings - 15) / 50);
		multiplier *= Math.min(50.0, profitMultiplier); // Cap at 50x multiplier for extreme cases
		
		// Penalty for losing money
		if (avgEarnings < 0) {
			multiplier *= 0.8; // Losing money reduces value
		}
		
		// Closed stores are worth less
		if (tile.closed) {
			multiplier *= 0.6;
		}
	}
	
	// Factor 3: Home occupancy and rent collection (for homes)
	if (tile.type === 'home') {
		if (tile.occupiedBy) {
			multiplier *= 1.2; // Occupied homes are worth more
			
			// High-earning homes are more valuable
			if (tile.earnHistory && tile.earnHistory.length > 0) {
				const avgEarnings = tile.earnHistory.reduce((sum, val) => sum + (val || 0), 0) / tile.earnHistory.length;
				if (avgEarnings > 15) {
					multiplier *= 1.3; // High-rent homes
				} else if (avgEarnings > 8) {
					multiplier *= 1.1; // Moderate rent
				}
			}
		} else {
			multiplier *= 0.9; // Vacant homes are slightly less valuable
		}
	}
	
	// Factor 4: Nearby buildings influence
	let nearbyValue = 0;
	let nearbyCount = 0;
	
	// Check 3x3 area around this tile
	for (let dr = -2; dr <= 2; dr += 1) {
		for (let dc = -2; dc <= 2; dc += 1) {
			if (dr === 0 && dc === 0) continue; // Skip self
			const nr = r + dr;
			const nc = c + dc;
			if (nr >= 0 && nr < gridSize && nc >= 0 && nc < gridSize) {
				const neighborTile = state.grid[nr][nc];
				if (neighborTile.type !== 'empty') {
					const distance = Math.abs(dr) + Math.abs(dc);
					const weight = Math.max(0.1, 1.0 - distance * 0.15);
					
					// Calculate neighbor influence
					let neighborValue = 1.0;
					
					// High-level buildings increase area value
					if (neighborTile.level >= 3) {
						neighborValue *= 1.4;
					} else if (neighborTile.level >= 2) {
						neighborValue *= 1.2;
					}
					
					// Successful stores boost area value
					if (neighborTile.type === 'store' && !neighborTile.closed) {
						if (neighborTile.earnHistory && neighborTile.earnHistory.length > 0) {
							const avgEarnings = neighborTile.earnHistory.reduce((sum, val) => sum + (val || 0), 0) / neighborTile.earnHistory.length;
							if (avgEarnings > 15) {
								neighborValue *= 1.3;
							}
						}
					}
					
					// Occupied homes boost area value
					if (neighborTile.type === 'home' && neighborTile.occupiedBy) {
						neighborValue *= 1.1;
					}
					
					// Workplaces boost nearby home values more
					if (neighborTile.type === 'workplace' && tile.type === 'home') {
						neighborValue *= 1.25;
					}
					
					nearbyValue += neighborValue * weight;
					nearbyCount += weight;
				}
			}
		}
	}
	
	// Apply nearby influence (up to 50% bonus/penalty)
	if (nearbyCount > 0) {
		const nearbyMultiplier = nearbyValue / nearbyCount;
		multiplier *= Math.max(0.7, Math.min(1.5, nearbyMultiplier));
	}
	
	// Factor 5: Market conditions
	if (tile.type === 'home' && state.marketConditions.housingCrisis) {
		multiplier *= 1.2; // Housing crisis increases home values
	}
	
	if (tile.type === 'store' && state.marketConditions.retailDrought) {
		multiplier *= 1.15; // Retail drought increases store values
	}
	
	// Factor 6: Empty land speculation and scarcity pricing
	if (tile.type === 'empty') {
		if (nearbyCount > 2) { // Developed area
			multiplier *= Math.max(0.8, Math.min(2.0, nearbyValue / nearbyCount));
		}
		
		// Housing crisis makes empty land more valuable for development
		if (state.marketConditions.housingCrisis) {
			multiplier *= 1.05;
		}
		
		// Exponential scarcity pricing: as empty tiles become less available, prices increase exponentially
		const scarcityMultiplier = calculateEmptyTileScarcityMultiplier(state);
		multiplier *= scarcityMultiplier;
	}
	
	// Allow higher multipliers for empty tiles due to scarcity pricing
	const maxMultiplier = tile.type === 'empty' ? 20.0 : 5.0;
	return Math.max(0.5, Math.min(maxMultiplier, multiplier));
}

function updateHeatmap(gameStateObj = null) {
	const state = gameStateObj || gameState;
	const gridSize = state.gridSize || 10;
	// Calculate new values for each tile
	for (let r = 0; r < gridSize; r += 1) {
		for (let c = 0; c < gridSize; c += 1) {
			const tile = state.grid[r][c];
			const heatTile = state.heatmap[r][c];
			
			// Store old value for trend calculation
			const oldHeatmapValue = tile.heatmapValue;
			
			// Calculate new multiplier based on all factors
			tile.heatmapValue = calculateTileValueMultiplier(tile, r, c, state);
			
			// Determine trend
			if (tile.heatmapValue > oldHeatmapValue * 1.05) {
				heatTile.trend = 'rising';
			} else if (tile.heatmapValue < oldHeatmapValue * 0.95) {
				heatTile.trend = 'falling';
			} else {
				heatTile.trend = 'stable';
			}
			
			// Update success score for display
			heatTile.successScore = calculatePropertySuccessScore(tile);
			heatTile.demandScore = tile.heatmapValue;
			
			// Update actual tile value (ensure minimum values)
			let newValue;
			
			if (tile.type === 'empty') {
				// Empty tiles: value = baseValue * heatmapValue
				const baseValue = tile.baseValue || DEFAULT_VALUES.empty.value;
				newValue = Math.round(baseValue * tile.heatmapValue);
				newValue = Math.max(50, newValue);
				tile.value = newValue;
			} else {
				// Built tiles: preserve land value + update building value based on market
				// Initialize landValue if not set (for existing tiles from before this change)
				if (tile.landValue === undefined) {
					tile.landValue = DEFAULT_VALUES.empty.value;
				}
				
				// Initialize buildingValue if not set (for existing tiles)
				if (tile.buildingValue === undefined) {
					tile.buildingValue = tile.baseValue || DEFAULT_VALUES[tile.type]?.value || 0;
				}
				
				// Update land value based on market conditions
				const landBaseValue = DEFAULT_VALUES.empty.value;
				tile.landValue = Math.round(landBaseValue * tile.heatmapValue);
				tile.landValue = Math.max(50, tile.landValue);
				
				// Update building value based on market conditions
				const buildingBaseValue = tile.baseValue || DEFAULT_VALUES[tile.type]?.value || 0;
				let buildingValue = Math.round(buildingBaseValue * tile.heatmapValue);
				
				// Enforce minimum building values
				if (tile.type === 'home') {
					buildingValue = Math.max(100, buildingValue);
				} else if (tile.type === 'store') {
					buildingValue = Math.max(300, buildingValue);
				} else if (tile.type === 'workplace') {
					buildingValue = Math.max(200, buildingValue);
				} else if (tile.type === 'apartment') {
					buildingValue = Math.max(2500, buildingValue);
				}
				
				tile.buildingValue = buildingValue;
				
				// Total value = land value + building value
				tile.value = tile.landValue + tile.buildingValue;
			}
			
			// Update asking price for city-owned properties to match market value
			if (tile.ownerId === 'natural' && tile.isListed) {
				tile.askingPrice = tile.value;
			}
		}
	}
}

function updateMarketConditions(gameStateObj = null) {
	const state = gameStateObj || gameState;
	const gridSize = state.gridSize || 10;
	let homelessCount = 0;
	let totalHomes = 0;
	let occupiedHomes = 0;
	let totalStores = 0;
	
	// Count homeless citizens
	for (const citizen of state.citizens) {
		if (!citizen.homeTileId) {
			homelessCount += 1;
		}
	}
	
	// Count homes and stores
	for (let r = 0; r < gridSize; r += 1) {
		for (let c = 0; c < gridSize; c += 1) {
			const tile = state.grid[r][c];
			if (tile.type === 'home') {
				totalHomes += 1;
				if (tile.occupiedBy) {
					occupiedHomes += 1;
				}
			} else if (tile.type === 'apartment') {
				// Count apartment capacity as additional homes
				totalHomes += tile.maxUnits || 0;
				occupiedHomes += tile.units || 0;
			} else if (tile.type === 'store' && !tile.closed) {
				totalStores += 1;
			}
		}
	}
	
	// Update market conditions
	state.marketConditions.homelessCount = homelessCount;
	state.marketConditions.totalHomes = totalHomes;
	state.marketConditions.occupiedHomes = occupiedHomes;
	state.marketConditions.totalStores = totalStores;
	
	// Determine crisis states
	const homelessRate = homelessCount / state.marketConditions.totalCitizens;
	state.marketConditions.housingCrisis = homelessRate > state.marketConditions.crisisThreshold;
		const citizensPerStore = totalStores > 0 ? state.marketConditions.totalCitizens / totalStores : 999;
	state.marketConditions.retailDrought = citizensPerStore > state.marketConditions.droughtThreshold;
}

// Bank Loan System Functions

/**
 * Calculate a player's net worth for loan purposes (excludes City Hall contributions)
 * @param {string} playerId - The player's ID
 * @param {object} gameStateObj - The game state object
 * @returns {number} The player's net worth for loan eligibility and limits
 */
function calculatePlayerNetWorth(playerId, gameStateObj = null) {
	const state = gameStateObj || gameState;
	const player = state.players[playerId];
	if (!player) return 0;
	
	const cash = player.cash || 0;
	const gridSize = state.gridSize || 10;
	
	// Calculate property value
	let propertyValue = 0;
	for (let r = 0; r < gridSize; r += 1) {
		for (let c = 0; c < gridSize; c += 1) {
			const tile = state.grid[r][c];
			if (tile && tile.ownerId === playerId) {
				propertyValue += (tile.value || 0);
			}
		}
	}
	
	// Note: City Hall contributions are NOT included for loan purposes
	// as they represent illiquid civic investments
	
	// Subtract debt as liability
	const debt = player.debt || 0;
	
	return cash + propertyValue - debt;
}

/**
 * Check if a player is eligible to borrow from the bank
 * @param {string} playerId - The player's ID
 * @param {object} gameStateObj - The game state object
 * @returns {boolean} True if the player is eligible
 */
function isEligibleForLoan(playerId, gameStateObj = null) {
	const state = gameStateObj || gameState;
	const player = state.players[playerId];
	if (!player) return false;
	
	const netWorth = calculatePlayerNetWorth(playerId, state);
	return netWorth >= 5000;
}

/**
 * Calculate the maximum amount a player can borrow
 * @param {string} playerId - The player's ID
 * @param {object} gameStateObj - The game state object
 * @returns {number} The maximum borrowable amount
 */
function getMaxBorrowAmount(playerId, gameStateObj = null) {
	const state = gameStateObj || gameState;
	const player = state.players[playerId];
	if (!player) return 0;
	
	const netWorth = calculatePlayerNetWorth(playerId, state);
	if (netWorth < 5000) return 0;
	
	const maxBorrow = Math.floor(netWorth * 0.05); // 5% of net worth
	const currentDebt = player.debt || 0;
	
	// Can only borrow up to the limit minus current debt
	return Math.max(0, maxBorrow - currentDebt);
}

/**
 * Calculate the daily interest rate based on loan utilization
 * @param {string} playerId - The player's ID
 * @param {object} gameStateObj - The game state object
 * @returns {number} The daily interest rate (0.03 to 0.10)
 */
function calculateDailyInterestRate(playerId, gameStateObj = null) {
	const state = gameStateObj || gameState;
	const player = state.players[playerId];
	if (!player || !player.debt || player.debt <= 0) return 0;
	
	const netWorth = calculatePlayerNetWorth(playerId, state);
	const maxBorrow = Math.floor(netWorth * 0.05);
	
	if (maxBorrow <= 0) return 0.10; // Maximum rate if net worth is too low
	
	// Calculate utilization: how much of the 5% limit is being used
	const utilization = player.debt / maxBorrow;
	
	// Scale interest rate from 3% (low utilization) to 10% (full utilization)
	// If utilization = 0.1 (10% of limit), rate = 3%
	// If utilization = 1.0 (100% of limit), rate = 10%
	const minRate = 0.03;
	const maxRate = 0.10;
	const rate = minRate + (maxRate - minRate) * utilization;
	
	return Math.min(maxRate, Math.max(minRate, rate));
}

/**
 * Calculate the daily interest payment for a player's loan
 * @param {string} playerId - The player's ID
 * @param {object} gameStateObj - The game state object
 * @returns {number} The daily interest amount
 */
function calculateDailyInterest(playerId, gameStateObj = null) {
	const state = gameStateObj || gameState;
	const player = state.players[playerId];
	if (!player || !player.debt || player.debt <= 0) return 0;
	
	const rate = calculateDailyInterestRate(playerId, state);
	return Math.floor(player.debt * rate);
}

/**
 * Check if a player is in danger of foreclosure
 * @param {string} playerId - The player's ID
 * @param {object} gameStateObj - The game state object
 * @returns {boolean} True if debt exceeds 10% of net worth
 */
function isInForeclosure(playerId, gameStateObj = null) {
	const state = gameStateObj || gameState;
	const player = state.players[playerId];
	if (!player || !player.debt || player.debt <= 0) return false;
	
	const netWorth = calculatePlayerNetWorth(playerId, state);
	const foreclosureThreshold = netWorth * 0.10;
	
	return player.debt > foreclosureThreshold;
}

/**
 * Update a player's last activity timestamp (for persistent mode inactivity tracking)
 * @param {string} playerId - The player's ID
 * @param {object} gameStateObj - The game state object
 */
function updatePlayerActivity(playerId, gameStateObj = null) {
	const state = gameStateObj || gameState;
	const player = state.players[playerId];
	if (player) {
		player.lastActivity = Date.now();
	}
}

/**
 * Seize and process an abandoned player's assets in the persistent .io-style mode.
 * Implements selective demolition based on property type quotas:
 * - 60% of Stores demolished
 * - 50% of Workplaces demolished
 * - 40% of Apartments demolished
 * - 25% of Homes demolished
 * - 0% of Empty Land demolished
 * Remaining properties are transferred to city ownership.
 * 
 * @param {string} playerId - The abandoned player's ID
 * @param {object} gameStateObj - The game state object
 * @returns {object} Summary of demolition results
 */
function seizeAbandonedPlayerAssets(playerId, gameStateObj = null) {
	const state = gameStateObj || gameState;
	const gridSize = state.gridSize || 10;
	
	// Demolition quotas by type (percentage to demolish)
	const DEMOLITION_QUOTAS = {
		store: 0.60,      // 60% of stores
		workplace: 0.50,  // 50% of workplaces
		apartment: 0.40,  // 40% of apartments
		home: 0.25,       // 25% of homes
		empty: 0.00       // 0% of empty land
	};
	
	// Step 1: Collect and categorize all properties owned by the abandoned player
	const propertiesByType = {
		store: [],
		workplace: [],
		apartment: [],
		home: [],
		empty: []
	};
	
	for (let r = 0; r < gridSize; r += 1) {
		for (let c = 0; c < gridSize; c += 1) {
			const tile = state.grid[r][c];
			if (tile && tile.ownerId === playerId) {
				const type = tile.type;
				if (propertiesByType[type]) {
					propertiesByType[type].push({ r, c, tile, value: tile.value || 0 });
				}
			}
		}
	}
	
	// Step 2: Sort each type by value (highest first) for prioritized demolition
	for (const type in propertiesByType) {
		propertiesByType[type].sort((a, b) => b.value - a.value);
	}
	
	// Step 3: Apply demolition quotas and process properties
	const results = {
		demolished: 0,
		seizedByCit: 0,
		totalValue: 0,
		byType: {}
	};
	
	for (const type in propertiesByType) {
		const properties = propertiesByType[type];
		const quota = DEMOLITION_QUOTAS[type];
		const demolishCount = Math.floor(properties.length * quota);
		
		results.byType[type] = {
			total: properties.length,
			demolished: 0,
			seized: 0
		};
		
		// Process each property of this type
		for (let i = 0; i < properties.length; i += 1) {
			const { r, c, tile } = properties[i];
			
			if (i < demolishCount) {
				// DEMOLISH: Revert to empty land
				// Clear all occupants/employees
				if (tile.type === 'home' && tile.occupiedBy) {
					const citizen = state.citizens.find(cit => cit.id === tile.occupiedBy);
					if (citizen) {
						citizen.homeTileId = null;
						citizen.stayedThisDay = false;
					}
					tile.occupiedBy = null;
				} else if (tile.type === 'apartment' && tile.unitOccupants) {
					for (const occupantId of tile.unitOccupants) {
						if (occupantId) {
							const citizen = state.citizens.find(cit => cit.id === occupantId);
							if (citizen) {
								citizen.homeTileId = null;
								citizen.stayedThisDay = false;
							}
						}
					}
				} else if (tile.type === 'workplace' && tile.employees) {
					// Clear workplace employees
					tile.employees = [];
				}
				
				// Reset tile to empty land
				tile.type = 'empty';
				tile.ownerId = null;
				tile.value = DEFAULT_VALUES.empty.value;
				tile.baseValue = DEFAULT_VALUES.empty.value;
				tile.landValue = DEFAULT_VALUES.empty.value;
				tile.buildingValue = 0;
				tile.rent = 0;
				tile.level = 0;
				tile.markup = 0;
				tile.occupiedBy = null;
				tile.dailyCustomers = 0;
				tile.dailyProfit = 0;
				tile.missedRentStreak = 0;
				tile.closed = false;
				tile.dailyRentCollected = 0;
				tile.dailyMaintenancePaid = 0;
				tile.earnHistory = [];
				tile.heatmapValue = 1.0;
				tile.isListed = false;
				tile.askingPrice = 0;
				tile.units = 0;
				tile.maxUnits = 0;
				tile.unitRents = [];
				tile.unitOccupants = [];
				tile.employees = [];
				tile.builtDay = null;
				tile.lastUpgradedDay = null;
				
				results.demolished += 1;
				results.byType[type].demolished += 1;
			} else {
				// SEIZE: Transfer to city ownership
				tile.ownerId = 'natural';
				tile.isListed = true;
				tile.askingPrice = tile.value;
				
				results.seizedByCity += 1;
				results.byType[type].seized += 1;
				results.totalValue += tile.value || 0;
			}
		}
	}
	
	// Step 4: Remove player from game state
	removePlayerFromGameState(playerId, state);
	
	return results;
}

module.exports = {
	gameState,
	createGameState,
	initializeGameState,
	addPlayerToGameState,
	removePlayerFromGameState,
	getTileById,
	DEFAULT_VALUES,
	calculateResourceCounts,
	ALLOWANCE_MIN,
	ALLOWANCE_MAX,
	resetDailyStoreMetrics,
	updateHeatmap,
	updateMarketConditions,
	// Workplace constants
	WORKPLACE_BASE_CAPACITY,
	WORKPLACE_BASE_ALLOWANCE_CAP,
	WORKPLACE_ALLOWANCE_INCREASE,
	WORKPLACE_CAPACITY_PER_LEVEL,
	WORKPLACE_ALLOWANCE_CAP_PER_LEVEL,
	// City Hall exports
	CITY_HALL_TIERS,
	CITY_HALL_FOUNDATION_COST,
	getCityHallTier,
	getNextCityHallTier,
	getCityHallStatus,
	addPlayerIfNotExists,
	startTutorial,
	endTutorial,
	advanceTutorialStep,
	setTutorialGuidance,
	completeTutorialStep,
	// Bank loan system
	calculatePlayerNetWorth,
	isEligibleForLoan,
	getMaxBorrowAmount,
	calculateDailyInterestRate,
	calculateDailyInterest,
	isInForeclosure,
	// Persistent mode (inactivity seizure)
	seizeAbandonedPlayerAssets,
	updatePlayerActivity,
};


