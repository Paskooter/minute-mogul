const { resetDailyStoreMetrics, ALLOWANCE_MIN, ALLOWANCE_MAX, updateHeatmap, updateMarketConditions, CITY_HALL_TIERS, getCityHallTier, getNextCityHallTier, getTileById, WORKPLACE_BASE_CAPACITY, WORKPLACE_BASE_ALLOWANCE_CAP, WORKPLACE_ALLOWANCE_INCREASE, WORKPLACE_CAPACITY_PER_LEVEL, WORKPLACE_ALLOWANCE_CAP_PER_LEVEL } = require('./gameState');

function getTile(r, c, gameState) {
	return gameState.grid?.[r]?.[c] || null;
}

function inBounds(r, c, gameState) {
	const gridSize = gameState.gridSize || 10;
	return r >= 0 && r < gridSize && c >= 0 && c < gridSize;
}

function ownsRow(ownerId, row, gameState) {
	const gridSize = gameState.gridSize || 10;
	for (let c = 0; c < gridSize; c += 1) {
		const t = getTile(row, c, gameState);
		if (!t || t.ownerId !== ownerId) return false;
	}
	return true;
}

function ownsCol(ownerId, col, gameState) {
	const gridSize = gameState.gridSize || 10;
	for (let r = 0; r < gridSize; r += 1) {
		const t = getTile(r, col, gameState);
		if (!t || t.ownerId !== ownerId) return false;
	}
	return true;
}

function ownsBlock2x2(ownerId, topLeftR, topLeftC, gameState) {
	if (!inBounds(topLeftR, topLeftC, gameState) || !inBounds(topLeftR + 1, topLeftC + 1, gameState)) return false;
	const cells = [
		getTile(topLeftR, topLeftC, gameState),
		getTile(topLeftR, topLeftC + 1, gameState),
		getTile(topLeftR + 1, topLeftC, gameState),
		getTile(topLeftR + 1, topLeftC + 1, gameState),
	];
	return cells.every((t) => t && t.ownerId === ownerId);
}

function hasAdjacentSameOwner(ownerId, r, c, gameState) {
	const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
	for (const [dr, dc] of dirs) {
		const nr = r + dr;
		const nc = c + dc;
		if (!inBounds(nr, nc, gameState)) continue;
		const n = getTile(nr, nc, gameState);
		if (n && n.ownerId === ownerId && ownerId && ownerId !== 'natural') return true;
	}
	return false;
}

function computeMonopolyInfo(r, c, gameState) {
	const t = getTile(r, c, gameState);
	if (!t || !t.ownerId || t.ownerId === 'natural') {
		return { multiplier: 1, adj: false, row: false, col: false, block: false };
	}
	const ownerId = t.ownerId;
	const adj = hasAdjacentSameOwner(ownerId, r, c, gameState);
	const row = ownsRow(ownerId, r, gameState);
	const col = ownsCol(ownerId, c, gameState);
	// tile can belong to any 2x2 containing it: test up to 4 top-lefts
	let block = false;
	for (let dr = -1; dr <= 0; dr += 1) {
		for (let dc = -1; dc <= 0; dc += 1) {
			if (ownsBlock2x2(ownerId, r + dr, c + dc, gameState)) {
				block = true;
				break;
			}
		}
		if (block) break;
	}

	let multiplier = 1;
	if (adj) multiplier *= 1.05; // adjacency bonus 5%
	if (row) multiplier *= 1.25; // district row 25%
	if (col) multiplier *= 1.25; // district col 25%
	if (block) multiplier *= 1.4; // 2x2 block 40%
	return { multiplier, adj, row, col, block };
}

function recomputeMonopolyFlags(gameState) {
	const gridSize = gameState.gridSize || 10;
	for (let r = 0; r < gridSize; r += 1) {
		for (let c = 0; c < gridSize; c += 1) {
			const info = computeMonopolyInfo(r, c, gameState);
			const t = getTile(r, c, gameState);
			if (!t) continue;
			t.bonusAdjacency = info.adj;
			t.bonusRow = info.row;
			t.bonusCol = info.col;
			t.bonusBlock = info.block;
		}
	}
}

/**
 * Assigns citizens to workplaces with permanent employment.
 * Citizens keep their jobs until they move away or the workplace is demolished.
 * Returns a map of citizenId -> { allowanceCap, allowanceIncrease }
 */
function assignCitizensToWorkplaces(gameState) {
	const gridSize = gameState.gridSize || 10;
	const jobAssignments = {}; // citizenId -> { allowanceCap, allowanceIncrease }
	const employedCitizens = new Set(); // Track who's already employed
	
	// Process each workplace
	for (let r = 0; r < gridSize; r++) {
		for (let c = 0; c < gridSize; c++) {
			const workplace = getTile(r, c, gameState);
			if (!workplace || workplace.type !== 'workplace' || !workplace.ownerId) continue;
			
			// Initialize employees array if missing
			if (!workplace.employees) {
				workplace.employees = [];
			}
			
			const level = workplace.level || 1;
			const capacity = WORKPLACE_BASE_CAPACITY + (level - 1) * WORKPLACE_CAPACITY_PER_LEVEL;
			const allowanceCap = WORKPLACE_BASE_ALLOWANCE_CAP + (level - 1) * WORKPLACE_ALLOWANCE_CAP_PER_LEVEL;
			const benefits = {
				allowanceCap,
				allowanceIncrease: WORKPLACE_ALLOWANCE_INCREASE
			};
			
			// Step 1: Validate current employees (remove homeless/invalid citizens)
			const validEmployees = [];
			for (const employeeId of workplace.employees) {
				const citizen = (gameState.citizens || []).find(c => c.id === employeeId);
				// Keep employee if they're still housed
				if (citizen && citizen.homeTileId) {
					validEmployees.push(employeeId);
					jobAssignments[employeeId] = benefits;
					employedCitizens.add(employeeId);
				}
			}
			workplace.employees = validEmployees;
			
			// Step 2: Fill empty job slots with closest unemployed citizens
			const openSlots = capacity - workplace.employees.length;
			if (openSlots > 0) {
				// Find unemployed housed citizens with distances
				const candidates = [];
				for (const citizen of gameState.citizens || []) {
					if (citizen.homeTileId && !employedCitizens.has(citizen.id)) {
						const [hr, hc] = citizen.homeTileId.split('-').map(x => Number(x));
						const distance = Math.abs(r - hr) + Math.abs(c - hc);
						if (distance <= (level <= 3 ? 2 : 3)) candidates.push({ citizen, distance });
					}
				}
				
				// Sort by distance (closest first) and hire up to openSlots
				candidates.sort((a, b) => a.distance - b.distance);
				const toHire = candidates.slice(0, openSlots);
				
				for (const { citizen } of toHire) {
					workplace.employees.push(citizen.id);
					jobAssignments[citizen.id] = benefits;
					employedCitizens.add(citizen.id);
				}
			}
		}
	}
	
	return jobAssignments;
}

/**
 * Get workplace benefits for a specific citizen.
 * Returns { allowanceCap, allowanceIncrease } if employed, or null if not.
 */
function getCitizenWorkplaceBenefits(citizenId, jobAssignments) {
	return jobAssignments[citizenId] || null;
}

