// Base64解码
function base64Decode(str) {
    try {
        const binaryString = atob(str);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
            bytes[i] = binaryString.charCodeAt(i);
        }
        return bytes;
    } catch (e) {
        throw new Error('Base64解码失败: ' + e.message);
    }
}

// Base64编码
function base64Encode(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

// URL编码（处理特殊字符）
function urlEncode(str) {
    return encodeURIComponent(str)
        .replace(/%20/g, '+')
        .replace(/\+/g, '%2B')
        .replace(/\//g, '%2F')
        .replace(/\?/g, '%3F')
        .replace(/#/g, '%23')
        .replace(/&/g, '%26')
        .replace(/=/g, '%3D');
}

// HMAC-SHA1签名
async function hmacSha1(message, key) {
    const encoder = new TextEncoder();
    const keyData = key instanceof Uint8Array ? key : encoder.encode(key);
    const messageData = encoder.encode(message);
    
    const cryptoKey = await crypto.subtle.importKey(
        'raw',
        keyData,
        { name: 'HMAC', hash: 'SHA-1' },
        false,
        ['sign']
    );
    
    const signature = await crypto.subtle.sign('HMAC', cryptoKey, messageData);
    return new Uint8Array(signature);
}

// 生成Authorization Token
async function generateAuthorization(method, res, accessKey, expiration) {
    const version = '2022-05-01';
    const et = Math.floor(Date.now() / 1000) + expiration;
    
    // 构建签名字符串
    const stringForSignature = et + '\n' + method + '\n' + res + '\n' + version;
    
    // Base64解码accessKey
    const decodedKey = base64Decode(accessKey);
    
    // 计算HMAC-SHA1签名
    const signature = await hmacSha1(stringForSignature, decodedKey);
    
    // Base64编码签名
    const sign = base64Encode(signature);
    
    // URL编码
    const encodedRes = urlEncode(res);
    const encodedSign = urlEncode(sign);
    
    // 拼接authorization
    return `version=${version}&res=${encodedRes}&et=${et}&method=${method}&sign=${encodedSign}`;
}

// 格式化时间戳
function formatTimestamp(timestamp) {
    if (!timestamp) return '-';
    // 处理毫秒时间戳
    let ts = parseInt(timestamp);
    // 如果是10位时间戳（秒），转换为毫秒
    if (ts.toString().length === 10) {
        ts = ts * 1000;
    }
    const date = new Date(ts);
    if (isNaN(date.getTime())) {
        return timestamp; // 如果无法解析，返回原始值
    }
    return date.toLocaleString('zh-CN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
    });
}

// 获取访问类型徽章
function getAccessModeBadge(accessMode) {
    const badges = {
        '读写': { class: 'badge-read-write', text: '读写' },
        '只读': { class: 'badge-read-only', text: '只读' },
        '只写': { class: 'badge-write-only', text: '只写' }
    };
    const badge = badges[accessMode] || { class: 'badge-read-write', text: accessMode || '读写' };
    return `<span class="info-badge ${badge.class}">${badge.text}</span>`;
}

// 格式化数据类型显示
function formatDataType(dataType) {
    if (!dataType) return '-';
    return `<span class="data-type-badge">${dataType}</span>`;
}

// 故障码转换函数
function formatErrorCode(errorCode) {
    if (errorCode === null || errorCode === undefined || errorCode === '') {
        return '无故障';
    }
    
    // 处理十六进制字符串
    let code = errorCode;
    if (typeof errorCode === 'string') {
        if (errorCode.startsWith('0x') || errorCode.startsWith('0X')) {
            code = parseInt(errorCode, 16);
        } else {
            code = parseInt(errorCode, 10);
        }
    }
    
    const errorMap = {
        0x00: '无故障',
        0x01: '逆变单元保护 (E001)',
        0x02: '逆变单元保护 (E002)',
        0x03: '逆变单元保护 (E003)',
        0x04: '加速过电流 (E004)',
        0x05: '减速过电流 (E005)',
        0x06: '恒速过电流 (E006)',
        0x07: '加速过电压 (E007)',
        0x08: '减速过电压 (E008)',
        0x09: '恒速过电压 (E009)',
        0x0A: '母线欠压故障 (E010)',
        0x0B: '电机过载 (E011)',
        0x0C: '变频器过载 (E012)',
        0x0D: '输入侧缺相 (E013)',
        0x0E: '输出侧缺相 (E014)',
        0x0F: '整流模块过热故障 (E015)',
        0x10: '逆变模块过热故障 (E016)',
        0x11: '外部故障 (E017)',
        0x12: '通讯故障 (E018)',
        0x13: '电流检测故障 (E019)',
        0x14: '电机自学习故障 (E020)',
        0x15: 'EEPROM 操作故障 (E021)',
        0x16: 'PID 断线故障 (E022)',
        0x17: '制动单元故障 (E023)',
        0x18: '保留'
    };
    
    return errorMap[code] || `未知故障码 (${errorCode})`;
}

// 格式化值显示（根据数据类型和属性名称）
function formatValue(value, dataType, propertyName, identifier) {
    if (value === null || value === undefined || value === '') {
        return '-';
    }
    
    const valueStr = String(value);
    
    // 处理date类型
    if (dataType === 'date') {
        return formatTimestamp(valueStr);
    }
    
    // 处理bool类型 - 使用formatBoolDisplay来显示友好文本
    if (dataType === 'bool') {
        const displayText = formatBoolDisplay(value, propertyName, identifier);
        const boolValue = valueStr.toLowerCase() === 'true' || valueStr === '1' || valueStr === true;
        
        // 根据不同的属性显示不同的颜色
        const nameLower = (propertyName || '').toLowerCase();
        const idLower = (identifier || '').toLowerCase();
        
        // 故障复位：真=故障（红色），假=无故障（绿色）
        if (nameLower.includes('故障复位') || idLower.includes('error_reset')) {
            return boolValue 
                ? '<span style="color:#f44336;font-weight:bold;">✗ ' + escapeHtml(displayText) + '</span>'
                : '<span style="color:#4caf50;font-weight:bold;">✓ ' + escapeHtml(displayText) + '</span>';
        }
        
        // 其他bool类型：真（绿色），假（灰色）
        return boolValue 
            ? '<span style="color:#4caf50;font-weight:bold;">✓ ' + escapeHtml(displayText) + '</span>'
            : '<span style="color:#999;font-weight:normal;">' + escapeHtml(displayText) + '</span>';
    }
    
    // 处理struct类型（JSON对象）- 特殊处理变频器数据
    if (dataType === 'struct') {
        try {
            const parsed = typeof valueStr === 'string' ? JSON.parse(valueStr) : valueStr;
            if (typeof parsed === 'object' && parsed !== null) {
                // 检查是否是变频器数据
                if (identifier && (identifier.includes('Inverter') || identifier.includes('Emerson'))) {
                    let formatted = '';
                    if (parsed.RunPower !== undefined) {
                        formatted += `功率: ${parsed.RunPower} W<br>`;
                    }
                    if (parsed.RunSpeed !== undefined) {
                        const speedHz = (parseFloat(parsed.RunSpeed) / 100).toFixed(2);
                        formatted += `频率: ${speedHz} Hz<br>`;
                    }
                    if (parsed.error !== undefined) {
                        formatted += `故障: ${formatErrorCode(parsed.error)}<br>`;
                    }
                    if (parsed.OutputCurrent !== undefined) {
                        const current = (parseFloat(parsed.OutputCurrent) / 10).toFixed(1);
                        formatted += `输出电流: ${current} A<br>`;
                    }
                    if (parsed.V_Bus !== undefined) {
                        const voltage = (parseFloat(parsed.V_Bus) / 10).toFixed(1);
                        formatted += `母线电压: ${voltage} V`;
                    }
                    return formatted || JSON.stringify(parsed, null, 2);
                }
                return JSON.stringify(parsed, null, 2);
            }
        } catch (e) {
            // 如果不是有效JSON，尝试直接解析
            try {
                const parsed = JSON.parse(valueStr);
                return JSON.stringify(parsed, null, 2);
            } catch (e2) {
                return valueStr;
            }
        }
    }
    
    // 根据属性名称和标识符进行单位转换
    const name = (propertyName || '').toLowerCase();
    const id = (identifier || '').toLowerCase();
    
    // 温度 - 单位摄氏度
    if (name.includes('温度') || name.includes('水温') || id.includes('temp') || id.includes('shuiwen')) {
        const numValue = parseFloat(valueStr);
        if (!isNaN(numValue)) {
            return `${numValue} ℃`;
        }
    }
    
    // 母线电流 - 单位A
    if (name.includes('母线电流') || id.includes('adc_a')) {
        const numValue = parseFloat(valueStr);
        if (!isNaN(numValue)) {
            return `${numValue} A`;
        }
    }
    
    // 喷水压力 - 单位%
    if (name.includes('喷水压力') || id.includes('freq')) {
        const numValue = parseFloat(valueStr);
        if (!isNaN(numValue)) {
            return `${numValue} %`;
        }
    }
    
    // 累计耗电量 - 单位千瓦时
    if (name.includes('耗电量') || id.includes('kwh')) {
        const numValue = parseFloat(valueStr);
        if (!isNaN(numValue)) {
            return `${numValue} 千瓦时`;
        }
    }
    
    // 运行时间 - 单位秒
    if (name.includes('运行时间') || id.includes('run_time')) {
        const numValue = parseFloat(valueStr);
        if (!isNaN(numValue)) {
            return `${numValue} 秒`;
        }
    }
    
    // 水位 - 单位0.1米，需要转换成米
    if (name.includes('水位') || id.includes('shuiwei')) {
        const numValue = parseFloat(valueStr);
        if (!isNaN(numValue)) {
            const meters = (numValue / 10).toFixed(1);
            return `${meters} 米`;
        }
    }
    
    // 尝试解析JSON字符串
    try {
        const parsed = JSON.parse(valueStr);
        if (typeof parsed === 'object' && parsed !== null) {
            return JSON.stringify(parsed, null, 2);
        }
        return String(parsed);
    } catch (e) {
        return valueStr;
    }
}

// 判断值是否为JSON格式
function isJsonValue(value, dataType) {
    if (dataType === 'struct') return true;
    if (!value || value === '-') return false;
    try {
        const parsed = JSON.parse(String(value));
        return typeof parsed === 'object' && parsed !== null;
    } catch (e) {
        return false;
    }
}

// HTML转义，防止XSS
function escapeHtml(text) {
    if (text === null || text === undefined) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// 获取属性显示名称（用于信息展示界面）
function getDisplayPropertyName(propertyName, identifier) {
    const nameLower = (propertyName || '').toLowerCase();
    const idLower = (identifier || '').toLowerCase();
    
    // 故障复位 → 东泵变频器故障
    if ((nameLower.includes('故障复位') && !nameLower.includes('2')) || 
        (idLower.includes('error_reset') && !idLower.includes('2'))) {
        return '东泵变频器故障';
    }
    
    // 故障复位2 → 西泵变频器故障
    if (nameLower.includes('故障复位2') || idLower.includes('error_reset2')) {
        return '西泵变频器故障';
    }
    
    // 喷水压力 → 洗车平台东侧喷水压力0%-100%
    if ((nameLower.includes('喷水压力') && !nameLower.includes('2')) || 
        (idLower.includes('freq') && !idLower.includes('2'))) {
        return '洗车平台东侧喷水压力0%-100%';
    }
    
    // 喷水压力2 → 洗车平台西侧喷水压力0%-100%
    if (nameLower.includes('喷水压力2') || idLower.includes('freq2')) {
        return '洗车平台西侧喷水压力0%-100%';
    }
    
    // 启动_停止 → 洗车平台东泵启停状态
    if ((nameLower.includes('启动_停止') && !nameLower.includes('2')) || 
        (idLower.includes('on_off1'))) {
        return '洗车平台东泵启停状态';
    }
    
    // 启动_停止2 → 洗车平台西泵启停状态
    if (nameLower.includes('启动_停止2') || idLower.includes('on_off2')) {
        return '洗车平台西泵启停状态';
    }
    
    // 运行时间 → 洗车平台东泵运行时间
    if ((nameLower.includes('运行时间') && !nameLower.includes('2')) || 
        (idLower.includes('run_time') && !idLower.includes('2'))) {
        return '洗车平台东泵运行时间';
    }
    
    // 运行时间2 → 洗车平台西泵运行时间
    if (nameLower.includes('运行时间2') || idLower.includes('run_time2')) {
        return '洗车平台西泵运行时间';
    }
    
    // 水位 → 水池水位
    if (nameLower.includes('水位') || idLower.includes('shuiwei')) {
        return '水池水位';
    }
    
    // 水温 → 水池水温
    if (nameLower.includes('水温') || idLower.includes('shuiwen')) {
        return '水池水温';
    }
    
    // 温度 → 环境温度（排除水温）
    if ((nameLower.includes('温度') && !nameLower.includes('水温')) || (idLower.includes('temp') && !idLower.includes('shuiwen'))) {
        return '环境温度';
    }
    
    // 湿度 → 环境湿度
    if (nameLower.includes('湿度') || idLower.includes('hum')) {
        return '环境湿度';
    }
    
    // 默认返回原始名称
    return propertyName || '-';
}

// 查询设备属性
async function queryDeviceProperty() {
    const productId = document.getElementById('productId').value.trim();
    const deviceName = document.getElementById('deviceName').value.trim();
    const accessKey = document.getElementById('accessKey').value.trim();
    const expiration = parseInt(document.getElementById('expiration').value) || 3600;
    
    if (!productId || !deviceName || !accessKey) {
        alert('请先配置产品信息！\n点击右上角"⚙️ 配置"按钮进行配置。');
        return;
    }

    const resultContent = document.getElementById('resultContent');
    
    if (!resultContent) {
        console.error('页面元素未找到');
        return;
    }

    // 显示加载状态（仅在首次加载时，但不覆盖卡片结构）
    // 检查是否已有卡片结构（延迟检查，确保DOM已加载）
    let hasCards = false;
    try {
        hasCards = !!(document.getElementById('value_KWh') || document.getElementById('value_ADC_A'));
    } catch (e) {
        console.warn('检查卡片结构时出错:', e);
    }
    
    if (!hasCards) {
        // 如果没有卡片结构，显示加载状态
        resultContent.innerHTML = '<div class="loading"><div class="spinner"></div><p>正在查询设备属性数据...</p></div>';
    } else {
        // 如果有卡片结构，只显示加载提示（不覆盖结构）
        const loadingDiv = resultContent.querySelector('.loading');
        if (!loadingDiv) {
            const loading = document.createElement('div');
            loading.className = 'loading';
            loading.innerHTML = '<div class="spinner"></div><p>正在查询设备属性数据...</p>';
            loading.style.position = 'fixed';
            loading.style.top = '50%';
            loading.style.left = '50%';
            loading.style.transform = 'translate(-50%, -50%)';
            loading.style.zIndex = '9999';
            loading.style.background = 'rgba(255, 255, 255, 0.95)';
            loading.style.padding = '20px';
            loading.style.borderRadius = '8px';
            loading.style.width = '200px';
            loading.style.textAlign = 'center';
            loading.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.15)';
            document.body.appendChild(loading);
            // 保存引用以便后续清除
            window.currentLoadingElement = loading;
        }
    }
    
    // 清空之前的属性数据
    window.deviceProperties = [];

    try {
        // 构建资源标识（使用产品鉴权）
        const res = `products/${productId}`;
        
        // 生成authorization
        const authorization = await generateAuthorization('sha1', res, accessKey, expiration);
        
        // 构建API URL
        const apiUrl = `https://iot-api.heclouds.com/thingmodel/query-device-property?product_id=${encodeURIComponent(productId)}&device_name=${encodeURIComponent(deviceName)}`;
        
        // 创建超时控制器（30秒超时）
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000);
        
        // 发送请求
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
        
        // 调试：保存原始数据
        window.lastResponseData = data;

        if (data.code === 0) {
            // 查询成功
            displaySuccess(data);
            // 自动查询设备详情
            queryDeviceDetail();
        } else {
            // 查询失败
            showError(`查询失败: ${data.msg || '未知错误'} (错误码: ${data.code})`);
        }
    } catch (error) {
        // 清除加载状态（确保清除所有可能的加载状态）
        const loadingElement = resultContent.querySelector('.loading');
        if (loadingElement) {
            loadingElement.remove();
        }
        // 清除固定定位的加载元素（在body中）
        if (window.currentLoadingElement && window.currentLoadingElement.parentNode) {
            window.currentLoadingElement.remove();
            window.currentLoadingElement = null;
        }
        // 也检查body中是否有加载元素
        const bodyLoading = document.body.querySelector('.loading');
        if (bodyLoading) {
            bodyLoading.remove();
        }
        
        // 处理不同类型的错误
        let errorMessage = '请求失败: ';
        if (error.name === 'AbortError') {
            errorMessage = '请求超时，请检查网络连接后重试';
        } else if (error.message) {
            errorMessage += error.message;
        } else {
            errorMessage += '网络错误，请检查网络连接';
        }
        
        showError(errorMessage);
    }
}

// 查询设备详情
async function queryDeviceDetail() {
    const productId = document.getElementById('productId').value.trim();
    const deviceName = document.getElementById('deviceName').value.trim();
    const accessKey = document.getElementById('accessKey').value.trim();
    const expiration = parseInt(document.getElementById('expiration').value) || 3600;

    if (!productId || !deviceName || !accessKey) {
        return;
    }

    const statusSection = document.getElementById('deviceStatusSection');
    
    try {
        // 构建资源标识（使用产品鉴权）
        const res = `products/${productId}`;
        
        // 生成authorization
        const authorization = await generateAuthorization('sha1', res, accessKey, expiration);
        
        // 构建API URL
        const apiUrl = `https://iot-api.heclouds.com/device/detail?product_id=${encodeURIComponent(productId)}&device_name=${encodeURIComponent(deviceName)}`;
        
        // 发送请求
        const response = await fetch(apiUrl, {
            method: 'GET',
            headers: {
                'Authorization': authorization,
                'Content-Type': 'application/json'
            }
        });

        const data = await response.json();

        if (data.code === 0 && data.data) {
            // 显示设备状态信息
            displayDeviceStatus(data.data);
        } else {
            // 查询失败，静默失败，不影响主流程
            console.warn('查询设备详情失败:', data.msg || '未知错误');
        }
    } catch (error) {
        // 静默失败，不影响主流程
        console.error('查询设备详情失败:', error);
    }
}

// 格式化日期时间
function formatDateTime(dateTimeStr) {
    if (!dateTimeStr || dateTimeStr === '0001-01-01T08:00:00+08:00' || dateTimeStr === '0001-01-01T00:00:00Z') {
        return '未设置';
    }
    try {
        const date = new Date(dateTimeStr);
        if (isNaN(date.getTime())) {
            return dateTimeStr;
        }
        return date.toLocaleString('zh-CN', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false
        });
    } catch (e) {
        return dateTimeStr;
    }
}

