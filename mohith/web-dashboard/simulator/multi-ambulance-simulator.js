// Multi-Ambulance Simulator with Collision Avoidance
const axios = require('axios');

const SERVER_URL = 'http://localhost:3000';

// Multiple ambulances with different starting positions
const ambulances = [
  {
    id: 'AMB001',
    name: 'Ambulance Alpha',
    startLat: 12.9756, // Trinity Circle
    startLng: 77.6040,
    color: '#e74c3c'
  },
  {
    id: 'AMB002',
    name: 'Ambulance Beta',
    startLat: 12.9716, // Dairy Circle
    startLng: 77.5946,
    color: '#3498db'
  },
  {
    id: 'AMB003',
    name: 'Ambulance Gamma',
    startLat: 12.9266, // Silk Board
    startLng: 77.6221,
    color: '#2ecc71'
  }
];

// Ambulance states
const ambulanceStates = new Map();

// Movement parameters
const SPEED = 0.0001;
const UPDATE_INTERVAL = 3000;
const COLLISION_DISTANCE = 0.002; // ~200 meters safety distance
const WAIT_TIME_ON_COLLISION = 5000; // Wait 5 seconds when too close

// Initialize ambulance states
ambulances.forEach(amb => {
  ambulanceStates.set(amb.id, {
    ...amb,
    currentLat: amb.startLat,
    currentLng: amb.startLng,
    prevLat: amb.startLat,
    prevLng: amb.startLng,
    currentHospital: null,
    currentRouteCoords: [],
    routeIndex: 0,
    isWaiting: false,
    waitUntil: 0
  });
});

// Calculate distance between two points (Haversine)
function calculateDistance(lat1, lng1, lat2, lng2) {
  const R = 6371; // Earth's radius in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLng/2) * Math.sin(dLng/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
}

// Check collision with other ambulances
function checkCollision(ambulanceId, lat, lng) {
  for (const [otherId, otherState] of ambulanceStates) {
    if (otherId === ambulanceId) continue;
    
    const distance = calculateDistance(
      lat, lng,
      otherState.currentLat, otherState.currentLng
    );
    
    if (distance < COLLISION_DISTANCE) {
      return { collision: true, withAmbulance: otherId, distance };
    }
  }
  return { collision: false };
}

// Calculate direction based on movement
function calculateDirection(currentLat, currentLng, prevLat, prevLng) {
  const latDiff = currentLat - prevLat;
  const lngDiff = currentLng - prevLng;
  
  if (Math.abs(latDiff) < 0.00001 && Math.abs(lngDiff) < 0.00001) {
    return 'N';
  }
  
  if (Math.abs(latDiff) > Math.abs(lngDiff)) {
    return latDiff > 0 ? 'N' : 'S';
  } else {
    return lngDiff > 0 ? 'E' : 'W';
  }
}