function findContiguousHomeGroups(ownerId, gameState) {
	const gridSize = gameState.gridSize || 10;
	const visited = new Set();
	const groups = [];
	
	// Find all homes and apartments owned by this player
	const playerProperties = [];
	for (let r = 0; r < gridSize; r += 1) {
		for (let c = 0; c < gridSize; c += 1) {
			const tile = getTile(r, c, gameState);
			if (tile && (tile.type === 'home' || tile.type === 'apartment') && tile.ownerId === ownerId) {
				playerProperties.push({ r, c, tile });
			}
		}
	}
	
	// For each unvisited property, find its contiguous group using flood fill
	for (const property of playerProperties) {
		const key = `${property.r}-${property.c}`;
		if (!visited.has(key)) {
			const group = [];
			const stack = [property];

			while (stack.length > 0) {
				const current = stack.pop();
				const currentKey = `${current.r}-${current.c}`;

				if (visited.has(currentKey)) continue;
				visited.add(currentKey);
				group.push(current);

				// Check 4-directional neighbors
				const neighbors = [
					{ r: current.r - 1, c: current.c },
					{ r: current.r + 1, c: current.c },
					{ r: current.r, c: current.c - 1 },
					{ r: current.r, c: current.c + 1 }
				];

				for (const neighbor of neighbors) {
					if (neighbor.r >= 0 && neighbor.r < gridSize &&
						neighbor.c >= 0 && neighbor.c < gridSize) {
						const neighborTile = getTile(neighbor.r, neighbor.c, gameState);
						const neighborKey = `${neighbor.r}-${neighbor.c}`;

						if (neighborTile && (neighborTile.type === 'home' || neighborTile.type === 'apartment') &&
							neighborTile.ownerId === ownerId && !visited.has(neighborKey)) {
							stack.push({ r: neighbor.r, c: neighbor.c, tile: neighborTile });
						}
					}
				}
			}
			
			if (group.length > 0) {
				groups.push(group);
			}
		}
	}
	
	return groups;
}

function calculateHomeDesirabilityScore(homeR, homeC, homeTile, citizenAllowance, gameState, unitIndex = -1) {
	// Base quality score from home level
	const quality = (homeTile.level || 1) * 10;
	
	// Nearby store score (same logic as home-seeking)
	const gridSize = gameState.gridSize || 10;
	let nearbyStores = 0;
	for (let rr = Math.max(0, homeR - 3); rr <= Math.min(gridSize - 1, homeR + 3); rr += 1) {
		for (let cc = Math.max(0, homeC - 3); cc <= Math.min(gridSize - 1, homeC + 3); cc += 1) {
			const s = getTile(rr, cc, gameState);
			if (s && s.type === 'store' && s.ownerId && s.ownerId !== 'natural' && !s.closed) {
				const dist = Math.abs(rr - homeR) + Math.abs(cc - homeC);
				if (dist <= 3) {
					nearbyStores += (4 - dist) + (s.level || 1) * 2 - (s.markup || 0) / 20;
				}
			}
		}
	}
	
	// Calculate economic benefit (allowance remaining after rent)
	const { multiplier } = computeMonopolyInfo(homeR, homeC, gameState);
	let rentDue = Math.floor(unitIndex === -1 ? homeTile.rent : homeTile.unitRents[unitIndex] * multiplier);
	
	// Apply market conditions to rent
	if (gameState.marketConditions.housingCrisis) {
		rentDue = Math.floor(rentDue * 1.1);
	}
	if (gameState.currentEvent && gameState.currentEvent.type === 'recession') {
		rentDue = Math.floor(rentDue * 1.2);
	}
	
	const economicBenefit = citizenAllowance - rentDue;
	
	// Combined score: quality + nearby stores + economic benefit
	// Weight economic benefit heavily since that's the main reason to move
	return quality + nearbyStores + (economicBenefit * 2);
}

function evaluateHomeMoveOpportunity(citizen, currentCash, gameState) {
	const currentHomeId = citizen.homeTileId;
	if (!currentHomeId) return false; // Already homeless
	
	const [currentR, currentC] = currentHomeId.split('-').map(x => Number(x));
	const currentHome = getTile(currentR, currentC, gameState);
	if (!currentHome) return false;
	
	// Calculate current home's desirability with current allowance
	const currentScore = calculateHomeDesirabilityScore(currentR, currentC, currentHome, citizen.dailyAllowance, gameState);
	
	// Find all available alternative homes
	let bestAlternative = null;
	let bestScore = currentScore;
	const gridSize = gameState.gridSize || 10;
	
		for (let r = 0; r < gridSize; r += 1) {
			for (let c = 0; c < gridSize; c += 1) {
				const tile = getTile(r, c, gameState);
				// Ensure the home is truly vacant and not the citizen's current home
				if (tile && tile.type === 'home' && !tile.occupiedBy && tile.ownerId && tile.rent >= 10 && tile.id !== currentHomeId) {
				// Calculate this home's desirability with reset allowance (ALLOWANCE_MIN)
				const altScore = calculateHomeDesirabilityScore(r, c, tile, ALLOWANCE_MIN, gameState);

				// Only consider if significantly better (to account for disruption of moving)
				// Higher threshold for citizens with higher allowances (they have more to lose)
				const moveThreshold = 10 + Math.max(0, (citizen.dailyAllowance - ALLOWANCE_MIN) * 0.5);
				if (altScore > bestScore + moveThreshold) {
					bestScore = altScore;
					bestAlternative = { r, c, tile, score: altScore };
				}
			}

			// Check for apartment units
			if (tile && tile.type === 'apartment' && tile.ownerId && tile.id !== currentHomeId) {
				// Check each unit for availability
				for (let unitIndex = 0; unitIndex < tile.unitOccupants.length; unitIndex++) {
					if (!tile.unitOccupants[unitIndex] && tile.unitRents[unitIndex] >= 10) {
						// Calculate this apartment unit's desirability with reset allowance (ALLOWANCE_MIN)
						const unitRent = tile.unitRents[unitIndex];
						const altScore = calculateHomeDesirabilityScore(r, c, tile, ALLOWANCE_MIN, gameState, unitIndex);

						// Only consider if significantly better (to account for disruption of moving)
						// Higher threshold for citizens with higher allowances (they have more to lose)
						const moveThreshold = 10 + Math.max(0, (citizen.dailyAllowance - ALLOWANCE_MIN) * 0.5);
						if (altScore > bestScore + moveThreshold) {
							bestScore = altScore;
							bestAlternative = { r, c, tile, score: altScore, unitIndex, isApartment: true };
						}
					}
				}
			}
		}
	}
	
	if (bestAlternative) {
		// Double-check that the target home is still vacant (race condition protection)
		const targetTile = getTile(bestAlternative.r, bestAlternative.c, gameState);

		if (bestAlternative.isApartment) {
			// For apartments, check that the specific unit is still available
			if (!targetTile || targetTile.unitOccupants[bestAlternative.unitIndex]) {
				// Target unit was taken by another citizen, abort move
				if (citizen.id <= 'cit-3') {
					if (process.env.DEBUG === 'TRUE') console.log(`[Day ${gameState.day}] ${citizen.id}: Move aborted - target apartment unit ${bestAlternative.tile.id} #${bestAlternative.unitIndex} now occupied by ${targetTile?.unitOccupants[bestAlternative.unitIndex] || 'unknown'}`);
				}
				return false;
			}
		} else {
			// For regular homes, check that it's still available
			if (!targetTile || targetTile.occupiedBy) {
				// Target home was taken by another citizen, abort move
				if (citizen.id <= 'cit-3') {
					if (process.env.DEBUG === 'TRUE') console.log(`[Day ${gameState.day}] ${citizen.id}: Move aborted - target ${bestAlternative.tile.id} now occupied by ${targetTile?.occupiedBy || 'unknown'}`);
				}
				return false;
			}
		}

		// Make the move
		const oldHome = currentHome;
		const newHome = bestAlternative;

		// Clear old home
		if (oldHome.type === 'apartment') {
			// Find and clear the unit this citizen was occupying
			const oldUnitIndex = oldHome.unitOccupants.findIndex(occupant => occupant === citizen.id);
			if (oldUnitIndex !== -1) {
				oldHome.unitOccupants[oldUnitIndex] = null;
				oldHome.units -= 1; // Decrement unit count
			}
		} else {
			// Clear regular home
			if (oldHome.occupiedBy === citizen.id) {
				oldHome.occupiedBy = null;
			}
		}

		// Occupy new home
		citizen.homeTileId = `${newHome.r}-${newHome.c}`;
		citizen.stayedThisDay = false;

		if (bestAlternative.isApartment) {
			// Occupy specific apartment unit
			targetTile.unitOccupants[bestAlternative.unitIndex] = citizen.id;
			targetTile.units += 1; // Increment unit count
		} else {
			// Occupy regular home
			targetTile.occupiedBy = citizen.id; // Use the double-checked tile
		}

		// Reset allowance (fresh start)
		const oldAllowance = citizen.dailyAllowance;
		citizen.dailyAllowance = ALLOWANCE_MIN;

		// Debug: Log proactive moves
		if (citizen.id <= 'cit-3') {
			if (bestAlternative.isApartment) {
				if (process.env.DEBUG === 'TRUE') console.log(`[Day ${gameState.day}] ${citizen.id}: Proactive move ${currentHomeId} -> apartment unit ${targetTile.id} #${bestAlternative.unitIndex} (allowance reset: $${oldAllowance} -> $${ALLOWANCE_MIN}, score: ${currentScore} -> ${bestScore})`);
			} else {
				if (process.env.DEBUG === 'TRUE') console.log(`[Day ${gameState.day}] ${citizen.id}: Proactive move ${currentHomeId} -> ${targetTile.id} (allowance reset: $${oldAllowance} -> $${ALLOWANCE_MIN}, score: ${currentScore} -> ${bestScore})`);
			}
		}
		
		return true;
	}
	
	return false;
}