// 显示设备状态信息
function displayDeviceStatus(deviceData) {
    const statusSection = document.getElementById('deviceStatusSection');
    const statusBadge = document.getElementById('deviceStatusBadge');
    const statusText = document.getElementById('deviceStatusText');
    
    // 设备状态：0-离线，1-在线，2-未激活
    let status = deviceData.status;
    let statusLabel = '';
    let statusClass = '';
    
    if (status === 1) {
        statusLabel = '在线';
        statusClass = 'status-online';
    } else if (status === 0) {
        statusLabel = '离线';
        statusClass = 'status-offline';
    } else if (status === 2) {
        statusLabel = '未激活';
        statusClass = 'status-inactive';
    } else {
        statusLabel = '未知';
        statusClass = 'status-offline';
    }
    
    // 更新状态徽章
    statusBadge.textContent = statusLabel;
    statusBadge.className = 'status-badge ' + statusClass;
    statusText.textContent = statusLabel;
    
    // 更新设备信息
    document.getElementById('deviceId').textContent = deviceData.did || '-';
    document.getElementById('deviceNameDisplay').textContent = deviceData.name || '-';
    document.getElementById('deviceLastTime').textContent = formatDateTime(deviceData.last_time);
    document.getElementById('deviceCreateTime').textContent = formatDateTime(deviceData.create_time);
    document.getElementById('deviceActivateTime').textContent = formatDateTime(deviceData.activate_time);
    
    // 设备状态区域始终显示，不需要添加show类
}

// 显示成功结果
function displaySuccess(data, isSilentRefresh = false) {
    const resultContent = document.getElementById('resultContent');
    if (!resultContent) return;
    
    // 根据API文档，data.data 直接是数组，也可能是 data.data.list
    let dataList = null;
    if (Array.isArray(data.data)) {
        dataList = data.data;
    } else if (data.data && Array.isArray(data.data.list)) {
        dataList = data.data.list;
    } else if (data.data && Array.isArray(data.data.data)) {
        dataList = data.data.data;
    }
    
    if (!dataList || dataList.length === 0) {
        if (!isSilentRefresh) {
            // 检查是否已有卡片结构
            const hasCards = document.getElementById('value_KWh') || document.getElementById('value_ADC_A');
            if (!hasCards) {
                // 如果没有卡片结构，显示空状态
                let debugInfo = '';
                if (window.lastResponseData) {
                    debugInfo = `
                        <div class="debug-section">
                            <details>
                                <summary>🔍 查看原始返回数据（调试信息）</summary>
                                <pre class="raw-data">${JSON.stringify(window.lastResponseData, null, 2)}</pre>
                            </details>
                        </div>
                    `;
                }
                resultContent.innerHTML = `
                    <div class="empty-state">
                        <p>暂无设备属性数据</p>
                        <p style="margin-top:10px;font-size:12px;color:#999;">
                            可能原因：设备尚未上报数据，或设备未绑定到该产品
                        </p>
                    </div>
                    ${debugInfo}
                `;
            } else {
                // 如果有卡片结构，只隐藏加载状态，不清空结构
                const loadingElement = resultContent.querySelector('.loading');
                if (loadingElement) {
                    loadingElement.remove();
                }
            }
        }
        return;
    }

    // 保存属性数据到全局，用于设置功能
    window.deviceProperties = [];
    dataList.forEach(item => {
        window.deviceProperties.push(item);
    });

    // 更新预定义的卡片元素
    dataList.forEach(item => {
        const identifier = item.identifier || '';
        const dataType = item.data_type || '';
        const value = item.value || '';
        const propertyName = item.name || '';
        
        // 特殊处理：水池水位使用饼图
        if (identifier === 'ShuiWei') {
            updateWaterLevelChart(value);
            return;
        }
        
        // 特殊处理：喷水压力使用压力仪表盘
        if (identifier === 'Freq' || identifier === 'Freq2') {
            updatePressureChart(identifier, value);
            return;
        }
        
        // 特殊处理：水池水温使用温度计
        if (identifier === 'ShuiWen') {
            updateThermometerChart(identifier, value);
            return;
        }
        
        // 获取对应的DOM元素
        const valueElement = document.getElementById(`value_${identifier}`);
        if (valueElement) {
            let formattedValue = formatValue(value, dataType, propertyName, identifier);
            const formattedValueStr = String(formattedValue || '');
            const isValueHtml = formattedValueStr.includes('<span') || formattedValueStr.includes('<br>') || formattedValueStr.includes('✓') || formattedValueStr.includes('✗');
            
            // 根据数据类型添加CSS类
            let classList = [];
            if (dataType === 'bool') {
                const boolValue = String(value).toLowerCase() === 'true' || String(value) === '1';
                // 根据属性特殊处理颜色
                if ((propertyName.toLowerCase().includes('故障复位') || identifier.toLowerCase().includes('error_reset'))) {
                    classList.push(boolValue ? 'error-reset-true' : 'error-reset-false');
                } else {
                    classList.push(boolValue ? 'bool-true' : 'bool-false');
                }
            }
            
            // 检查值是否变化
            let newContent;
            if (isValueHtml) {
                newContent = formattedValueStr;
            } else if (dataType === 'struct') {
                // 结构体类型使用pre标签
                newContent = `<pre>${escapeHtml(formattedValueStr)}</pre>`;
            } else {
                newContent = escapeHtml(formattedValueStr);
            }
            
            if (valueElement.innerHTML !== newContent || valueElement.className !== `card-value ${classList.join(' ')}`.trim()) {
                if (isSilentRefresh) {
                    // 静默刷新：添加过渡效果
                    valueElement.style.opacity = '0.5';
                    valueElement.style.transition = 'opacity 0.3s';
                    setTimeout(() => {
                        valueElement.innerHTML = newContent;
                        valueElement.className = 'card-value ' + classList.join(' ');
                        valueElement.style.opacity = '1';
                    }, 150);
                } else {
                    // 首次加载：直接更新
                    valueElement.innerHTML = newContent;
                    valueElement.className = 'card-value ' + classList.join(' ');
                }
            }
        }
    });
    
    // 隐藏加载状态（确保清除所有可能的加载状态）
    const loadingElement = resultContent.querySelector('.loading');
    if (loadingElement) {
        loadingElement.remove();
    }
    // 清除固定定位的加载元素（在body中）
    if (window.currentLoadingElement && window.currentLoadingElement.parentNode) {
        window.currentLoadingElement.remove();
        window.currentLoadingElement = null;
    }
    // 也检查body中是否有加载元素
    const bodyLoading = document.body.querySelector('.loading');
    if (bodyLoading) {
        bodyLoading.remove();
    }
    
    // 隐藏或移除旧的表格结构（如果存在）
    const oldTable = resultContent.querySelector('.data-table');
    const oldSuccess = resultContent.querySelector('.success');
    if (oldTable) {
        oldTable.style.display = 'none';
    }
    if (oldSuccess) {
        oldSuccess.style.display = 'none';
    }
    
    // 兼容旧结构（如果不存在卡片元素，使用表格显示）
    if (!document.getElementById('value_Temp') && !document.getElementById('value_ADC_A')) {
        // 旧结构：使用表格显示
        let html = `
            <div class="success">
                ✓ 查询成功！共找到 ${dataList.length} 个属性功能点
            </div>
            <table class="data-table">
                <thead>
                    <tr>
                        <th>功能点名称</th>
                        <th>数值</th>
                    </tr>
                </thead>
                <tbody>
        `;

        dataList.forEach(item => {
            const dataType = item.data_type || '';
            const value = item.value || '';
            const propertyName = item.name || '';
            const identifier = item.identifier || '';
            
            // 获取显示名称（用于信息展示界面）
            const displayName = getDisplayPropertyName(propertyName, identifier);
            
            // 格式化值（传入属性名称和标识符用于单位转换）
            let formattedValue = formatValue(value, dataType, propertyName, identifier);
            
            // 确保formattedValue是字符串类型
            const formattedValueStr = String(formattedValue || '');
            
            // 判断是否为HTML格式
            const isValueHtml = formattedValueStr.includes('<span') || formattedValueStr.includes('<br>') || formattedValueStr.includes('✓') || formattedValueStr.includes('✗');
            
            html += `
                <tr>
                    <td>
                        <strong>${escapeHtml(displayName)}</strong>
                    </td>
                    <td class="value-cell">
                        ${isValueHtml ? formattedValueStr : `<pre style="margin:0;white-space:pre-wrap;font-size:14px;">${escapeHtml(formattedValueStr)}</pre>`}
                    </td>
                </tr>
            `;
        });

        html += `
                </tbody>
            </table>
        `;
        
        if (window.lastResponseData) {
            html += `
                <div class="debug-section">
                    <details>
                        <summary>🔍 查看原始返回数据（调试信息）</summary>
                        <pre class="raw-data">${JSON.stringify(window.lastResponseData, null, 2)}</pre>
                    </details>
                </div>
            `;
        }

        resultContent.innerHTML = html;
    }
    
    // 结果区域始终显示，不需要设置display
}

