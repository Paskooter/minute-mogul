### Minute Mogul – Game Mechanics Reference

This document describes all core mechanics implemented in the backend simulation and state, based on `game/gameState.js` and `game/gameLoop.js`.

---

### World Model

- Grid
  - Size: 10×10.
  - Each cell is a Tile with:
    - id: `${row}-${col}`
    - ownerId: `null` (unowned), `'natural'` (city), or a playerId
    - type: `empty` | `home` | `store` | `workplace`
    - value: current purchase price (dynamic)
    - baseValue: nominal baseline before multipliers
    - level: upgrade level (0+)
    - rent (homes), markup (stores)
    - occupiedBy: citizenId for homes
    - closed: store closure flag
    - missedRentStreak: days a store failed to cover operating cost
    - daily metrics (reset every day):
      - dailyCustomers, dailyProfit (stores)
      - dailyRentCollected (homes)
      - dailyMaintenancePaid (homes)
    - earnHistory: last 7 days’ net earnings used for analytics and dynamic value
    - heatmapValue, lastValueUpdate: dynamic value multipliers

- Default costs
  - empty: $50
  - home: $100 (rent defaults to $10)
  - store: $300 (operates with `markup`, op. cost $5/day)
  - workplace: $200

- Ownership
  - City-owned tiles (`ownerId: 'natural'`) are operational (earnings/rent flow to no one) and purchasable by players for current `value`.

---

### Citizens

- Population: 30 citizens
- State per citizen: `{ id, dailyAllowance, homeTileId, stayedThisDay }`
- Allowance rules (evaluated daily):
  - If housed and not evicted during the day:
    - Increase allowance by +1 (capped at $50)
    - Workplace buff: If the home is within Manhattan radius ≤2 of any `workplace`, increase by +2 and cap at $75
    - Economic Boom event: temporary +$10 spending money (doesn't affect base allowance)
  - If not staying housed, allowance is floored to minimum (base $20; Recession event lowers the floor by $5 to minimum 0)

---

### Events (every 10–15 days)

- Economic Boom (3 days)
  - Citizens gain temporary +$10 spending money per day (doesn't permanently increase allowance).

- Recession (3 days)
  - Base allowance floor −$5.
  - Rent due becomes 20% harder to afford (+20% applied to rent payments).

- Gentrification Hotspot (5 days)
  - Random 2×2 area selected; stores inside earn +50% income.

- Tax Day (instant – 1 day)
  - All players pay 5% tax on current cash (counted as a daily cost).

Scheduling: When no event is active and the day reaches `nextEventDay`, a new event is rolled and `nextEventDay` is advanced by another 10–15 days.

---

### Market Conditions & Heatmap (Dynamic Values)

- Market Conditions (derived daily):
  - Homeless rate = homeless citizens ÷ total citizens
  - `housingCrisis`: homeless rate > 30%
    - Rent earned gets +10% bonus applied to due before collection
  - `retailDrought`: citizens per open store > 8
    - Store profits gain a +20% multiplier

- Heatmap & Value Model (per tile):
  - `heatmapValue` multiplier based on:
    - Level bonuses (+30% per level above 1)
    - Store profitability (avg net > 20 ⇒ +40%; > 10 ⇒ +20%; < 0 ⇒ −20%); closed stores reduce value
    - Home occupancy and earnings (occupied ⇒ +20%, high rent ⇒ up to +30%)
    - Neighborhood influences (nearby high-level buildings, successful stores, occupied homes, workplaces near homes)
    - Empty land gets speculative bonus in developed areas; housing crisis increases value of land
  - Tile `value` set to `round(baseValue × heatmapValue)` with type-specific minimums (home ≥100, store ≥300, workplace ≥200)
  - Heatmap trend: `rising` / `falling` / `stable` based on ±5% change threshold

---

### Daily Cycle (every 60 seconds)

1) Day start
   - `day += 1`, `nextTickAt = now + 60s`
   - Reset `dailyEarnings`, `leaderboard`
   - Manage events lifecycle (expire, schedule, apply Tax Day)
   - Reset per-tile metrics:
     - stores: `dailyCustomers = 0`, `dailyProfit = 0`
     - homes: `dailyRentCollected = 0`, `dailyMaintenancePaid = 0`

2) Citizen processing
   - Allowance update per rules above
   - Rent payment (if housed):
     - Monopoly multipliers (see below)
     - Market & events modifiers:
       - Housing crisis: +10% rent
       - Recession: +20% rent
     - If citizen has enough `cash`, pay owner and record earnings; else evict (clear `homeTileId` and home’s `occupiedBy`)

   - Shopping (if cash remains):
     - Candidate stores: within Manhattan radius ≤3, not closed, under capacity
       - Capacity per store: `2 + level×2`
     - Score = `(4 − distance) + level×2 − markup/25`
     - Choose up to 3 highest-scoring stores. Distribute citizen cash proportionally to store scores.
     - Profit multiplier = `(1 + markup%) × monopolyMultiplier × event/market boosts`
       - Hotspot stores: ×1.5
       - Retail drought: ×1.2
     - Owner cash increases by computed profit; store metrics recorded

3) Housing assignment (end-of-day)
   - Each homeless citizen searches for the best affordable home:
     - Score = `homeQuality − rent + nearbyStoreScore`
       - quality = `level × 10`
       - Nearby store score: within radius ≤3, higher level and closer increase score
     - If found, occupy the best-scoring home