function processHomelessHousing(gameState) {
	// Process homeless citizens FIRST to give them priority for vacant homes
	for (const citizen of gameState.citizens || []) {
		if (!citizen.homeTileId) {
			let best = null;
			// Homeless citizens can only afford homes with rent ≤ ALLOWANCE_MIN ($20)
			const maxAffordableRent = ALLOWANCE_MIN;
			const gridSize = gameState.gridSize || 10;
			
			// Look for homes within affordable range
			for (let r = 0; r < gridSize; r += 1) {
				for (let c = 0; c < gridSize; c += 1) {
					const t = getTile(r, c, gameState);

					// Check for regular homes
					if (t && t.type === 'home' && !t.occupiedBy && t.ownerId && t.rent >= 10 && t.rent <= maxAffordableRent) {
						// Score = quality - rent + nearby store score
						const quality = (t.level || 1) * 10;
						let nearby = 0;
						for (let rr = Math.max(0, r - 3); rr <= Math.min(gridSize - 1, r + 3); rr += 1) {
							for (let cc = Math.max(0, c - 3); cc <= Math.min(gridSize - 1, c + 3); cc += 1) {
								const s = getTile(rr, cc, gameState);
								if (s && s.type === 'store' && s.ownerId && s.ownerId !== 'natural' && !s.closed) {
									const dist = Math.abs(rr - r) + Math.abs(cc - c);
									if (dist <= 3) {
										nearby += (4 - dist) + (s.level || 1) * 2 - (s.markup || 0) / 20;
									}
								}
							}
						}
						const score = quality - t.rent + nearby;
						if (!best || score > best.score) best = { id: `${r}-${c}`, t, score };
					}

					// Check for apartment units
					if (t && t.type === 'apartment' && t.ownerId) {
						// Check each unit for availability
						for (let unitIndex = 0; unitIndex < t.unitOccupants.length; unitIndex++) {
							const unitRent = t.unitRents[unitIndex];
							if (unitRent && !t.unitOccupants[unitIndex] && unitRent >= 10 && unitRent <= maxAffordableRent) {
								// Score = quality - rent + nearby store score (same as homes)
								const quality = (t.level || 1) * 10;
								let nearby = 0;
								for (let rr = Math.max(0, r - 3); rr <= Math.min(gridSize - 1, r + 3); rr += 1) {
									for (let cc = Math.max(0, c - 3); cc <= Math.min(gridSize - 1, c + 3); cc += 1) {
										const s = getTile(rr, cc, gameState);
										if (s && s.type === 'store' && s.ownerId && s.ownerId !== 'natural' && !s.closed) {
											const dist = Math.abs(rr - r) + Math.abs(cc - c);
											if (dist <= 3) {
												nearby += (4 - dist) + (s.level || 1) * 2 - (s.markup || 0) / 20;
											}
										}
									}
								}
								const score = quality - unitRent + nearby;

								if (!best || score > best.score) {
									best = { id: `${r}-${c}`, t, score, unitIndex, isApartment: true };
								}
							}
						}
					}
				}
			}
			
			if (best) {
				citizen.homeTileId = best.id;
				citizen.stayedThisDay = false;
				// Reset allowance when moving to any new home (fresh start)
				const oldAllowance = citizen.dailyAllowance;
				citizen.dailyAllowance = ALLOWANCE_MIN;

				if (best.isApartment) {
					// Assign to specific apartment unit
					best.t.unitOccupants[best.unitIndex] = citizen.id;
					best.t.units += 1; // Increment unit count
					// Debug: Log apartment housing
					if (citizen.id <= 'cit-3') {
						if (process.env.DEBUG === 'TRUE') console.log(`[Day ${gameState.day}] ${citizen.id}: Homeless -> apartment unit ${best.id} #${best.unitIndex} (rent: $${best.t.unitRents[best.unitIndex]}, allowance reset: $${oldAllowance} -> $${ALLOWANCE_MIN})`);
					}
				} else {
					// Assign to regular home
					best.t.occupiedBy = citizen.id;
					// Debug: Log regular home housing
					if (citizen.id <= 'cit-3') {
						if (process.env.DEBUG === 'TRUE') console.log(`[Day ${gameState.day}] ${citizen.id}: Homeless -> found home ${best.id} (rent: $${best.t.rent}, allowance reset: $${oldAllowance} -> $${ALLOWANCE_MIN})`);
					}
				}
			}
		}
	}
}

const TICK_MS = 60_000; // 1 minute

function processCityHallTiers(gameState) {
	if (!gameState.cityHall.exists) return;

	const currentTier = gameState.cityHall.currentTier;
	const nextTier = getNextCityHallTier(gameState);

	if (process.env.DEBUG === 'TRUE') console.log(`[GameLoop] City Hall check - Day ${gameState.day}: currentTier=${currentTier}, nextTier=${nextTier ? nextTier.id : 'none'}, totalContributions=${gameState.cityHall.totalContributions}`);

	if (!nextTier) {
		if (process.env.DEBUG === 'TRUE') console.log(`[GameLoop] City Hall already completed at tier ${currentTier}`);
		return; // Already fully completed
	}

	// Check if we've reached the goal for the next tier
	if (gameState.cityHall.totalContributions >= nextTier.goal) {
		// Upgrade to next tier!
		const previousTier = gameState.cityHall.currentTier;
		gameState.cityHall.currentTier = nextTier.id;
		gameState.cityHall.tierCompletedDays[nextTier.id] = gameState.day;

		// Track contributions used for this tier (for proper progress tracking)
		if (!gameState.cityHall.tierContributions) {
			gameState.cityHall.tierContributions = {};
		}
		gameState.cityHall.tierContributions[nextTier.id] = nextTier.goal;

		// Note: We don't reset totalContributions here to preserve player contribution history
		// The tier progression is now tracked properly via currentTier

		// Update citizen cap
		const currentCitizens = gameState.marketConditions.totalCitizens;
		const newCitizenCap = currentCitizens + nextTier.citizenIncrease;
		gameState.marketConditions.totalCitizens = newCitizenCap;

		// Add new citizens to the game
		const startingCitizenId = gameState.citizens.length;
		for (let i = 0; i < nextTier.citizenIncrease; i++) {
			gameState.citizens.push({
				id: `cit-${startingCitizenId + i + 1}`,
				dailyAllowance: ALLOWANCE_MIN,
				homeTileId: null,
				stayedThisDay: false,
				dailySpent: 0,
			});
		}

		// Update City Hall tile appearance
		const cityHallTile = getTileById(gameState.cityHall.tileId, gameState);
		if (cityHallTile) {
			if (nextTier.id === 1) {
				cityHallTile.type = 'city_hall_tier_1';
			} else {
				cityHallTile.type = `city_hall_tier_${nextTier.id}`;
			}
		}

		// Add action log entry
		gameState.actionLog.unshift({
			at: Date.now(),
			type: 'city_hall_tier_completed',
			tier: nextTier.id,
			tierName: nextTier.name,
			citizenIncrease: nextTier.citizenIncrease,
			newCitizenCap: newCitizenCap
		});

		if (process.env.DEBUG === 'TRUE') console.log(`[GameLoop] City Hall upgraded to Tier ${nextTier.id}: ${nextTier.name}! Citizen cap increased by ${nextTier.citizenIncrease} to ${newCitizenCap}. Previous tier was ${previousTier}.`);
	}
}