// 静默刷新设备属性（不显示加载状态，避免闪烁）
async function refreshDevicePropertySilently() {
    if (isRefreshing) return;
    isRefreshing = true;
    
    try {
        const productId = document.getElementById('productId').value.trim();
        const deviceName = document.getElementById('deviceName').value.trim();
        const accessKey = document.getElementById('accessKey').value.trim();
        const expiration = parseInt(document.getElementById('expiration').value) || 3600;
        
        if (!productId || !deviceName || !accessKey) {
            return;
        }

        const res = `products/${productId}`;
        const authorization = await generateAuthorization('sha1', res, accessKey, expiration);
        const apiUrl = `https://iot-api.heclouds.com/thingmodel/query-device-property?product_id=${encodeURIComponent(productId)}&device_name=${encodeURIComponent(deviceName)}`;
        
        const response = await fetch(apiUrl, {
            method: 'GET',
            headers: {
                'Authorization': authorization,
                'Content-Type': 'application/json'
            }
        });

        const data = await response.json();
        window.lastResponseData = data;

        if (data.code === 0) {
            // 使用displaySuccess函数进行静默刷新
            displaySuccess(data, true);
        }
    } catch (error) {
        console.error('静默刷新失败:', error);
    } finally {
        isRefreshing = false;
    }
}

// 静默刷新属性设置列表（保持输入框值）
async function refreshDevicePropertyForSetSilently() {
    // 直接调用queryDevicePropertyForSet，传入静默刷新标志
    await queryDevicePropertyForSet(true);
}

// 显示错误信息
function showError(message) {
    const resultContent = document.getElementById('resultContent');
    
    // 清除加载状态（确保清除所有可能的加载状态）
    if (resultContent) {
        const loadingElement = resultContent.querySelector('.loading');
        if (loadingElement) {
            loadingElement.remove();
        }
    }
    // 清除固定定位的加载元素（在body中）
    if (window.currentLoadingElement && window.currentLoadingElement.parentNode) {
        window.currentLoadingElement.remove();
        window.currentLoadingElement = null;
    }
    // 也检查body中是否有加载元素
    const bodyLoading = document.body.querySelector('.loading');
    if (bodyLoading) {
        bodyLoading.remove();
    }
    
    if (!resultContent) return;
    
    // 检查是否已有卡片结构
    const hasCards = document.getElementById('value_KWh') || document.getElementById('value_ADC_A');
    if (!hasCards) {
        // 如果没有卡片结构，直接显示错误
        resultContent.innerHTML = `<div class="error">✗ ${message}</div>`;
    } else {
        // 如果有卡片结构，在顶部显示错误提示（不覆盖结构）
        let errorDiv = resultContent.querySelector('.error-message');
        if (!errorDiv) {
            errorDiv = document.createElement('div');
            errorDiv.className = 'error error-message';
            errorDiv.style.marginBottom = '15px';
            resultContent.insertBefore(errorDiv, resultContent.firstChild);
        }
        errorDiv.innerHTML = `✗ ${message}`;
        errorDiv.style.display = 'block';
        
        // 5秒后自动隐藏错误提示
        setTimeout(() => {
            if (errorDiv && errorDiv.parentNode) {
                errorDiv.style.display = 'none';
            }
        }, 5000);
    }
}

// 当前要设置的属性信息
let currentProperty = null;

// 保存时间戳属性
// 属性帮助内容存储（使用localStorage持久化）
const propertyHelpStorage = {};

// 加载帮助内容
function loadHelpContent() {
    try {
        const saved = localStorage.getItem('property_help_content');
        if (saved) {
            Object.assign(propertyHelpStorage, JSON.parse(saved));
        }
    } catch (e) {
        console.error('加载帮助内容失败:', e);
    }
}

// 保存帮助内容
function saveHelpContentToStorage() {
    try {
        localStorage.setItem('property_help_content', JSON.stringify(propertyHelpStorage));
    } catch (e) {
        console.error('保存帮助内容失败:', e);
    }
}

// 显示实时数据展示界面帮助
function showInfoHelp() {
    const modal = document.getElementById('infoHelpModal');
    if (modal) {
        modal.style.display = 'block';
    }
}

// 关闭实时数据展示界面帮助
function closeInfoHelpModal() {
    const modal = document.getElementById('infoHelpModal');
    if (modal) {
        modal.style.display = 'none';
    }
}

// 显示属性设置界面帮助
function showSetHelp() {
    const modal = document.getElementById('setHelpModal');
    if (modal) {
        modal.style.display = 'block';
    }
}

// 关闭属性设置界面帮助
function closeSetHelpModal() {
    const modal = document.getElementById('setHelpModal');
    if (modal) {
        modal.style.display = 'none';
    }
}

// 显示属性帮助
function showPropertyHelp(identifier) {
    const modal = document.getElementById('helpModal');
    const propertyNameElement = document.getElementById('helpPropertyName');
    const helpTextElement = document.getElementById('helpTextContent');
    
    if (!modal || !propertyNameElement || !helpTextElement) return;
    
    // 获取属性名称
    const property = window.deviceProperties?.find(p => p.identifier === identifier);
    const propertyName = property ? property.name : identifier;
    
    // 设置属性名称
    propertyNameElement.textContent = propertyName || identifier;
    
    // 加载已保存的帮助内容
    loadHelpContent();
    helpTextElement.value = propertyHelpStorage[identifier] || '';
    
    // 显示模态框
    modal.style.display = 'block';
    modal.dataset.currentIdentifier = identifier;
}

// 关闭帮助模态框
function closeHelpModal() {
    const modal = document.getElementById('helpModal');
    if (modal) {
        modal.style.display = 'none';
    }
}

// 保存帮助内容
function saveHelpContent() {
    const modal = document.getElementById('helpModal');
    const helpTextElement = document.getElementById('helpTextContent');
    
    if (!modal || !helpTextElement) return;
    
    const identifier = modal.dataset.currentIdentifier;
    if (!identifier) return;
    
    // 保存到存储
    propertyHelpStorage[identifier] = helpTextElement.value;
    saveHelpContentToStorage();
    
    alert('使用方法已保存！');
    closeHelpModal();
}

// 更新滑块值显示
function updateSliderValue(identifier, value) {
    const valueElement = document.getElementById(`set_slider_value_${identifier}`);
    if (valueElement) {
        valueElement.textContent = value;
    }
}

// 微调滑块值
function adjustSliderValue(identifier, delta) {
    const sliderElement = document.getElementById(`set_input_${identifier}`);
    if (!sliderElement) return;
    
    const currentValue = parseInt(sliderElement.value) || 0;
    const min = parseInt(sliderElement.min) || 0;
    const max = parseInt(sliderElement.max) || 100;
    
    let newValue = currentValue + delta;
    // 限制在最小值和最大值之间
    newValue = Math.max(min, Math.min(max, newValue));
    
    // 更新滑块值
    sliderElement.value = newValue;
    // 触发input事件以更新显示
    updateSliderValue(identifier, newValue);
}

// 更新单选框状态样式
function updateRadioState(identifier, value) {
    const radioGroup = document.querySelector(`input[name="${identifier}"][value="${value}"]`)?.closest('.radio-group');
    if (radioGroup) {
        radioGroup.querySelectorAll('.radio-option').forEach(opt => {
            opt.classList.remove('checked');
        });
        const selectedOption = document.querySelector(`input[name="${identifier}"][value="${value}"]`)?.closest('.radio-option');
        if (selectedOption && document.querySelector(`input[name="${identifier}"][value="${value}"]`).checked) {
            selectedOption.classList.add('checked');
        }
    }
}

// 触发故障复位
async function triggerFaultReset(identifier) {
    const statusElement = document.getElementById(`set_status_${identifier}`);
    const cardElement = document.querySelector(`[data-identifier="${identifier}"]`);
    const button = cardElement ? cardElement.querySelector('.btn-reset') : null;
    
    if (!statusElement || !button) {
        alert('元素未找到');
        return;
    }
    
    // 显示执行中状态
    button.disabled = true;
    button.textContent = '执行中...';
    statusElement.innerHTML = '<span class="loading-text">正在执行故障复位...</span>';
    
    try {
        // 设置值为true（故障复位）
        await setDeviceProperty(identifier, true, 'bool');
        
        // 执行成功
        statusElement.innerHTML = '<span class="success-text">✓ 故障复位命令已下发</span>';
        button.textContent = '故障复位';
        button.disabled = false;
        
        // 3秒后清除状态提示
        setTimeout(() => {
            statusElement.innerHTML = '';
        }, 3000);
        
        // 延迟刷新当前值（等待设备响应）
        setTimeout(() => {
            queryDevicePropertyForSet(true);
        }, 1000);
    } catch (error) {
        statusElement.innerHTML = `<span class="error-text">✗ ${error.message || '执行失败'}</span>`;
        button.textContent = '故障复位';
        button.disabled = false;
    }
}

// 直接通过identifier保存时间戳属性
async function saveTimePropertyDirectly(identifier) {
    const inputElement = document.getElementById(`set_input_${identifier}`);
    const statusElement = document.getElementById(`set_status_${identifier}`);
    
    if (!inputElement || !statusElement) {
        alert('找不到对应的输入元素');
        return;
    }
    
    const datetimeValue = inputElement.value;
    if (!datetimeValue) {
        statusElement.innerHTML = '<span class="error-text">请选择日期时间</span>';
        return;
    }
    
    let timestamp;
    try {
        const date = new Date(datetimeValue);
        if (isNaN(date.getTime())) {
            throw new Error('日期时间格式错误');
        }
        timestamp = Math.floor(date.getTime() / 1000);
    } catch (e) {
        statusElement.innerHTML = '<span class="error-text">日期时间格式错误</span>';
        return;
    }
    
    // 显示保存中状态
    statusElement.innerHTML = '<span class="loading-text">正在保存...</span>';
    
    try {
        await setDeviceProperty(identifier, timestamp, 'date');
        
        // 保存成功
        statusElement.innerHTML = '<span class="success-text">✓ 保存成功</span>';
        
        // 更新当前值显示
        const currentValueElement = document.getElementById(`set_current_${identifier}`);
        if (currentValueElement) {
            const property = window.deviceProperties?.find(p => p.identifier === identifier);
            const propertyName = property?.name || '';
            currentValueElement.textContent = formatValue(String(timestamp), 'date', propertyName, identifier);
        }
        
        // 更新全局属性数据
        const property = window.deviceProperties?.find(p => p.identifier === identifier);
        if (property) {
            property.value = String(timestamp);
        }
        
        // 3秒后清除状态提示
        setTimeout(() => {
            statusElement.innerHTML = '';
        }, 3000);
    } catch (error) {
        statusElement.innerHTML = `<span class="error-text">✗ ${error.message || '保存失败'}</span>`;
    }
}