4) Operating costs and closures
   - Home maintenance: group-based pricing system
     - Homes are grouped by contiguous adjacency (4-directional) for same owner
     - Each group costs: $5 (base) + $1 × (group_size - 1)
     - Examples: 1 isolated home = $5; 3 connected homes = $5 + $2 = $7 total
     - Multiple separate groups are charged independently
     - Recorded as daily `homeCosts` per player
   - Store operating cost: $5/day
     - If `dailyProfit` ≥ $5, cost is paid (recorded as `storeCosts`); else `missedRentStreak += 1`
     - After 3 missed days, the store closes (`closed = true`)

5) Analytics & leaderboard
   - Per-tile `earnHistory` updated (net per day)
   - Player `dailyEarnings[playerId] = rent + storeProfit − storeCosts − homeCosts`
   - Leaderboard = top 20 by net worth (`cash + sum(values of owned tiles)`)
   - Market conditions recomputed; heatmap and tile values updated; monopoly visuals recomputed

6) Broadcast
   - Emits `gameStateUpdate` (complete state) to clients

---

### Monopoly System (Ownership Bonuses)

- For a tile owned by a player:
  - Adjacency (any 4-neighborhood neighbor with same owner): +5%
  - Full row: +25%
  - Full column: +25%
  - Any 2×2 block owned: +40%

These multipliers are applied to rent due (homes) and profits (stores) before flows and records.

---

### Workplace Buff (Economic Engine Building)

- Type: `workplace`
- Effect on homes within Manhattan radius ≤2:
  - If citizen stays housed, next-day allowance increase is +2 instead of +1
  - Allowance cap increased from $50 to $75

---

### Player Economy

- Buying tiles
  - Allowed when `ownerId === null` or `'natural'`
  - Price = tile `value`

- Building
  - On owned `empty` tiles:
    - `home` ($100), `store` ($300), `workplace` ($200)
  - Sets level to 1 and initializes type-specific fields

- Upgrading
  - Applicable to `home` or `store` (not `empty`)
  - Cost: 80% of current `value`
  - Effects:
    - `level += 1`
    - `value *= 1.5`
    - For homes: `rent *= 1.3`

- Pricing controls
  - Homes: set `rent` (≥ $10)
  - Stores: set `markup` (0–100%)

- Store closures
  - Closed stores can be reopened for 25% of `value`

### Property Demolition and Sale

- Building Demolition
  - Any building (home, store, workplace) can be demolished for free
  - Demolition returns no money but converts the building to empty land
  - Occupants are evicted and become homeless
  
- Tile Sale to Bank
  - Only empty tiles can be sold to the bank
  - Players must demolish any buildings first before selling the tile
  - Selling to the bank gives 30% of the tile's base value
  - After sale, the tile becomes unowned and purchasable by anyone at market value

---

### Action Log & Earnings

- `actionLog` records actions and events with timestamps:
  - buy, build, setRent, setMarkup, upgrade, demolish, sellToBank, event entries
- `dailyEarnings[playerId]` accumulates per-day:
  - rent, storeProfit, storeCosts, homeCosts, total

---

### Initialization Details

- Grid and heatmap created with base defaults
- 20 `home` and 5 `store` tiles randomly placed as city-owned (`'natural'`); stores default `markup = 20%`
- Citizens created and pre-placed into the cheapest available homes
- First global event scheduled randomly for day 10–15

---

### Notable Formulas & Heuristics

- Shopping store score: `(4 − distance) + level×2 − markup/25`
- Weighted spend per visit: proportional to store score among top 3 candidates
- Store profit multiplier: `(1 + markup%) × monopolyMultiplier × event/market boosts`
- Rent due multiplier: `monopolyMultiplier × (1.10 if housingCrisis) × (1.20 if recession)`
- Tile value update: `round(baseValue × heatmapValue)` with caps per type

---

### Data Structures (Selected)

- gameState
  - day, nextEventDay, currentEvent
  - players: `{ [playerId]: { id, cash, color, name? } }`
  - grid: 2D tiles (see World Model)
  - citizens: list of `{ id, dailyAllowance, homeTileId, stayedThisDay }`
  - actionLog: chronological entries
  - dailyEarnings: aggregates per player per day
  - leaderboard: sorted list with net worth, cash, property value
  - marketConditions: dynamic boolean flags & counts
  - heatmap: 2D analytics layer for value trends and demand

---

### Home Maintenance Groups (Detailed)

The home maintenance system uses contiguous grouping to encourage strategic building placement:

- **Group Formation**: Homes owned by the same player that are adjacent (4-directional: up, down, left, right) form a maintenance group
- **Cost Structure**: 
  - First home in any group: $5 base cost
  - Each additional connected home: +$1
  - Formula: `$5 + ($1 × (homes_in_group - 1))`
- **Multiple Groups**: If a player owns homes in separate non-connected clusters, each cluster is charged independently
- **Examples**:
  - Single isolated home: $5/day
  - Two connected homes: $6/day total ($3/home average)
  - Four homes in a 2×2 square: $8/day total ($2/home average)
  - Two separate pairs of homes: $6 + $6 = $12/day total
- **Strategic Implications**: 
  - Building contiguous developments reduces per-home maintenance costs
  - Scattered individual homes are more expensive to maintain
  - Encourages neighborhood-style development patterns

---

### Extensibility Notes

- Event system supports new types by adding a branch at event roll and applying per-day/hour hooks.
- Heatmap/value model is modular via `calculateTileValueMultiplier` and `calculatePropertySuccessScore`.
- Market conditions enable global balancing knobs driven by simulation outcomes.


