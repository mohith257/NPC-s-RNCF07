# IoT Ambulance System - Software Simulator Guide

## Overview

This guide shows how to run the complete system without any hardware (ESP32, GPS, LEDs). Everything is simulated in software.

## Architecture

```
┌─────────────────┐
│  Web Dashboard  │ ← View real-time updates in browser
└────────┬────────┘
         │
┌────────▼────────┐
│   Node Server   │ ← Coordinates everything
│   (Port 3000)   │
└────────┬────────┘
         │
    ┌────┴────┬──────────┬───────────┐
    │         │          │           │
┌───▼───┐ ┌──▼──┐  ┌────▼─────┐ ┌──▼────┐
│Ambulance│Traffic│ │ Drivers  │ │Browser│
│Simulator│ Light │ │Simulator │ │Clients│
│         │Sim    │ │          │ │       │
└─────────┘└──────┘ └──────────┘ └───────┘
```

## Setup & Installation

### 1. Install Dependencies

```bash
cd web-dashboard
npm install
```

This installs:

- `axios` - HTTP client for simulators
- `socket.io-client` - Real-time communication for simulators
- All other required packages

### 2. Start the Server

```bash
npm start
```

Server will run on `http://localhost:3000`

## Running Simulators

Open **3 new terminal windows** (keep server running in first terminal):

### Terminal 2 - Ambulance Simulator

```bash
cd web-dashboard
npm run sim:ambulance
```

**What it does:**

- Simulates ambulance moving from start point to hospital
- Sends GPS coordinates every 2 seconds
- Automatically resets when reaching hospital
- Shows which traffic lights are in emergency mode

**Output:**

```
🚑 AMB001 → 37.774900, -122.419400
   Response: 2 traffic lights in emergency mode
```

### Terminal 3 - Traffic Light Simulator

```bash
cd web-dashboard
npm run sim:traffic
```

**What it does:**

- Simulates all traffic lights from `config/traffic-lights.json`
- Normal cycle: Green(10s) → Yellow(3s) → Red(10s)
- Switches to emergency (green) when ambulance within 700m
- Polls server every 2 seconds for status updates

**Output:**

```
🚦 TL001 → GREEN
🚨 TL002 → EMERGENCY MODE (GREEN for ambulance)
🚦 TL003 → YELLOW
```

### Terminal 4 - Driver Simulator

```bash
cd web-dashboard
npm run sim:drivers
```

**What it does:**

- Simulates 5 drivers at different locations
- Registers with server
- Receives alert notifications when ambulance nearby (within 2km)
- Simulates slight movement every 10 seconds

**Output:**

```
👤 Alice connected
✅ Alice registered at 37.7750, -122.4185
🔔 ALERT for Bob:
   Emergency vehicle approaching
   AMB001 is 845 m away. Please give way.
```

## View the Dashboard

Open browser and go to:

- **Main Dashboard:** http://localhost:3000/
- **Driver Alerts Page:** http://localhost:3000/driver-alerts.html

### Dashboard Features:

✅ Real-time ambulance movement (🚑 marker)
✅ Traffic lights with color status (green/red circles)
✅ Route line from ambulance to hospital
✅ Live status panel showing:

- Traffic light states
- Ambulance coordinates
- Distance and ETA to hospital
  ✅ Click traffic lights for popup info

## Testing Scenarios

### Scenario 1: Normal Operation

1. Start server + all simulators
2. Watch traffic lights cycle normally (green → yellow → red)
3. Observe ambulance moving on map

### Scenario 2: Emergency Mode

1. Wait for ambulance to approach a traffic light
2. When within 700m, traffic light turns RED (emergency)
3. Dashboard shows "EMERGENCY" status
4. Traffic light simulator logs emergency mode
5. Drivers near that area receive alerts

### Scenario 3: Multiple Traffic Lights

1. Watch as ambulance passes multiple intersections
2. See different lights entering/exiting emergency mode
3. Observe the 700m radius effect

## Configuration

### Add More Traffic Lights

Edit `config/traffic-lights.json`:

```json
[
  {
    "id": "TL004",
    "name": "4th Ave & Elm St",
    "lat": 37.778,
    "lng": -122.416
  }
]
```

### Add More Drivers

Edit `simulator/driver-simulator.js`:

```javascript
const drivers = [
  { id: "Driver6", lat: 37.78, lng: -122.415, name: "Frank" },
  // ... add more
];
```

### Adjust Ambulance Speed

Edit `simulator/ambulance-simulator.js`:

```javascript
const SPEED = 0.0002; // Increase for faster movement
const UPDATE_INTERVAL = 2000; // Decrease for more frequent updates
```

### Change Emergency Distance Threshold

Edit `web-dashboard/src/server.js` line ~46:

```javascript
if (d <= 700 && data.emergency) {  // Change 700 to desired meters
```

## Troubleshooting

### Port 3000 Already in Use

```bash
# Kill existing Node processes
taskkill //F //IM node.exe
# Or change port in .env file
PORT=3001
```

### Simulators Can't Connect

- Make sure server is running first
- Check if `http://localhost:3000` is accessible
- Verify no firewall blocking connections

### No Map Showing

- Check browser console for errors
- Leaflet/OpenStreetMap loads from CDN (needs internet)
- Try refreshing the page

### Markers Not Updating

- Open browser DevTools → Network tab
- Check if Socket.io is connected
- Look for `ambulance:update` events

## Advanced: Run All at Once

### Windows (PowerShell):

```powershell
# Terminal 1
npm start

# Terminal 2 - Run all simulators
npm run sim:ambulance
# (open new terminals for traffic and drivers)
```

### Linux/Mac:

```bash
# Start everything in background
npm start &
npm run sim:ambulance &
npm run sim:traffic &
npm run sim:drivers &
```

## Stop All Simulators

Press `Ctrl+C` in each terminal window, or:

```bash
taskkill //F //IM node.exe  # Windows
# or
pkill -f node               # Linux/Mac
```

## Next Steps

- Modify `config/traffic-lights.json` with real intersection coordinates
- Adjust emergency distance threshold
- Add more ambulances (duplicate simulator with different ID)
- Customize driver notification logic
- Add logging/analytics

---

**No Hardware Required!** Everything runs in software. Perfect for:

- Development & testing
- Demonstrations
- Proof of concept
- Learning IoT concepts