async function saveTimeProperty(propertyIndex, identifier) {
    const property = window.deviceProperties && window.deviceProperties[propertyIndex];
    if (!property) {
        alert('属性信息不存在，请重新加载');
        return;
    }

    const inputElement = document.getElementById(`input_${propertyIndex}`);
    const statusElement = document.getElementById(`status_${propertyIndex}`);
    const saveBtn = event.target;
    
    if (!inputElement) {
        alert('输入框未找到');
        return;
    }

    const datetimeValue = inputElement.value.trim();
    if (!datetimeValue) {
        statusElement.innerHTML = '<span class="error-text">请选择日期时间</span>';
        return;
    }

    // 将日期时间格式转换为时间戳（秒）
    let timestamp;
    try {
        const date = new Date(datetimeValue);
        if (isNaN(date.getTime())) {
            throw new Error('日期时间格式无效');
        }
        // 转换为10位秒级时间戳
        timestamp = Math.floor(date.getTime() / 1000);
    } catch (e) {
        statusElement.innerHTML = '<span class="error-text">日期时间格式错误</span>';
        return;
    }

    // 显示保存中状态
    saveBtn.disabled = true;
    saveBtn.textContent = '保存中...';
    statusElement.innerHTML = '<span class="loading-text">正在保存...</span>';

    try {
        await setDeviceProperty(identifier, timestamp, 'date');
        
        // 保存成功
        statusElement.innerHTML = '<span class="success-text">✓ 保存成功</span>';
        saveBtn.textContent = '💾 保存时间戳';
        saveBtn.disabled = false;
        
        // 更新当前值显示
        const currentValueDiv = inputElement.closest('.property-card-body').querySelector('.current-value');
        if (currentValueDiv) {
            currentValueDiv.style.opacity = '0.5';
            currentValueDiv.style.transition = 'opacity 0.3s';
            setTimeout(() => {
                currentValueDiv.innerHTML = formatValue(String(timestamp), 'date', property.name, property.identifier);
                currentValueDiv.style.opacity = '1';
            }, 150);
        }
        
        // 更新全局属性数据
        if (window.deviceProperties && window.deviceProperties[propertyIndex]) {
            window.deviceProperties[propertyIndex].value = String(timestamp);
            window.deviceProperties[propertyIndex].time = Math.floor(Date.now() / 1000);
        }
        
        // 3秒后清除状态提示
        setTimeout(() => {
            statusElement.innerHTML = '';
        }, 3000);
    } catch (error) {
        statusElement.innerHTML = `<span class="error-text">✗ ${error.message || '保存失败'}</span>`;
        saveBtn.textContent = '💾 保存时间戳';
        saveBtn.disabled = false;
    }
}

