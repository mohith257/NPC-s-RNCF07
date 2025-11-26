// Traffic Light Simulator - simulates traffic light controllers
const axios = require('axios');
const io = require('socket.io-client');

const SERVER_URL = 'http://localhost:3000';

// Load traffic lights configuration
const trafficLights = require('../config/traffic-lights.json');

// State for each traffic light
const lightStates = {};

trafficLights.forEach(light => {
  lightStates[light.id] = {
    mode: 'normal',
    currentLight: 'green', // green, yellow, red
    cycleStartTime: Date.now(),
    info: light
  };
});

// Normal cycle timing
const CYCLE_TIMES = {
  green: 10000,  // 10 seconds
  yellow: 3000,  // 3 seconds
  red: 10000     // 10 seconds
};

const CHECK_INTERVAL = 2000; // Check server every 2 seconds

function runNormalCycle(lightId) {
  const state = lightStates[lightId];
  const elapsed = Date.now() - state.cycleStartTime;

  switch (state.currentLight) {
    case 'green':
      if (elapsed >= CYCLE_TIMES.green) {
        state.currentLight = 'yellow';
        state.cycleStartTime = Date.now();
        console.log(`🚦 ${lightId} → YELLOW`);
      }
      break;
    case 'yellow':
      if (elapsed >= CYCLE_TIMES.yellow) {
        state.currentLight = 'red';
        state.cycleStartTime = Date.now();
        console.log(`🚦 ${lightId} → RED`);
      }
      break;
    case 'red':
      if (elapsed >= CYCLE_TIMES.red) {
        state.currentLight = 'green';
        state.cycleStartTime = Date.now();
        console.log(`🚦 ${lightId} → GREEN`);
      }
      break;
  }
}

async function checkServerStatus(lightId) {
  try {
    const response = await axios.get(`${SERVER_URL}/api/traffic-light/${lightId}`);
    const serverMode = response.data.mode;
    const state = lightStates[lightId];

    if (serverMode === 'emergency' && state.mode !== 'emergency') {
      // Switch to emergency mode
      state.mode = 'emergency';
      state.currentLight = 'green';
      console.log(`🚨 ${lightId} → EMERGENCY MODE (GREEN for ambulance)`);
    } else if (serverMode === 'normal' && state.mode === 'emergency') {
      // Return to normal mode
      state.mode = 'normal';
      state.cycleStartTime = Date.now();
      console.log(`✅ ${lightId} → NORMAL MODE (resuming cycle)`);
    }
  } catch (error) {
    console.error(`❌ ${lightId}: Failed to check status -`, error.message);
  }
}

function simulate() {
  trafficLights.forEach(light => {
    const state = lightStates[light.id];
    
    if (state.mode === 'emergency') {
      // Stay green in emergency mode
      if (state.currentLight !== 'green') {
        state.currentLight = 'green';
      }
    } else {
      // Run normal cycle
      runNormalCycle(light.id);
    }
  });
}

// Initialize
console.log('🚦 Traffic Light Simulator Started');
console.log(`   Monitoring ${trafficLights.length} traffic lights:`);
trafficLights.forEach(light => {
  console.log(`   - ${light.id}: ${light.name}`);
});
console.log('');

// Check server status periodically
setInterval(() => {
  trafficLights.forEach(light => {
    checkServerStatus(light.id);
  });
}, CHECK_INTERVAL);

// Run simulation loop
setInterval(simulate, 1000);
