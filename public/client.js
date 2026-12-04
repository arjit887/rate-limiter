// ═══════════════════════════════════════════════════════════════════════════
// RATE LIMITER DASHBOARD - CLIENT SCRIPT
// ═══════════════════════════════════════════════════════════════════════════

let requestLog = [];

// ═══════════════════════════════════════════════════════════════════════════
// INITIALIZE
// ═══════════════════════════════════════════════════════════════════════════

document.addEventListener('DOMContentLoaded', () => {
    checkServerStatus();
    updateStats();
    
    // Set focus to input
    document.getElementById('userId').focus();
    
    // Allow Enter key to send request
    document.getElementById('userId').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            sendRequest();
        }
    });

    // Update stats every 2 seconds
    setInterval(updateStats, 2000);
});

// ═══════════════════════════════════════════════════════════════════════════
// CHECK SERVER STATUS
// ═══════════════════════════════════════════════════════════════════════════

async function checkServerStatus() {
    try {
        const response = await fetch('/health');
        if (response.ok) {
            document.getElementById('serverStatus').textContent = '✅ Server Connected';
            document.getElementById('serverStatus').style.color = '#10b981';
        } else {
            document.getElementById('serverStatus').textContent = '❌ Server Error';
            document.getElementById('serverStatus').style.color = '#ef4444';
        }
    } catch (error) {
        document.getElementById('serverStatus').textContent = '❌ Server Offline';
        document.getElementById('serverStatus').style.color = '#ef4444';
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// SEND REQUEST
// ═══════════════════════════════════════════════════════════════════════════

async function sendRequest() {
    const userId = document.getElementById('userId').value.trim();
    
    if (!userId) {
        showAlert('Please enter a user ID', 'error');
        return;
    }

    const btn = document.getElementById('sendBtn');
    btn.disabled = true;
    btn.classList.add('loading');

    try {
        const response = await fetch('/api/test-request', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ userId })
        });

        const data = await response.json();

        // Display response
        displayResponse(data, userId);

        // Update history
        getHistory(userId);

        // Update stats
        updateStats();

    } catch (error) {
        console.error('Error:', error);
        showAlert('Error sending request', 'error');
    } finally {
        btn.disabled = false;
        btn.classList.remove('loading');
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// DISPLAY RESPONSE
// ═══════════════════════════════════════════════════════════════════════════

function displayResponse(data, userId) {
    const responseBox = document.getElementById('responseBox');
    
    const responseItem = document.createElement('div');
    responseItem.className = `response-item ${data.allowed ? 'allowed' : 'blocked'}`;
    
    const time = new Date().toLocaleTimeString('en-US', {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        fractionalSecondDigits: 3
    });
    
    const statusText = data.allowed ? '✅ ALLOWED' : '❌ BLOCKED';
    
    responseItem.innerHTML = `
        <div class="response-status ${data.allowed ? 'allowed' : 'blocked'}">
            ${statusText}
        </div>
        <div>
            <strong>User:</strong> ${userId}
        </div>
        <div>
            <strong>Message:</strong> ${data.message}
        </div>
        <div>
            <strong>Remaining:</strong> ${data.remaining} | 
            <strong>Reset In:</strong> ${data.reset}s
        </div>
        <div class="response-time">${time}</div>
    `;
    
    // Add to top
    responseBox.insertBefore(responseItem, responseBox.firstChild);
    
    // Keep only last 10 responses
    const responses = responseBox.querySelectorAll('.response-item');
    if (responses.length > 10) {
        responses[responses.length - 1].remove();
    }
    
    // Update status display
    document.getElementById('remainingValue').textContent = data.remaining;
    document.getElementById('resetValue').textContent = data.reset + 's';
}

// ═══════════════════════════════════════════════════════════════════════════
// GET HISTORY
// ═══════════════════════════════════════════════════════════════════════════

async function getHistory(userId) {
    try {
        const response = await fetch(`/api/history/${userId}`);
        const data = await response.json();
        
        const historyBox = document.getElementById('historyBox');
        historyBox.innerHTML = '';
        
        if (data.history.length === 0) {
            historyBox.innerHTML = '<p class="placeholder">No requests yet...</p>';
            return;
        }
        
        data.history.slice().reverse().forEach((request, index) => {
            const historyItem = document.createElement('div');
            historyItem.className = `history-item ${request.allowed ? 'allowed' : 'blocked'}`;
            
            const time = new Date(request.timestamp).toLocaleTimeString('en-US', {
                hour12: false,
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit'
            });
            
            const status = request.allowed ? '✅' : '❌';
            
            historyItem.innerHTML = `
                <div>
                    <span>${status}</span>
                    <span style="margin-left: 8px;">Remaining: ${request.remaining}</span>
                </div>
                <span class="history-time">${time}</span>
            `;
            
            historyBox.appendChild(historyItem);
        });
        
    } catch (error) {
        console.error('Error getting history:', error);
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// SEND MULTIPLE REQUESTS (Rapid Testing)
// ═══════════════════════════════════════════════════════════════════════════

async function sendMultiple(count) {
    const userId = document.getElementById('userId').value.trim();
    
    if (!userId) {
        showAlert('Please enter a user ID', 'error');
        return;
    }
    
    const btn = event.target;
    btn.disabled = true;
    
    for (let i = 0; i < count; i++) {
        try {
            const response = await fetch('/api/test-request', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ userId })
            });
            
            const data = await response.json();
            displayResponse(data, userId);
            
            // Delay between requests (make it visible)
            await new Promise(resolve => setTimeout(resolve, 100));
            
        } catch (error) {
            console.error('Error:', error);
        }
    }
    
    getHistory(userId);
    updateStats();
    btn.disabled = false;
}