// 批量保存所有属性
async function saveAllProperties() {
    if (!window.deviceProperties || window.deviceProperties.length === 0) {
        alert('没有可保存的属性');
        return;
    }

    const saveAllBtn = document.querySelector('.btn-save-all');
    const statusElement = document.getElementById('saveAllStatus');
    
    // 收集所有需要保存的属性（排除时间戳和故障复位）
    const propertiesToSave = [];
    window.deviceProperties.forEach((property) => {
        if (property.data_type === 'date') {
            return; // 跳过时间戳属性
        }
        
        const identifier = property.identifier || '';
        
        // 跳过故障复位属性（有单独的按钮）
        if (identifier === 'ERROR_Reset' || identifier === 'ERROR_Reset2') {
            return;
        }
        
        // 检查是单选框还是普通输入框
        let newValue = '';
        const radioTrue = document.getElementById(`set_input_${identifier}_true`);
        const radioFalse = document.getElementById(`set_input_${identifier}_false`);
        
        if (radioTrue && radioFalse) {
            // 单选框
            if (radioTrue.checked) {
                newValue = 'true';
            } else if (radioFalse.checked) {
                newValue = 'false';
            } else {
                return; // 没有选中任何选项，跳过
            }
        } else {
            // 普通输入框或滑块
            const inputElement = document.getElementById(`set_input_${identifier}`);
            if (!inputElement) return;
            
            // 检查是否是滑块类型
            const isSliderProperty = ['DOT_Time', 'Freq', 'Freq2', 'Run_Time', 'Run_Time2'].includes(identifier);
            if (isSliderProperty && inputElement.type === 'range') {
                // 滑块类型：直接获取滑块值
                newValue = inputElement.value;
            } else {
                // 其他类型：获取输入框值
                newValue = inputElement.value.trim();
                if (!newValue) return; // 跳过空值
            }
        }
        
        // 检查值是否改变
        const currentValue = String(property.value || '-');
        if (newValue !== currentValue) {
            propertiesToSave.push({
                identifier: identifier,
                dataType: property.data_type,
                value: newValue,
                name: property.name
            });
        }
    });

    if (propertiesToSave.length === 0) {
        statusElement.innerHTML = '<span class="info-text">没有需要保存的属性（所有值都未改变）</span>';
        setTimeout(() => {
            statusElement.innerHTML = '';
        }, 3000);
        return;
    }

    // 显示保存中状态
    saveAllBtn.disabled = true;
    saveAllBtn.textContent = `保存中... (${propertiesToSave.length}个属性)`;
    statusElement.innerHTML = `<span class="loading-text">正在保存 ${propertiesToSave.length} 个属性...</span>`;

    try {
        const productId = document.getElementById('productId').value.trim();
        const deviceName = document.getElementById('deviceName').value.trim();
        const accessKey = document.getElementById('accessKey').value.trim();
        const expiration = parseInt(document.getElementById('expiration').value) || 3600;

        if (!productId || !deviceName || !accessKey) {
            throw new Error('请先配置产品信息');
        }

        const res = `products/${productId}`;
        const authorization = await generateAuthorization('sha1', res, accessKey, expiration);
        
        // 构建批量请求参数
        const params = {};
        propertiesToSave.forEach(item => {
            let value = item.value;
            
            // 根据数据类型转换值
            if (item.dataType === 'bool') {
                value = (value === 'true' || value === true) ? true : false;
            } else if (item.dataType === 'int32' || item.dataType === 'int64') {
                value = parseInt(value);
                if (isNaN(value)) throw new Error(`${item.name}: 请输入有效的整数`);
            } else if (item.dataType === 'float' || item.dataType === 'double') {
                value = parseFloat(value);
                if (isNaN(value)) throw new Error(`${item.name}: 请输入有效的数字`);
            } else if (item.dataType === 'struct') {
                try {
                    value = JSON.parse(value);
                } catch (e) {
                    throw new Error(`${item.name}: JSON格式错误`);
                }
            }
            
            params[item.identifier] = value;
        });

        const requestBody = {
            product_id: productId,
            device_name: deviceName,
            params: params
        };

        // 发送POST请求
        const response = await fetch('https://iot-api.heclouds.com/thingmodel/set-device-property', {
            method: 'POST',
            headers: {
                'Authorization': authorization,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(requestBody)
        });

        const data = await response.json();

        if (data.code === 0) {
            if (data.data && data.data.code === 200) {
                // 保存成功
                statusElement.innerHTML = `<span class="success-text">✓ 成功保存 ${propertiesToSave.length} 个属性</span>`;
                saveAllBtn.textContent = '💾 全部保存';
                saveAllBtn.disabled = false;
                
                // 更新所有卡片的当前值显示
                propertiesToSave.forEach(item => {
                    const property = window.deviceProperties?.find(p => p.identifier === item.identifier);
                    const currentValueElement = document.getElementById(`set_current_${item.identifier}`);
                    if (currentValueElement && property) {
                        let displayValue = '';
                        if (item.dataType === 'bool') {
                            displayValue = formatBoolDisplay(item.value, property.name, property.identifier);
                        } else {
                            displayValue = formatValue(item.value, item.dataType, property.name, property.identifier);
                        }
                        currentValueElement.style.opacity = '0.5';
                        currentValueElement.style.transition = 'opacity 0.3s';
                        setTimeout(() => {
                            currentValueElement.textContent = displayValue;
                            currentValueElement.style.opacity = '1';
                        }, 150);
                    }
                    
                    // 更新全局属性数据
                    if (property) {
                        property.value = String(item.value);
                        property.time = Math.floor(Date.now() / 1000);
                    }
                });
                
                // 3秒后清除状态提示
                setTimeout(() => {
                    statusElement.innerHTML = '';
                }, 3000);
            } else {
                throw new Error(`设备响应失败：${data.data?.msg || '未知错误'}`);
            }
        } else {
            throw new Error(`保存失败：${data.msg || '未知错误'} (错误码: ${data.code})`);
        }
    } catch (error) {
        statusElement.innerHTML = `<span class="error-text">✗ ${error.message || '保存失败'}</span>`;
        saveAllBtn.textContent = '💾 全部保存';
        saveAllBtn.disabled = false;
    }
}

// 直接在卡片上保存属性（保留用于兼容，但不再使用）
async function savePropertyDirectly(propertyIndex, identifier, dataType) {
    const property = window.deviceProperties && window.deviceProperties[propertyIndex];
    if (!property) {
        alert('属性信息不存在，请重新加载');
        return;
    }

    const inputElement = document.getElementById(`input_${propertyIndex}`);
    const statusElement = document.getElementById(`status_${propertyIndex}`);
    const saveBtn = event.target;
    
    if (!inputElement) {
        alert('输入框未找到');
        return;
    }

    let value = '';
    if (dataType === 'struct') {
        value = inputElement.value.trim();
        if (!value) {
            statusElement.innerHTML = '<span class="error-text">请输入属性值</span>';
            return;
        }
        // 验证JSON格式
        try {
            JSON.parse(value);
        } catch (e) {
            statusElement.innerHTML = '<span class="error-text">JSON格式错误</span>';
            return;
        }
    } else {
        value = inputElement.value.trim();
        if (!value) {
            statusElement.innerHTML = '<span class="error-text">请输入属性值</span>';
            return;
        }
    }

    // 显示保存中状态
    saveBtn.disabled = true;
    saveBtn.textContent = '保存中...';
    statusElement.innerHTML = '<span class="loading-text">正在保存...</span>';

    try {
        await setDeviceProperty(identifier, value, dataType);
        
        // 保存成功
        statusElement.innerHTML = '<span class="success-text">✓ 保存成功</span>';
        saveBtn.textContent = '💾 保存';
        saveBtn.disabled = false;
        
        // 更新全局属性数据
        if (window.deviceProperties && window.deviceProperties[propertyIndex]) {
            // 根据数据类型转换值用于存储
            let storedValue = value;
            if (dataType === 'bool') {
                storedValue = (value === 'true' || value === true) ? 'true' : 'false';
            } else if (dataType === 'int32' || dataType === 'int64') {
                storedValue = String(parseInt(value));
            } else if (dataType === 'float' || dataType === 'double') {
                storedValue = String(parseFloat(value));
            } else if (dataType === 'date') {
                storedValue = String(parseInt(value));
            } else if (dataType === 'struct') {
                storedValue = value; // JSON字符串
            }
            window.deviceProperties[propertyIndex].value = storedValue;
            window.deviceProperties[propertyIndex].time = Math.floor(Date.now() / 1000); // 更新时间戳
        }
        
        // 更新当前值显示（平滑更新，不刷新整个页面）
        const currentValueDiv = inputElement.closest('.property-card-body').querySelector('.current-value');
        if (currentValueDiv) {
            // 添加淡入淡出效果
            currentValueDiv.style.opacity = '0.5';
            currentValueDiv.style.transition = 'opacity 0.3s';
            setTimeout(() => {
                currentValueDiv.innerHTML = formatValue(value, dataType, property.name, property.identifier);
                currentValueDiv.style.opacity = '1';
            }, 150);
        }
        
        // 3秒后清除状态提示
        setTimeout(() => {
            statusElement.innerHTML = '';
        }, 3000);
    } catch (error) {
        // 保存失败
        statusElement.innerHTML = `<span class="error-text">✗ ${error.message || '保存失败'}</span>`;
        saveBtn.textContent = '💾 保存';
        saveBtn.disabled = false;
    }
}

// 打开设置属性模态框（保留用于兼容，但不再使用）
function openSetPropertyModal(propertyIndex) {
    if (!window.deviceProperties || !window.deviceProperties[propertyIndex]) {
        alert('属性信息不存在，请重新查询');
        return;
    }
    const property = window.deviceProperties[propertyIndex];
    currentProperty = property;
    const modal = document.getElementById('setPropertyModal');
    const dataType = property.data_type || '';
    const currentValue = property.value || '-';
    
    // 填充属性信息
    document.getElementById('modalPropertyName').textContent = property.name || '-';
    document.getElementById('modalPropertyIdentifier').textContent = property.identifier || '-';
    document.getElementById('modalPropertyDataType').textContent = dataType || '-';
    
    // 显示当前值
    let currentValueDisplay = currentValue;
    if (dataType === 'struct' || isJsonValue(currentValue, dataType)) {
        try {
            const parsed = JSON.parse(currentValue);
            currentValueDisplay = JSON.stringify(parsed, null, 2);
        } catch (e) {
            currentValueDisplay = currentValue;
        }
    }
    document.getElementById('modalPropertyCurrentValue').innerHTML = 
        `<pre style="margin:0;background:#f5f5f5;padding:8px;border-radius:4px;max-height:100px;overflow:auto;">${escapeHtml(currentValueDisplay)}</pre>`;
    
    // 根据数据类型设置输入框
    const valueInput = document.getElementById('modalPropertyValue');
    const valueJsonInput = document.getElementById('modalPropertyValueJson');
    const valueHint = document.getElementById('modalValueHint');
    
    if (dataType === 'struct') {
        valueInput.style.display = 'none';
        valueJsonInput.style.display = 'block';
        valueJsonInput.value = '';
        if (currentValue !== '-') {
            try {
                const parsed = JSON.parse(currentValue);
                valueJsonInput.value = JSON.stringify(parsed, null, 2);
            } catch (e) {
                valueJsonInput.value = currentValue;
            }
        }
        valueHint.textContent = '请输入JSON格式的对象，例如：{"key1": "value1", "key2": 123}';
    } else if (dataType === 'bool') {
        valueInput.style.display = 'block';
        valueJsonInput.style.display = 'none';
        valueInput.type = 'text';
        valueInput.placeholder = '请输入 true 或 false';
        valueInput.value = currentValue === 'true' ? 'true' : (currentValue === 'false' ? 'false' : '');
        valueHint.textContent = '布尔类型：输入 true 或 false';
    } else if (dataType === 'int32' || dataType === 'int64') {
        valueInput.style.display = 'block';
        valueJsonInput.style.display = 'none';
        valueInput.type = 'number';
        valueInput.placeholder = '请输入整数';
        valueInput.value = currentValue !== '-' ? currentValue : '';
        valueHint.textContent = '整数类型：请输入数字';
    } else if (dataType === 'float' || dataType === 'double') {
        valueInput.style.display = 'block';
        valueJsonInput.style.display = 'none';
        valueInput.type = 'number';
        valueInput.step = 'any';
        valueInput.placeholder = '请输入小数';
        valueInput.value = currentValue !== '-' ? currentValue : '';
        valueHint.textContent = '浮点数类型：请输入数字（可包含小数点）';
    } else if (dataType === 'date') {
        valueInput.style.display = 'block';
        valueJsonInput.style.display = 'none';
        valueInput.type = 'number';
        valueInput.placeholder = '请输入时间戳（秒）';
        valueInput.value = currentValue !== '-' ? currentValue : '';
        valueHint.textContent = '日期类型：请输入10位秒级时间戳';
    } else {
        valueInput.style.display = 'block';
        valueJsonInput.style.display = 'none';
        valueInput.type = 'text';
        valueInput.placeholder = '请输入属性值';
        valueInput.value = currentValue !== '-' ? currentValue : '';
        valueHint.textContent = '字符串类型：请输入文本';
    }
    
    modal.style.display = 'block';
}

// 关闭设置属性模态框
function closeSetPropertyModal() {
    const modal = document.getElementById('setPropertyModal');
    modal.style.display = 'none';
    currentProperty = null;
}

// 点击模态框外部关闭（已在文件末尾统一处理）

// 确认设置属性
async function confirmSetProperty() {
    if (!currentProperty) {
        alert('属性信息丢失，请重新查询');
        return;
    }

    const dataType = currentProperty.data_type || '';
    const valueInput = document.getElementById('modalPropertyValue');
    const valueJsonInput = document.getElementById('modalPropertyValueJson');
    const confirmBtn = document.getElementById('confirmSetBtn');
    
    let value = '';
    if (dataType === 'struct') {
        value = valueJsonInput.value.trim();
        if (!value) {
            alert('请输入属性值');
            return;
        }
        // 验证JSON格式
        try {
            JSON.parse(value);
        } catch (e) {
            alert('JSON格式错误，请检查输入');
            return;
        }
    } else {
        value = valueInput.value.trim();
        if (!value) {
            alert('请输入属性值');
            return;
        }
    }

    confirmBtn.disabled = true;
    confirmBtn.textContent = '设置中...';

    try {
        await setDeviceProperty(currentProperty.identifier, value, dataType);
    } catch (error) {
        alert('设置失败: ' + error.message);
    } finally {
        confirmBtn.disabled = false;
        confirmBtn.textContent = '确认设置';
    }
}

// 设置设备属性
async function setDeviceProperty(identifier, value, dataType) {
    const productId = document.getElementById('productId').value.trim();
    const deviceName = document.getElementById('deviceName').value.trim();
    const accessKey = document.getElementById('accessKey').value.trim();
    const expiration = parseInt(document.getElementById('expiration').value) || 3600;
    
    // 根据数据类型转换值
    if (dataType === 'bool') {
        if (value === 'true' || value === true) {
            value = true;
        } else if (value === 'false' || value === false) {
            value = false;
        } else {
            throw new Error('布尔类型值无效');
        }
    } else if (dataType === 'int32' || dataType === 'int64') {
        const intValue = parseInt(value);
        if (isNaN(intValue)) {
            throw new Error('请输入有效的整数');
        }
        value = intValue;
    } else if (dataType === 'float' || dataType === 'double') {
        const floatValue = parseFloat(value);
        if (isNaN(floatValue)) {
            throw new Error('请输入有效的数字');
        }
        value = floatValue;
    } else if (dataType === 'date') {
        const dateValue = parseInt(value);
        if (isNaN(dateValue)) {
            throw new Error('请输入有效的时间戳');
        }
        value = dateValue;
    } else if (dataType === 'struct') {
        // struct类型需要是JSON字符串，但发送时需要解析为对象
        try {
            value = JSON.parse(value);
        } catch (e) {
            throw new Error('JSON格式错误');
        }
    }

    if (!productId || !deviceName || !accessKey) {
        throw new Error('请填写完整的配置信息');
    }

    try {
        // 构建资源标识（使用产品鉴权）
        const res = `products/${productId}`;
        
        // 生成authorization
        const authorization = await generateAuthorization('sha1', res, accessKey, expiration);
        
        // 构建请求参数
        const params = {};
        params[identifier] = value;
        
        const requestBody = {
            product_id: productId,
            device_name: deviceName,
            params: params
        };
        
        // 发送POST请求
        const response = await fetch('https://iot-api.heclouds.com/thingmodel/set-device-property', {
            method: 'POST',
            headers: {
                'Authorization': authorization,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(requestBody)
        });

        const data = await response.json();

        if (data.code === 0) {
            // 设置成功
            if (data.data && data.data.code === 200) {
                alert(`设置成功！\n设备响应：${data.data.msg || 'success'}`);
                closeSetPropertyModal();
                // 不再自动刷新整个页面，避免闪烁
                // 如果需要最新数据，用户可以手动刷新
            } else {
                throw new Error(`设备响应失败：${data.data?.msg || '未知错误'} (响应码: ${data.data?.code || 'N/A'})`);
            }
        } else {
            throw new Error(`设置失败：${data.msg || '未知错误'} (错误码: ${data.code})`);
        }
    } catch (error) {
        if (error.message) {
            throw error;
        }
        throw new Error('请求失败: ' + error.message);
    }
}

// ========== 自动刷新定时器 ==========
let autoRefreshTimer = null;
let autoRefreshInterval = 30000; // 默认30秒刷新一次
let isRefreshing = false; // 防止重复刷新

function startAutoRefresh() {
    // 清除已有定时器
    stopAutoRefresh();
    
    // 设置新的定时器
    autoRefreshTimer = setInterval(() => {
        // 如果正在刷新，跳过本次刷新
        if (isRefreshing) {
            return;
        }
        
        // 根据当前激活的标签页刷新对应的面板
        const activeTab = document.querySelector('.tab-content.active');
        if (activeTab) {
            const tabId = activeTab.id;
            if (tabId === 'infoTab') {
                refreshDevicePropertySilently();
                // 每5分钟刷新一次图表数据（避免频繁请求）
                if (!window.lastChartRefresh || Date.now() - window.lastChartRefresh > 5 * 60 * 1000) {
                    if (typeof Chart !== 'undefined') {
                        try {
                            drawDailyPowerChart();
                            drawDailyRunCountChart();
                            window.lastChartRefresh = Date.now();
                        } catch (e) {
                            console.error('自动刷新图表失败:', e);
                        }
                    }
                }
            } else if (tabId === 'setTab') {
                refreshDevicePropertyForSetSilently();
            }
        }
    }, autoRefreshInterval);
}

function stopAutoRefresh() {
    if (autoRefreshTimer) {
        clearInterval(autoRefreshTimer);
        autoRefreshTimer = null;
    }
}

function toggleAutoRefresh() {
    const checkbox = document.getElementById('autoRefreshCheckbox');
    if (checkbox.checked) {
        startAutoRefresh();
    } else {
        stopAutoRefresh();
    }
}

// ========== 标签页切换功能 ==========
function switchTab(tabName, clickedBtn) {
    // 隐藏所有标签页内容
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.classList.remove('active');
    });
    
    // 移除所有按钮的active状态
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    
    // 显示选中的标签页
    document.getElementById(tabName + 'Tab').classList.add('active');
    
    // 激活对应的按钮
    if (clickedBtn) {
        clickedBtn.classList.add('active');
    } else {
        // 如果没有传入按钮，通过tabName查找
        document.querySelectorAll('.tab-btn').forEach(btn => {
            if (btn.textContent.includes(tabName === 'info' ? '实时数据展示' : tabName === 'set' ? '属性设置' : '属性查询')) {
                btn.classList.add('active');
            }
        });
    }
    
    // 根据标签页自动加载数据
    if (tabName === 'info') {
        // 信息展示界面：如果还没有数据，自动加载
        if (!window.deviceProperties || window.deviceProperties.length === 0) {
            queryDeviceProperty();
        }
    } else if (tabName === 'set') {
        // 属性设置界面：自动加载可设置属性
        queryDevicePropertyForSet();
    }
}

// ========== 配置管理功能 ==========
function openConfigModal() {
    document.getElementById('configModal').style.display = 'block';
}

function closeConfigModal() {
    document.getElementById('configModal').style.display = 'none';
}

function saveConfig() {
    const productId = document.getElementById('productId').value.trim();
    const deviceName = document.getElementById('deviceName').value.trim();
    const accessKey = document.getElementById('accessKey').value.trim();
    
    if (!productId || !deviceName || !accessKey) {
        alert('请填写完整的配置信息！');
        return;
    }
    
    // 保存到本地存储
    localStorage.setItem('onenet_config', JSON.stringify({
        productId,
        deviceName,
        accessKey,
        expiration: parseInt(document.getElementById('expiration').value) || 3600
    }));
    
    alert('配置已保存！');
    closeConfigModal();
}

// 加载配置
function loadConfig() {
    const saved = localStorage.getItem('onenet_config');
    if (saved) {
        try {
            const config = JSON.parse(saved);
            document.getElementById('productId').value = config.productId || '';
            document.getElementById('deviceName').value = config.deviceName || '';
            document.getElementById('accessKey').value = config.accessKey || '';
            document.getElementById('expiration').value = config.expiration || 3600;
        } catch (e) {
            console.error('加载配置失败:', e);
        }
    }
}