function startGameLoop(io, roomId, gameState, endGameCallback = null) {
	// Initialize next tick timestamp for client countdowns
	gameState.nextTickAt = Date.now() + TICK_MS;
	const interval = setInterval(() => processDayCycle(io, gameState, roomId, endGameCallback), TICK_MS);
	
	return interval;
}

function processDayCycle(io, gameState, roomId = null, endGameCallback = null) {
	gameState.day += 1;
	const numPlayers = Object.keys(gameState.players).length;
	const gridSize = gameState.gridSize || 10; // Get grid size for this game
	if (process.env.DEBUG === 'TRUE') console.log(`[GameLoop] Room ${roomId} Day ${gameState.day} — Players: ${numPlayers}`);

	// Check if game should end (max days reached)
	if (gameState.maxDays && gameState.day >= gameState.maxDays) {
		if (process.env.DEBUG === 'TRUE') console.log(`[GameLoop] Room ${roomId} reached max days (${gameState.maxDays}), ending game`);
		
	// Calculate final leaderboard before ending
	const scores = [];
	for (const pid of Object.keys(gameState.players)) {
		let propertyValue = 0;
		const gridSize = gameState.gridSize || 10;
		for (let r = 0; r < gridSize; r += 1) {
			for (let c = 0; c < gridSize; c += 1) {
					const t = getTile(r, c, gameState);
					if (t && t.ownerId === pid) propertyValue += (t.value || 0);
				}
			}
			const cash = gameState.players[pid].cash || 0;
			
			// Include City Hall contributions in net worth
			const cityHallContributions = gameState.cityHall?.contributors?.[pid]?.totalContributed || 0;
			
			scores.push({ 
				playerId: pid, 
				netWorth: cash + propertyValue + cityHallContributions, 
				cash, 
				propertyValue, 
				cityHallContributions,
				playerName: gameState.players[pid].name 
			});
		}
		scores.sort((a, b) => b.netWorth - a.netWorth);
		gameState.leaderboard = scores.slice(0, 20);
		
		// Send final state update before ending
		io.to(roomId).emit('gameStateUpdate', gameState);
		
		// Call the endGame callback to properly end the game
		if (endGameCallback) {
			endGameCallback();
		}
		return; // Stop processing this day cycle
	}

	// Set when the next tick will occur (for client countdown)
	gameState.nextTickAt = Date.now() + TICK_MS;

	// Reset per-day aggregates at the start of the day
	gameState.dailyEarnings = {};
			gameState.leaderboard = [];

	// Handle events lifecycle
	if (gameState.currentEvent && gameState.day > gameState.currentEvent.expiresDay) {
		gameState.currentEvent = null;
	}
	if (!gameState.currentEvent && gameState.day >= gameState.nextEventDay) {
		// roll a new event
		const roll = Math.random();
		if (roll < 0.25) {
			gameState.currentEvent = { type: 'boom', expiresDay: gameState.day + 3 };
			gameState.actionLog.unshift({ at: Date.now(), type: 'event', event: 'Economic Boom', duration: 3 });
		} else if (roll < 0.5) {
			gameState.currentEvent = { type: 'recession', expiresDay: gameState.day + 3 };
			gameState.actionLog.unshift({ at: Date.now(), type: 'event', event: 'Recession', duration: 3 });
		} else if (roll < 0.8) {
			// hotspot 2x2
			const rr = Math.max(0, Math.min(gridSize - 2, Math.floor(Math.random() * gridSize)));
			const cc = Math.max(0, Math.min(gridSize - 2, Math.floor(Math.random() * gridSize)));
			gameState.currentEvent = { type: 'hotspot', expiresDay: gameState.day + 5, params: { hotRow: rr, hotCol: cc } };
			gameState.actionLog.unshift({ at: Date.now(), type: 'event', event: 'Gentrification Hotspot', duration: 5, area: `${rr},${cc}` });
		} else {
			gameState.currentEvent = { type: 'tax', expiresDay: gameState.day };
			// apply tax immediately
			for (const pid of Object.keys(gameState.players)) {
				const p = gameState.players[pid];
				const tax = Math.floor((p.cash || 0) * 0.05);
				p.cash -= tax;
				gameState.dailyEarnings[pid] = gameState.dailyEarnings[pid] || { rent: 0, storeProfit: 0, storeCosts: 0, homeCosts: 0, total: 0 };
				gameState.dailyEarnings[pid].homeCosts = (gameState.dailyEarnings[pid].homeCosts || 0) + tax; // show as cost
			}
			gameState.actionLog.unshift({ at: Date.now(), type: 'event', event: 'Tax Day', rate: '5%' });
		}
		// schedule next event window
		const nextIn = 10 + Math.floor(Math.random() * 6); // 10-15
		gameState.nextEventDay = gameState.day + nextIn;
	}

			// Reset per-tile daily metrics
			for (let r = 0; r < gridSize; r += 1) {
					for (let c = 0; c < gridSize; c += 1) {
							const t = getTile(r, c, gameState);
							if (!t) continue;
							if (t.type === 'store') {
									t.dailyCustomers = 0;
									t.dailyProfit = 0;
							}
							if (t.type === 'home') {
									t.dailyRentCollected = 0;
									t.dailyMaintenancePaid = 0;
							}
					}
			}

	// PHASE 1: Process homeless citizens FIRST - they get priority for vacant homes
	processHomelessHousing(gameState);

	// PHASE 1.5: Assign citizens to workplaces based on capacity and proximity
	const jobAssignments = assignCitizensToWorkplaces(gameState);

	// PHASE 2: Process housed citizens (allowance, proactive moves, rent, shopping)
	for (const citizen of gameState.citizens || []) {
		// Skip economic activity for homeless citizens
		if (!citizen.homeTileId) {
			citizen.dailyAllowance = 0;
			citizen.dailySpent = 0;
			citizen.stayedThisDay = false;
			continue; // Skip all economic activity for homeless citizens
		}
		
		// collect allowance with simple cap growth if stayed PREVIOUS day
		// (stayedThisDay reflects previous day's success at this point)
		const oldAllowance = citizen.dailyAllowance;
		if (citizen.stayedThisDay) {
			// Check if citizen has a job at a workplace
			const workplaceBenefits = getCitizenWorkplaceBenefits(citizen.id, jobAssignments);
			let cap = ALLOWANCE_MAX;
			let inc = 1;
			
			if (workplaceBenefits) {
				cap = workplaceBenefits.allowanceCap;
				inc = workplaceBenefits.allowanceIncrease;
			}
			
			citizen.dailyAllowance = Math.min(cap, citizen.dailyAllowance + inc);
		} else {
			let base = ALLOWANCE_MIN;
			if (gameState.currentEvent && gameState.currentEvent.type === 'recession') {
				base = Math.max(0, base - 5);
			}
			citizen.dailyAllowance = Math.max(base, citizen.dailyAllowance);
		}
		
		// Debug: Log allowance changes for first few citizens
		/*if (citizen.id <= 'cit-3' && oldAllowance !== citizen.dailyAllowance) {
			if (process.env.DEBUG === 'TRUE') console.log(`[Day ${gameState.day}] ${citizen.id}: allowance ${oldAllowance} -> ${citizen.dailyAllowance} (stayed: ${citizen.stayedThisDay})`);
		}*/
		
		// Reset stayedThisDay for today's evaluation
		citizen.stayedThisDay = false;
		
		// Calculate daily spending money (allowance + temporary bonuses)
		let cash = citizen.dailyAllowance;
		
		// Economic boom: temporary +$10 spending money (doesn't increase base allowance)
		if (gameState.currentEvent && gameState.currentEvent.type === 'boom') {
			cash += 10;
		}
		
		// Proactive home shopping: check if citizen should move to a better home before paying rent
		if (citizen.homeTileId) {
			const shouldMove = evaluateHomeMoveOpportunity(citizen, cash, gameState);
			if (shouldMove) {
				// Recalculate cash after allowance reset
				cash = citizen.dailyAllowance; // This was reset in evaluateHomeMoveOpportunity
				if (gameState.currentEvent && gameState.currentEvent.type === 'boom') {
					cash += 10; // Reapply boom bonus
				}
			}
		}

		const startingCash = cash; // Track starting cash for spending calculation

		// pay rent if housed
		if (citizen.homeTileId) {
			const [r, c] = citizen.homeTileId.split('-').map((x) => Number(x));
			const tile = getTile(r, c, gameState);

			if (tile && tile.ownerId) {
				let rentDue = 0;
				let unitIndex = -1;

				if (tile.type === 'apartment') {
					// Find which unit this citizen is occupying
					unitIndex = tile.unitOccupants.findIndex(occupant => occupant === citizen.id);
					if (unitIndex !== -1) {
						rentDue = tile.unitRents[unitIndex];
					}
				} else if (tile.type === 'home') {
					// Regular home rent
					const { multiplier } = computeMonopolyInfo(r, c, gameState);
					rentDue = Math.floor(tile.rent * multiplier);
				}

				if (rentDue > 0) {
					// Housing crisis bonus: 10% rent bonus for all homes
					if (gameState.marketConditions.housingCrisis) {
						rentDue = Math.floor(rentDue * 1.1);
					}

					if (gameState.currentEvent && gameState.currentEvent.type === 'recession') {
						// rent harder to afford: effectively increases due by 20%
						rentDue = Math.floor(rentDue * 1.2);
					}

					if (cash >= rentDue) {
						cash -= rentDue;
						const owner = gameState.players[tile.ownerId];
						if (owner) owner.cash += rentDue;

						// track tile and player daily earnings (rent)
						tile.dailyRentCollected = (tile.dailyRentCollected || 0) + rentDue;
						if (owner) {
							gameState.dailyEarnings[owner.id] = gameState.dailyEarnings[owner.id] || { rent: 0, storeProfit: 0, storeCosts: 0, total: 0 };
							gameState.dailyEarnings[owner.id].rent += rentDue;
						}

						citizen.stayedThisDay = true;

						// Debug: Log successful rent payment
						if (citizen.id <= 'cit-3' && process.env.DEBUG === 'TRUE' && false) { //disabled
							if (tile.type === 'apartment') {
								console.log(`[Day ${gameState.day}] ${citizen.id}: Paid apartment rent $${rentDue} for unit #${unitIndex} (${tile.id})`);
							} else {
								console.log(`[Day ${gameState.day}] ${citizen.id}: Paid home rent $${rentDue} (${tile.id})`);
							}
						}
					} else {
						// evicted - cannot afford full rent
						if (tile.type === 'apartment') {
							// Clear apartment unit
							if (unitIndex !== -1) {
								tile.unitOccupants[unitIndex] = null;
								tile.units -= 1; // Decrement unit count
							}
						} else {
							// Clear regular home
							if (tile.occupiedBy === citizen.id) tile.occupiedBy = null;
						}

						citizen.homeTileId = null;
						citizen.stayedThisDay = false;
						// Reset allowance when evicted (lost their home)
						citizen.dailyAllowance = ALLOWANCE_MIN;

						// Debug: Log evictions
						if (citizen.id <= 'cit-3') {
							if (tile.type === 'apartment') {
								if (process.env.DEBUG === 'TRUE') console.log(`[Day ${gameState.day}] ${citizen.id}: Evicted from apartment unit #${unitIndex} - rent $${rentDue} too high (allowance reset to $${ALLOWANCE_MIN})`);
							} else {
								if (process.env.DEBUG === 'TRUE') console.log(`[Day ${gameState.day}] ${citizen.id}: Evicted - rent $${rentDue} too high (allowance reset to $${ALLOWANCE_MIN})`);
							}
						}
					}
				}
			}
		}

		// multi-store shopping: visit up to 3 attractive stores within radius 3
		if (cash > 0) {
			const basePos = citizen.homeTileId ? citizen.homeTileId.split('-').map((x) => Number(x)) : [Math.floor(gridSize / 2), Math.floor(gridSize / 2)];
			const candidates = [];
				for (let rr = 0; rr < gridSize; rr += 1) {
					for (let cc = 0; cc < gridSize; cc += 1) {
						const t = getTile(rr, cc, gameState);
					if (t && t.type === 'store' && t.ownerId && !t.closed) {
						const dist = Math.abs(basePos[0] - rr) + Math.abs(basePos[1] - cc);
						if (dist <= 3) {
							const capacity = 2 + (t.level || 1) * 2;
							if ((t.dailyCustomers || 0) < capacity) {
								const score = (4 - dist) + (t.level || 1) * 2 - (t.markup || 0) / 25;
								candidates.push({ r: rr, c: cc, t, score });
							}
						}
					}
					}
				}
			candidates.sort((a, b) => b.score - a.score);
			const visits = Math.min(3, candidates.length);
			if (visits > 0) {
				const top = candidates.slice(0, visits);
				const totalScore = top.reduce((sum, it) => sum + Math.max(1, it.score), 0);
				for (let i = 0; i < top.length && cash > 0; i += 1) {
					const sel = top[i];
					const info = computeMonopolyInfo(sel.r, sel.c, gameState);
					const owner = gameState.players[sel.t.ownerId];
					const share = Math.max(1, sel.score) / totalScore;
					const spend = Math.max(1, Math.floor(cash * share));
											let profitMultiplier = (1 + (sel.t.markup || 0) / 100) * info.multiplier;
											
											// Retail drought bonus: profit bonus when there aren't enough stores
											if (gameState.marketConditions.retailDrought) {
													profitMultiplier *= 1.2; // 20% profit bonus during retail drought
											}
											
											if (gameState.currentEvent && gameState.currentEvent.type === 'hotspot') {
													const { hotRow, hotCol } = gameState.currentEvent.params || {};
													if (typeof hotRow === 'number' && typeof hotCol === 'number') {
															if (sel.r >= hotRow && sel.r <= hotRow + 1 && sel.c >= hotCol && sel.c <= hotCol + 1) {
																	profitMultiplier *= 1.5;
															}
													}
											}
											const profit = Math.floor(spend * profitMultiplier);
					if (owner) owner.cash += profit;
					sel.t.dailyCustomers = (sel.t.dailyCustomers || 0) + 1;
					sel.t.dailyProfit = (sel.t.dailyProfit || 0) + profit;
					cash -= spend;
				}
			}
		}
		
		// Calculate and store total daily spending
		citizen.dailySpent = startingCash - cash;
	}

	// Homeless housing now handled at start of day (PHASE 1) for priority access

			// After shopping, apply home maintenance using group-based pricing, check store rent/closure, accumulate earnings & 7-day histories, and compute leaderboard
			const STORE_RENT = 5;
			const HOME_MAINT_BASE = 5; // Base cost for first home in group
			const HOME_MAINT_ADDITIONAL = 1; // Cost for each additional home in group
			
			// Calculate maintenance costs for each player's home groups and apartments
			const processedProperties = new Set();
			for (const playerId of Object.keys(gameState.players)) {
					const propertyGroups = findContiguousHomeGroups(playerId, gameState);
					const owner = gameState.players[playerId];

					for (const group of propertyGroups) {
							let groupMaintenanceCost = 0;
							let totalUnits = 0;

							// Calculate maintenance for each property in the group
							for (const property of group) {
								if (property.tile.type === 'apartment') {
									// Apartment maintenance: $15 base + $20 per level (since level 1 = $15 + $20 = $35, level 2 = $15 + $40 = $55, etc.)
									const apartmentMaintenance = 15 + (property.tile.level * 20);
									groupMaintenanceCost += apartmentMaintenance;
									totalUnits += property.tile.maxUnits || 0;

									// Record maintenance paid per apartment (for display purposes)
									property.tile.dailyMaintenancePaid = apartmentMaintenance;
								} else if (property.tile.type === 'home') {
									// Regular home maintenance (existing logic)
									groupMaintenanceCost += HOME_MAINT_BASE;
									totalUnits += 1; // Count as 1 unit for consistency

									// Record maintenance paid per home (for display purposes)
									property.tile.dailyMaintenancePaid = HOME_MAINT_BASE;
								}
								processedProperties.add(`${property.r}-${property.c}`);
							}

							// Apply group-based discount for contiguous properties (only for homes, not apartments)
							// Apartments don't get the group discount since they have fixed maintenance costs
							const homeCount = group.filter(p => p.tile.type === 'home').length;
							const apartmentCount = group.filter(p => p.tile.type === 'apartment').length;

							if (homeCount > 0) {
								// Apply group discount only to homes in the group
								const homeGroupMaintenance = HOME_MAINT_BASE + (homeCount - 1) * HOME_MAINT_ADDITIONAL;
								groupMaintenanceCost = (groupMaintenanceCost - (HOME_MAINT_BASE * homeCount)) + homeGroupMaintenance;
							}

							// Apply cost to player
							owner.cash -= groupMaintenanceCost;
							gameState.dailyEarnings[owner.id] = gameState.dailyEarnings[owner.id] || { rent: 0, storeProfit: 0, storeCosts: 0, homeCosts: 0, total: 0 };
							gameState.dailyEarnings[owner.id].homeCosts = (gameState.dailyEarnings[owner.id].homeCosts || 0) + groupMaintenanceCost;
					}
			}
			
			// Process any remaining properties (shouldn't happen with the new system, but safety check)
			for (let r = 0; r < gridSize; r += 1) {
					for (let c = 0; c < gridSize; c += 1) {
							const t = getTile(r, c, gameState);
							if (t && (t.type === 'home' || t.type === 'apartment') && t.ownerId && gameState.players[t.ownerId] && !processedProperties.has(`${r}-${c}`)) {
									// Fallback to individual maintenance
									const owner = gameState.players[t.ownerId];
									let maintenanceCost = 0;

									if (t.type === 'apartment') {
										maintenanceCost = 15 + (t.level * 20); // Same as group logic
									} else {
										maintenanceCost = HOME_MAINT_BASE;
									}

									owner.cash -= maintenanceCost;
									t.dailyMaintenancePaid = maintenanceCost;
									gameState.dailyEarnings[owner.id] = gameState.dailyEarnings[owner.id] || { rent: 0, storeProfit: 0, storeCosts: 0, homeCosts: 0, total: 0 };
									gameState.dailyEarnings[owner.id].homeCosts = (gameState.dailyEarnings[owner.id].homeCosts || 0) + maintenanceCost;
							}
					}
			}
			
			// Store rent/closure logic continues unchanged
			for (let r = 0; r < gridSize; r += 1) {
					for (let c = 0; c < gridSize; c += 1) {
							const t = getTile(r, c, gameState);
							if (t && t.type === 'store' && t.ownerId) {
									const owner = gameState.players[t.ownerId];
									const canPay = (t.dailyProfit || 0) >= STORE_RENT;
									if (canPay) {
											if (owner) {
												owner.cash += -STORE_RENT; // pay rent
												// track earnings: store profit and rent
											gameState.dailyEarnings[t.ownerId] = gameState.dailyEarnings[t.ownerId] || { rent: 0, storeProfit: 0, storeCosts: 0, homeCosts: 0, total: 0 };
												gameState.dailyEarnings[t.ownerId].storeProfit += (t.dailyProfit || 0);
												gameState.dailyEarnings[t.ownerId].storeCosts += STORE_RENT;
											}
											
											t.missedRentStreak = 0;
									} else {
											t.missedRentStreak = (t.missedRentStreak || 0) + 1;
											if (t.missedRentStreak >= 3) t.closed = true;
									}

									// push store net earnings to history (profit minus cost if paid)
									const net = (t.dailyProfit || 0) - (canPay ? STORE_RENT : 0);
									t.earnHistory = Array.isArray(t.earnHistory) ? t.earnHistory : [];
									t.earnHistory.push(net);
									if (t.earnHistory.length > 7) t.earnHistory.shift();

									// if city-owned store performs well, increase value to avoid undersell
									if (t.ownerId === 'natural') {
											const sum = t.earnHistory.reduce((s, v) => s + (Number(v) || 0), 0);
											const avg = t.earnHistory.length ? sum / t.earnHistory.length : 0;
											if (avg > 30) {
													// estimate fair value: base on avg earnings and level
													const estimated = Math.round(Math.min(2000, Math.max(350, avg * 12 + (t.level || 1) * 80)));
													if (estimated > t.value) t.value = estimated;
											}
									}
							}
					}
			}

			// push home and apartment rent earnings to history
			for (let r = 0; r < gridSize; r += 1) {
					for (let c = 0; c < gridSize; c += 1) {
							const t = getTile(r, c, gameState);
							if (t && (t.type === 'home' || t.type === 'apartment')) {
									const rentEarned = t.dailyRentCollected || 0;
									const net = rentEarned - (t.dailyMaintenancePaid || 0);
									t.earnHistory = Array.isArray(t.earnHistory) ? t.earnHistory : [];
									t.earnHistory.push(net);
									if (t.earnHistory.length > 7) t.earnHistory.shift();
							}
					}
			}

			// finalize player totals and compute leaderboard by net worth (cash + tile values)
			for (const pid of Object.keys(gameState.players)) {
					const e = gameState.dailyEarnings[pid] || { rent: 0, storeProfit: 0, storeCosts: 0, homeCosts: 0 };
					e.total = (e.rent || 0) + (e.storeProfit || 0) - (e.storeCosts || 0) - (e.homeCosts || 0);
					gameState.dailyEarnings[pid] = e;
			}
			const scores = [];
			for (const pid of Object.keys(gameState.players)) {
					let propertyValue = 0;
					for (let r = 0; r < gridSize; r += 1) {
							for (let c = 0; c < gridSize; c += 1) {
									const t = getTile(r, c, gameState);
									if (t && t.ownerId === pid) propertyValue += (t.value || 0);
							}
					}
					const cash = gameState.players[pid].cash || 0;
					
					// Include City Hall contributions in net worth
					const cityHallContributions = gameState.cityHall?.contributors?.[pid]?.totalContributed || 0;
					
					scores.push({ 
						playerId: pid, 
						netWorth: cash + propertyValue + cityHallContributions, 
						cash, 
						propertyValue,
						cityHallContributions
					});
			}
			scores.sort((a, b) => b.netWorth - a.netWorth);
			gameState.leaderboard = scores.slice(0, 20);

			// Update market conditions and property values
			updateMarketConditions(gameState);
			updateHeatmap(gameState);
			
			// Process City Hall tier progression
			processCityHallTiers(gameState);
			
	// Recompute monopoly flags for visuals
	recomputeMonopolyFlags(gameState);

	io.to(roomId).emit('gameStateUpdate', gameState);
}

