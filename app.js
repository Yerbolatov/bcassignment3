let provider = null;
let signer = null;
let contract = null;
let userAccount = null;
let transferEventListener = null;

console.log('✅ app.js loaded successfully');

const connectWalletBtn = document.getElementById('connectWallet');
const accountAddressEl = document.getElementById('accountAddress');
const networkNameEl = document.getElementById('networkName');
const connectionStatusEl = document.getElementById('connectionStatus');
const tokenInfoCardEl = document.getElementById('tokenInfoCard');
const balanceCardEl = document.getElementById('balanceCard');
const transferCardEl = document.getElementById('transferCard');
const historyCardEl = document.getElementById('historyCard');
const userBalanceEl = document.getElementById('userBalance');
const balanceSymbolEl = document.getElementById('balanceSymbol');
const transferFormEl = document.getElementById('transferForm');
const refreshBalanceBtn = document.getElementById('refreshBalance');
const loadingOverlayEl = document.getElementById('loadingOverlay');
const notificationEl = document.getElementById('notification');
const notificationMessageEl = document.getElementById('notificationMessage');
const closeNotificationBtn = document.getElementById('closeNotification');

async function init() {
    console.log('Initializing DApp...');
    
    hideLoading();
    
    try {
        if (typeof window.ethereum === 'undefined') {
            showNotification('Please install MetaMask to use this DApp!', 'error');
            return;
        }

        connectWalletBtn.addEventListener('click', connectWallet);
        transferFormEl.addEventListener('submit', handleTransfer);
        refreshBalanceBtn.addEventListener('click', updateBalance);
        closeNotificationBtn.addEventListener('click', hideNotification);

        window.ethereum.on('accountsChanged', handleAccountsChanged);
        
        window.ethereum.on('chainChanged', handleChainChanged);

        console.log('DApp initialized successfully!');
    } catch (error) {
        console.error('Initialization error:', error);
        hideLoading();
        alert('Error initializing DApp: ' + error.message);
    }
}

async function connectWallet() {
    try {
        showLoading('Connecting to wallet...');

        const accounts = await window.ethereum.request({ 
            method: 'eth_requestAccounts' 
        });

        if (accounts.length === 0) {
            throw new Error('No accounts found');
        }

        provider = new ethers.providers.Web3Provider(window.ethereum);
        signer = provider.getSigner();
        userAccount = accounts[0];

        contract = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);

        const network = await provider.getNetwork();
        
        accountAddressEl.textContent = formatAddress(userAccount);
        networkNameEl.textContent = network.name || `Chain ID: ${network.chainId}`;
        connectWalletBtn.textContent = 'Connected';
        connectWalletBtn.disabled = true;
        
        connectionStatusEl.classList.remove('hidden');
        tokenInfoCardEl.classList.remove('hidden');
        balanceCardEl.classList.remove('hidden');
        transferCardEl.classList.remove('hidden');
        historyCardEl.classList.remove('hidden');

        await loadTokenInfo();
        await updateBalance();
        
        setupTransferListener();

        hideLoading();
        showNotification('Wallet connected successfully!', 'success');

    } catch (error) {
        hideLoading();
        console.error('Error connecting wallet:', error);
        
        if (error.code === 4001) {
            showNotification('Connection rejected by user', 'warning');
        } else {
            showNotification(`Error: ${error.message}`, 'error');
        }
    }
}

async function loadTokenInfo() {
    try {
        console.log('📊 Loading token info from contract:', CONTRACT_ADDRESS);
        const [name, symbol, decimals, totalSupply] = await contract.getTokenInfo();
        
        console.log('Token info received:', { name, symbol, decimals: decimals.toString(), totalSupply: totalSupply.toString() });
        
        document.getElementById('tokenName').textContent = name;
        document.getElementById('tokenSymbol').textContent = symbol;
        document.getElementById('tokenDecimals').textContent = decimals;
        document.getElementById('tokenTotalSupply').textContent = 
            formatTokenAmount(totalSupply, decimals);
        
        balanceSymbolEl.textContent = symbol;

        window.TOKEN_DECIMALS = decimals;

    } catch (error) {
        console.error('Error loading token info:', error);
        showNotification('Failed to load token information: ' + error.message, 'error');
    }
}

async function updateBalance() {
    if (!contract || !userAccount) return;

    try {
        console.log('💰 Fetching balance for:', userAccount);
        const balance = await contract.balanceOf(userAccount);
        console.log('Balance received:', balance.toString());
        
        const decimals = window.TOKEN_DECIMALS || 18;
        
        userBalanceEl.textContent = formatTokenAmount(balance, decimals);
        
    } catch (error) {
        console.error('Error updating balance:', error);
        showNotification('Failed to update balance: ' + error.message, 'error');
    }
}