// 获取属性的友好描述
function getPropertyDescription(name, identifier) {
    const nameLower = (name || '').toLowerCase();
    const idLower = (identifier || '').toLowerCase();
    
    // 加水电磁阀：真=开启，假=关闭
    if (nameLower.includes('加水电磁阀') || idLower.includes('dcf')) {
        return '真=开启，假=关闭';
    }
    // 道闸开门延时
    if (nameLower.includes('道闸开门延时') || idLower.includes('dot_time')) {
        return '单位：秒';
    }
    // 道闸开关
    if (nameLower.includes('道闸开关') || idLower.includes('dz_on')) {
        return '真=打开道闸，假=道闸已关闭';
    }
    // 故障复位（东泵）：真=故障，假=无故障
    if (nameLower.includes('故障复位') && !nameLower.includes('2') && idLower.includes('error_reset') && !idLower.includes('2')) {
        return '真=故障，假=无故障（东泵变频器）';
    }
    // 故障复位2（西泵）：真=故障，假=无故障
    if (nameLower.includes('故障复位2') || (idLower.includes('error_reset2'))) {
        return '真=故障，假=无故障（西泵变频器）';
    }
    // 手自动状态
    if (nameLower.includes('手自动') || idLower.includes('auto_off')) {
        return '真=自动，假=手动（来车不自动启动）';
    }
    // 喷水压力（东侧）
    if (nameLower.includes('喷水压力') && !nameLower.includes('2') && idLower.includes('freq') && !idLower.includes('2')) {
        return '洗车平台东侧喷水压力（单位：%）';
    }
    // 喷水压力2（西侧）
    if (nameLower.includes('喷水压力2') || idLower.includes('freq2')) {
        return '洗车平台西侧喷水压力（单位：%）';
    }
    // 启动_停止（东泵）
    if (nameLower.includes('启动_停止') && !nameLower.includes('2') && idLower.includes('on_off1')) {
        return '洗车平台东泵启动与停止（真=正在运行，假=待机中）';
    }
    // 启动_停止2（西泵）
    if (nameLower.includes('启动_停止2') || idLower.includes('on_off2')) {
        return '洗车平台西泵启动与停止（真=正在运行，假=待机中）';
    }
    // 运行时间（东泵）
    if (nameLower.includes('运行时间') && !nameLower.includes('2') && idLower.includes('run_time') && !idLower.includes('2')) {
        return '洗车平台东泵运行时间（单位：秒）';
    }
    // 运行时间2（西泵）
    if (nameLower.includes('运行时间2') || idLower.includes('run_time2')) {
        return '洗车平台西泵运行时间（单位：秒）';
    }
    
    return '';
}

// 格式化bool类型的显示值
function formatBoolDisplay(value, name, identifier) {
    const nameLower = (name || '').toLowerCase();
    const idLower = (identifier || '').toLowerCase();
    const boolValue = value === 'true' || value === true || value === '1';
    
    // 加水电磁阀：真=开启，假=关闭
    if (nameLower.includes('加水电磁阀') || idLower.includes('dcf')) {
        return boolValue ? '开启' : '关闭';
    }
    
    // 道闸开关：真=打开道闸，假=道闸已关闭
    if (nameLower.includes('道闸开关') || idLower.includes('dz_on')) {
        return boolValue ? '打开道闸' : '道闸已关闭';
    }
    
    // 洗车平台状态（ON_OFF）：真=启用，假=停用
    if ((idLower === 'on_off' || (nameLower.includes('洗车平台状态') && !nameLower.includes('东泵') && !nameLower.includes('西泵'))) && !idLower.includes('on_off1') && !idLower.includes('on_off2')) {
        return boolValue ? '启用' : '停用';
    }
    
    // 启动_停止（ON_OFF1/ON_OFF2）：真=正在运行，假=待机中
    if (nameLower.includes('启动_停止') || (idLower.includes('on_off') && (idLower.includes('on_off1') || idLower.includes('on_off2')))) {
        return boolValue ? '正在运行' : '待机中';
    }
    
    // 故障复位：真=故障，假=无故障
    if (nameLower.includes('故障复位') || idLower.includes('error_reset')) {
        return boolValue ? '故障' : '无故障';
    }
    
    // 手自动状态：真=自动，假=手动（来车不自动启动）
    if (nameLower.includes('手自动') || idLower.includes('auto_off')) {
        return boolValue ? '自动' : '手动（来车不自动启动）';
    }
    
    return boolValue ? 'true' : 'false';
}

// ========== 属性设置界面功能 ==========
async function queryDevicePropertyForSet(isSilentRefresh = false) {
    const productId = document.getElementById('productId').value.trim();
    const deviceName = document.getElementById('deviceName').value.trim();
    const accessKey = document.getElementById('accessKey').value.trim();
    const expiration = parseInt(document.getElementById('expiration').value) || 3600;
    
    if (!productId || !deviceName || !accessKey) {
        if (!isSilentRefresh) {
            console.error('配置信息不完整');
        }
        return;
    }

    try {
        const res = `products/${productId}`;
        const authorization = await generateAuthorization('sha1', res, accessKey, expiration);
        const apiUrl = `https://iot-api.heclouds.com/thingmodel/query-device-property?product_id=${encodeURIComponent(productId)}&device_name=${encodeURIComponent(deviceName)}`;
        
        // 创建超时控制器（30秒超时）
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

        if (data.code === 0) {
            let dataList = null;
            if (Array.isArray(data.data)) {
                dataList = data.data;
            } else if (data.data && Array.isArray(data.data.list)) {
                dataList = data.data.list;
            } else if (data.data && Array.isArray(data.data.data)) {
                dataList = data.data.data;
            }
            
            if (!dataList || dataList.length === 0) {
                if (!isSilentRefresh) {
                    const propertyList = document.getElementById('setPropertyList');
                    if (propertyList) {
                        propertyList.innerHTML = '<div class="empty-state"><p>暂无可设置的属性</p></div>';
                    }
                }
                return;
            }

            // 筛选可设置的属性
            const writableProperties = dataList.filter(item => {
                const accessMode = item.access_mode || '读写';
                return accessMode === '读写' || accessMode === '只写';
            });

            if (writableProperties.length === 0) {
                if (!isSilentRefresh) {
                    const propertyList = document.getElementById('setPropertyList');
                    if (propertyList) {
                        propertyList.innerHTML = '<div class="empty-state"><p>暂无可设置的属性</p></div>';
                    }
                }
                return;
            }

            // 保存到全局
            window.deviceProperties = writableProperties;
            
            // 更新预定义的输入元素
            writableProperties.forEach(item => {
                const identifier = item.identifier || '';
                const dataType = item.data_type || '';
                const currentValue = item.value || '-';
                const propertyName = item.name || '';
                
                // 更新当前值显示
                const currentValueElement = document.getElementById(`set_current_${identifier}`);
                const currentSliderElement = document.getElementById(`set_current_slider_${identifier}`);
                
                // 检查是否是滑块类型的属性
                const isSliderProperty = ['DOT_Time', 'Freq', 'Freq2', 'Run_Time', 'Run_Time2'].includes(identifier);
                
                if (isSliderProperty) {
                    // 滑块类型：更新进度条和数值显示
                    const numValue = parseFloat(currentValue) || 0;
                    const progressFillElement = document.getElementById(`set_current_fill_${identifier}`);
                    
                    // 计算进度百分比
                    let maxValue = 99;
                    if (identifier === 'Freq' || identifier === 'Freq2') {
                        maxValue = 100;
                    }
                    const percentage = (numValue / maxValue) * 100;
                    
                    // 更新进度条
                    if (progressFillElement) {
                        progressFillElement.style.width = `${Math.min(100, Math.max(0, percentage))}%`;
                    }
                    
                    // 更新数值显示
                    if (currentValueElement) {
                        currentValueElement.textContent = numValue;
                    }
                } else {
                    // 非滑块类型：使用原来的显示方式
                    if (currentValueElement) {
                        let displayValue = '';
                        if (dataType === 'bool') {
                            displayValue = formatBoolDisplay(currentValue, propertyName, identifier);
                        } else {
                            displayValue = formatValue(currentValue, dataType, propertyName, identifier);
                        }
                        currentValueElement.textContent = displayValue || '-';
                    }
                }
                
                // 更新输入框（跳过故障复位，因为它使用按钮）
                if (identifier !== 'ERROR_Reset' && identifier !== 'ERROR_Reset2') {
                    if (dataType === 'bool') {
                        // 对于bool类型，检查是单选框还是select
                        const radioTrue = document.getElementById(`set_input_${identifier}_true`);
                        const radioFalse = document.getElementById(`set_input_${identifier}_false`);
                        
                        if (radioTrue && radioFalse) {
                            // 单选框
                            const boolValue = currentValue === 'true' || currentValue === true || currentValue === '1';
                            radioTrue.checked = boolValue;
                            radioFalse.checked = !boolValue;
                            
                            // 更新选中状态的CSS类
                            const radioGroup = radioTrue.closest('.radio-group');
                            if (radioGroup) {
                                radioGroup.querySelectorAll('.radio-option').forEach(opt => {
                                    opt.classList.remove('checked');
                                });
                                const selectedOption = (boolValue ? radioTrue : radioFalse).closest('.radio-option');
                                if (selectedOption) {
                                    selectedOption.classList.add('checked');
                                }
                            }
                        } else {
                            // select下拉框
                            const inputElement = document.getElementById(`set_input_${identifier}`);
                            if (inputElement) {
                                const boolValue = currentValue === 'true' || currentValue === true ? 'true' : 'false';
                                inputElement.value = boolValue;
                            }
                        }
                    } else {
                        const inputElement = document.getElementById(`set_input_${identifier}`);
                        if (inputElement) {
                            if (dataType === 'date') {
                                // 对于date类型，转换为datetime-local格式
                                try {
                                    let ts = parseInt(currentValue);
                                    if (ts.toString().length === 10) {
                                        ts = ts * 1000;
                                    }
                                    const date = new Date(ts);
                                    if (!isNaN(date.getTime())) {
                                        const year = date.getFullYear();
                                        const month = String(date.getMonth() + 1).padStart(2, '0');
                                        const day = String(date.getDate()).padStart(2, '0');
                                        const hours = String(date.getHours()).padStart(2, '0');
                                        const minutes = String(date.getMinutes()).padStart(2, '0');
                                        inputElement.value = `${year}-${month}-${day}T${hours}:${minutes}`;
                                    }
                                } catch (e) {
                                    inputElement.value = '';
                                }
                            } else {
                                // 检查是否是滑块类型
                                const isSliderProperty = ['DOT_Time', 'Freq', 'Freq2', 'Run_Time', 'Run_Time2'].includes(identifier);
                                if (isSliderProperty && inputElement.type === 'range') {
                                    // 滑块类型：设置滑块值和显示值
                                    const numValue = parseFloat(currentValue) || 0;
                                    inputElement.value = numValue;
                                    const valueElement = document.getElementById(`set_slider_value_${identifier}`);
                                    if (valueElement) {
                                        valueElement.textContent = numValue;
                                    }
                                } else {
                                    // 对于其他类型，直接设置值
                                    inputElement.value = currentValue !== '-' ? currentValue : '';
                                }
                            }
                        }
                    }
                }
            });
        } else {
            if (!isSilentRefresh) {
                alert(`加载失败: ${data.msg || '未知错误'}`);
            }
        }
    } catch (error) {
        // 处理不同类型的错误
        let errorMessage = '请求失败: ';
        if (error.name === 'AbortError') {
            errorMessage = '请求超时，请检查网络连接后重试';
        } else if (error.message) {
            errorMessage += error.message;
        } else {
            errorMessage += '网络错误，请检查网络连接';
        }
        
        if (!isSilentRefresh) {
            alert(errorMessage);
        }
    }
}

// ========== 图表功能 ==========
// 图表实例
let dailyPowerChart = null;
let dailyRunCountChart = null;
let waterLevelChart = null;
let pressureChart_Freq = null;
let pressureChart_Freq2 = null;
let thermometerChart_ShuiWen = null;

