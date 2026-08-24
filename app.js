// ====================================================
// 1. KONFIGURASI EMQX BROKER & MQTT OPTIONS
// ====================================================
const CONFIG = {
  host: 'wss://h6dca9e1.ala.asia-southeast1.emqxsl.com:8084/mqtt',
  options: {
    clientId: 'Mobile_GPS_' + Math.random().toString(16).substr(2, 6),
    username: 'rangga',        // Username dari EMQX Access Control
    password: 'Bebatu4n',      // Password dari EMQX Access Control
    clean: true,
    reconnectPeriod: 3000,
    connectTimeout: 30 * 1000
  },
  topicTelemetry: 'v1/devices/telemetry/gps',
  topicStatus: 'v1/devices/status'
};

// ====================================================
// 2. INISIALISASI PETA LEAFLET (MOBILE OPTIMIZED)
// ====================================================
const map = L.map('map', {
  zoomControl: false,
  attributionControl: false
}).setView([-7.7956, 110.3695], 15);

L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
  maxZoom: 19
}).addTo(map);

const pathTrail = L.polyline([], {
  color: '#38bdf8',
  weight: 5,
  opacity: 0.8,
  lineJoin: 'round'
}).addTo(map);

// Marker Icon dengan Arah Panah Heading
const vehicleIcon = L.divIcon({
  className: 'mobile-vehicle-marker',
  html: `<div id="markerArrow" style="
          width: 26px; 
          height: 26px; 
          background-color: #0284c7; 
          border: 3px solid #ffffff; 
          border-radius: 50%; 
          box-shadow: 0 0 12px #38bdf8;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: transform 0.3s ease;
        ">
          <i class="fa-solid fa-location-arrow" style="color: white; font-size: 12px;"></i>
         </div>`,
  iconSize: [26, 26],
  iconAnchor: [13, 13]
});

let marker = L.marker([-7.7956, 110.3695], { icon: vehicleIcon }).addTo(map);
let currentLatLng = null;
let isFirstFix = true;
let isPathVisible = true;

// ====================================================
// 3. UI SLIDING PANEL & BUTTON HANDLERS
// ====================================================
const bottomSheet = document.getElementById('bottomSheet');
const sheetHandle = document.getElementById('sheetHandle');

if (sheetHandle) {
  sheetHandle.addEventListener('click', () => {
    bottomSheet.classList.toggle('expanded');
  });
}

document.getElementById('btnRecenter')?.addEventListener('click', () => {
  if (currentLatLng) {
    map.setView(currentLatLng, 17, { animate: true });
    addLog('info', '[MAP] Recentered to vehicle position.');
  } else {
    addLog('warn', '[MAP] Position not locked yet.');
  }
});

document.getElementById('btnTogglePath')?.addEventListener('click', () => {
  isPathVisible = !isPathVisible;
  if (isPathVisible) {
    map.addLayer(pathTrail);
    addLog('info', '[UI] Path trail enabled.');
  } else {
    map.removeLayer(pathTrail);
    addLog('info', '[UI] Path trail hidden.');
  }
});

// ====================================================
// 4. KONEKSI MQTT (WEBSOCKET PORT 8084)
// ====================================================
const statusDot = document.querySelector('#mqttStatus .status-dot');
const statusText = document.querySelector('#mqttStatus .status-text');

addLog('info', '[MQTT] Connecting to EMQX Serverless...');
const client = mqtt.connect(CONFIG.host, CONFIG.options);

client.on('connect', () => {
  if (statusDot) statusDot.className = 'status-dot online';
  if (statusText) statusText.innerText = 'Online';
  addLog('success', '[MQTT] Connected to EMQX Cloud!');

  client.subscribe(CONFIG.topicTelemetry, (err) => {
    if (!err) addLog('info', `[MQTT] Subscribed to Telemetry Topic`);
  });
});

client.on('reconnect', () => {
  if (statusDot) statusDot.className = 'status-dot offline';
  if (statusText) statusText.innerText = 'Connecting...';
});

client.on('error', (err) => {
  addLog('error', `[MQTT Error]: ${err.message}`);
});

// ====================================================
// 5. PARSING DATA TELEMETRY & UPDATE UI
// ====================================================
client.on('message', (topic, payload) => {
  try {
    const data = JSON.parse(payload.toString());
    if (topic === CONFIG.topicTelemetry) {
      processGpsData(data);
    }
  } catch (e) {
    addLog('error', `[JSON Parsing Error]: ${e.message}`);
  }
});

function processGpsData(data) {
  const quickGpsStatus = document.getElementById('quickGpsStatus');
  const valSat = document.getElementById('valSatellites');
  if (valSat) valSat.innerText = data.satellites ?? 0;

  if (data.is_valid && data.lat !== undefined && data.lng !== undefined) {
    const lat = parseFloat(data.lat);
    const lng = parseFloat(data.lng);
    const speed = data.speed_kmh ? data.speed_kmh.toFixed(1) : "0.0";
    const alt = data.alt_m ? data.alt_m.toFixed(1) : "0.0";
    const heading = data.heading ? Math.round(data.heading) : 0;
    const timestamp = data.timestamp ? data.timestamp.split('T')[1].replace('.000Z', '') : '--:--:--';

    currentLatLng = new L.LatLng(lat, lng);

    // Update Elemen Text UI
    document.getElementById('quickSpeed').innerHTML = `${speed} <small>km/h</small>`;
    document.getElementById('valAltitude').innerText = `${alt} m`;
    document.getElementById('valTimestamp').innerText = timestamp;
    document.getElementById('valLat').innerText = lat.toFixed(6);
    document.getElementById('valLng').innerText = lng.toFixed(6);
    
    const valHeading = document.getElementById('valHeading');
    if (valHeading) valHeading.innerText = `${heading}°`;

    // Update Status Badge
    if (quickGpsStatus) {
      quickGpsStatus.className = 'badge badge-success';
      quickGpsStatus.innerText = 'GPS Lock';
    }

    // Update Peta Marker & Path Trail
    marker.setLatLng(currentLatLng);
    pathTrail.addLatLng(currentLatLng);

    // Rotate Marker Icon sesuai Kompas/Heading GPS
    const arrowEl = document.getElementById('markerArrow');
    if (arrowEl) {
      arrowEl.style.transform = `rotate(${heading}deg)`;
    }

    if (isFirstFix) {
      map.setView(currentLatLng, 17);
      isFirstFix = false;
      addLog('success', `[GPS LOCK] Position locked: ${lat.toFixed(4)}, ${lng.toFixed(4)}`);
    }
  } else {
    if (quickGpsStatus) {
      quickGpsStatus.className = 'badge badge-warning';
      quickGpsStatus.innerText = 'Searching...';
    }
    addLog('warn', `[GPS] Searching satellites... Count: ${data.satellites ?? 0}`);
  }
}

function addLog(type, msg) {
  const logConsole = document.getElementById('logConsole');
  if (!logConsole) return;
  
  const item = document.createElement('div');
  item.className = `log-item ${type}`;
  const time = new Date().toLocaleTimeString('id-ID', { hour12: false });
  item.innerText = `[${time}] ${msg}`;

  logConsole.appendChild(item);
  logConsole.scrollTop = logConsole.scrollHeight;
}