// ═══════════════════════════════════════════════════════════════════════════
// RESET USER LIMIT
// ═══════════════════════════════════════════════════════════════════════════

async function resetUser() {
    const userId = document.getElementById('userId').value.trim();
    
    if (!userId) {
        showAlert('Please enter a user ID', 'error');
        return;
    }
    
    try {
        const response = await fetch(`/api/reset/${userId}`, {
            method: 'POST'
        });
        
        const data = await response.json();
        showAlert(`✅ ${data.message}`, 'success');
        
        // Clear displays
        document.getElementById('historyBox').innerHTML = '<p class="placeholder">No requests yet...</p>';
        document.getElementById('remainingValue').textContent = '5';
        document.getElementById('resetValue').textContent = '1s';
        
        // Clear response box
        const responseBox = document.getElementById('responseBox');
        responseBox.innerHTML = '<p class="placeholder">Make a request to see the response...</p>';
        
        updateStats();
        
    } catch (error) {
        console.error('Error:', error);
        showAlert('Error resetting limit', 'error');
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// UPDATE STATISTICS
// ═══════════════════════════════════════════════════════════════════════════

async function updateStats() {
    try {
        const response = await fetch('/api/stats');
        const data = await response.json();
        
        document.getElementById('totalRequests').textContent = data.totalRequests;
        document.getElementById('allowedCount').textContent = data.allowedRequests;
        document.getElementById('blockedCount').textContent = data.blockedRequests;
        document.getElementById('blockRate').textContent = data.blockRate;
        
    } catch (error) {
        console.error('Error updating stats:', error);
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// SHOW ALERT
// ═══════════════════════════════════════════════════════════════════════════

function showAlert(message, type = 'info') {
    // Create alert element
    const alert = document.createElement('div');
    alert.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 16px 24px;
        border-radius: 8px;
        font-weight: 600;
        z-index: 1000;
        animation: slideIn 0.3s ease;
        max-width: 400px;
    `;
    
    const colors = {
        success: { bg: '#10b981', text: 'white' },
        error: { bg: '#ef4444', text: 'white' },
        info: { bg: '#3b82f6', text: 'white' }
    };
    
    const color = colors[type] || colors.info;
    alert.style.backgroundColor = color.bg;
    alert.style.color = color.text;
    alert.textContent = message;
    
    document.body.appendChild(alert);
    
    // Remove after 3 seconds
    setTimeout(() => {
        alert.style.animation = 'slideOut 0.3s ease';
        setTimeout(() => alert.remove(), 300);
    }, 3000);
}

// ═══════════════════════════════════════════════════════════════════════════
// ANIMATIONS (CSS KEYFRAMES)
// ═══════════════════════════════════════════════════════════════════════════

const style = document.createElement('style');
style.textContent = `
    @keyframes slideIn {
        from {
            transform: translateX(400px);
            opacity: 0;
        }
        to {
            transform: translateX(0);
            opacity: 1;
        }
    }
    
    @keyframes slideOut {
        from {
            transform: translateX(0);
            opacity: 1;
        }
        to {
            transform: translateX(400px);
            opacity: 0;
        }
    }
`;
document.head.appendChild(style);