// 获取每天23:30的历史数据
async function getDailyHistoryData(identifier, days = 7) {
    const productId = document.getElementById('productId').value.trim();
    const deviceName = document.getElementById('deviceName').value.trim();
    const accessKey = document.getElementById('accessKey').value.trim();
    const expiration = parseInt(document.getElementById('expiration').value) || 3600;
    
    if (!productId || !deviceName || !accessKey) {
        return null;
    }
    
    try {
        const res = `products/${productId}`;
        const authorization = await generateAuthorization('sha1', res, accessKey, expiration);
        
        // 获取最近N天的数据，每天23:30的数据
        const dataPoints = [];
        const now = new Date();
        
        for (let i = days - 1; i >= 0; i--) {
            const targetDate = new Date(now);
            targetDate.setDate(targetDate.getDate() - i);
            targetDate.setHours(23, 30, 0, 0);
            
            // 查询当天的数据范围（从00:00到23:59:59）
            const startTime = new Date(targetDate);
            startTime.setHours(0, 0, 0, 0);
            const endTime = new Date(targetDate);
            endTime.setHours(23, 59, 59, 999);
            
            const startTimestamp = startTime.getTime();
            const endTimestamp = endTime.getTime();
            
            const apiUrl = `https://iot-api.heclouds.com/thingmodel/query-device-property-history?product_id=${encodeURIComponent(productId)}&device_name=${encodeURIComponent(deviceName)}&identifier=${encodeURIComponent(identifier)}&start_time=${startTimestamp}&end_time=${endTimestamp}&sort=1&offset=0&limit=1000`;
            
            const response = await fetch(apiUrl, {
                method: 'GET',
                headers: {
                    'Authorization': authorization,
                    'Content-Type': 'application/json'
                }
            });
            
            const data = await response.json();
            
            if (data.code === 0 && data.data && data.data.list && data.data.list.length > 0) {
                // 优先找23:30前后的数据，如果没有则找当天最后一次上报的数据
                let selectedData = null;
                let closestTo2330 = null;
                let minDiffTo2330 = Infinity;
                let latestData = null;
                let latestTime = 0;
                
                data.data.list.forEach(item => {
                    const itemTime = parseInt(item.time);
                    const itemDate = new Date(itemTime);
                    
                    // 检查是否在23:30之前（当天的数据）
                    if (itemDate.getDate() === targetDate.getDate() && 
                        itemDate.getMonth() === targetDate.getMonth() &&
                        itemDate.getFullYear() === targetDate.getFullYear()) {
                        
                        // 优先找23:30前后的数据（23:00-23:59之间）
                        if (itemDate.getHours() === 23) {
                            const diff = Math.abs(itemTime - targetDate.getTime());
                            if (diff < minDiffTo2330) {
                                minDiffTo2330 = diff;
                                closestTo2330 = item;
                            }
                        }
                        
                        // 同时记录当天最后一次上报的数据
                        if (itemTime > latestTime) {
                            latestTime = itemTime;
                            latestData = item;
                        }
                    }
                });
                
                // 优先使用23:30附近的数据，如果没有则使用当天最后一次数据
                selectedData = closestTo2330 || latestData;
                
                if (selectedData) {
                    dataPoints.push({
                        date: targetDate,
                        value: parseFloat(selectedData.value) || 0,
                        time: parseInt(selectedData.time)
                    });
                }
            }
        }
        
        return dataPoints;
    } catch (error) {
        console.error('获取历史数据失败:', error);
        return null;
    }
}

// 绘制每日耗电量折线图
async function drawDailyPowerChart() {
    const ctx = document.getElementById('dailyPowerChart');
    if (!ctx) return;
    
    // 获取最近7天的累计耗电量数据
    const dataPoints = await getDailyHistoryData('KWh', 7);
    
    if (!dataPoints || dataPoints.length === 0) {
        ctx.parentElement.innerHTML = '<p style="text-align:center;color:#999;padding:20px;">暂无历史数据</p>';
        return;
    }
    
    // 计算每日耗电量（当天23:30的值减去前一天23:30的值）
    const dailyPower = [];
    const labels = [];
    
    for (let i = 1; i < dataPoints.length; i++) {
        const today = dataPoints[i].value;
        const yesterday = dataPoints[i - 1].value;
        const daily = Math.max(0, today - yesterday); // 确保不为负数
        dailyPower.push(daily);
        
        const date = new Date(dataPoints[i].date);
        labels.push(`${date.getMonth() + 1}/${date.getDate()}`);
    }
    
    // 如果只有一天的数据，显示当天的累计值
    if (dataPoints.length === 1) {
        dailyPower.push(dataPoints[0].value);
        const date = new Date(dataPoints[0].date);
        labels.push(`${date.getMonth() + 1}/${date.getDate()}`);
    }
    
    // 检查 Chart.js 是否已加载
    if (typeof Chart === 'undefined') {
        console.warn('Chart.js 未加载，无法绘制图表');
        ctx.parentElement.innerHTML = '<p style="text-align:center;color:#999;padding:20px;">图表库加载中...</p>';
        // 延迟重试
        setTimeout(() => drawDailyPowerChart(), 1000);
        return;
    }
    
    // 销毁旧图表
    if (dailyPowerChart && typeof dailyPowerChart.destroy === 'function') {
        try {
            dailyPowerChart.destroy();
        } catch (e) {
            console.warn('销毁旧图表失败:', e);
        }
    }
    
    // 创建新图表
    dailyPowerChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: '每日耗电量 (千瓦时)',
                data: dailyPower,
                borderColor: '#ffd700',
                backgroundColor: 'rgba(255, 215, 0, 0.1)',
                borderWidth: 2,
                fill: true,
                tension: 0.4,
                pointRadius: 5,
                pointHoverRadius: 7,
                pointBackgroundColor: '#ffd700',
                pointBorderColor: '#fff',
                pointBorderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            aspectRatio: 2,
            plugins: {
                legend: {
                    display: true,
                    position: 'top'
                },
                tooltip: {
                    mode: 'index',
                    intersect: false,
                    callbacks: {
                        label: function(context) {
                            return context.dataset.label + ': ' + context.parsed.y.toFixed(2) + ' 千瓦时';
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    title: {
                        display: true,
                        text: '耗电量 (千瓦时)'
                    },
                    ticks: {
                        callback: function(value) {
                            return value.toFixed(1);
                        }
                    }
                },
                x: {
                    title: {
                        display: true,
                        text: '日期'
                    }
                }
            }
        }
    });
}

// 更新喷水压力仪表盘
function updatePressureChart(identifier, pressureValue) {
    const canvasId = `pressureChart_${identifier}`;
    const valueId = `pressureValue_${identifier}`;
    const ctx = document.getElementById(canvasId);
    const valueElement = document.getElementById(valueId);
    
    if (!ctx || !valueElement) return;
    
    // 解析压力值（可能是字符串，需要提取数字）
    let pressure = 0;
    if (typeof pressureValue === 'string') {
        // 提取数字部分
        const match = pressureValue.match(/(\d+\.?\d*)/);
        if (match) {
            pressure = parseFloat(match[1]);
        }
    } else {
        pressure = parseFloat(pressureValue) || 0;
    }
    
    // 限制在0-100范围内
    pressure = Math.max(0, Math.min(100, pressure));
    
    // 更新数值显示
    valueElement.textContent = `${pressure.toFixed(1)}%`;
    
    // 检查 Chart.js 是否已加载
    if (typeof Chart === 'undefined') {
        console.warn('Chart.js 未加载，无法绘制压力图表');
        valueElement.textContent = `${pressure.toFixed(1)}% (图表加载中...)`;
        return;
    }
    
    // 销毁旧图表
    if (identifier === 'Freq' && pressureChart_Freq && typeof pressureChart_Freq.destroy === 'function') {
        try {
            pressureChart_Freq.destroy();
        } catch (e) {
            console.warn('销毁压力图表失败:', e);
        }
    } else if (identifier === 'Freq2' && pressureChart_Freq2 && typeof pressureChart_Freq2.destroy === 'function') {
        try {
            pressureChart_Freq2.destroy();
        } catch (e) {
            console.warn('销毁压力图表失败:', e);
        }
    }
    
    // 创建半圆形仪表盘（使用doughnut图表）
    const chartConfig = {
        type: 'doughnut',
        data: {
            labels: ['压力', '剩余'],
            datasets: [{
                data: [pressure, 100 - pressure],
                backgroundColor: [
                    getPressureColor(pressure),
                    '#e0e0e0'
                ],
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            aspectRatio: 1,
            cutout: '75%',
            rotation: -90,
            circumference: 180,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    enabled: false
                }
            }
        }
    };
    
    if (identifier === 'Freq') {
        pressureChart_Freq = new Chart(ctx, chartConfig);
    } else if (identifier === 'Freq2') {
        pressureChart_Freq2 = new Chart(ctx, chartConfig);
    }
}

// 根据压力值获取颜色
function getPressureColor(pressure) {
    if (pressure < 30) {
        return '#4caf50'; // 绿色 - 低压力
    } else if (pressure < 70) {
        return '#2196f3'; // 蓝色 - 中等压力
    } else {
        return '#f44336'; // 红色 - 高压力
    }
}

// 更新温度计图表
function updateThermometerChart(identifier, temperatureValue) {
    const canvasId = `thermometerChart_${identifier}`;
    const valueId = `thermometerValue_${identifier}`;
    const ctx = document.getElementById(canvasId);
    const valueElement = document.getElementById(valueId);
    
    if (!ctx || !valueElement) return;
    
    // 解析温度值（可能是字符串，需要提取数字）
    let temperature = 0;
    if (typeof temperatureValue === 'string') {
        // 提取数字部分（可能包含负号）
        const match = temperatureValue.match(/(-?\d+\.?\d*)/);
        if (match) {
            temperature = parseFloat(match[1]);
        }
    } else {
        temperature = parseFloat(temperatureValue) || 0;
    }
    
    // 温度范围：-25 到 40
    const minTemp = -25;
    const maxTemp = 40;
    temperature = Math.max(minTemp, Math.min(maxTemp, temperature));
    
    // 计算温度百分比（0-100%）
    const tempRange = maxTemp - minTemp;
    const tempPercentage = ((temperature - minTemp) / tempRange) * 100;
    
    // 更新数值显示
    valueElement.textContent = `${temperature.toFixed(1)}°C`;
    
    // 检查 Chart.js 是否已加载
    if (typeof Chart === 'undefined') {
        console.warn('Chart.js 未加载，无法绘制温度图表');
        valueElement.textContent = `${temperature.toFixed(1)}°C (图表加载中...)`;
        return;
    }
    
    // 销毁旧图表
    if (identifier === 'ShuiWen' && thermometerChart_ShuiWen && typeof thermometerChart_ShuiWen.destroy === 'function') {
        try {
            thermometerChart_ShuiWen.destroy();
        } catch (e) {
            console.warn('销毁温度图表失败:', e);
        }
    }
    
    // 创建温度计样式的垂直条形图（使用doughnut图表创建圆形温度计）
    const chartConfig = {
        type: 'doughnut',
        data: {
            labels: ['温度', '剩余'],
            datasets: [{
                data: [tempPercentage, 100 - tempPercentage],
                backgroundColor: [
                    getTemperatureColor(temperature),
                    '#e0e0e0'
                ],
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            aspectRatio: 1,
            cutout: '70%',
            rotation: -90,
            circumference: 180,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    enabled: true,
                    callbacks: {
                        label: function(context) {
                            if (context.label === '温度') {
                                return `温度: ${temperature.toFixed(1)}°C`;
                            }
                            return '';
                        }
                    }
                }
            }
        }
    };
    
    if (identifier === 'ShuiWen') {
        thermometerChart_ShuiWen = new Chart(ctx, chartConfig);
    }
}

// 根据温度值获取颜色
function getTemperatureColor(temperature) {
    if (temperature < 0) {
        return '#2196f3'; // 蓝色 - 低温
    } else if (temperature < 15) {
        return '#4caf50'; // 绿色 - 正常低温
    } else if (temperature < 30) {
        return '#ff9800'; // 橙色 - 正常高温
    } else {
        return '#f44336'; // 红色 - 高温
    }
}