async function handleTransfer(e) {
    e.preventDefault();

    const recipient = document.getElementById('recipientAddress').value.trim();
    const amount = document.getElementById('transferAmount').value;

    if (!ethers.utils.isAddress(recipient)) {
        showNotification('Invalid recipient address', 'error');
        return;
    }

    if (!amount || parseFloat(amount) <= 0) {
        showNotification('Amount must be greater than 0', 'error');
        return;
    }

    try {
        showLoading('Processing transfer...');

        const decimals = window.TOKEN_DECIMALS || 18;
        const amountInWei = ethers.utils.parseUnits(amount, decimals);

        const tx = await contract.transfer(recipient, amountInWei);
        
        showLoading('Waiting for confirmation...');
        
        const receipt = await tx.wait();

        hideLoading();
        
        await updateBalance();

        transferFormEl.reset();

        showNotification(
            `Transfer successful! ${amount} tokens sent to ${formatAddress(recipient)}`,
            'success'
        );

        console.log('Transfer receipt:', receipt);

    } catch (error) {
        hideLoading();
        console.error('Transfer error:', error);

        if (error.code === 4001) {
            showNotification('Transaction rejected by user', 'warning');
        } else if (error.code === 'INSUFFICIENT_FUNDS') {
            showNotification('Insufficient funds for transaction', 'error');
        } else if (error.message.includes('Insufficient balance')) {
            showNotification('Insufficient token balance', 'error');
        } else {
            showNotification(`Transfer failed: ${error.message}`, 'error');
        }
    }
}

function setupTransferListener() {
    if (!contract) return;

    if (transferEventListener) {
        contract.off('Transfer', transferEventListener);
    }

    transferEventListener = async (from, to, amount, event) => {
        console.log('Transfer event detected:', { from, to, amount: amount.toString() });

        if (from.toLowerCase() === userAccount.toLowerCase() || 
            to.toLowerCase() === userAccount.toLowerCase()) {
            
            await updateBalance();

            addTransferToHistory(from, to, amount, event.transactionHash);
        }
    };

    contract.on('Transfer', transferEventListener);
    
    console.log('Transfer event listener setup complete');
}

function addTransferToHistory(from, to, amount, txHash) {
    const historyList = document.getElementById('transferHistory');
    
    const emptyState = historyList.querySelector('.empty-state');
    if (emptyState) {
        emptyState.remove();
    }

    const decimals = window.TOKEN_DECIMALS || 18;
    const formattedAmount = formatTokenAmount(amount, decimals);
    
    const isSent = from.toLowerCase() === userAccount.toLowerCase();
    const isReceived = to.toLowerCase() === userAccount.toLowerCase();
    
    let type = 'Transfer';
    let direction = '';
    
    if (isSent && !isReceived) {
        type = 'Sent';
        direction = 'sent';
    } else if (isReceived && !isSent) {
        type = 'Received';
        direction = 'received';
    }

    const historyItem = document.createElement('div');
    historyItem.className = `history-item ${direction}`;
    historyItem.innerHTML = `
        <div class="history-header">
            <span class="history-type">${type}</span>
            <span class="history-amount">${formattedAmount}</span>
        </div>
        <div class="history-details">
            <div>From: ${formatAddress(from)}</div>
            <div>To: ${formatAddress(to)}</div>
            <div>Tx: ${formatAddress(txHash)}</div>
            <div>Time: ${new Date().toLocaleString()}</div>
        </div>
    `;

    historyList.insertBefore(historyItem, historyList.firstChild);

    while (historyList.children.length > 10) {
        historyList.removeChild(historyList.lastChild);
    }
}

async function handleAccountsChanged(accounts) {
    console.log('Accounts changed:', accounts);
    
    if (accounts.length === 0) {
        disconnectWallet();
        showNotification('Wallet disconnected', 'warning');
    } else {
        location.reload();
    }
}

function handleChainChanged(chainId) {
    console.log('Chain changed:', chainId);
    location.reload();
}

function disconnectWallet() {
    provider = null;
    signer = null;
    contract = null;
    userAccount = null;
    
    if (transferEventListener) {
        contract?.off('Transfer', transferEventListener);
        transferEventListener = null;
    }

    connectWalletBtn.textContent = 'Connect Wallet';
    connectWalletBtn.disabled = false;
    
    connectionStatusEl.classList.add('hidden');
    tokenInfoCardEl.classList.add('hidden');
    balanceCardEl.classList.add('hidden');
    transferCardEl.classList.add('hidden');
    historyCardEl.classList.add('hidden');
}

function formatAddress(address) {
    if (!address) return '';
    return `${address.substring(0, 6)}...${address.substring(address.length - 4)}`;
}

function formatTokenAmount(amount, decimals) {
    const formatted = ethers.utils.formatUnits(amount, decimals);
    const num = parseFloat(formatted);
    
    return num.toLocaleString('en-US', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 4
    });
}

function showLoading(message = 'Loading...') {
    console.log('📊 showLoading called:', message);
    document.getElementById('loadingText').textContent = message;
    loadingOverlayEl.style.display = 'flex';
}

function hideLoading() {
    console.log('✅ hideLoading called');
    if (loadingOverlayEl) {
        loadingOverlayEl.style.display = 'none';
        console.log('Loading overlay hidden via style.display');
    } else {
        console.error('❌ loadingOverlayEl is null!');
    }
}

function showNotification(message, type = 'info') {
    notificationMessageEl.textContent = message;
    notificationEl.className = `notification ${type}`;
    notificationEl.classList.remove('hidden');

    setTimeout(hideNotification, 5000);
}

function hideNotification() {
    notificationEl.classList.add('hidden');
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
