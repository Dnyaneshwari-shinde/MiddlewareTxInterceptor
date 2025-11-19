import crypto from "crypto";

const SEARCHERS = [
    { id: "alpha-bot", skill: 1.0 },
    { id: "beta-bot", skill: 0.9 },
    { id: "gamma-bot", skill: 0.6 }
];

export async function runAuction(txInfo, timeoutMs = 300) {
    const bids = [];
    // Simulated delay
    await new Promise((resolve) => setTimeout(resolve, 10));
    for (const s of SEARCHERS) {
        const value = Number(txInfo.valueWei || 0);
        // simulate profit potential
        const profitPotential = Math.random() * value * s.skill;
        // bid ~ 20% to 80% of profit
        const bidAmount = Math.floor(profitPotential * (0.2 + Math.random() * 0.6));
        console.log("bid amt", bidAmount);
        bids.push({
            searcherId: s.id,
            bid: bidAmount,
            meta: {
                estimatedProfit: profitPotential,
                nonce: crypto.randomBytes(4).toString("hex")
            }
        });
    }
    // determine highest bid
    const winner = bids.reduce((acc, b) => (b.bid > (acc?.bid ?? 0) ? b : acc), null);
    return { winner, bids };
}