function processDayCycleOld(gameState, roomId = null) {
	gameState.day += 1;
	const numPlayers = Object.keys(gameState.players).length;
	if (roomId) {
		if (process.env.DEBUG === 'TRUE') console.log(`[GameLoop] Room ${roomId} Day ${gameState.day} — Players: ${numPlayers}`);
	}

	// Set when the next tick will occur (for client countdown)
	gameState.nextTickAt = Date.now() + TICK_MS;

	// Reset per-day aggregates at the start of the day
	gameState.dailyEarnings = {};
    gameState.leaderboard = [];

	// Handle events lifecycle
	if (gameState.currentEvent && gameState.day > gameState.currentEvent.expiresDay) {
		gameState.currentEvent = null;
	}
	if (!gameState.currentEvent && gameState.day >= gameState.nextEventDay) {
		// roll a new event
		const roll = Math.random();
		if (roll < 0.25) {
			gameState.currentEvent = { type: 'boom', expiresDay: gameState.day + 3 };
			gameState.actionLog.unshift({ at: Date.now(), type: 'event', event: 'Economic Boom', duration: 3 });
		} else if (roll < 0.5) {
			gameState.currentEvent = { type: 'recession', expiresDay: gameState.day + 3 };
			gameState.actionLog.unshift({ at: Date.now(), type: 'event', event: 'Recession', duration: 3 });
		} else if (roll < 0.8) {
			// hotspot 2x2
			const rr = Math.max(0, Math.min(gridSize - 2, Math.floor(Math.random() * gridSize)));
			const cc = Math.max(0, Math.min(gridSize - 2, Math.floor(Math.random() * gridSize)));
			gameState.currentEvent = { type: 'hotspot', expiresDay: gameState.day + 5, params: { hotRow: rr, hotCol: cc } };
			gameState.actionLog.unshift({ at: Date.now(), type: 'event', event: 'Gentrification Hotspot', duration: 5, area: `${rr},${cc}` });
		} else {
			gameState.currentEvent = { type: 'tax', expiresDay: gameState.day };
			// apply tax immediately
			for (const pid of Object.keys(gameState.players)) {
				const p = gameState.players[pid];
				const tax = Math.floor((p.cash || 0) * 0.05);
				p.cash -= tax;
				gameState.dailyEarnings[pid] = gameState.dailyEarnings[pid] || { rent: 0, storeProfit: 0, storeCosts: 0, homeCosts: 0, total: 0 };
				gameState.dailyEarnings[pid].homeCosts = (gameState.dailyEarnings[pid].homeCosts || 0) + tax; // show as cost
			}
			gameState.actionLog.unshift({ at: Date.now(), type: 'event', event: 'Tax Day', rate: '5%' });
		}
		// schedule next event window
		const nextIn = 10 + Math.floor(Math.random() * 6); // 10-15
		gameState.nextEventDay = gameState.day + nextIn;
	}

    // Reset per-tile daily metrics
    for (let r = 0; r < gridSize; r += 1) {
        for (let c = 0; c < gridSize; c += 1) {
            const t = getTile(r, c, gameState);
            if (!t) continue;
            if (t.type === 'store') {
                t.dailyCustomers = 0;
                t.dailyProfit = 0;
            }
            if (t.type === 'home') {
                t.dailyRentCollected = 0;
                t.dailyMaintenancePaid = 0;
            }
        }
    }

	// PHASE 1: Process homeless citizens FIRST - they get priority for vacant homes
	processHomelessHousing(gameState);

	// PHASE 1.5: Assign citizens to workplaces based on capacity and proximity
	const jobAssignments = assignCitizensToWorkplaces(gameState);

	// PHASE 2: Process housed citizens (allowance, proactive moves, rent, shopping)
	for (const citizen of gameState.citizens || []) {
		// Skip economic activity for homeless citizens
		if (!citizen.homeTileId) {
			citizen.dailyAllowance = 0;
			citizen.dailySpent = 0;
			citizen.stayedThisDay = false;
			continue; // Skip all economic activity for homeless citizens
		}
		
		// collect allowance with simple cap growth if stayed PREVIOUS day
		// (stayedThisDay reflects previous day's success at this point)
		const oldAllowance = citizen.dailyAllowance;
		if (citizen.stayedThisDay) {
			// Check if citizen has a job at a workplace
			const workplaceBenefits = getCitizenWorkplaceBenefits(citizen.id, jobAssignments);
			let cap = ALLOWANCE_MAX;
			let inc = 1;
			
			if (workplaceBenefits) {
				cap = workplaceBenefits.allowanceCap;
				inc = workplaceBenefits.allowanceIncrease;
			}
			
			citizen.dailyAllowance = Math.min(cap, citizen.dailyAllowance + inc);
		} else {
			let base = ALLOWANCE_MIN;
			if (gameState.currentEvent && gameState.currentEvent.type === 'recession') {
				base = Math.max(0, base - 5);
			}
			citizen.dailyAllowance = Math.max(base, citizen.dailyAllowance);
		}
		
		// Debug: Log allowance changes for first few citizens
		/*if (citizen.id <= 'cit-3' && oldAllowance !== citizen.dailyAllowance) {
			if (process.env.DEBUG === 'TRUE') console.log(`[Day ${gameState.day}] ${citizen.id}: allowance ${oldAllowance} -> ${citizen.dailyAllowance} (stayed: ${citizen.stayedThisDay})`);
		}*/
		
		// Reset stayedThisDay for today's evaluation
		citizen.stayedThisDay = false;
		
		// Calculate daily spending money (allowance + temporary bonuses)
		let cash = citizen.dailyAllowance;
		
		// Economic boom: temporary +$10 spending money (doesn't increase base allowance)
		if (gameState.currentEvent && gameState.currentEvent.type === 'boom') {
			cash += 10;
		}
		
		// Proactive home shopping: check if citizen should move to a better home before paying rent
		if (citizen.homeTileId) {
			const shouldMove = evaluateHomeMoveOpportunity(citizen, cash, gameState);
			if (shouldMove) {
				// Recalculate cash after allowance reset
				cash = citizen.dailyAllowance; // This was reset in evaluateHomeMoveOpportunity
				if (gameState.currentEvent && gameState.currentEvent.type === 'boom') {
					cash += 10; // Reapply boom bonus
				}
			}
		}

		const startingCash = cash; // Track starting cash for spending calculation

		// pay rent if housed
		if (citizen.homeTileId) {
			const [r, c] = citizen.homeTileId.split('-').map((x) => Number(x));
			const tile = getTile(r, c, gameState);
			if (tile && (tile.type === 'home' || tile.type === 'apartment') && tile.ownerId) {
				const { multiplier } = computeMonopolyInfo(r, c, gameState);
                let rentDue = Math.floor(tile.type === 'home' ? tile.rent : tile.unitRents[tile.unitOccupants.findIndex(occupant => occupant === citizen.id)] * multiplier);
                
                // Housing crisis bonus: 10% rent bonus for all homes
                if (gameState.marketConditions.housingCrisis) {
                    rentDue = Math.floor(rentDue * 1.1);
                }
                
                if (gameState.currentEvent && gameState.currentEvent.type === 'recession') {
                    // rent harder to afford: effectively increases due by 20%
                    rentDue = Math.floor(rentDue * 1.2);
                }
                if (cash >= rentDue) {
					cash -= rentDue;
					const owner = gameState.players[tile.ownerId];
					if (owner) owner.cash += rentDue;
					// track tile and player daily earnings (rent)
					tile.dailyRentCollected = (tile.dailyRentCollected || 0) + rentDue;
                    if (owner) {
                        gameState.dailyEarnings[owner.id] = gameState.dailyEarnings[owner.id] || { rent: 0, storeProfit: 0, storeCosts: 0, homeCosts: 0, total: 0 };
                        gameState.dailyEarnings[owner.id].rent += rentDue;
                    }
					citizen.stayedThisDay = true;
				} else {
					// evicted - cannot afford full rent
					if (tile.occupiedBy === citizen.id) tile.occupiedBy = null;
					citizen.homeTileId = null;
					citizen.stayedThisDay = false;
					// Reset allowance when evicted (lost their home)
					citizen.dailyAllowance = ALLOWANCE_MIN;
					// Debug: Log evictions
					if (citizen.id <= 'cit-3') {
						if (process.env.DEBUG === 'TRUE') console.log(`[Day ${gameState.day}] ${citizen.id}: Evicted - rent $${rentDue} too high (allowance reset to $${ALLOWANCE_MIN})`);
					}
				}
			}
		}

		// multi-store shopping: visit up to 3 attractive stores within radius 3
		if (cash > 0) {
			const basePos = citizen.homeTileId ? citizen.homeTileId.split('-').map((x) => Number(x)) : [Math.floor(gridSize / 2), Math.floor(gridSize / 2)];
			const candidates = [];
				for (let rr = 0; rr < gridSize; rr += 1) {
					for (let cc = 0; cc < gridSize; cc += 1) {
						const t = getTile(rr, cc, gameState);
					if (t && t.type === 'store' && t.ownerId && !t.closed) {
						const dist = Math.abs(basePos[0] - rr) + Math.abs(basePos[1] - cc);
						if (dist <= 3) {
							const capacity = 2 + (t.level || 1) * 2;
							if ((t.dailyCustomers || 0) < capacity) {
								const score = (4 - dist) + (t.level || 1) * 2 - (t.markup || 0) / 25;
								candidates.push({ r: rr, c: cc, t, score });
							}
						}
					}
					}
				}
			candidates.sort((a, b) => b.score - a.score);
			const visits = Math.min(3, candidates.length);
			if (visits > 0) {
				const top = candidates.slice(0, visits);
				const totalScore = top.reduce((sum, it) => sum + Math.max(1, it.score), 0);
				for (let i = 0; i < top.length && cash > 0; i += 1) {
					const sel = top[i];
					const info = computeMonopolyInfo(sel.r, sel.c, gameState);
					const owner = gameState.players[sel.t.ownerId];
					const share = Math.max(1, sel.score) / totalScore;
					const spend = Math.max(1, Math.floor(cash * share));
                    let profitMultiplier = (1 + (sel.t.markup || 0) / 100) * info.multiplier;
                    
                    // Retail drought bonus: profit bonus when there aren't enough stores
                    if (gameState.marketConditions.retailDrought) {
                        profitMultiplier *= 1.2; // 20% profit bonus during retail drought
                    }
                    
                    if (gameState.currentEvent && gameState.currentEvent.type === 'hotspot') {
                        const { hotRow, hotCol } = gameState.currentEvent.params || {};
                        if (typeof hotRow === 'number' && typeof hotCol === 'number') {
                            if (sel.r >= hotRow && sel.r <= hotRow + 1 && sel.c >= hotCol && sel.c <= hotCol + 1) {
                                profitMultiplier *= 1.5;
                            }
                        }
                    }
                    const profit = Math.floor(spend * profitMultiplier);
					if (owner) owner.cash += profit;
					sel.t.dailyCustomers = (sel.t.dailyCustomers || 0) + 1;
					sel.t.dailyProfit = (sel.t.dailyProfit || 0) + profit;
					cash -= spend;
				}
			}
		}
		
		// Calculate and store total daily spending
		citizen.dailySpent = startingCash - cash;
	}

	// Homeless housing now handled at start of day (PHASE 1) for priority access

    // After shopping, apply home maintenance using group-based pricing, check store rent/closure, accumulate earnings & 7-day histories, and compute leaderboard
    const STORE_RENT = 5;
    const HOME_MAINT_BASE = 5; // Base cost for first home in group
    const HOME_MAINT_ADDITIONAL = 1; // Cost for each additional home in group
    
    // Calculate maintenance costs for each player's home groups
    const processedHomes = new Set();
    for (const playerId of Object.keys(gameState.players)) {
        const homeGroups = findContiguousHomeGroups(playerId, gameState);
        const owner = gameState.players[playerId];
        
        for (const group of homeGroups) {
            // Group cost: $5 for first home + $1 for each additional home
            const groupMaintenanceCost = HOME_MAINT_BASE + (group.length - 1) * HOME_MAINT_ADDITIONAL;
            const costPerHome = group.length > 0 ? groupMaintenanceCost / group.length : 0;
            
            // Apply cost to player and track per tile
            owner.cash -= groupMaintenanceCost;
            gameState.dailyEarnings[owner.id] = gameState.dailyEarnings[owner.id] || { rent: 0, storeProfit: 0, storeCosts: 0, homeCosts: 0, total: 0 };
            gameState.dailyEarnings[owner.id].homeCosts = (gameState.dailyEarnings[owner.id].homeCosts || 0) + groupMaintenanceCost;
            
            // Record maintenance paid per tile (for display purposes)
            for (const home of group) {
                home.tile.dailyMaintenancePaid = costPerHome;
                processedHomes.add(`${home.r}-${home.c}`);
            }
        }
    }
    
    // Process any remaining homes (shouldn't happen with the new system, but safety check)
    for (let r = 0; r < gridSize; r += 1) {
        for (let c = 0; c < gridSize; c += 1) {
            const t = getTile(r, c, gameState);
            if (t && t.type === 'home' && t.ownerId && gameState.players[t.ownerId] && !processedHomes.has(`${r}-${c}`)) {
                // Fallback to individual maintenance (isolated home)
                const owner = gameState.players[t.ownerId];
                owner.cash -= HOME_MAINT_BASE;
                t.dailyMaintenancePaid = HOME_MAINT_BASE;
                gameState.dailyEarnings[owner.id] = gameState.dailyEarnings[owner.id] || { rent: 0, storeProfit: 0, storeCosts: 0, homeCosts: 0, total: 0 };
                gameState.dailyEarnings[owner.id].homeCosts = (gameState.dailyEarnings[owner.id].homeCosts || 0) + HOME_MAINT_BASE;
            }
        }
    }
    
    // Store rent/closure logic continues unchanged
    for (let r = 0; r < gridSize; r += 1) {
        for (let c = 0; c < gridSize; c += 1) {
            const t = getTile(r, c, gameState);
            if (t && t.type === 'store' && t.ownerId) {
                const owner = gameState.players[t.ownerId];
                const canPay = (t.dailyProfit || 0) >= STORE_RENT;
                if (canPay) {
										  if (owner) {
												owner.cash += -STORE_RENT; // pay rent
											  // track earnings: store profit and rent
                    gameState.dailyEarnings[t.ownerId] = gameState.dailyEarnings[t.ownerId] || { rent: 0, storeProfit: 0, storeCosts: 0, homeCosts: 0, total: 0 };
                      gameState.dailyEarnings[t.ownerId].storeProfit += (t.dailyProfit || 0);
                      gameState.dailyEarnings[t.ownerId].storeCosts += STORE_RENT;
											}
                    
                    t.missedRentStreak = 0;
                } else {
                    t.missedRentStreak = (t.missedRentStreak || 0) + 1;
                    if (t.missedRentStreak >= 3) t.closed = true;
                }

                // push store net earnings to history (profit minus cost if paid)
                const net = (t.dailyProfit || 0) - (canPay ? STORE_RENT : 0);
                t.earnHistory = Array.isArray(t.earnHistory) ? t.earnHistory : [];
                t.earnHistory.push(net);
                if (t.earnHistory.length > 7) t.earnHistory.shift();

                // if city-owned store performs well, increase value to avoid undersell
                if (t.ownerId === 'natural') {
                    const sum = t.earnHistory.reduce((s, v) => s + (Number(v) || 0), 0);
                    const avg = t.earnHistory.length ? sum / t.earnHistory.length : 0;
                    if (avg > 30) {
                        // estimate fair value: base on avg earnings and level
                        const estimated = Math.round(Math.min(2000, Math.max(350, avg * 12 + (t.level || 1) * 80)));
                        if (estimated > t.value) t.value = estimated;
                    }
                }
            }
        }
    }

    // push home rent earnings to history
    for (let r = 0; r < gridSize; r += 1) {
        for (let c = 0; c < gridSize; c += 1) {
            const t = getTile(r, c, gameState);
            if (t && t.type === 'home') {
                const rentEarned = t.dailyRentCollected || 0;
                const net = rentEarned - (t.dailyMaintenancePaid || 0);
                t.earnHistory = Array.isArray(t.earnHistory) ? t.earnHistory : [];
                t.earnHistory.push(net);
                if (t.earnHistory.length > 7) t.earnHistory.shift();
            }
        }
    }

    // finalize player totals and compute leaderboard by net worth (cash + tile values)
    for (const pid of Object.keys(gameState.players)) {
        const e = gameState.dailyEarnings[pid] || { rent: 0, storeProfit: 0, storeCosts: 0, homeCosts: 0 };
        e.total = (e.rent || 0) + (e.storeProfit || 0) - (e.storeCosts || 0) - (e.homeCosts || 0);
        gameState.dailyEarnings[pid] = e;
    }
    const scores = [];
    for (const pid of Object.keys(gameState.players)) {
        let propertyValue = 0;
        for (let r = 0; r < gridSize; r += 1) {
            for (let c = 0; c < gridSize; c += 1) {
                const t = getTile(r, c, gameState);
                if (t && t.ownerId === pid) propertyValue += (t.value || 0);
            }
        }
        const cash = gameState.players[pid].cash || 0;
        
        // Include City Hall contributions in net worth
        const cityHallContributions = gameState.cityHall?.contributors?.[pid]?.totalContributed || 0;
        
        scores.push({ 
            playerId: pid, 
            netWorth: cash + propertyValue + cityHallContributions, 
            cash, 
            propertyValue,
            cityHallContributions
        });
    }
    scores.sort((a, b) => b.netWorth - a.netWorth);
    gameState.leaderboard = scores.slice(0, 20);

    // Update market conditions and property values
    updateMarketConditions(gameState);
    updateHeatmap(gameState);
    
    // Process City Hall tier progression
    processCityHallTiers(gameState);
    
	// Recompute monopoly flags for visuals
	recomputeMonopolyFlags(gameState);
}

module.exports = {
	startGameLoop,
	processDayCycle,
};


