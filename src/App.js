/*
Probo — Pari-mutuel Betting Simulator (Single-file React component)

How to use:
- This is a single React component you can drop into a Create React App / Vite + React project.
- It simulates a binary market (Yes / No) using pari-mutuel pools.
- Controls on the left let you configure: initial pools, number of bettors, bet size mode, fee%.
- "Run Simulation" will generate bettors (random or fixed shares) and place bets sequentially,
  updating the UI with price changes after each bet. At the end it resolves the market
  and shows payouts and platform fee.

Notes:
- This is client-side only (no Node server required). If you want Node+API integration later,
  I can adapt it to call your endpoints.
*/

import React, { useState } from "react";

export default function ProboSimulator() {
  // market state
  const [poolYes, setPoolYes] = useState(50);
  const [poolNo, setPoolNo] = useState(50);
  const [seed, setSeed] = useState(0.01);
  const [feePercent, setFeePercent] = useState(5);

  // bettors config
  const [numBettors, setNumBettors] = useState(50);
  const [betMode, setBetMode] = useState("fixed"); // fixed | random
  const [fixedBetAmount, setFixedBetAmount] = useState(10);
  const [randomMin, setRandomMin] = useState(1);
  const [randomMax, setRandomMax] = useState(50);
  const [bias, setBias] = useState(50); // percent chance a bettor picks YES

  // simulation state
  const [logs, setLogs] = useState([]);
  const [history, setHistory] = useState([]); // price history
  const [resolved, setResolved] = useState(false);
  const [winningSide, setWinningSide] = useState(null);
  const [payouts, setPayouts] = useState(null);

  const totalPool = () => poolYes + poolNo + seed;
  const priceYes = () => (poolYes + seed) / (poolYes + poolNo + seed * 2);
  const priceNo = () => (poolNo + seed) / (poolYes + poolNo + seed * 2);

  function resetSimulation() {
    setLogs([]);
    setHistory([]);
    setResolved(false);
    setWinningSide(null);
    setPayouts(null);
  }

  function placeBet(side, amount, bettorId) {
    // deduct amount from bettor (not tracked here); update pools
    if (side === "yes") {
      setPoolYes((p) => p + amount);
    } else {
      setPoolNo((p) => p + amount);
    }

    const newPriceYes =
      ((side === "yes" ? poolYes + amount : poolYes) + seed) /
      ((side === "yes" ? poolYes + amount : poolYes) +
        (side === "no" ? poolNo + amount : poolNo) +
        seed * 2);

    setHistory((h) => [
      ...h,
      {
        bettor: bettorId,
        side,
        amount,
        priceYes: +(newPriceYes * 100).toFixed(2),
        poolYes: +(side === "yes" ? poolYes + amount : poolYes).toFixed(2),
        poolNo: +(side === "no" ? poolNo + amount : poolNo).toFixed(2),
      },
    ]);

    setLogs((L) => [
      `#${bettorId} bet ${amount} on ${side.toUpperCase()} → new implied YES ${(
        newPriceYes * 100
      ).toFixed(2)}%`,
      ...L,
    ]);
  }

  function runSimulation() {
    resetSimulation();
    // seed pools + reset
    setPoolYes(seed);
    setPoolNo(seed);
    let localPoolYes = seed;
    let localPoolNo = seed;
    const newHistory = [];
    const newLogs = [];

    for (let i = 1; i <= numBettors; i++) {
      // decide side
      const pickYes = Math.random() * 100 < bias;
      const side = pickYes ? "yes" : "no";
      // decide amount
      let amount = fixedBetAmount;
      if (betMode === "random") {
        amount = Math.round(
          Math.random() * (randomMax - randomMin) + randomMin
        );
      }

      if (side === "yes") {
        localPoolYes += amount;
      } else {
        localPoolNo += amount;
      }

      const priceYesNow = localPoolYes / (localPoolYes + localPoolNo);

      newHistory.push({
        bettor: i,
        side,
        amount,
        priceYes: +(priceYesNow * 100).toFixed(2),
        poolYes: +localPoolYes.toFixed(2),
        poolNo: +localPoolNo.toFixed(2),
      });
      newLogs.push(
        `#${i} placed ${amount} on ${side.toUpperCase()} → YES ${(
          priceYesNow * 100
        ).toFixed(2)}%`
      );
    }

    // commit to React state once at end to avoid many re-renders
    setPoolYes(localPoolYes);
    setPoolNo(localPoolNo);
    setHistory(newHistory.reverse()); // show latest first
    setLogs(newLogs.reverse());
  }

  function resolveMarket(side) {
    setResolved(true);
    setWinningSide(side);

    const total = poolYes + poolNo;
    const fee = (feePercent / 100) * total;
    const distributable = total - fee;
    const winnersPool = side === "yes" ? poolYes : poolNo;

    // We'll compute payouts per-bettor by replaying history
    // Create a map: bettorId -> {side, amount}
    const bettors = {};
    for (let i = history.length - 1; i >= 0; i--) {
      const entry = history[i];
      // accumulate per-bettor on winning side
      if (!bettors[entry.bettor]) bettors[entry.bettor] = { yes: 0, no: 0 };
      bettors[entry.bettor][entry.side] += entry.amount;
    }

    const payoutsMap = {};
    if (winnersPool <= 0) {
      // edge case: no winners
      setPayouts({ fee, distributable, winnersPool, payouts: payoutsMap });
      return;
    }

    for (const [bettorId, amounts] of Object.entries(bettors)) {
      const stakeOnWinner = side === "yes" ? amounts.yes : amounts.no;
      if (stakeOnWinner > 0) {
        const payout = distributable * (stakeOnWinner / winnersPool);
        payoutsMap[bettorId] = +payout.toFixed(2);
      } else {
        payoutsMap[bettorId] = 0;
      }
    }

    setPayouts({
      fee: +fee.toFixed(2),
      distributable: +distributable.toFixed(2),
      winnersPool: +winnersPool.toFixed(2),
      payouts: payoutsMap,
    });
  }

  // quick helpers for UI
  const displayPriceYes = () => {
    const denom = poolYes + poolNo;
    if (denom <= 0) return "50.00";
    return ((poolYes / denom) * 100).toFixed(2);
  };

  return (
    <div className="p-6 font-sans max-w-6xl mx-auto">
      <h1 className="text-2xl font-bold mb-4">Probo — Pari-mutuel Simulator</h1>

      <div className="grid grid-cols-3 gap-6">
        {/* Config column */}
        <div className="col-span-1 bg-white p-4 rounded shadow">
          <h2 className="font-semibold mb-2">Market / Pools</h2>
          <label className="block text-sm">Initial pool YES</label>
          <input
            type="number"
            value={poolYes}
            onChange={(e) => setPoolYes(Number(e.target.value))}
            className="w-full p-2 border rounded my-1"
          />
          <label className="block text-sm">Initial pool NO</label>
          <input
            type="number"
            value={poolNo}
            onChange={(e) => setPoolNo(Number(e.target.value))}
            className="w-full p-2 border rounded my-1"
          />
          <label className="block text-sm">Seed (tiny)</label>
          <input
            type="number"
            value={seed}
            onChange={(e) => setSeed(Number(e.target.value))}
            className="w-full p-2 border rounded my-1"
          />

          <h2 className="font-semibold mt-4 mb-2">Fees & Settlement</h2>
          <label className="block text-sm">Fee %</label>
          <input
            type="number"
            value={feePercent}
            onChange={(e) => setFeePercent(Number(e.target.value))}
            className="w-full p-2 border rounded my-1"
          />

          <h2 className="font-semibold mt-4 mb-2">Bettors</h2>
          <label className="block text-sm">Number of simulated bettors</label>
          <input
            type="number"
            value={numBettors}
            onChange={(e) => setNumBettors(Number(e.target.value))}
            className="w-full p-2 border rounded my-1"
          />

          <label className="block text-sm mt-2">Bet mode</label>
          <select
            value={betMode}
            onChange={(e) => setBetMode(e.target.value)}
            className="w-full p-2 border rounded my-1"
          >
            <option value="fixed">Fixed amount</option>
            <option value="random">Random amounts</option>
          </select>

          {betMode === "fixed" ? (
            <>
              <label className="block text-sm">Fixed bet amount</label>
              <input
                type="number"
                value={fixedBetAmount}
                onChange={(e) => setFixedBetAmount(Number(e.target.value))}
                className="w-full p-2 border rounded my-1"
              />
            </>
          ) : (
            <>
              <label className="block text-sm">Random min</label>
              <input
                type="number"
                value={randomMin}
                onChange={(e) => setRandomMin(Number(e.target.value))}
                className="w-full p-2 border rounded my-1"
              />
              <label className="block text-sm">Random max</label>
              <input
                type="number"
                value={randomMax}
                onChange={(e) => setRandomMax(Number(e.target.value))}
                className="w-full p-2 border rounded my-1"
              />
            </>
          )}

          <label className="block text-sm mt-2">
            Bias (% chance a bettor picks YES)
          </label>
          <input
            type="range"
            min="0"
            max="100"
            value={bias}
            onChange={(e) => setBias(Number(e.target.value))}
          />
          <div className="text-sm mb-2">Bias: {bias}% YES</div>

          <div className="flex gap-2 mt-4">
            <button
              onClick={runSimulation}
              className="px-3 py-2 bg-blue-600 text-white rounded"
            >
              Run Simulation
            </button>
            <button
              onClick={resetSimulation}
              className="px-3 py-2 bg-gray-200 rounded"
            >
              Reset View
            </button>
          </div>

          <div className="mt-4">
            <div className="text-sm">
              Current implied YES: <strong>{displayPriceYes()}%</strong>
            </div>
            <div className="text-sm">
              Pool YES: {poolYes.toFixed(2)} | Pool NO: {poolNo.toFixed(2)} |
              Total: {(poolYes + poolNo).toFixed(2)}
            </div>
          </div>

          <div className="mt-4">
            <h3 className="font-semibold">Resolve (admin)</h3>
            <div className="flex gap-2 mt-2">
              <button
                onClick={() => resolveMarket("yes")}
                className="px-3 py-2 bg-green-600 text-white rounded"
              >
                Resolve YES
              </button>
              <button
                onClick={() => resolveMarket("no")}
                className="px-3 py-2 bg-red-600 text-white rounded"
              >
                Resolve NO
              </button>
            </div>
          </div>
        </div>

        {/* Main view */}
        <div className="col-span-2 bg-white p-4 rounded shadow">
          <h2 className="font-semibold mb-2">Simulation Timeline</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <h3 className="font-medium mb-2">Recent Bets</h3>
              <div
                style={{ height: "320px" }}
                className="overflow-auto p-2 border rounded bg-gray-50"
              >
                {logs.length === 0 ? (
                  <div className="text-sm text-gray-500">
                    No bets yet — run simulation
                  </div>
                ) : (
                  logs.map((l, idx) => (
                    <div key={idx} className="text-sm py-1 border-b">
                      {l}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div>
              <h3 className="font-medium mb-2">Price History (latest first)</h3>
              <div
                style={{ height: "320px" }}
                className="overflow-auto p-2 border rounded bg-gray-50"
              >
                {history.length === 0 ? (
                  <div className="text-sm text-gray-500">No history</div>
                ) : (
                  history.map((h, idx) => (
                    <div key={idx} className="text-sm py-1 border-b">
                      #{h.bettor} — {h.side.toUpperCase()} — {h.amount} — YES{" "}
                      {h.priceYes}% (Y:{h.poolYes} N:{h.poolNo})
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="mt-4">
            <h3 className="font-semibold">Market Summary</h3>
            <div className="mt-2 text-sm">
              Implied YES: <strong>{displayPriceYes()}%</strong>
            </div>
            <div className="text-sm">
              Pool YES: {poolYes.toFixed(2)} | Pool NO: {poolNo.toFixed(2)} |
              Total: {(poolYes + poolNo).toFixed(2)}
            </div>
            {resolved && (
              <div className="mt-3 p-3 bg-gray-100 rounded">
                <div className="font-medium">
                  Resolved: {winningSide?.toUpperCase()}
                </div>
                <div className="text-sm">
                  Platform fee collected: {payouts?.fee}
                </div>
                <div className="text-sm">
                  Distributable to winners: {payouts?.distributable}
                </div>

                <h4 className="mt-2">Payouts (per simulated bettor)</h4>
                <div
                  style={{ maxHeight: "220px" }}
                  className="overflow-auto p-2 border rounded bg-white"
                >
                  {Object.keys(payouts?.payouts || {}).length === 0 ? (
                    <div className="text-sm text-gray-500">
                      No winners or no bets
                    </div>
                  ) : (
                    Object.entries(payouts.payouts).map(([id, val]) => (
                      <div key={id} className="text-sm py-1 border-b">
                        #{id} — {val}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
