// ========== 智能中控大屏独立页面功能 ==========
let dashboardPowerChart = null;
let dashboardRunCountChart = null;
let dashboardTimeInterval = null;
let alertCheckInterval = null;
let activeAlerts = new Set(); // 存储当前激活的报警ID

// 页面加载时初始化
window.addEventListener('DOMContentLoaded', function() {
    console.log('Dashboard页面加载完成，开始初始化...');
    
    // 确保所有必要的元素都存在
    const requiredElements = ['dashboardCurrentTime', 'dashboardCurrentDate', 'productId', 'deviceName', 'accessKey'];
    const missingElements = requiredElements.filter(id => !document.getElementById(id));
    if (missingElements.length > 0) {
        console.error('缺少必要的元素:', missingElements);
        setTimeout(() => {
            window.location.reload();
        }, 1000);
        return;
    }
    
    initDashboard();
    updateDashboardTime();
    dashboardTimeInterval = setInterval(updateDashboardTime, 1000);
    
    // 立即加载数据
    console.log('立即刷新数据...');
    refreshDashboard();
    
    // 每10秒自动刷新数据
    setInterval(() => {
        console.log('定时刷新数据...');
        refreshDashboard();
    }, 10000);
    
    // 每5秒检查一次报警
    if (typeof checkAlerts === 'function') {
        alertCheckInterval = setInterval(checkAlerts, 5000);
    }
    
    console.log('Dashboard初始化完成');
});

// 初始化大屏
function initDashboard() {
    // 启动时间更新
    if (dashboardTimeInterval) {
        clearInterval(dashboardTimeInterval);
    }
    dashboardTimeInterval = setInterval(updateDashboardTime, 1000);
    updateDashboardTime();
}

// 更新大屏时间显示
function updateDashboardTime() {
    const timeElement = document.getElementById('dashboardCurrentTime');
    const dateElement = document.getElementById('dashboardCurrentDate');
    
    // 确保元素存在
    if (!timeElement || !dateElement) {
        if (!window.timeUpdateRetryCount) {
            window.timeUpdateRetryCount = 0;
        }
        if (window.timeUpdateRetryCount < 10) {
            window.timeUpdateRetryCount++;
            setTimeout(updateDashboardTime, 100);
        } else {
            console.error('无法找到时间显示元素，已重试10次');
        }
        return;
    }
    
    const now = new Date();
    const timeStr = now.toLocaleTimeString('zh-CN', { hour12: false });
    // 只显示年月日，格式：2024年1月1日
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    const day = now.getDate();
    const dateStr = `${year}年${month}月${day}日`;
    
    timeElement.textContent = timeStr;
    dateElement.textContent = dateStr;
}

// 刷新大屏数据
async function refreshDashboard() {
    try {
        console.log('开始刷新大屏数据...');
        
        // 先更新设备状态（如果函数存在）
        if (typeof displayDeviceStatus === 'function') {
            // 这里需要从API获取设备状态，暂时跳过
        }
        
        // 查询设备属性
        await queryDevicePropertyForDashboard();
        
        // 绘制图表
        drawDashboardPowerChart();
        drawDashboardRunCountChart();
        
        // 检查报警
        checkAlerts();
        
        console.log('大屏数据刷新完成');
    } catch (error) {
        console.error('刷新大屏数据失败:', error);
    }
}

// 查询设备属性并更新大屏显示
async function queryDevicePropertyForDashboard() {
    try {
        const productId = document.getElementById('productId').value.trim();
        const deviceName = document.getElementById('deviceName').value.trim();
        const accessKey = document.getElementById('accessKey').value.trim();
        const expiration = parseInt(document.getElementById('expiration').value) || 3600;

        if (!productId || !deviceName || !accessKey) {
            console.error('配置信息不完整');
            return;
        }

        const res = `products/${productId}`;
        // 使用app.js中的generateAuthorization函数
        const authorization = typeof generateAuthorization === 'function' 
            ? await generateAuthorization('sha1', res, accessKey, expiration)
            : '';
        
        if (!authorization) {
            console.error('无法生成授权信息');
            return;
        }
        const apiUrl = `https://iot-api.heclouds.com/thingmodel/query-device-property?product_id=${productId}&device_name=${deviceName}`;

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000);

        const response = await fetch(apiUrl, {
            method: 'GET',
            headers: {
                'Authorization': authorization,
                'Content-Type': 'application/json'
            },
            signal: controller.signal
        });

        clearTimeout(timeoutId);
        const data = await response.json();

        if (data.code === 0 && data.data) {
            window.deviceProperties = data.data;
            updateDashboardDisplay(data.data);
            
            // 更新设备状态
            updateDeviceStatus(data.data);
        }
    } catch (error) {
        console.error('查询设备属性失败:', error);
        if (error.name === 'AbortError') {
            console.error('请求超时');
        }
    }
}