// 更新水池水位饼图
function updateWaterLevelChart(waterLevelValue) {
    const ctx = document.getElementById('waterLevelChart');
    const infoElement = document.getElementById('waterLevelInfo');
    if (!ctx || !infoElement) return;
    
    // 解析水位值（可能是字符串，需要提取数字）
    let waterLevel = 0;
    if (typeof waterLevelValue === 'string') {
        // 提取数字部分
        const match = waterLevelValue.match(/(\d+\.?\d*)/);
        if (match) {
            waterLevel = parseFloat(match[1]);
        }
    } else {
        waterLevel = parseFloat(waterLevelValue) || 0;
    }
    
    // 水位值单位是0.1米，需要转换为米
    const waterLevelInMeters = waterLevel / 10;
    const maxLevel = 2.0; // 满水2米
    const lowLevel = 0.6; // 缺水阈值0.6米
    
    // 计算水位百分比
    const percentage = Math.min(100, Math.max(0, (waterLevelInMeters / maxLevel) * 100));
    
    // 更新信息显示
    let statusText = '';
    let statusColor = '#4caf50';
    if (waterLevelInMeters < lowLevel) {
        statusText = '⚠️ 缺水';
        statusColor = '#f44336';
    } else if (waterLevelInMeters >= maxLevel) {
        statusText = '✓ 满水';
        statusColor = '#4caf50';
    } else {
        statusText = '正常';
        statusColor = '#2196f3';
    }
    
    infoElement.innerHTML = `
        <div style="text-align:center;margin-top:10px;">
            <div style="font-size:18px;font-weight:600;color:#333;">${waterLevelInMeters.toFixed(1)} 米</div>
            <div style="font-size:12px;color:${statusColor};margin-top:5px;">${statusText}</div>
        </div>
    `;
    
    // 检查 Chart.js 是否已加载
    if (typeof Chart === 'undefined') {
        console.warn('Chart.js 未加载，无法绘制水位图表');
        infoElement.innerHTML = `
            <div style="text-align:center;margin-top:10px;">
                <div style="font-size:18px;font-weight:600;color:#333;">${waterLevelInMeters.toFixed(1)} 米</div>
                <div style="font-size:12px;color:${statusColor};margin-top:5px;">${statusText}</div>
                <div style="font-size:10px;color:#999;margin-top:5px;">图表加载中...</div>
            </div>
        `;
        return;
    }
    
    // 销毁旧图表
    if (waterLevelChart && typeof waterLevelChart.destroy === 'function') {
        try {
            waterLevelChart.destroy();
        } catch (e) {
            console.warn('销毁水位图表失败:', e);
        }
    }
    
    // 准备饼图数据
    const filled = percentage;
    const empty = 100 - percentage;
    
    // 根据水位状态设置颜色
    let filledColor = '#4caf50'; // 正常-绿色
    if (waterLevelInMeters < lowLevel) {
        filledColor = '#f44336'; // 缺水-红色
    } else if (waterLevelInMeters >= maxLevel) {
        filledColor = '#2196f3'; // 满水-蓝色
    }
    
    // 创建饼图
    waterLevelChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['已用水位', '剩余容量'],
            datasets: [{
                data: [filled, empty],
                backgroundColor: [
                    filledColor,
                    '#e0e0e0'
                ],
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            aspectRatio: 1,
            cutout: '60%',
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            const label = context.label || '';
                            const value = context.parsed || 0;
                            if (label === '当前水位') {
                                return `${label}: ${waterLevelInMeters.toFixed(1)} 米 (${value.toFixed(1)}%)`;
                            } else {
                                return `${label}: ${(maxLevel - waterLevelInMeters).toFixed(1)} 米 (${value.toFixed(1)}%)`;
                            }
                        }
                    }
                }
            }
        }
    });
}

// 绘制每日运行次数折线图
async function drawDailyRunCountChart() {
    const ctx = document.getElementById('dailyRunCountChart');
    if (!ctx) return;
    
    // 获取最近7天的运行次数数据
    const dataPoints = await getDailyHistoryData('RunCount', 7);
    
    if (!dataPoints || dataPoints.length === 0) {
        ctx.parentElement.innerHTML = '<p style="text-align:center;color:#999;padding:20px;">暂无历史数据</p>';
        return;
    }
    
    const runCounts = dataPoints.map(item => parseInt(item.value) || 0);
    const labels = dataPoints.map(item => {
        const date = new Date(item.date);
        return `${date.getMonth() + 1}/${date.getDate()}`;
    });
    
    // 检查 Chart.js 是否已加载
    if (typeof Chart === 'undefined') {
        console.warn('Chart.js 未加载，无法绘制图表');
        ctx.parentElement.innerHTML = '<p style="text-align:center;color:#999;padding:20px;">图表库加载中...</p>';
        // 延迟重试
        setTimeout(() => drawDailyRunCountChart(), 1000);
        return;
    }
    
    // 销毁旧图表
    if (dailyRunCountChart && typeof dailyRunCountChart.destroy === 'function') {
        try {
            dailyRunCountChart.destroy();
        } catch (e) {
            console.warn('销毁运行次数图表失败:', e);
        }
    }
    
    // 创建新图表
    dailyRunCountChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: '每日运行次数',
                data: runCounts,
                borderColor: '#667eea',
                backgroundColor: 'rgba(102, 126, 234, 0.1)',
                borderWidth: 2,
                fill: true,
                tension: 0.4,
                pointRadius: 5,
                pointHoverRadius: 7,
                pointBackgroundColor: '#667eea',
                pointBorderColor: '#fff',
                pointBorderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            aspectRatio: 2,
            plugins: {
                legend: {
                    display: true,
                    position: 'top'
                },
                tooltip: {
                    mode: 'index',
                    intersect: false,
                    callbacks: {
                        label: function(context) {
                            return context.dataset.label + ': ' + context.parsed.y + ' 次';
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    title: {
                        display: true,
                        text: '运行次数'
                    },
                    ticks: {
                        stepSize: 1
                    }
                },
                x: {
                    title: {
                        display: true,
                        text: '日期'
                    }
                }
            }
        }
    });
}

// ========== 历史记录查询功能 ==========
let currentHistoryPage = 0;
let historyPageSize = 10;
let historyTotalRecords = 0;

async function queryPropertyHistory() {
    const productId = document.getElementById('productId').value.trim();
    const deviceName = document.getElementById('deviceName').value.trim();
    const accessKey = document.getElementById('accessKey').value.trim();
    const expiration = parseInt(document.getElementById('expiration').value) || 3600;
    const identifier = document.getElementById('historyIdentifier').value.trim();
    const startTime = document.getElementById('historyStartTime').value;
    const endTime = document.getElementById('historyEndTime').value;
    const sort = document.getElementById('historySort').value;
    const limit = parseInt(document.getElementById('historyLimit').value) || 10;
    const offset = parseInt(document.getElementById('historyOffset').value) || 0;

    if (!productId || !deviceName || !accessKey) {
        alert('请先配置产品信息！点击右上角"配置"按钮进行配置。');
        return;
    }

    if (!identifier) {
        alert('请输入属性标识符！');
        return;
    }

    if (!startTime || !endTime) {
        alert('请选择起始时间和结束时间！');
        return;
    }

    // 转换日期时间为时间戳（毫秒）
    const startTimestamp = new Date(startTime).getTime();
    const endTimestamp = new Date(endTime).getTime();

    if (startTimestamp >= endTimestamp) {
        alert('起始时间必须小于结束时间！');
        return;
    }

    const historyContent = document.getElementById('historyContent');
    const historyResult = document.getElementById('historyResult');
    historyResult.style.display = 'block';
    historyContent.innerHTML = '<div class="loading"><div class="spinner"></div><p>正在查询历史记录...</p></div>';

    try {
        const res = `products/${productId}`;
        const authorization = await generateAuthorization('sha1', res, accessKey, expiration);
        
        const apiUrl = `https://iot-api.heclouds.com/thingmodel/query-device-property-history?product_id=${encodeURIComponent(productId)}&device_name=${encodeURIComponent(deviceName)}&identifier=${encodeURIComponent(identifier)}&start_time=${startTimestamp}&end_time=${endTimestamp}&sort=${sort}&offset=${offset}&limit=${limit}`;
        
        const response = await fetch(apiUrl, {
            method: 'GET',
            headers: {
                'Authorization': authorization,
                'Content-Type': 'application/json'
            }
        });

        const data = await response.json();

        if (data.code === 0) {
            let dataList = [];
            if (Array.isArray(data.data)) {
                dataList = data.data;
            } else if (data.data && Array.isArray(data.data.list)) {
                dataList = data.data.list;
            }

            if (!dataList || dataList.length === 0) {
                historyContent.innerHTML = '<div class="empty-state"><p>该时间段内没有历史记录</p></div>';
                document.getElementById('pagination').style.display = 'none';
                document.getElementById('paginationInfo').textContent = '';
                return;
            }

            // 更新分页信息
            currentHistoryPage = Math.floor(offset / limit);
            historyPageSize = limit;
            historyTotalRecords = dataList.length;

            displayHistoryData(dataList, identifier, offset, limit);
        } else {
            historyContent.innerHTML = `<div class="error">查询失败: ${data.msg || '未知错误'} (错误码: ${data.code})</div>`;
            document.getElementById('pagination').style.display = 'none';
        }
    } catch (error) {
        historyContent.innerHTML = `<div class="error">请求失败: ${error.message}</div>`;
        document.getElementById('pagination').style.display = 'none';
    }
}

function displayHistoryData(dataList, identifier, offset, limit) {
    const historyContent = document.getElementById('historyContent');
    const paginationInfo = document.getElementById('paginationInfo');
    const pagination = document.getElementById('pagination');
    const pageInfo = document.getElementById('pageInfo');

    // 显示分页信息
    const currentPage = Math.floor(offset / limit) + 1;
    paginationInfo.textContent = `共找到 ${dataList.length} 条记录（第 ${currentPage} 页）`;

    // 构建表格
    let html = `
        <table class="history-table">
            <thead>
                <tr>
                    <th style="width: 20%;">序号</th>
                    <th style="width: 30%;">上报时间</th>
                    <th style="width: 50%;">属性值</th>
                </tr>
            </thead>
            <tbody>
    `;

    dataList.forEach((item, index) => {
        const time = formatTimestamp(item.time);
        const value = item.value || '-';
        
        html += `
            <tr>
                <td>${offset + index + 1}</td>
                <td class="time-cell">${time}</td>
                <td class="value-cell">
                    <pre style="margin:0;white-space:pre-wrap;font-size:12px;">${escapeHtml(String(value))}</pre>
                </td>
            </tr>
        `;
    });

    html += `
            </tbody>
        </table>
    `;

    historyContent.innerHTML = html;

    // 显示分页控件
    pageInfo.textContent = `第 ${currentPage} 页`;
    pagination.style.display = 'flex';
    
    // 更新分页按钮状态
    const prevBtn = pagination.querySelector('button:first-child');
    const nextBtn = pagination.querySelector('button:last-child');
    prevBtn.disabled = offset === 0;
    nextBtn.disabled = dataList.length < limit;
}

function loadHistoryPage(direction) {
    const currentOffset = parseInt(document.getElementById('historyOffset').value) || 0;
    const limit = parseInt(document.getElementById('historyLimit').value) || 10;
    
    let newOffset = currentOffset;
    if (direction === 'prev') {
        newOffset = Math.max(0, currentOffset - limit);
    } else if (direction === 'next') {
        newOffset = currentOffset + limit;
    }
    
    document.getElementById('historyOffset').value = newOffset;
    queryPropertyHistory();
}

// 点击模态框外部关闭
window.onclick = function(event) {
    const configModal = document.getElementById('configModal');
    const setPropertyModal = document.getElementById('setPropertyModal');
    const helpModal = document.getElementById('helpModal');
    const infoHelpModal = document.getElementById('infoHelpModal');
    const setHelpModal = document.getElementById('setHelpModal');
    if (event.target === configModal) {
        closeConfigModal();
    }
    if (event.target === setPropertyModal) {
        closeSetPropertyModal();
    }
    if (event.target === helpModal) {
        closeHelpModal();
    }
    if (event.target === infoHelpModal) {
        closeInfoHelpModal();
    }
    if (event.target === setHelpModal) {
        closeSetHelpModal();
    }
}

// 页面加载时初始化
window.addEventListener('DOMContentLoaded', function() {
    loadConfig();
    loadHelpContent(); // 加载帮助内容
    
    // 确保默认显示信息展示标签页
    switchTab('info');
    
    // 自动加载数据
    const productId = document.getElementById('productId').value.trim();
    const deviceName = document.getElementById('deviceName').value.trim();
    const accessKey = document.getElementById('accessKey').value.trim();
    
    if (productId && deviceName && accessKey) {
        // 自动加载信息展示数据
        setTimeout(() => {
            queryDeviceProperty();
            queryDeviceDetail();
            // 加载图表数据（延迟加载，等待Chart.js库加载完成）
            function loadCharts() {
                if (typeof Chart !== 'undefined') {
                    try {
                        drawDailyPowerChart();
                        drawDailyRunCountChart();
                    } catch (e) {
                        console.error('绘制图表失败:', e);
                    }
                } else {
                    // 如果Chart.js还未加载，继续等待（最多等待10秒）
                    if (!window.chartLoadRetries) {
                        window.chartLoadRetries = 0;
                    }
                    if (window.chartLoadRetries < 10) {
                        window.chartLoadRetries++;
                        console.warn(`Chart.js 未加载，1秒后重试 (${window.chartLoadRetries}/10)`);
                        setTimeout(loadCharts, 1000);
                    } else {
                        console.error('Chart.js 加载超时，请检查网络连接');
                    }
                }
            }
            setTimeout(loadCharts, 1000);
        }, 300);
        
        // 启动自动刷新
        startAutoRefresh();
    }
});


