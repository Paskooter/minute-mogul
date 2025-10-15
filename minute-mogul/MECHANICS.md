### Minute Mogul – Game Mechanics Reference

This document describes all core mechanics implemented in the backend simulation and state, based on `game/gameState.js` and `game/gameLoop.js`.

---

### World Model

- Grid
  - Size: 10×10.
  - Each cell is a Tile with:
    - id: `${row}-${col}`
    - ownerId: `null` (unowned), `'natural'` (city), or a playerId
    - type: `empty` | `home` | `store` | `workplace` | `apartment`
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
    - earnHistory: last 7 days' net earnings used for analytics and dynamic value
    - heatmapValue, lastValueUpdate: dynamic value multipliers
    - Apartment-specific fields:
      - units: current number of occupied units
      - maxUnits: maximum units for current level
      - unitRents: array of rent amounts for each unit
      - unitOccupants: array of citizenIds occupying each unit

- Default costs
  - empty: $50
  - home: $100 (rent defaults to $10)
  - store: $300 (operates with `markup`, op. cost $5/day)
  - workplace: $750
  - apartment: $2500 (base cost, rent handled per unit)

- Ownership
  - City-owned tiles (`ownerId: 'natural'`) are operational (earnings/rent flow to no one) and purchasable by players for current `value`.

---

### Citizens

- Population: 30 citizens (for 10×10 grid)
- State per citizen: `{ id, dailyAllowance, homeTileId, stayedThisDay, dailySpent }`
- Allowance rules (evaluated daily):
  - If housed and not evicted during the day:
    - Base increase: +$1 (capped at $50)
    - Workplace employment: If the citizen is assigned to a workplace job slot (based on capacity and proximity):
      - Allowance increase: +$2 per day (constant at all workplace levels)
      - Allowance cap: varies by workplace level (Level 1: $60, Level 5: $100)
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

2) **Homeless housing assignment** (priority phase)
   - Process homeless citizens FIRST to give them priority for vacant homes
   - Each homeless citizen searches for the best affordable home:
     - Score = `homeQuality − rent + nearbyStoreScore`
       - quality = `level × 10`
       - Nearby store score: within radius ≤3, higher level and closer increase score
     - If found, occupy the best-scoring home (reset allowance to minimum)

3) **Job assignment phase**
   - Assign housed citizens to workplace job slots based on capacity and proximity
   - Citizens are assigned to the closest available workplace within range (level ≤3: 2-tile radius, level >3: 3-tile radius)

4) **Housed citizen processing**
   - Allowance update per rules above (with workplace employment bonuses if assigned)
   - Rent payment (if housed):
     - Monopoly multipliers (see below)
     - Market & events modifiers:
       - Housing crisis: +10% rent
       - Recession: +20% rent
     - If citizen has enough `cash`, pay owner and record earnings; else evict (clear `homeTileId` and home's `occupiedBy`)

   - Shopping (if cash remains):
     - Candidate stores: within Manhattan radius ≤3, not closed, under capacity
       - Capacity per store: `2 + level×2`
     - Score = `(4 − distance) + level×2 − markup/25`
     - Choose up to 3 highest-scoring stores. Distribute citizen cash proportionally to store scores.
     - Profit multiplier = `(1 + markup%) × monopolyMultiplier × event/market boosts`
       - Hotspot stores: ×1.5
       - Retail drought: ×1.2
     - Owner cash increases by computed profit; store metrics recorded

5) **Operating costs and closures**
   - Home maintenance: group-based pricing system
     - Homes are grouped by contiguous adjacency (4-directional) for same owner
     - Each group costs: $5 (base) + $1 × (group_size - 1)
     - Examples: 1 isolated home = $5; 3 connected homes = $5 + $2 = $7 total
     - Multiple separate groups are charged independently
     - Recorded as daily `homeCosts` per player
   - Store operating cost: $5/day
     - If `dailyProfit` ≥ $5, cost is paid (recorded as `storeCosts`); else `missedRentStreak += 1`
     - After 3 missed days, the store closes (`closed = true`)

