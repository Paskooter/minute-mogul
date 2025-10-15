# Bank Loan System

## Overview

The Bank Loan System is a comprehensive financial feature that allows players to borrow money from a neutral "Bank" entity, enabling aggressive expansion strategies while introducing risk management elements to the game.

## Features

### 1. Eligibility & Borrowing Limits
- **Eligibility Requirement**: Players need a Net Worth of at least **$5,000** to access loans
- **Borrowing Limit**: Players can borrow up to **5% of their current Net Worth**
- **Dynamic Limit**: The borrowing limit automatically adjusts as the player's Net Worth changes
- **Net Worth Calculation (for loans)**: Cash + Property Value - Debt
  - **Note**: City Hall contributions are NOT included as they represent illiquid civic investments

### 2. User Interface
- **Bank Button**: Located in the header stats area (🏦 Bank button)
- **Debt Display**: A red stat card appears when the player has outstanding debt
- **Bank Modal**: 
  - Shows financial status (Net Worth, Current Debt, Max Borrow, Available to Borrow, Daily Interest Rate)
  - **Single Interactive Slider**: 
    - Range from $0 (debt-free) to maximum borrowing limit (5% of net worth)
    - Current position shows current debt level with a marker
    - Move left to repay debt, move right to borrow more
    - Live updates as you move the slider
  - **Live Statistics Display**:
    - Target Debt: Shows what your debt will be at current slider position
    - Interest Rate: Updates based on target debt utilization
    - Daily Interest: Shows projected daily interest payment
  - **Action Preview**: Shows what action will be taken (borrow/repay amount) with emoji indicator
  - **Smart Validation**: Button disabled if insufficient cash for repayment or no change selected
  - Displays eligibility requirements if net worth below $5,000

### 3. Loan Management Process
1. Click the "🏦 Bank" button in the header
2. View your financial status and available credit
3. Use the **single slider** to adjust your debt:
   - Move **left** to pay down debt (📉 repayment indicator)
   - Move **right** to borrow more (📈 borrowing indicator)
   - See live updates to interest rate and daily payment as you adjust
4. Review the action preview showing exact amount to borrow or repay
5. Click "Confirm" button to execute the transaction
6. Cash and debt update immediately