// 更新设备状态显示
function updateDeviceStatus(deviceData) {
    const statusDot = document.getElementById('deviceStatusDot');
    const statusText = document.getElementById('deviceStatusText');
    
    if (!statusDot || !statusText) return;
    
    // 检查设备是否在线（通过检查是否有数据）
    const hasData = deviceData && deviceData.length > 0;
    
    if (hasData) {
        statusDot.className = 'status-dot online';
        statusText.textContent = '设备在线';
    } else {
        statusDot.className = 'status-dot offline';
        statusText.textContent = '设备离线';
    }
}

// 更新大屏显示
function updateDashboardDisplay(properties) {
    if (!properties || !Array.isArray(properties)) {
        console.warn('设备属性数据格式错误');
        return;
    }

    properties.forEach(property => {
        const identifier = property.identifier || '';
        const value = property.value;
        const dataType = property.data_type || '';
        const propertyName = property.name || '';

        // 调试：输出所有属性信息
        if (identifier && (identifier.toLowerCase().includes('temp') || identifier.toLowerCase().includes('hum'))) {
            console.log('处理环境数据:', { identifier, value, dataType, propertyName });
        }

        // KPI指标
        updateDashboardKPI(identifier, value, dataType, propertyName);
        
        // 监控面板
        updateDashboardMonitor(identifier, value, dataType, propertyName);
    });
}

// 更新KPI卡片
function updateDashboardKPI(identifier, value, dataType, propertyName) {
    if (!identifier) return;
    
    // identifier映射：处理不同的identifier名称
    let elementId = `dashboard_${identifier}`;
    
    // 环境温度：可能是Temp或其他名称（排除水温ShuiWen）
    const nameLower = (propertyName || '').toLowerCase();
    const idLower = (identifier || '').toLowerCase();
    
    // 更宽松的匹配：只要包含temp且不是shuiwen，就认为是环境温度
    if (idLower.includes('temp') && !idLower.includes('shuiwen') && idLower !== 'shuiwen') {
        elementId = 'dashboard_Temp';
    }
    // 或者属性名包含"环境温度"且不包含"水温"
    else if (nameLower.includes('环境温度') && !nameLower.includes('水温')) {
        elementId = 'dashboard_Temp';
    }
    // 环境湿度：可能是Hum、Humidity或其他名称
    else if (idLower.includes('hum') || idLower === 'humidity' || nameLower.includes('环境湿度')) {
        elementId = 'dashboard_Humidity';
    }
    
    const element = document.getElementById(elementId);
    if (!element) {
        // 如果找不到元素，尝试输出调试信息
        if (idLower.includes('temp') || idLower.includes('hum')) {
            console.log('未找到KPI元素:', elementId, 'identifier:', identifier, 'propertyName:', propertyName, '尝试的元素ID:', elementId);
        }
        return;
    }
    
    console.log('更新KPI:', elementId, 'identifier:', identifier, 'value:', value);
    
    // 特殊处理：水位需要除以10（单位是0.1米）
    if (identifier === 'ShuiWei' || idLower.includes('shuiwei')) {
        const numValue = parseFloat(value) || 0;
        element.textContent = (numValue / 10).toFixed(1);
        return;
    }
    
    // 特殊处理：水温
    if (identifier === 'ShuiWen' || idLower.includes('shuiwen')) {
        const numValue = parseFloat(value) || 0;
        element.textContent = numValue.toFixed(1);
        return;
    }

    if (dataType === 'bool') {
        const boolValue = value === 'true' || value === '1' || value === true;
        const displayText = typeof formatBoolDisplay === 'function' 
            ? formatBoolDisplay(value, propertyName, identifier)
            : (boolValue ? '是' : '否');
        element.textContent = displayText;
    } else {
        const formattedValue = typeof formatValue === 'function'
            ? formatValue(value, dataType, propertyName, identifier)
            : String(value);
        // 移除HTML标签，只显示文本
        const textValue = formattedValue.replace(/<[^>]*>/g, '');
        element.textContent = textValue;
    }
}

