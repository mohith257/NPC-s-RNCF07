(function(){
  const socket = io();
  let map;
  let ambulanceMarkers = {}; // Multiple ambulance markers: id => marker
  let ambulanceRoutes = {}; // id => routing control
  let trafficMarkers = {};
  let hospitalMarkers = {};
  let trafficData = [];
  let hospitalData = [];
  let routeMarkersLayer = null;

  // Colors for different ambulances
  const ambulanceColors = {
    'AMB001': '#e74c3c', // Red
    'AMB002': '#3498db', // Blue
    'AMB003': '#2ecc71', // Green
    'AMB004': '#f39c12', // Orange
    'AMB005': '#9b59b6'  // Purple
  };

  // Initialize Leaflet map (OpenStreetMap)
  function initMap() {
    map = L.map('map').setView([12.9756, 77.6040], 14);
    
    // Add OpenStreetMap tile layer
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(map);

    // Create layer group for route markers
    routeMarkersLayer = L.layerGroup().addTo(map);

    // Load traffic lights config (intersections with multiple signals)
    fetch('/api/traffic-lights').then(r => r.json()).then(intersections => {
      trafficData = intersections;
      intersections.forEach(intersection => {
        intersection.signals.forEach(signal => {
          const icon = createTrafficLightIcon('green');
          const marker = L.marker([signal.lat, signal.lng], { icon })
            .addTo(map)
            .bindPopup(`<b>🚦 ${intersection.name}</b><br>Direction: ${signal.direction}<br>ID: ${signal.id}<br>Status: Normal`)
            .bindTooltip(`${signal.direction}`, { permanent: true, direction: 'top', offset: [0, -35], className: 'signal-label' });
          
          trafficMarkers[signal.id] = { marker, info: signal, intersection: intersection.name };
          addStatusListItem(signal.id, `${intersection.name} - ${signal.direction}`, 'Normal (Green)');
        });
      });
    });

    // Load hospitals config
    fetch('/api/hospitals').then(r => r.json()).then(list => {
      hospitalData = list;
      list.forEach(h => {
        const icon = createHospitalIcon();
        const marker = L.marker([h.lat, h.lng], { icon })
          .addTo(map)
          .bindPopup(`<b>🏥 ${h.name}</b><br>ID: ${h.id}`)
          .bindTooltip(h.name, { permanent: false, direction: 'top', offset: [0, -12] });
        
        hospitalMarkers[h.id] = { marker, info: h };
      });
    });
  }

  function createTrafficLightIcon(color) {
    // Create realistic traffic light with 3 lights stacked vertically
    const redActive = color === 'red' ? '#FF0000' : '#400000';
    const yellowActive = color === 'yellow' ? '#FFFF00' : '#404000';
    const greenActive = color === 'green' ? '#00FF00' : '#004000';
    
    const svgIcon = `
      <svg width="40" height="70" xmlns="http://www.w3.org/2000/svg">
        <!-- Traffic light pole -->
        <rect x="17" y="58" width="6" height="12" fill="#333"/>
        
        <!-- Traffic light box -->
        <rect x="8" y="2" width="24" height="56" rx="4" fill="#222" stroke="#000" stroke-width="2"/>
        
        <!-- Red light -->
        <circle cx="20" cy="12" r="7" fill="${redActive}" stroke="#000" stroke-width="1"/>
        
        <!-- Yellow light -->
        <circle cx="20" cy="30" r="7" fill="${yellowActive}" stroke="#000" stroke-width="1"/>
        
        <!-- Green light -->
        <circle cx="20" cy="48" r="7" fill="${greenActive}" stroke="#000" stroke-width="1"/>
        
        ${color === 'red' ? '<circle cx="20" cy="12" r="7" fill="#FF0000" opacity="0.9"><animate attributeName="opacity" values="0.7;1;0.7" dur="1s" repeatCount="indefinite"/></circle>' : ''}
        ${color === 'yellow' ? '<circle cx="20" cy="30" r="7" fill="#FFFF00" opacity="0.9"><animate attributeName="opacity" values="0.7;1;0.7" dur="1s" repeatCount="indefinite"/></circle>' : ''}
        ${color === 'green' ? '<circle cx="20" cy="48" r="7" fill="#00FF00" opacity="0.9"><animate attributeName="opacity" values="0.7;1;0.7" dur="1s" repeatCount="indefinite"/></circle>' : ''}
      </svg>
    `;
    return L.divIcon({
      html: svgIcon,
      className: 'traffic-light-marker',
      iconSize: [40, 70],
      iconAnchor: [20, 70]
    });
  }

  function createHospitalIcon() {
    const svgIcon = `
      <svg width="32" height="32" xmlns="http://www.w3.org/2000/svg">
        <circle cx="16" cy="16" r="14" fill="#DC143C" stroke="#fff" stroke-width="2"/>
        <text x="16" y="22" font-size="20" text-anchor="middle" fill="#fff">+</text>
      </svg>
    `;
    return L.divIcon({
      html: svgIcon,
      className: 'hospital-marker',
      iconSize: [32, 32],
      iconAnchor: [16, 16]
    });
  }

  function createAmbulanceIcon(ambulanceId) {
    const color = ambulanceColors[ambulanceId] || '#FF4444';
    const svgIcon = `
      <svg width="40" height="40" xmlns="http://www.w3.org/2000/svg">
        <circle cx="20" cy="20" r="18" fill="${color}" stroke="#fff" stroke-width="3">
          <animate attributeName="r" values="18;20;18" dur="1s" repeatCount="indefinite"/>
        </circle>
        <text x="20" y="28" font-size="22" text-anchor="middle" fill="#fff" font-weight="bold">🚑</text>
      </svg>
    `;
    return L.divIcon({
      html: svgIcon,
      className: 'ambulance-marker',
      iconSize: [40, 40],
      iconAnchor: [20, 20]
    });
  }

  function addStatusListItem(id, name, status) {
    const ul = document.getElementById('lightsList');
    const li = document.createElement('li');
    li.id = `tl-${id}`;
    li.textContent = `${name} (${id}) - ${status}`;
    ul.appendChild(li);
  }

  function updateStatusListItem(id, status) {
    const li = document.getElementById(`tl-${id}`);
    const tmData = trafficMarkers[id];
    if (li && tmData) {
      li.textContent = `${tmData.info.name} (${id}) - ${status}`;
    }
  }

  socket.on('ambulance:update', (data) => {
    const ambulanceId = data.id;
    const color = ambulanceColors[ambulanceId] || '#FF4444';
    
    // Create or update ambulance marker
    if (!ambulanceMarkers[ambulanceId]) {
      const icon = createAmbulanceIcon(ambulanceId);
      const marker = L.marker([data.lat, data.lng], { icon })
        .addTo(map)
        .bindPopup(`<b>🚑 ${ambulanceId}</b><br>Emergency: ${data.emergency}<br>Direction: ${data.direction || 'N/A'}`);
      
      ambulanceMarkers[ambulanceId] = marker;
      
      const li = document.createElement('li');
      li.id = `ambulance-${ambulanceId}`;
      li.style.borderLeft = `4px solid ${color}`;
      li.style.paddingLeft = '8px';
      li.innerHTML = `<strong>${ambulanceId}</strong>: ${data.lat.toFixed(6)}, ${data.lng.toFixed(6)}`;
      document.getElementById('ambulanceList').appendChild(li);
    } else {
      ambulanceMarkers[ambulanceId].setLatLng([data.lat, data.lng]);
      ambulanceMarkers[ambulanceId].setPopupContent(`<b>🚑 ${ambulanceId}</b><br>Emergency: ${data.emergency}<br>Direction: ${data.direction || 'N/A'}`);
    }
    
    // Update ambulance info
    const infoEl = document.getElementById(`ambulance-${ambulanceId}`);
    if (infoEl) {
      infoEl.innerHTML = `<strong>${ambulanceId}</strong>: ${data.lat.toFixed(6)}, ${data.lng.toFixed(6)} [${data.direction || 'N/A'}]`;
    }

    // Draw road-following route for this ambulance
    if (data.nearestHospital) {
      // Remove old routing control for this ambulance
      if (ambulanceRoutes[ambulanceId]) {
        map.removeControl(ambulanceRoutes[ambulanceId]);
      }

      // Create routing control with OSRM
      const routingControl = L.Routing.control({
        waypoints: [
          L.latLng(data.lat, data.lng),
          L.latLng(data.nearestHospital.lat, data.nearestHospital.lng)
        ],
        routeWhileDragging: false,
        addWaypoints: false,
        draggableWaypoints: false,
        fitSelectedRoutes: false,
        showAlternatives: false,
        lineOptions: {
          styles: [{ color: color, opacity: 0.7, weight: 4 }]
        },
        createMarker: function() { return null; }, // Hide default markers
        router: L.Routing.osrmv1({
          serviceUrl: 'https://router.project-osrm.org/route/v1'
        })
      }).addTo(map);

      ambulanceRoutes[ambulanceId] = routingControl;
    }
  });

  // Listen for intersection updates (directional traffic control)
  socket.on('intersection:update', (data) => {
    // data: { intersectionId, activeDirection, ambulanceId }
    const intersection = trafficData.find(i => i.id === data.intersectionId);
    if (!intersection) return;

    console.log(`🚦 Intersection ${data.intersectionId} - Active: ${data.activeDirection} for ${data.ambulanceId}`);

    // Update all signals at this intersection
    intersection.signals.forEach(signal => {
      const tmData = trafficMarkers[signal.id];
      if (tmData) {
        // Green for ambulance direction, red for others
        const isAmbulanceLane = signal.direction.charAt(0) === data.activeDirection;
        const color = isAmbulanceLane ? 'green' : 'red';
        const statusText = isAmbulanceLane 
          ? `EMERGENCY - CLEAR (Green)` 
          : `EMERGENCY - STOP (Red)`;

        const newIcon = createTrafficLightIcon(color);
        tmData.marker.setIcon(newIcon);
        tmData.marker.setPopupContent(`<b>🚦 ${intersection.name}</b><br>Direction: ${signal.direction}<br>ID: ${signal.id}<br>Status: ${statusText}`);
        updateStatusListItem(signal.id, statusText);
      }
    });
  });

  // Listen for intersection back to normal
  socket.on('intersection:normal', (data) => {
    const intersection = trafficData.find(i => i.id === data.intersectionId);
    if (!intersection) return;

    console.log(`🚦 Intersection ${data.intersectionId} - Back to normal cycle`);

    // Reset all signals to normal green
    intersection.signals.forEach(signal => {
      const tmData = trafficMarkers[signal.id];
      if (tmData) {
        const newIcon = createTrafficLightIcon('green');
        tmData.marker.setIcon(newIcon);
        tmData.marker.setPopupContent(`<b>🚦 ${intersection.name}</b><br>Direction: ${signal.direction}<br>ID: ${signal.id}<br>Status: Normal (Green)`);
        updateStatusListItem(signal.id, 'Normal (Green)');
      }
    });
  });

  // Initialize map on load
  initMap();
})();