// Get OSRM route
async function getOSRMRoute(startLat, startLng, endLat, endLng) {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${startLng},${startLat};${endLng},${endLat}?overview=full&geometries=geojson`;
    const response = await axios.get(url);
    
    if (response.data.routes && response.data.routes.length > 0) {
      const coords = response.data.routes[0].geometry.coordinates;
      return coords.map(c => ({ lat: c[1], lng: c[0] }));
    }
  } catch (error) {
    console.error(`Failed to get OSRM route: ${error.message}`);
  }
  return [];
}

// Update single ambulance
async function updateAmbulance(ambulanceId) {
  const state = ambulanceStates.get(ambulanceId);
  
  // Check if waiting due to collision
  if (state.isWaiting && Date.now() < state.waitUntil) {
    console.log(`⏸️  ${ambulanceId} waiting (collision avoidance)...`);
    return;
  }
  
  state.isWaiting = false;
  
  const direction = calculateDirection(
    state.currentLat, state.currentLng,
    state.prevLat, state.prevLng
  );
  
  const payload = {
    id: ambulanceId,
    lat: state.currentLat,
    lng: state.currentLng,
    emergency: true,
    direction: direction,
    timestamp: new Date().toISOString()
  };

  try {
    const response = await axios.post(`${SERVER_URL}/api/ambulance`, payload);
    const { hospital } = response.data;
    
    console.log(`🚑 ${ambulanceId} → ${state.currentLat.toFixed(6)}, ${state.currentLng.toFixed(6)} [${direction}]`);
    console.log(`   🏥 Target: ${hospital.name}`);
    
    // Get route if hospital changed
    if (!state.currentHospital || state.currentHospital.id !== hospital.id) {
      state.currentHospital = hospital;
      console.log(`   🗺️  Calculating route to ${hospital.name}...`);
      
      state.currentRouteCoords = await getOSRMRoute(
        state.currentLat, state.currentLng,
        hospital.lat, hospital.lng
      );
      
      state.routeIndex = 0;
      console.log(`   ✓ Route: ${state.currentRouteCoords.length} points\n`);
    }

    // Move along route
    if (state.currentRouteCoords.length > state.routeIndex) {
      const nextPoint = state.currentRouteCoords[state.routeIndex];
      const distance = Math.sqrt(
        Math.pow(nextPoint.lat - state.currentLat, 2) +
        Math.pow(nextPoint.lng - state.currentLng, 2)
      );
      
      if (distance < 0.0001) {
        state.routeIndex++;
        if (state.routeIndex % 20 === 0) {
          console.log(`   📍 ${ambulanceId} Progress: ${Math.round((state.routeIndex / state.currentRouteCoords.length) * 100)}%`);
        }
      } else {
        // Calculate next position
        const latDiff = nextPoint.lat - state.currentLat;
        const lngDiff = nextPoint.lng - state.currentLng;
        const norm = Math.sqrt(latDiff * latDiff + lngDiff * lngDiff);
        
        const nextLat = state.currentLat + (latDiff / norm) * SPEED;
        const nextLng = state.currentLng + (lngDiff / norm) * SPEED;
        
        // Check for collision before moving
        const collisionCheck = checkCollision(ambulanceId, nextLat, nextLng);
        
        if (collisionCheck.collision) {
          console.log(`⚠️  ${ambulanceId} COLLISION ALERT with ${collisionCheck.withAmbulance} (${(collisionCheck.distance * 1000).toFixed(0)}m) - WAITING`);
          state.isWaiting = true;
          state.waitUntil = Date.now() + WAIT_TIME_ON_COLLISION;
          return;
        }
        
        // Safe to move
        state.prevLat = state.currentLat;
        state.prevLng = state.currentLng;
        state.currentLat = nextLat;
        state.currentLng = nextLng;
      }
    } else if (state.currentHospital) {
      // Check if reached hospital
      const distToHospital = Math.sqrt(
        Math.pow(state.currentHospital.lat - state.currentLat, 2) +
        Math.pow(state.currentHospital.lng - state.currentLng, 2)
      );
      
      if (distToHospital < 0.0005) {
        console.log(`\n🏁 ${ambulanceId} reached ${state.currentHospital.name}! Resetting...\n`);
        state.currentLat = state.startLat;
        state.currentLng = state.startLng;
        state.prevLat = state.startLat;
        state.prevLng = state.startLng;
        state.currentHospital = null;
        state.currentRouteCoords = [];
        state.routeIndex = 0;
      }
    }
    
  } catch (error) {
    console.error(`❌ ${ambulanceId} update failed:`, error.message);
  }
}

// Main simulation loop
async function simulate() {
  for (const ambulanceId of ambulanceStates.keys()) {
    await updateAmbulance(ambulanceId);
  }
}

console.log('🚑 Multi-Ambulance Simulator Started (with Collision Avoidance)');
console.log(`   ${ambulances.length} ambulances active:`);
ambulances.forEach(amb => {
  console.log(`   - ${amb.id} (${amb.name}): Starting at ${amb.startLat.toFixed(4)}, ${amb.startLng.toFixed(4)}`);
});
console.log(`   Collision safety distance: ${(COLLISION_DISTANCE * 111).toFixed(0)}m`);
console.log(`   Update interval: ${UPDATE_INTERVAL/1000}s\n`);

// Send initial updates
(async () => {
  for (const ambulanceId of ambulanceStates.keys()) {
    await updateAmbulance(ambulanceId);
    await new Promise(resolve => setTimeout(resolve, 500));
  }
})();

// Run simulation
setInterval(simulate, UPDATE_INTERVAL);