// 更新监控面板
function updateDashboardMonitor(identifier, value, dataType, propertyName) {
    if (!identifier) return;
    
    // identifier映射：处理不同的identifier名称
    let elementId = `dashboard_${identifier}2`;
    
    const nameLower = (propertyName || '').toLowerCase();
    const idLower = (identifier || '').toLowerCase();
    
    // 手自动状态：ShouZiDong 或 auto_off
    if (idLower === 'shouzidong' || idLower.includes('shouzidong') || idLower.includes('auto_off') || nameLower.includes('手自动')) {
        elementId = 'dashboard_ShouZiDong';
    }
    // 加水电磁阀：JiaShuiDianCiFa 或 dcf
    else if (idLower === 'jiashuidiancifa' || idLower.includes('jiashuidiancifa') || idLower.includes('dcf') || nameLower.includes('加水电磁阀')) {
        elementId = 'dashboard_JiaShuiDianCiFa';
    }
    // 更宽松的匹配：只要包含temp且不是shuiwen，就认为是环境温度
    else if (idLower.includes('temp') && !idLower.includes('shuiwen') && idLower !== 'shuiwen') {
        elementId = 'dashboard_Temp2';
    }
    // 或者属性名包含"环境温度"且不包含"水温"
    else if (nameLower.includes('环境温度') && !nameLower.includes('水温')) {
        elementId = 'dashboard_Temp2';
    }
    // 环境湿度：可能是Hum、Humidity或其他名称
    else if (idLower.includes('hum') || idLower === 'humidity' || nameLower.includes('环境湿度')) {
        elementId = 'dashboard_Humidity2';
    }
    // 水池水位：ShuiWei在监控面板中需要加2
    else if (idLower === 'shuiwei' || idLower.includes('shuiwei')) {
        elementId = 'dashboard_ShuiWei2';
    }
    // 水池水温
    else if (idLower === 'shuiwen' || idLower.includes('shuiwen')) {
        elementId = 'dashboard_ShuiWen2';
    }
    
    const element = document.getElementById(elementId);
    if (!element) {
        // 如果找不到元素，尝试输出调试信息
        console.log('未找到监控面板元素:', elementId, 'identifier:', identifier, 'propertyName:', propertyName);
        return;
    }
    
    console.log('更新监控面板:', elementId, 'identifier:', identifier, 'value:', value);
    
    // 特殊处理：水位需要除以10（单位是0.1米）
    if (identifier === 'ShuiWei' || idLower.includes('shuiwei')) {
        const numValue = parseFloat(value) || 0;
        element.textContent = (numValue / 10).toFixed(1) + ' 米';
        return;
    }
    
    // 特殊处理：水温
    if (identifier === 'ShuiWen' || idLower.includes('shuiwen')) {
        const numValue = parseFloat(value) || 0;
        element.textContent = numValue.toFixed(1) + ' ℃';
        return;
    }

    if (dataType === 'bool') {
        const boolValue = value === 'true' || value === '1' || value === true;
        const displayText = typeof formatBoolDisplay === 'function' 
            ? formatBoolDisplay(value, propertyName, identifier)
            : (boolValue ? '启用' : '停用');
        
        element.textContent = displayText;
        element.className = 'monitor-value ' + (boolValue ? 'status-on' : 'status-off');
    } else {
        const formattedValue = typeof formatValue === 'function'
            ? formatValue(value, dataType, propertyName, identifier)
            : String(value);
        // 移除HTML标签，只显示文本
        const textValue = formattedValue.replace(/<[^>]*>/g, '');
        element.textContent = textValue;
        element.className = 'monitor-value';
    }
}

