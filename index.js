require('dotenv').config();
const express  = require('express');
const { ethers } = require('ethers');

const app  = express();
app.use(express.json());

const PORT            = process.env.PORT || 3000;
const ALCHEMY_API_KEY = process.env.ALCHEMY_API_KEY;
const PRIVATE_KEY     = process.env.PRIVATE_KEY;
const WEBHOOK_SECRET  = process.env.WEBHOOK_SECRET || '';

const RPC_URL = `https://base-sepolia.g.alchemy.com/v2/${ALCHEMY_API_KEY}`;

const JOBMANAGER_ADDRESS = '0x6B51090ED106616ddB52c20EE8Fb1F2306D7aF51';
const REPSCORE_ADDRESS   = '0x2Bcc43973B600f29E0Cd8Dc740B8b0c3043F08c3';

const JOBMANAGER_ABI = [
  'event FundsReleased(address indexed agent, uint256 amount, bytes32 indexed jobId)',
  'event JobEvaluated(bytes32 indexed jobId, address indexed agent, bool success)'
];

const REPSCORE_ABI = [
  'function updateRepScore(address agent, bool success) external'
];

const provider = new ethers.providers.JsonRpcProvider(RPC_URL);
const signer   = new ethers.Wallet(PRIVATE_KEY, provider);
const jobManager = new ethers.Contract(JOBMANAGER_ADDRESS, JOBMANAGER_ABI, provider);
const repScore   = new ethers.Contract(REPSCORE_ADDRESS, REPSCORE_ABI, signer);

async function updateScore(agent, success, label) {
  console.log(`\n${label} | Agent: ${agent} | Success: ${success}`);
  try {
    const tx = await repScore.updateRepScore(agent, success, { gasLimit: 200000 });
    console.log(`✅ tx sent: ${tx.hash}`);
    await tx.wait();
    console.log(`✅ confirmed`);
  } catch (err) {
    console.error(`❌ failed: ${err.message}`);
  }
}

app.post('/webhook', async (req, res) => {
  if (WEBHOOK_SECRET && req.headers['x-alchemy-signature'] !== WEBHOOK_SECRET) {
    return res.status(401).send('Unauthorized');
  }
  res.status(200).send('OK');

  const logs = req.body?.event?.data?.block?.logs || [];
  const iface = new ethers.utils.Interface(JOBMANAGER_ABI);

  for (const log of logs) {
    if (log.address?.toLowerCase() !== JOBMANAGER_ADDRESS.toLowerCase()) continue;
    try {
      const parsed = iface.parseLog({ topics: log.topics, data: log.data });
      if (parsed.name === 'JobEvaluated') {
        await updateScore(parsed.args.agent, parsed.args.success, '📋 JobEvaluated');
      }
      if (parsed.name === 'FundsReleased') {
        await updateScore(parsed.args.agent, true, '💸 FundsReleased');
      }
    } catch {}
  }
});

app.get('/', (req, res) => {
  res.json({ status: 'Jobber Man alive 👀', watching: JOBMANAGER_ADDRESS });
});

app.listen(PORT, () => {
  console.log(`🤖 Jobber Man running on port ${PORT}`);
  console.log(`📡 Watching: ${JOBMANAGER_ADDRESS}`);
});