### 4. Dynamic Interest Rates
- **Interest Calculation**: Based on loan utilization (how much of your 5% limit you're using)
- **Rate Range**: 3% to 10% daily
  - **Low Utilization** (10% of limit): ~3% daily interest
  - **Full Utilization** (100% of limit): 10% daily interest
- **Formula**: Rate = 3% + (7% × utilization ratio)

### 5. Daily Interest Payments
- Interest is calculated and charged at the end of each in-game day
- Interest is **deducted from daily earnings first**
- If earnings don't cover interest:
  - Unpaid interest is **added to the principal debt**
  - This can lead to compound debt growth if not managed
- Interest payments are tracked in the daily earnings breakdown

### 6. Repayment
1. Open the Bank modal
2. Move the slider left toward $0 to reduce debt
3. Live preview shows:
   - How much you'll repay
   - New interest rate after repayment
   - Reduced daily interest payment
4. Click "Confirm" to process repayment
5. Can make partial or full repayments at any time (limited by available cash)

### 7. Debt Escalation & Foreclosure

#### Over-Limit Situation
- If Net Worth decreases and debt exceeds 5% of Net Worth:
  - Cannot borrow more funds
  - Can only repay debt
  - Interest continues to accrue

#### Foreclosure Trigger
- **Triggered when**: Total debt exceeds **10% of Net Worth**
- **Two-Step Process**:
  1. **Cash Seizure First**: Bank takes all available cash to pay down debt
     - If cash fully covers the debt, no properties are seized
     - Player receives "foreclosure_avoided" notification
     - Debt is cleared, but all cash is gone
  2. **Property Seizure (if needed)**: If debt remains after cash seizure:
     - Bank seizes player's properties starting with most valuable
     - Continues until total seized value covers remaining debt
     - Seized properties transfer to "The City" (natural ownership)
     - Properties are relisted on the market at current value
     - All debt is cleared after seizure
- **Consequences**: 
  - Best case: Loss of all cash reserves
  - Worst case: Loss of cash AND most valuable properties
  - Severe impact on market position and competitiveness

### 8. Net Worth Impact
- Debt is always factored as a **liability** in Net Worth calculations
- **Loan Formula**: `Net Worth = Cash + Property Value - Debt`
  - City Hall contributions are excluded (illiquid civic investments)
- **Leaderboard Formula**: `Net Worth = Cash + Property Value + City Hall Contributions - Debt`
  - City Hall contributions count for ranking purposes
- Players with high debt have lower Net Worth, even with substantial cash
- Loan eligibility and limits are based on liquid assets only

## Strategic Considerations

### Benefits of Borrowing
- **Aggressive Expansion**: Quickly acquire valuable properties
- **Competitive Advantage**: Outbid opponents on key tiles
- **Development**: Fund building upgrades and improvements
- **Market Opportunities**: Capitalize on undervalued properties

### Risks to Manage
- **Daily Interest Burden**: High interest can drain daily earnings
- **Compounding Debt**: Unpaid interest increases principal
- **Market Value Fluctuations**: Declining property values reduce Net Worth and increase foreclosure risk
- **Cash Reserves**: Maintaining liquid cash can prevent property seizure during foreclosure
- **Foreclosure**: 
  - Minimum penalty: Loss of all cash reserves
  - Maximum penalty: Loss of cash AND most valuable properties
  - Triggered when debt > 10% of net worth

### Best Practices
1. **Borrow Conservatively**: Don't max out your credit immediately
2. **Monitor Interest**: Keep an eye on your daily interest rate
3. **Maintain Earnings**: Ensure properties generate enough to cover interest
4. **Keep Cash Reserves**: Maintain liquid cash as a safety buffer against foreclosure
   - Cash can save your properties if debt spirals
   - Balance between investing in property and keeping emergency funds
5. **Repay Regularly**: Pay down debt when you have excess cash
6. **Watch Net Worth**: Keep debt well below the 10% foreclosure threshold
7. **Strategic Timing**: Borrow when you have a clear investment plan

## Technical Implementation

### Backend (Server-side)
- **Game State**: Added `debt` and `totalInterestPaid` to player objects
- **Helper Functions**: 
  - `calculatePlayerNetWorth()`: Computes true net worth including debt
  - `isEligibleForLoan()`: Checks $5,000 minimum requirement
  - `getMaxBorrowAmount()`: Calculates 5% borrowing limit
  - `calculateDailyInterestRate()`: Computes dynamic interest rate
  - `calculateDailyInterest()`: Determines daily interest payment
  - `isInForeclosure()`: Checks if debt exceeds 10% of Net Worth

### Daily Game Loop
- **Interest Processing**: Charges interest at end of each day
- **Foreclosure Processing**: Checks and executes foreclosures automatically
- **Property Seizure**: Transfers properties to city ownership
- **Action Logging**: Records loan events for player notification

### Socket Events
- `borrowLoan`: Client requests to borrow money
- `repayLoan`: Client requests to repay debt
- Real-time state updates broadcast to all players

### Frontend (Client-side)
- **Debt Display**: Shows current debt in header stats (when applicable)
- **Net Worth Updates**: Includes debt in calculations
- **Bank Modal**: Comprehensive loan management interface
- **Single Interactive Slider**: 
  - Unified control for borrowing and repayment
  - Live interest rate calculations
  - Current debt marker for visual reference
  - Real-time validation and action preview
- **Live Statistics**: Target debt, interest rate, and daily interest update as slider moves
- **Smart Button State**: Automatically enables/disables based on action validity
- **Visual Feedback**: Toast notifications, emoji indicators, and real-time updates

### Styling
- Modern, gradient-based design matching game aesthetic
- Responsive sliders with hover effects
- Color-coded sections (blue/purple for actions, red for debt, orange for warnings)
- Smooth animations and transitions

## Action Log Events
- **loan_borrow**: Records when player borrows money
- **loan_repay**: Records when player repays debt
- **foreclosure**: Records when bank seizes cash and/or properties
- **foreclosure_avoided**: Records when debt is cleared with cash alone (no property loss)

## Future Enhancement Ideas
1. **Grace Period**: 1-2 day warning before foreclosure
2. **Loan History**: Track total borrowed and repaid over time
3. **Credit Rating**: Player reputation affecting interest rates
4. **Loan Insurance**: Optional insurance against foreclosure
5. **Debt Consolidation**: Refinancing options
6. **Achievement System**: Badges for debt-free play or risky strategies

## Testing Recommendations
1. Test eligibility checks with various Net Worth values
2. Verify interest calculations at different utilization levels
3. Test foreclosure trigger at exactly 10% of Net Worth
4. Verify property seizure order (most valuable first)
5. Test edge cases (borrowing max, repaying full amount)
6. Test with declining property values
7. Verify Net Worth calculations include debt
8. Test UI responsiveness and slider behavior

---

**Implementation Status**: ✅ Complete
**Version**: 1.0
**Date**: October 14, 2025

