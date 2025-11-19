**Middleware MEV-Protection Infrastructure

(Private RPC → MEV Auction → Rebate Contract on Sepolia)**

This project is a middleware backend + smart contract system designed to intercept incoming Ethereum transactions, run an MEV auction, and distribute rebates to users using an on-chain RebateVault smart contract deployed on the Sepolia testnet.

🚀 What This Project Does
1️⃣ User sends a transaction → Your backend intercepts it

Your backend runs on a custom endpoint such as:

POST /rpc


Users/wallets can point their RPC to your server instead of Infura/Alchemy.

2️⃣ Middleware runs an internal MEV auction

When a transaction arrives:

Searchers/bots can bid to include the transaction in a private bundle.

You select the highest bidder.

Winning bid = MEV revenue.

Auction logic lives in:

backend/src/auctionManager.ts

3️⃣ Winner pays MEV → Backend forwards rebate to the smart contract

Your contract, RebateVault.sol, stores MEV credits for each user (LP / trader / protocol).

Backend calls:

recordRebate(lpAddress, mevAmount)


or

depositMEV(lpAddress, amount)


On Sepolia, the backend uses a signer from .env to broadcast the rebate transaction.

4️⃣ User or LP can later claim their MEV

Your contract exposes:

function claim() external

🔧 Smart Contract (Deployed on Sepolia)
RebateVault.sol

Stores MEV credits for each user.

Allows users to claim accumulated rebates.

Written in Solidity 0.8.20+.

Add your contract address here:

REBATE_CONTRACT_ADDRESS = "0x...."

🛠️ Backend (Node + TypeScript)
Features

Express server

CORS enabled

Ethers.js v6

Transaction interception

Auction system

Interaction with deployed contract



Install dependencies
npm install

compile and run 

npx tsc
npm start