// 绘制大屏耗电量图表
function drawDashboardPowerChart() {
    if (typeof Chart === 'undefined') {
        console.warn('Chart.js 未加载，1秒后重试');
        setTimeout(drawDashboardPowerChart, 1000);
        return;
    }

    const canvas = document.getElementById('dashboardPowerChart');
    if (!canvas) return;

    // 获取历史数据（使用app.js中的函数）
    if (typeof getDailyHistoryData !== 'function') {
        console.error('getDailyHistoryData 函数未找到');
        return;
    }
    
    // 传入正确的identifier参数：KWh表示耗电量
    getDailyHistoryData('KWh', 7).then(data => {
        console.log('获取到耗电量数据:', data);
        if (!data || data.length === 0) {
            console.warn('没有耗电量历史数据');
            const chartBody = canvas.parentElement;
            if (chartBody) {
                const existingMsg = chartBody.querySelector('p');
                if (!existingMsg) {
                    chartBody.innerHTML = '<p style="text-align:center;color:#999;padding:20px;">暂无历史数据</p>';
                }
            }
            return;
        }
        
        // 计算每日耗电量（当天23:30的值减去前一天23:30的值）
        const dailyPower = [];
        const labels = [];
        
        for (let i = 1; i < data.length; i++) {
            const today = data[i].value;
            const yesterday = data[i - 1].value;
            const daily = Math.max(0, today - yesterday); // 确保不为负数
            dailyPower.push(daily);
            
            // date可能是Date对象或时间戳，需要统一处理
            let dateObj = data[i].date;
            if (!(dateObj instanceof Date)) {
                dateObj = new Date(dateObj);
            }
            labels.push(`${dateObj.getMonth() + 1}/${dateObj.getDate()}`);
        }
        
        // 如果只有一天的数据，显示当天的值
        if (data.length === 1) {
            dailyPower.push(data[0].value);
            let dateObj = data[0].date;
            if (!(dateObj instanceof Date)) {
                dateObj = new Date(dateObj);
            }
            labels.push(`${dateObj.getMonth() + 1}/${dateObj.getDate()}`);
        }
        
        // 确保canvas还在，没有被替换
        const currentCanvas = document.getElementById('dashboardPowerChart');
        if (!currentCanvas) {
            console.error('canvas元素不存在');
            return;
        }
        
        const ctx = currentCanvas.getContext('2d');
        const values = dailyPower;

        // 如果图表已存在，更新数据而不是重新创建
        if (dashboardPowerChart && typeof dashboardPowerChart.update === 'function') {
            try {
                dashboardPowerChart.data.labels = labels;
                dashboardPowerChart.data.datasets[0].data = values;
                dashboardPowerChart.update('none'); // 'none' 模式不显示动画，避免跳动
                return;
            } catch (e) {
                console.warn('更新图表失败，将重新创建:', e);
                if (dashboardPowerChart.destroy) {
                    dashboardPowerChart.destroy();
                }
                dashboardPowerChart = null;
            }
        }

        dashboardPowerChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: '耗电量 (kWh)',
                    data: values,
                    borderColor: '#4facfe',
                    backgroundColor: 'rgba(79, 172, 254, 0.1)',
                    borderWidth: 3,
                    fill: true,
                    tension: 0.4,
                    pointRadius: 5,
                    pointBackgroundColor: '#4facfe',
                    pointBorderColor: '#ffffff',
                    pointBorderWidth: 2
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: false,
                backgroundColor: 'transparent',
                plugins: {
                    legend: {
                        display: true,
                        labels: {
                            color: '#ffffff',
                            font: {
                                size: 14
                            }
                        }
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: {
                            color: '#ffffff',
                            font: {
                                size: 12
                            }
                        },
                        grid: {
                            color: 'rgba(255, 255, 255, 0.1)'
                        }
                    },
                    x: {
                        ticks: {
                            color: '#ffffff',
                            font: {
                                size: 12
                            }
                        },
                        grid: {
                            color: 'rgba(255, 255, 255, 0.1)'
                        }
                    }
                }
            }
        });
    }).catch(error => {
        console.error('绘制耗电量图表失败:', error);
        // 显示错误信息
        const canvas = document.getElementById('dashboardPowerChart');
        if (canvas && canvas.parentElement) {
            canvas.parentElement.innerHTML = '<p style="text-align:center;color:#999;padding:20px;">加载图表数据失败</p>';
        }
    });
}

