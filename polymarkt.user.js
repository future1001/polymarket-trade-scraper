// ==UserScript==
// @name         Polymarket 交易记录爬取器
// @namespace    http://tampermonkey.net/
// @version      3.0
// @description  自动爬取任何Polymarket用户的交易记录（支持所有用户页面）
// @author       Droid
// @match        https://polymarket.com/*
// @match        https://polymarket.com/zh/*
// @grant        GM_download
// @grant        GM_setClipboard
// @grant        GM_setValue
// @grant        GM_getValue
// ==/UserScript==

(function() {
    'use strict';

    const STORAGE_KEY = 'pm_scraper_data';

    // 获取当前用户名（支持多种URL格式）
    function getUsername() {
        const path = window.location.pathname;
        
        // 格式1: /@username 或 /zh/@username
        if (path.includes('@')) {
            return path.split('@')[1]?.split('?')[0]?.split('/')[0] || 'unknown';
        }
        
        // 格式2: /profile/username
        if (path.includes('/profile/')) {
            return path.split('/profile/')[1]?.split('?')[0]?.split('/')[0] || 'unknown';
        }
        
        // 格式3: /user/username
        if (path.includes('/user/')) {
            return path.split('/user/')[1]?.split('?')[0]?.split('/')[0] || 'unknown';
        }
        
        return 'unknown';
    }

    // 检测是否在用户页面（有交易记录的页面）
    function isUserPage() {
        const path = window.location.pathname;
        // 用户页面URL特征
        if (path.includes('@')) return true;
        if (path.includes('/profile/')) return true;
        if (path.includes('/user/')) return true;
        // 检查页面是否有交易记录元素
        return document.querySelectorAll('a[href*="polygonscan.com/tx/"]').length > 0;
    }

    // 获取存储key（按用户区分）
    function getStorageKey() {
        return `${STORAGE_KEY}_${getUsername()}`;
    }

    // 从GM存储加载数据（优先）或localStorage（备用）
    function loadStoredData() {
        try {
            // 优先使用 GM_getValue
            if (typeof GM_getValue !== 'undefined') {
                const data = GM_getValue(getStorageKey(), null);
                if (data) {
                    return {
                        activities: data.activities || [],
                        seenHashes: new Set(data.seenHashes || [])
                    };
                }
            }
            // 备用：localStorage
            const localData = localStorage.getItem(getStorageKey());
            if (localData) {
                const parsed = JSON.parse(localData);
                return {
                    activities: parsed.activities || [],
                    seenHashes: new Set(parsed.seenHashes || [])
                };
            }
        } catch (e) {
            console.error('加载存储数据失败:', e);
        }
        return { activities: [], seenHashes: new Set() };
    }

    // 保存数据到GM存储和localStorage
    function saveToStorage(activities, seenHashes) {
        try {
            const data = {
                activities,
                seenHashes: Array.from(seenHashes),
                lastUpdated: new Date().toISOString()
            };
            // 同时保存到两个存储
            if (typeof GM_setValue !== 'undefined') {
                GM_setValue(getStorageKey(), data);
            }
            localStorage.setItem(getStorageKey(), JSON.stringify(data));
            console.log(`数据已保存: ${activities.length} 条记录`);
        } catch (e) {
            console.error('保存数据失败:', e);
        }
    }

    // 加载已存储的数据
    let storedData = loadStoredData();
    let collectedData = storedData.activities;
    let seenTxHashes = storedData.seenHashes;
    
    console.log(`[PM Scraper] 初始化加载: ${collectedData.length} 条历史数据, ${seenTxHashes.size} 个已知txHash`);

    // 创建控制面板
    function createPanel() {
        const panel = document.createElement('div');
        panel.id = 'pm-scraper-panel';
        panel.innerHTML = `
            <style>
                #pm-scraper-panel {
                    position: fixed;
                    top: 80px;
                    right: 20px;
                    width: 320px;
                    background: #1a1a2e;
                    border: 1px solid #4a4a6a;
                    border-radius: 12px;
                    padding: 16px;
                    z-index: 99999;
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                    color: #fff;
                    box-shadow: 0 8px 32px rgba(0,0,0,0.3);
                }
                #pm-scraper-panel h3 {
                    margin: 0 0 12px 0;
                    font-size: 16px;
                    color: #00d4aa;
                }
                #pm-scraper-panel .info {
                    font-size: 13px;
                    color: #aaa;
                    margin-bottom: 12px;
                    line-height: 1.5;
                }
                #pm-scraper-panel .input-group {
                    display: flex;
                    align-items: center;
                    margin-bottom: 12px;
                    gap: 8px;
                }
                #pm-scraper-panel .input-group label {
                    font-size: 13px;
                    color: #aaa;
                    white-space: nowrap;
                }
                #pm-scraper-panel .input-group input {
                    flex: 1;
                    padding: 8px;
                    border: 1px solid #4a4a6a;
                    border-radius: 6px;
                    background: #2a2a4e;
                    color: #fff;
                    font-size: 14px;
                    width: 60px;
                }
                #pm-scraper-panel .input-group select {
                    padding: 8px;
                    border: 1px solid #4a4a6a;
                    border-radius: 6px;
                    background: #2a2a4e;
                    color: #fff;
                    font-size: 14px;
                }
                #pm-scraper-panel .stats {
                    background: #2a2a4e;
                    padding: 10px;
                    border-radius: 8px;
                    margin-bottom: 12px;
                    font-size: 13px;
                }
                #pm-scraper-panel .stats div {
                    margin: 4px 0;
                }
                #pm-scraper-panel button {
                    width: 100%;
                    padding: 10px;
                    margin: 4px 0;
                    border: none;
                    border-radius: 8px;
                    font-size: 14px;
                    cursor: pointer;
                    transition: all 0.2s;
                }
                #pm-scraper-panel .btn-primary {
                    background: linear-gradient(135deg, #00d4aa, #00a080);
                    color: #fff;
                }
                #pm-scraper-panel .btn-primary:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 4px 12px rgba(0,212,170,0.4);
                }
                #pm-scraper-panel .btn-primary:disabled {
                    background: #555;
                    cursor: not-allowed;
                    transform: none;
                }
                #pm-scraper-panel .btn-secondary {
                    background: #3a3a5e;
                    color: #fff;
                }
                #pm-scraper-panel .btn-secondary:hover {
                    background: #4a4a7e;
                }
                #pm-scraper-panel .btn-danger {
                    background: #e74c3c;
                    color: #fff;
                }
                #pm-scraper-panel .progress {
                    height: 6px;
                    background: #2a2a4e;
                    border-radius: 3px;
                    margin: 8px 0;
                    overflow: hidden;
                }
                #pm-scraper-panel .progress-bar {
                    height: 100%;
                    background: linear-gradient(90deg, #00d4aa, #00a080);
                    width: 0%;
                    transition: width 0.3s;
                }
                #pm-scraper-panel .log {
                    max-height: 120px;
                    overflow-y: auto;
                    font-size: 11px;
                    background: #0a0a1e;
                    padding: 8px;
                    border-radius: 6px;
                    margin-top: 8px;
                    color: #888;
                }
                #pm-scraper-panel .log .success { color: #00d4aa; }
                #pm-scraper-panel .log .error { color: #e74c3c; }
                #pm-scraper-panel .log .info { color: #3498db; }
                #pm-scraper-panel .close-btn {
                    position: absolute;
                    top: 8px;
                    right: 12px;
                    background: none;
                    border: none;
                    color: #666;
                    font-size: 20px;
                    cursor: pointer;
                    width: auto;
                    padding: 0;
                }
                #pm-scraper-panel .close-btn:hover {
                    color: #fff;
                }
                #pm-scraper-panel .btn-row {
                    display: flex;
                    gap: 8px;
                }
                #pm-scraper-panel .btn-row button {
                    flex: 1;
                }
            </style>
            <button class="close-btn" id="pm-close">×</button>
            <h3>📊 Polymarket 交易爬取器</h3>
            <div class="info">当前用户: <strong id="pm-username">${getUsername()}</strong><br>数据自动累计存储，刷新页面不丢失</div>
            <div class="input-group">
                <label>爬取范围:</label>
                <input type="number" id="pm-time-value" value="72" min="1" max="9999">
                <select id="pm-time-unit">
                    <option value="hours">小时</option>
                    <option value="days">天</option>
                    <option value="weeks">周</option>
                </select>
            </div>
            <div class="stats">
                <div>📝 累计总数: <span id="pm-total">${collectedData.length}</span> 条</div>
                <div>🆕 本次新增: <span id="pm-new">0</span> 条</div>
                <div>⏱️ 最早时间: <span id="pm-oldest">-</span></div>
                <div>🔄 点击次数: <span id="pm-clicks">0</span></div>
            </div>
            <div class="progress"><div class="progress-bar" id="pm-progress"></div></div>
            <button class="btn-primary" id="pm-start">🚀 开始爬取</button>
            <div class="btn-row">
                <button class="btn-secondary" id="pm-export" ${collectedData.length === 0 ? 'disabled' : ''}>📥 导出</button>
                <button class="btn-secondary" id="pm-copy" ${collectedData.length === 0 ? 'disabled' : ''}>📋 复制</button>
                <button class="btn-secondary" id="pm-clear">🗑️ 清空</button>
            </div>
            <button class="btn-danger" id="pm-stop" style="display:none">⏹ 停止</button>
            <div class="log" id="pm-log"></div>
        `;
        document.body.appendChild(panel);
        return panel;
    }

    // 日志函数
    function log(msg, type = '') {
        const logEl = document.getElementById('pm-log');
        if (!logEl) return;
        const time = new Date().toLocaleTimeString();
        logEl.innerHTML += `<div class="${type}">[${time}] ${msg}</div>`;
        logEl.scrollTop = logEl.scrollHeight;
    }

    // 更新统计
    function updateStats(total, newCount, oldest, clicks) {
        const totalEl = document.getElementById('pm-total');
        const newEl = document.getElementById('pm-new');
        const oldestEl = document.getElementById('pm-oldest');
        const clicksEl = document.getElementById('pm-clicks');
        if (totalEl) totalEl.textContent = total;
        if (newEl) newEl.textContent = newCount;
        if (oldestEl) oldestEl.textContent = oldest || '-';
        if (clicksEl) clicksEl.textContent = clicks;
    }

    // 获取目标小时数
    function getTargetHours() {
        const value = parseInt(document.getElementById('pm-time-value')?.value) || 24;
        const unit = document.getElementById('pm-time-unit')?.value || 'hours';
        switch (unit) {
            case 'days': return value * 24;
            case 'weeks': return value * 24 * 7;
            default: return value;
        }
    }

    // 解析时间字符串为小时数
    function parseTimeToHours(timeStr) {
        if (!timeStr) return 999;
        const originalStr = timeStr;
        timeStr = timeStr.toLowerCase().trim();

        // 刚刚/现在/秒 - 返回0（在范围内）
        if (timeStr.includes('刚刚') || timeStr.includes('现在') || timeStr.includes('just now') || timeStr.includes('now')) return 0;
        if (timeStr.includes('秒') || timeStr.includes('second') || timeStr.match(/\ds\b/) || timeStr.match(/\d\s*sec/)) return 0;

        const numMatch = timeStr.match(/(\d+)/);
        if (!numMatch) {
            console.log('[PM Scraper] 无法解析时间(无数字):', originalStr);
            return 0; // 无法解析时默认返回0，认为是最近的
        }
        const num = parseInt(numMatch[1]);

        // 英文简写格式: "2m ago", "3h ago", "1d ago" 等
        // 必须先检查这些简写，避免被其他规则误匹配
        if (timeStr.match(/\d+\s*m\s*(ago)?$/i) || timeStr.match(/\d+m\b/)) {
            // "2m ago" 或 "2m" = 分钟
            return num / 60;
        }
        if (timeStr.match(/\d+\s*h\s*(ago)?$/i) || timeStr.match(/\d+h\b/)) {
            // "3h ago" 或 "3h" = 小时
            return num;
        }
        if (timeStr.match(/\d+\s*d\s*(ago)?$/i) || timeStr.match(/\d+d\b/)) {
            // "1d ago" 或 "1d" = 天
            return num * 24;
        }
        if (timeStr.match(/\d+\s*w\s*(ago)?$/i) || timeStr.match(/\d+w\b/)) {
            // "2w ago" 或 "2w" = 周
            return num * 24 * 7;
        }
        if (timeStr.match(/\d+\s*mo\s*(ago)?$/i) || timeStr.match(/\d+mo\b/)) {
            // "1mo ago" = 月
            return num * 24 * 30;
        }
        if (timeStr.match(/\d+\s*y\s*(ago)?$/i) || timeStr.match(/\d+y\b/)) {
            // "1y ago" = 年
            return num * 24 * 365;
        }

        // 分钟 (支持 "分钟", "分", "minute", "minutes", "min")
        if (timeStr.includes('分') || timeStr.includes('minute') || timeStr.includes('mins')) return num / 60;
        
        // 小时 (支持 "小时", "时", "hour", "hours", "hr")
        if (timeStr.includes('小时') || timeStr.includes('hour') || timeStr.includes('hr')) return num;
        // 单独的"时"需要更精确匹配，避免匹配到"时间"
        if (timeStr.match(/\d+\s*时/)) return num;
        
        // 天 (支持 "天", "日", "day", "days")
        if (timeStr.includes('天') || timeStr.includes('日') || timeStr.includes('day')) return num * 24;
        
        // 周 (支持 "周", "星期", "week", "weeks")
        if (timeStr.includes('周') || timeStr.includes('星期') || timeStr.includes('week')) return num * 24 * 7;
        
        // 月 (支持 "月", "month", "months")
        if (timeStr.includes('月') || timeStr.includes('month')) return num * 24 * 30;
        
        // 年 (支持 "年", "year", "years")
        if (timeStr.includes('年') || timeStr.includes('year')) return num * 24 * 365;

        console.log('[PM Scraper] 无法解析时间:', originalStr);
        return 999;
    }

    // 提取交易记录
    function extractActivities() {
        const activities = [];
        const seen = new Set();

        const txLinks = document.querySelectorAll('a[href*="polygonscan.com/tx/"]');

        txLinks.forEach(link => {
            const href = link.href;
            const txMatch = href.match(/0x[a-f0-9]+/i);
            if (!txMatch) return;

            const txHash = txMatch[0];
            if (seen.has(txHash)) return;
            seen.add(txHash);

            const timeText = link.textContent.trim();

            let parent = link;
            for (let i = 0; i < 15 && parent.parentElement; i++) {
                parent = parent.parentElement;
            }
            const rowText = parent.textContent || '';

            let type = '交易';
            if (rowText.includes('挂单返佣') || rowText.includes('Maker Rebate')) {
                type = '挂单返佣';
            } else if (rowText.includes('兑换') || rowText.includes('Redeem')) {
                type = '兑换';
            } else if (rowText.includes('买入') || rowText.includes('Buy')) {
                type = '买入';
            } else if (rowText.includes('卖出') || rowText.includes('Sell')) {
                type = '卖出';
            }

            let market = '';
            // 提取时间范围: "March 17, 1:50PM-1:55PM" 或 "3月 17日, 1:50PM-1:55PM" 格式
            const timeRangeMatch = rowText.match(/(\w+\s+\d+[日]?,\s*\d+:\d+[AP]M\s*-\s*\d+:\d+[AP]M)/i);
            if (timeRangeMatch) {
                market = timeRangeMatch[1];
            } else {
                // 备用: 提取市场标题
                const marketMatch = rowText.match(/(Bitcoin Up or Down[^?]*\?|Will Bitcoin[^?]*\?)/i);
                if (marketMatch) {
                    market = marketMatch[1];
                }
            }



            const hoursAgo = parseTimeToHours(timeText);

            // 解析价格和份额
            let side = '';
            let price = 0;
            let shares = 0;
            
            try {
                // 匹配: Up/Down/Yes/No 数字¢ 数字 份额
                const sideMatch = rowText.match(/(Up|Down|Yes|No)/i);
                const priceMatch = rowText.match(/(\d+)¢/);
                const sharesMatch = rowText.match(/([\d.]+)\s*份额/);
                
                if (sideMatch) side = sideMatch[1];
                if (priceMatch) price = parseInt(priceMatch[1]) / 100;
                if (sharesMatch) shares = parseFloat(sharesMatch[1]);
            } catch (e) {
                console.error('解析价格份额失败:', e);
            }
            
            // 计算实际交易金额
            const actualAmount = (price > 0 && shares > 0) ? (price * shares).toFixed(2) : '0';

            activities.push({
                txHash,
                txLink: href,
                time: timeText,
                hoursAgo,
                type,
                market,
                side,
                price,
                shares,
                cost: '$' + actualAmount,
                scrapedAt: new Date().toISOString()
            });
        });

        return activities.sort((a, b) => a.hoursAgo - b.hoursAgo);
    }

    // 查找并点击"显示更多"按钮
    function clickShowMore() {
        const buttons = document.querySelectorAll('button, div[role="button"], span, a');
        for (const btn of buttons) {
            const text = (btn.textContent || '').toLowerCase();
            if (text.includes('显示更多') || text.includes('show more') ||
                text.includes('加载更多') || text.includes('load more')) {
                btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
                btn.click();
                return true;
            }
        }
        return false;
    }

    let isRunning = false;

    async function startScraping() {
        if (isRunning) return;
        isRunning = true;

        const startBtn = document.getElementById('pm-start');
        const stopBtn = document.getElementById('pm-stop');
        const exportBtn = document.getElementById('pm-export');
        const copyBtn = document.getElementById('pm-copy');
        const progressBar = document.getElementById('pm-progress');

        startBtn.disabled = true;
        stopBtn.style.display = 'block';
        exportBtn.disabled = true;
        copyBtn.disabled = true;

        const targetHours = getTargetHours();
        log(`开始爬取 ${targetHours} 小时内数据...`, 'info');

        let clickCount = 0;
        let noChangeCount = 0;
        let lastCount = 0;
        let lastOldestHours = 0;
        let lastDataCount = collectedData.length;
        const maxNoChange = 50; // 增加重试次数到50次

        let totalNewCount = 0;

        while (isRunning) {
            const activities = extractActivities();
            
            // 调试: 显示提取到的数据
            if (activities.length > 0 && clickCount === 0) {
                console.log('[PM Scraper] 首次提取:', activities.length, '条');
                console.log('[PM Scraper] 示例:', activities[0]);
            }
            
            const withinRange = activities.filter(a => a.hoursAgo <= targetHours);

            // 立即保存新数据
            let batchNewCount = 0;
            for (const activity of withinRange) {
                if (!seenTxHashes.has(activity.txHash)) {
                    seenTxHashes.add(activity.txHash);
                    collectedData.push(activity);
                    batchNewCount++;
                    totalNewCount++;
                }
            }

            // 有新数据就立即保存
            if (batchNewCount > 0) {
                collectedData.sort((a, b) => a.hoursAgo - b.hoursAgo);
                saveToStorage(collectedData, seenTxHashes);
                log(`保存 ${batchNewCount} 条新数据，累计 ${collectedData.length} 条`, 'success');
            }

            const oldest = activities.length > 0 ? activities[activities.length - 1].time : '-';
            const oldestHours = activities.length > 0 ? activities[activities.length - 1].hoursAgo : 0;
            updateStats(collectedData.length, totalNewCount, oldest, clickCount);

            // 进度条基于时间进度
            const timeProgress = Math.min((oldestHours / targetHours) * 100, 100);
            progressBar.style.width = timeProgress + '%';

            if (oldestHours > targetHours) {
                log(`已加载到 ${oldest}，超过目标范围(${targetHours}h)，停止`, 'success');
                break;
            }

            // 检查是否有进展（数据量或时间范围增加）
            const hasProgress = batchNewCount > 0 || oldestHours > lastOldestHours || collectedData.length > lastDataCount;
            if (!hasProgress) {
                noChangeCount++;
                if (noChangeCount >= maxNoChange) {
                    log(`连续${maxNoChange}次无进展，当前到${oldest}(${oldestHours.toFixed(1)}h)，共${collectedData.length}条`, 'info');
                    break;
                }
                // 无进展时尝试多种滚动方式
                if (noChangeCount % 5 === 0) {
                    log(`无进展${noChangeCount}/${maxNoChange}，尝试强制滚动...`, 'info');
                    window.scrollTo(0, document.body.scrollHeight + 1000);
                }
            } else {
                noChangeCount = 0;
                lastOldestHours = oldestHours;
                lastDataCount = collectedData.length;
            }

            // 尝试点击加载更多
            const clicked = clickShowMore();
            if (clicked) {
                clickCount++;
                if (clickCount % 10 === 0) {
                    log(`点击${clickCount}次，累计${collectedData.length}条，最早${oldest}`, 'info');
                }
                // 点击后等待更长时间让内容加载
                await new Promise(r => setTimeout(r, 1500));
            } else {
                // 没找到按钮，滚动到底部触发懒加载
                window.scrollTo(0, document.body.scrollHeight);
            }

            // 基础等待
            await new Promise(r => setTimeout(r, 1500));
        }

        log(`爬取结束！本次新增 ${totalNewCount} 条，累计 ${collectedData.length} 条`, 'success');
        updateStats(collectedData.length, totalNewCount, '-', clickCount);

        isRunning = false;
        startBtn.disabled = false;
        startBtn.textContent = '🔄 继续爬取';
        stopBtn.style.display = 'none';
        exportBtn.disabled = collectedData.length === 0;
        copyBtn.disabled = collectedData.length === 0;
        progressBar.style.width = '100%';
    }

    function stopScraping() {
        isRunning = false;
        log('已停止爬取', 'error');
    }

    function exportJSON() {
        if (collectedData.length === 0) {
            alert('没有数据可导出！');
            return;
        }

        const username = getUsername();
        const exportData = {
            username,
            exportedAt: new Date().toISOString(),
            totalCount: collectedData.length,
            activities: collectedData
        };

        const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `polymarket_${username}_${new Date().toISOString().slice(0,10)}.json`;
        a.click();
        URL.revokeObjectURL(url);

        log('JSON文件已下载', 'success');
    }

    function copyToClipboard() {
        if (collectedData.length === 0) {
            alert('没有数据可复制！');
            return;
        }

        const username = getUsername();
        const exportData = {
            username,
            exportedAt: new Date().toISOString(),
            totalCount: collectedData.length,
            activities: collectedData
        };

        const text = JSON.stringify(exportData, null, 2);

        if (typeof GM_setClipboard !== 'undefined') {
            GM_setClipboard(text);
        } else {
            navigator.clipboard.writeText(text);
        }

        log('已复制到剪贴板', 'success');
    }

    function clearData() {
        if (!confirm(`确定要清空 ${collectedData.length} 条累计数据吗？`)) {
            return;
        }
        collectedData = [];
        seenTxHashes.clear();
        // 清空两个存储
        localStorage.removeItem(getStorageKey());
        if (typeof GM_setValue !== 'undefined') {
            GM_setValue(getStorageKey(), null);
        }
        updateStats(0, 0, '-', 0);
        document.getElementById('pm-export').disabled = true;
        document.getElementById('pm-copy').disabled = true;
        document.getElementById('pm-start').textContent = '🚀 开始爬取';
        log('数据已清空', 'info');
    }

    // 创建浮动按钮（在非用户页面显示）
    function createFloatingButton() {
        const btn = document.createElement('div');
        btn.id = 'pm-scraper-float-btn';
        btn.innerHTML = `
            <style>
                #pm-scraper-float-btn {
                    position: fixed;
                    bottom: 20px;
                    right: 20px;
                    width: 50px;
                    height: 50px;
                    background: linear-gradient(135deg, #00d4aa, #00a080);
                    border-radius: 50%;
                    cursor: pointer;
                    z-index: 99998;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-size: 24px;
                    box-shadow: 0 4px 12px rgba(0,212,170,0.4);
                    transition: transform 0.2s;
                }
                #pm-scraper-float-btn:hover {
                    transform: scale(1.1);
                }
            </style>
            📊
        `;
        btn.title = '打开交易记录爬取器';
        btn.addEventListener('click', () => {
            const panel = document.getElementById('pm-scraper-panel');
            if (panel) {
                panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
            } else {
                createPanel();
                initPanelEvents();
            }
        });
        document.body.appendChild(btn);
    }

    // 初始化面板事件
    function initPanelEvents() {
        document.getElementById('pm-start').addEventListener('click', startScraping);
        document.getElementById('pm-stop').addEventListener('click', stopScraping);
        document.getElementById('pm-export').addEventListener('click', exportJSON);
        document.getElementById('pm-copy').addEventListener('click', copyToClipboard);
        document.getElementById('pm-clear').addEventListener('click', clearData);
        document.getElementById('pm-close').addEventListener('click', () => {
            document.getElementById('pm-scraper-panel').style.display = 'none';
        });

        if (collectedData.length > 0) {
            log(`已加载 ${collectedData.length} 条历史数据`, 'success');
            document.getElementById('pm-start').textContent = '🔄 继续爬取';
        } else {
            log('插件已就绪，检测到交易记录', 'success');
        }
    }

    function init() {
        console.log('[PM Scraper] 初始化中...');
        
        // 检测是否是用户页面
        const isProfile = isUserPage();
        console.log('[PM Scraper] 是否用户页面:', isProfile, window.location.pathname);
        
        if (isProfile) {
            // 是用户页面，直接显示面板
            console.log('[PM Scraper] 检测到用户页面，显示面板');
            
            // 等待页面加载
            const waitForContent = () => {
                const panel = document.getElementById('pm-scraper-panel');
                if (panel) return; // 已经创建了
                
                createPanel();
                initPanelEvents();
                console.log('[PM Scraper] 面板已创建');
            };
            
            // 延迟创建面板，等待页面稳定
            setTimeout(waitForContent, 1500);
            return;
        }
        
        // 不是用户页面，等待检测交易记录
        setTimeout(() => {
            const hasTxLinks = document.querySelectorAll('a[href*="polygonscan.com/tx/"]').length > 0;
            
            if (hasTxLinks) {
                console.log('[PM Scraper] 检测到交易记录，显示面板');
                createPanel();
                initPanelEvents();
            } else {
                console.log('[PM Scraper] 无交易记录，显示浮动按钮');
                createFloatingButton();
            }
        }, 3000);
    }

    // 监听URL变化（SPA应用）
    let lastUrl = window.location.href;
    setInterval(() => {
        if (window.location.href !== lastUrl) {
            lastUrl = window.location.href;
            console.log('[PM Scraper] URL变化:', lastUrl);
            
            // 移除旧面板
            const oldPanel = document.getElementById('pm-scraper-panel');
            const oldBtn = document.getElementById('pm-scraper-float-btn');
            if (oldPanel) oldPanel.remove();
            if (oldBtn) oldBtn.remove();
            
            // 重置数据（加载新用户的数据）
            storedData = loadStoredData();
            collectedData = storedData.activities;
            seenTxHashes = storedData.seenHashes;
            
            // 重置运行状态
            isRunning = false;
            
            // 延迟重新初始化
            setTimeout(init, 1000);
        }
    }, 500);

    // 页面加载完成后初始化
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => setTimeout(init, 1000));
    } else {
        setTimeout(init, 1000);
    }
})();