6) **Analytics & leaderboard**
   - Per-tile `earnHistory` updated (net per day)
   - Player `dailyEarnings[playerId] = rent + storeProfit − storeCosts − homeCosts`
   - Leaderboard = top 20 by net worth (`cash + sum(values of owned tiles) + city hall contributions`)
   - Market conditions recomputed; heatmap and tile values updated; monopoly visuals recomputed

7) **Broadcast**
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

### Workplace System (Capacity-Based Employment)

- Type: `workplace`
- Build Cost: $750
- Upgradeable: Yes (Level 1-5)

**Job Assignment Mechanics:**
- Each workplace has a limited capacity of "job slots"
- At the start of each day, citizens are assigned to workplaces based on:
  - Workplace capacity (how many jobs are available)
  - Proximity (Manhattan distance from citizen's home to workplace)
  - Closest citizens get priority up to the workplace's capacity
- Citizens without job assignments receive base allowance increases only

**Level Progression:**

| Level | Capacity | Allowance Cap | Daily Increase | Upgrade Cost |
|-------|----------|---------------|----------------|--------------|
| 1     | 4 jobs   | $60          | +$2            | $750 (build) |
| 2     | 5 jobs   | $70          | +$2            | $1,000       |
| 3     | 6 jobs   | $80          | +$2            | $2,000       |
| 4     | 7 jobs   | $90          | +$2            | $4,000       |
| 5     | 8 jobs   | $100         | +$2            | $8,000       |

**Key Features:**
- Each level adds +1 job slot capacity
- Each level adds +$10 to the allowance cap for employed citizens
- Daily allowance increase remains constant at +$2 for all levels
- Upgrade costs scale exponentially (doubles each level)
- Multiple workplaces can exist, each with independent job slots
- Citizens can only be employed at one workplace at a time

---

### Apartment System

- **Type**: `apartment`
- **Build Cost**: $2500 (base cost)
- **Upgradeable**: Yes (Level 1-5)
- **Unit-based housing**: Each apartment provides multiple housing units

**Level Progression:**

| Level | Max Units | Daily Maintenance | Upgrade Cost |
|-------|-----------|------------------|--------------|
| 1     | 2 units   | $35 ($15 base + $20) | $2500 (build) |
| 2     | 3 units   | $55 ($15 base + $40) | 80% of assessed value |
| 3     | 4 units   | $75 ($15 base + $60) | 80% of assessed value |
| 4     | 5 units   | $95 ($15 base + $80) | 80% of assessed value |
| 5     | 6 units   | $115 ($15 base + $100) | 80% of assessed value |

**Key Features:**
- Each unit can be rented individually with separate rent amounts
- Citizens occupy specific units within the apartment
- Each upgrade adds 1 additional unit capacity
- Fixed maintenance costs per level (doesn't benefit from home grouping system)
- Units are occupied/evicted individually

---

### Marketplace System

- **Property Listing**: Players can list owned properties for sale to other players
  - Set asking price when listing (minimum $1)
  - Listed properties show in marketplace for other players to browse
  - Players cannot buy their own listed properties

- **Property Purchase**: Players can buy listed properties from other players
  - Pay the asking price to the seller
  - Ownership transfers immediately
  - Any occupants are evicted and become homeless (reset to minimum allowance)

- **Unlisting**: Players can remove their properties from the marketplace at any time

- **Market Dynamics**: Properties bought through marketplace bypass normal purchase mechanics and go directly to the new owner

---

### Civic Standing System

- **Earning Civic Standing**: Players gain civic standing through:
  - City Hall contributions: 1 point per $100 contributed
  - City Hall foundation: +50 points for initial dedication

- **Benefits**: Higher civic standing provides:
  - Upgrade cost discounts:
    - 100+ standing: 5% discount on upgrades
    - 500+ standing: 10% discount on upgrades

- **Display**: Civic standing is shown in player information and leaderboards

---

### City Hall System

- **Foundation**: Players can dedicate empty land to start City Hall construction
  - Cost: $1000 (foundation cost)
  - Grants +50 civic standing to founder
  - Converts tile to city-owned property

- **Construction Tiers**: City Hall progresses through 5 tiers by community contributions:

| Tier | Name                     | Monetary Goal | New / Total Citizens |
|------|--------------------------|---------------|-----------|----------|
| 1    | Lay Foundations          | $10,000       |    +5     |    35    |
| 2    | Raise Framing            | $25,000       |    +7     |    42    |
| 3    | Install Infrastructure   | $60,000       |    +8     |    50    |
| 4    | Grand Inauguration       | $150,000      |    +10    |    60    |
| 5    | Metropolis Project       | $400,000      |    +10    |    70    |

- **Contributions**: Any player can contribute funds to City Hall construction
  - Contributors earn civic standing (1 point per $100)
  - Contributions count toward net worth in leaderboards

- **Benefits**: Each tier increases the citizen population cap, allowing for more economic activity

---

### Tutorial System

- **Activation**: Players can start a tutorial mode in single-player tutorial rooms
- **Step-by-step guidance**: Interactive tutorial with highlighted UI elements and guidance text
- **Mechanics taught**:
  1. Buying a store and understanding cash management
  2. Buying empty land and building homes
  3. Dedicating land for City Hall construction
  4. Tutorial completion and transition to multiplayer

- **Restrictions**: Tutorial mode limits certain actions and highlights specific elements to guide learning
- **Completion**: Tutorial can be completed or players can continue playing in tutorial mode for practice

---

### Bank Loan System

- **Eligibility**: Players with net worth ≥ $5,000 can access bank loans
- **Borrowing Limit**: Up to 5% of current net worth (calculated as Cash + Property Value - Debt)
- **Interest Rates**: Dynamic 3-10% daily based on loan utilization
  - 3% for low utilization (≤10% of borrowing limit used)
  - 10% for full utilization (100% of borrowing limit used)
  - Scales linearly between these points
- **Daily Interest**: Charged at end of each day, deducted from daily earnings
- **Foreclosure Protection**: Bank first seizes available cash before properties
  - If debt > 10% of net worth, bank takes all cash to pay down debt
  - Only if cash insufficient, bank then seizes most valuable properties
  - Properties transferred to city ownership and relisted for sale
- **Net Worth Impact**: Debt reduces net worth for loan eligibility but not leaderboard ranking
  - Loan formula: Cash + Property Value - Debt
  - Leaderboard formula: Cash + Property Value + City Hall Contributions - Debt

---

### Player Economy

- Buying tiles
  - Allowed when `ownerId === null` or `'natural'`
  - Price = tile `value`

- Building
  - On owned `empty` tiles:
    - `home` ($100), `store` ($300), `workplace` ($750), `apartment` ($2500)
  - Sets level to 1 and initializes type-specific fields

- Upgrading
  - Applicable to `home`, `store`, `apartment`, and `workplace` (not `empty`)
  - Cost varies by building type:
    - Homes & Stores: 80% of current `value`
    - Apartments: 80% of assessed value (minimum thresholds per level)
    - Workplaces: Fixed exponential costs ($1k, $2k, $4k, $8k for levels 2-5)
  - Civic standing discounts:
    - 100+ civic standing: 5% discount on all upgrade costs
    - 500+ civic standing: 10% discount on all upgrade costs
  - Effects:
    - `level += 1`
    - `value *= 1.5` (homes, stores)
    - For homes: `rent *= 1.3`
    - For apartments: +1 unit capacity, +$20 daily maintenance
    - For workplaces: +1 job slot capacity, +$10 allowance cap

- Pricing controls
  - Homes: set `rent` (≥ $10)
  - Stores: set `markup` (0–100%)
  - Apartments: set `unitRents` for each unit individually (≥ $10 per unit)

- Store closures
  - Closed stores can be reopened for 25% of `value`

### Property Demolition and Sale

- Building Demolition
  - Any building (home, store, workplace, apartment) can be demolished for free
  - Demolition returns no money but converts the building to empty land
  - Occupants are evicted and become homeless (apartment units are cleared individually)
  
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
- 20 `home` and 5 `store` tiles randomly placed as city-owned (`'natural'`); stores default `markup = 20%` (apartments are not pre-placed, only built by players)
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


