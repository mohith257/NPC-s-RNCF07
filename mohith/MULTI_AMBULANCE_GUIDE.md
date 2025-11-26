# Multi-Ambulance System with Collision Avoidance

## ✨ What's New

### Features Implemented:

1. **Multiple Ambulances**: 3 ambulances running simultaneously

   - AMB001 (Red) - Starts at Trinity Circle
   - AMB002 (Blue) - Starts at Dairy Circle
   - AMB003 (Green) - Starts at Silk Board

2. **Collision Avoidance Algorithm**:

   - Real-time distance checking between all ambulances
   - Safety distance: 200 meters minimum separation
   - Automatic waiting when ambulances get too close
   - Wait time: 5 seconds before retry

3. **Visual Differentiation**:

   - Each ambulance has unique color on map
   - Separate route lines with matching colors
   - Color-coded ambulance list in sidebar

4. **Independent Routing**:
   - Each ambulance routes to nearest hospital independently
   - OSRM road-following for all ambulances
   - Separate traffic light control per ambulance path

## 🚀 How to Run

### Terminal 1: Start Server

```bash
cd "c:/Users/MOHITH/Desktop/New folder (2)/mohith/web-dashboard"
npm start
```

### Terminal 2: Run Multi-Ambulance Simulator

```bash
npm run sim:multi
```

### Terminal 3: Run Traffic Lights (Optional)

```bash
npm run sim:traffic
```

### View Dashboard

Open browser: `http://localhost:3000`

## 🔧 How Collision Avoidance Works

### Algorithm:

1. **Before Each Move**:

   - Calculate next position based on route
   - Check distance to ALL other ambulances
   - If any ambulance is within 200m → WAIT

2. **During Wait**:

   - Ambulance pauses for 5 seconds
   - Console shows: `⚠️ AMB001 COLLISION ALERT with AMB002 (150m) - WAITING`
   - Other ambulances continue moving

3. **After Wait**:
   - Recalculate distances
   - If clear → resume movement
   - If still blocked → wait again

### Distance Calculation:

Uses Haversine formula for accurate GPS distance:

```javascript
const distance = calculateDistance(lat1, lng1, lat2, lng2);
// Returns distance in kilometers
```

## 📊 Console Output

You'll see logs like:

```
🚑 AMB001 → 12.975600, 77.604000 [N]
   🏥 Target: Manipal Hospital HAL Airport Road

🚑 AMB002 → 12.971600, 77.594600 [E]
   🏥 Target: Apollo Hospital Bannerghatta

⚠️  AMB001 COLLISION ALERT with AMB002 (180m) - WAITING
⏸️  AMB001 waiting (collision avoidance)...

   📍 AMB003 Progress: 45%
```

## 🎨 Customization

### Add More Ambulances:

Edit `simulator/multi-ambulance-simulator.js`:

```javascript
const ambulances = [
  {
    id: "AMB004",
    name: "Ambulance Delta",
    startLat: 13.0115, // Columbia Asia Hebbal
    startLng: 77.5648,
    color: "#f39c12",
  },
  // ... add more
];
```

### Adjust Safety Distance:

```javascript
const COLLISION_DISTANCE = 0.003; // ~300 meters
```

### Change Wait Time:

```javascript
const WAIT_TIME_ON_COLLISION = 10000; // 10 seconds
```

### Adjust Speed:

```javascript
const SPEED = 0.0002; // Faster movement
```

## 🗺️ Map Features

- **Color-Coded Routes**: Each ambulance has colored path
- **Animated Markers**: Pulsing circles show active ambulances
- **Direction Indicators**: [N/S/E/W] show movement direction
- **Real-Time Updates**: Map refreshes every 3 seconds

## 🚦 Traffic Light Integration

Each ambulance independently triggers traffic lights along its route:

- Only signals in ambulance's direction turn green
- Other directions at same intersection turn red
- Multiple ambulances can control different intersections simultaneously

## ⚠️ Known Behaviors

1. **Waiting is Normal**: Ambulances will wait when paths cross
2. **Routes May Overlap**: On major roads, collisions more frequent
3. **Different Destinations**: Each ambulance finds nearest hospital from its position
4. **Reset After Arrival**: Ambulance returns to start position after reaching hospital

## 📝 Files Modified/Created

- `simulator/multi-ambulance-simulator.js` - NEW: Multi-ambulance with collision detection
- `public/map-client.js` - UPDATED: Support multiple ambulance markers & routes
- `package.json` - UPDATED: Added `npm run sim:multi` command

## 🎯 Next Steps

1. Test with server running: `npm start`
2. Launch multi-ambulance: `npm run sim:multi`
3. Watch console for collision alerts
4. Observe map for color-coded ambulances
5. Each ambulance routes independently to nearest hospital

Ambulances will NOT cross each other - they maintain safe distance!