// 绘制大屏运行次数图表
function drawDashboardRunCountChart() {
    if (typeof Chart === 'undefined') {
        console.warn('Chart.js 未加载，1秒后重试');
        setTimeout(drawDashboardRunCountChart, 1000);
        return;
    }

    const canvas = document.getElementById('dashboardRunCountChart');
    if (!canvas) return;

    // 获取历史数据（使用app.js中的函数）
    if (typeof getDailyHistoryData !== 'function') {
        console.error('getDailyHistoryData 函数未找到');
        return;
    }
    
    // 传入正确的identifier参数：RunCount表示运行次数
    getDailyHistoryData('RunCount', 7).then(data => {
        console.log('获取到运行次数数据:', data);
        if (!data || data.length === 0) {
            console.warn('没有运行次数历史数据');
            const chartBody = canvas.parentElement;
            if (chartBody) {
                const existingMsg = chartBody.querySelector('p');
                if (!existingMsg) {
                    chartBody.innerHTML = '<p style="text-align:center;color:#999;padding:20px;">暂无历史数据</p>';
                }
            }
            return;
        }
        
        // 格式化日期标签和值
        const labels = data.map(item => {
            // date可能是Date对象或时间戳，需要统一处理
            let dateObj = item.date;
            if (!(dateObj instanceof Date)) {
                dateObj = new Date(dateObj);
            }
            return `${dateObj.getMonth() + 1}/${dateObj.getDate()}`;
        });
        const values = data.map(item => parseInt(item.value) || 0);
        
        // 确保canvas还在，没有被替换
        const currentCanvas = document.getElementById('dashboardRunCountChart');
        if (!currentCanvas) {
            console.error('canvas元素不存在');
            return;
        }
        
        const ctx = currentCanvas.getContext('2d');

        // 如果图表已存在，更新数据而不是重新创建
        if (dashboardRunCountChart && typeof dashboardRunCountChart.update === 'function') {
            try {
                dashboardRunCountChart.data.labels = labels;
                dashboardRunCountChart.data.datasets[0].data = values;
                dashboardRunCountChart.update('none'); // 'none' 模式不显示动画，避免跳动
                return;
            } catch (e) {
                console.warn('更新图表失败，将重新创建:', e);
                dashboardRunCountChart.destroy();
                dashboardRunCountChart = null;
            }
        }

        dashboardRunCountChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: '运行次数',
                    data: values,
                    borderColor: '#00f2fe',
                    backgroundColor: 'rgba(0, 242, 254, 0.1)',
                    borderWidth: 3,
                    fill: true,
                    tension: 0.4,
                    pointRadius: 5,
                    pointBackgroundColor: '#00f2fe',
                    pointBorderColor: '#ffffff',
                    pointBorderWidth: 2
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: false,
                backgroundColor: 'transparent',
                plugins: {
                    legend: {
                        display: true,
                        labels: {
                            color: '#ffffff',
                            font: {
                                size: 14
                            }
                        }
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: {
                            color: '#ffffff',
                            font: {
                                size: 12
                            }
                        },
                        grid: {
                            color: 'rgba(255, 255, 255, 0.1)'
                        }
                    },
                    x: {
                        ticks: {
                            color: '#ffffff',
                            font: {
                                size: 12
                            }
                        },
                        grid: {
                            color: 'rgba(255, 255, 255, 0.1)'
                        }
                    }
                }
            }
        });
    }).catch(error => {
        console.error('绘制运行次数图表失败:', error);
        // 显示错误信息
        const canvas = document.getElementById('dashboardRunCountChart');
        if (canvas && canvas.parentElement) {
            canvas.parentElement.innerHTML = '<p style="text-align:center;color:#999;padding:20px;">加载图表数据失败</p>';
        }
    });
}

