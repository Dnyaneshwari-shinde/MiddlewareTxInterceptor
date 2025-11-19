import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { ethers } from "ethers";
import { runAuction } from "./src/auctionManager.js";


dotenv.config();
const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));


app.use((err, req, res, next) => {
    console.error("Error:", err.message);
    return res.status(500).json({ error: err.message });
});
// ------------------ CONFIG ------------------
const PUBLIC_RPC = process.env.PUBLIC_RPC;
const PRIVATE_RPC_PORT = parseInt(process.env.PORT || "8080");
const publicProvider = new ethers.JsonRpcProvider(PUBLIC_RPC);
const SERVER_SIGNER_PRIVATE_KEY = process.env.PRIVATE_KEY;
let REBATE_CONTRACT_ADDRESS = process.env.REBATE_CONTRACT_ADDRESS || "";
// ------------------ ABI ------------------
const rebateAbi = [
    "function recordRebate(bytes32 txHash, address user, address token, uint256 amount) payable",
];
// ------------------ SIGNER ------------------
let signer = null;
if (SERVER_SIGNER_PRIVATE_KEY) {
    signer = new ethers.Wallet(SERVER_SIGNER_PRIVATE_KEY, publicProvider);
}
else {
    try {
        signer = await publicProvider.getSigner();
    }
    catch (e) {
        console.warn("No explicit signer configured and provider.getSigner failed.");
        signer = null;
    }
}
// -----------------------------------------------------
//                RPC INTERCEPTOR
// -----------------------------------------------------
app.post("/rpc", async (req, res) => {
    const body = req.body;
    try {
        const method = body.method;
        // ================================================
        //         CASE A: eth_sendRawTransaction
        // ================================================
        if (method === "eth_sendRawTransaction") {
            const rawTxHex = body.params[0];
            const tx = ethers.Transaction.from(rawTxHex);
            const txSummary = {
                from: tx.from ?? "",
                to: tx.to ?? "",
                valueWei: tx.value?.toString() ?? "0",
                gasLimit: tx.gasLimit?.toString() ?? null,
                data: tx.data,
            };
            console.log("\n--- intercepted signed tx ---");
            console.log("from:", txSummary.from);
            console.log("to:", txSummary.to);
            console.log("value (ETH):", ethers.formatEther(tx.value ?? 0n));
            // Run auction
            const auctionResult = await runAuction(txSummary, 300);
            const winner = auctionResult.winner;
            let txHash;
            // ===== No winning bid → broadcast normally =====
            if (!winner || BigInt(winner.bid) === 0n) {
                console.log("No winning bids → broadcasting raw tx normally");
                const broadcast = await publicProvider.broadcastTransaction(rawTxHex);
                txHash = broadcast.hash;
            }
            else {
                // ===== Auction winner → forward & rebate =====
                console.log("Auction winner:", winner.searcherId, "bid:", winner.bid.toString());
                const broadcast = await publicProvider.broadcastTransaction(rawTxHex);
                txHash = broadcast.hash;
                console.log("Forwarded txHash:", txHash);
                // ---- Rebate logic ----
                if (REBATE_CONTRACT_ADDRESS && signer) {
                    try {
                        const rebateContract = new ethers.Contract(REBATE_CONTRACT_ADDRESS, rebateAbi, signer);
                        const txHashBytes = ethers.keccak256(ethers.toUtf8Bytes(txHash));
                        if (!rebateContract || !rebateContract.recordRebate) {
                            throw new Error("rebateContract.recordRebate is undefined");
                        }
                        const rebateTx = await rebateContract.recordRebate(txHashBytes, txSummary.from, ethers.ZeroAddress, winner.bid, { value: winner.bid });
                        console.log("Rebate sent:", rebateTx.hash);
                        await rebateTx.wait();
                        console.log("Rebate confirmed for:", txSummary.from);
                    }
                    catch (err) {
                        console.error("Error recording rebate:", err);
                    }
                }
            }
            return res.json({
                id: body.id,
                result: txHash,
                meta: {
                    auctionWinner: winner?.searcherId,
                    rebateWei: winner?.bid?.toString(),
                },
            });
        }
        // ================================================
        //         CASE B: eth_sendTransaction (unsigned)
        // ================================================
        if (method === "eth_sendTransaction") {
            if (!signer) {
                return res
                    .status(400)
                    .json({ error: "Backend signer not configured" });
            }
            const txObject = body.params[0];
            console.log("\n--- intercepted UNSIGNED tx ---");
            console.log(txObject);
            const sentTx = await signer.sendTransaction({
                to: txObject.to,
                value: txObject.value ?? 0,
                data: txObject.data ?? "0x",
                gasLimit: txObject.gas ?? undefined,
                gasPrice: txObject.gasPrice ?? undefined,
            });
            return res.json({
                jsonrpc: "2.0",
                id: body.id,
                result: sentTx.hash,
            });
        }
        // ================================================
        //            OTHER RPC → forward normally
        // ================================================
        const forward = await fetch(PUBLIC_RPC, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        });
        const json = await forward.json();
        return res.json(json);
    }
    catch (err) {
        console.error("RPC error:", err);
        return res.status(500).json({ error: String(err) });
    }
});
// ------------------ Health Check ------------------
app.get("/health", (req, res) => {
    return res.json({
        status: "ok",
        rebateContract: REBATE_CONTRACT_ADDRESS,
    });
});

app.listen(PRIVATE_RPC_PORT, () => {
    console.log(`Private RPC listening at http://localhost:${PRIVATE_RPC_PORT}/rpc`);
});