// 检查报警
function checkAlerts() {
    if (!window.deviceProperties || !Array.isArray(window.deviceProperties)) {
        return;
    }

    const alerts = [];
    
    // 检查设备离线
    const hasData = window.deviceProperties.length > 0;
    if (!hasData) {
        alerts.push({
            id: 'device_offline',
            type: 'offline',
            title: '设备离线',
            message: '设备当前处于离线状态，请检查设备连接'
        });
    }
    
    // 检查各项属性
    window.deviceProperties.forEach(property => {
        const identifier = (property.identifier || '').toLowerCase();
        const value = property.value;
        const numValue = parseFloat(value) || 0;
        
        // 检查水位低于1米（单位是0.1米，所以小于10表示低于1米）
        if (identifier.includes('shuiwei')) {
            if (numValue < 10) {
                alerts.push({
                    id: 'water_level_low',
                    type: 'warning',
                    title: '水位过低',
                    message: `当前水位 ${(numValue / 10).toFixed(1)} 米，低于1米，请及时处理`
                });
            }
        }
        
        // 检查水温过低（低于2℃可能导致道路结冰）
        if (identifier.includes('shuiwen')) {
            if (numValue < 2) {
                alerts.push({
                    id: 'water_temp_low',
                    type: 'warning',
                    title: '水温过低',
                    message: `当前水温 ${numValue.toFixed(1)} ℃，水温过低可能导致道路结冰`
                });
            }
        }
        
        // 检查变频器故障（ERROR_Reset 或 ERROR_Reset2 为 true 表示有故障）
        if (identifier.includes('error_reset')) {
            const hasError = value === 'true' || value === true || value === '1';
            if (hasError) {
                const pumpName = identifier.includes('2') ? '西泵' : '东泵';
                alerts.push({
                    id: `inverter_fault_${identifier}`,
                    type: 'error',
                    title: '变频器故障',
                    message: `${pumpName}变频器出现故障，请立即检查并处理`
                });
            }
        }
    });
    
    // 更新报警显示
    updateAlerts(alerts);
}

// 更新报警显示
function updateAlerts(alerts) {
    const alertContainer = document.getElementById('alertContainer');
    if (!alertContainer) return;
    
    // 保留标题
    const title = alertContainer.querySelector('.alert-container-title');
    
    // 获取当前激活的报警ID（排除标题）
    const currentAlertIds = new Set(
        Array.from(alertContainer.children)
            .filter(el => el.classList.contains('alert-box'))
            .map(el => el.dataset.alertId)
    );
    const newAlertIds = new Set(alerts.map(a => a.id));
    
    // 移除已解决的报警
    currentAlertIds.forEach(id => {
        if (!newAlertIds.has(id)) {
            const alertEl = alertContainer.querySelector(`[data-alert-id="${id}"]`);
            if (alertEl) {
                alertEl.style.animation = 'slideOutRight 0.5s ease-out';
                setTimeout(() => alertEl.remove(), 500);
            }
        }
    });
    
    // 添加新报警
    alerts.forEach(alert => {
        if (!currentAlertIds.has(alert.id)) {
            showAlert(alert);
        }
    });
}

// 显示报警
function showAlert(alert) {
    const alertContainer = document.getElementById('alertContainer');
    if (!alertContainer) return;
    
    const alertBox = document.createElement('div');
    alertBox.className = `alert-box ${alert.type}`;
    alertBox.dataset.alertId = alert.id;
    alertBox.innerHTML = `
        <button class="alert-close" onclick="this.parentElement.remove()">×</button>
        <div class="alert-title">${alert.title}</div>
        <div class="alert-message">${alert.message}</div>
    `;
    
    alertContainer.appendChild(alertBox);
}

// 添加滑出动画
const style = document.createElement('style');
style.textContent = `
    @keyframes slideOutRight {
        from {
            transform: translateX(0);
            opacity: 1;
        }
        to {
            transform: translateX(100%);
            opacity: 0;
        }
    }
`;
document.head.appendChild(style);

