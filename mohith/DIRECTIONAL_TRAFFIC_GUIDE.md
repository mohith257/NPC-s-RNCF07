# Directional Traffic Light Control System

## Overview

The system now features **realistic intersection management** with multiple traffic signals per intersection, implementing **directional traffic control** where only the ambulance's lane turns green while all other directions stay red.

## Major Bangalore Intersections

### 6 Major Junctions with 4-Way Traffic Control:

1. **MG Road & Brigade Road Junction** (INT001)

   - North, South, East, West signals
   - Center: 12.9716, 77.5946

2. **Silk Board Junction** (INT002)

   - Major traffic hub on Hosur Road
   - Center: 12.9352, 77.6245

3. **Jayanagar 4th Block Junction** (INT003)

   - Center: 12.9259, 77.5838

4. **Koramangala Sony Signal** (INT004)

   - Center: 12.9352, 77.6112

5. **Hebbal Flyover Junction** (INT005)

   - Center: 13.0358, 77.5970

6. **Richmond Circle** (INT006)
   - Center: 12.9787, 77.5993

## How Directional Control Works

### Normal Operation

- All signals at an intersection cycle through normal green/yellow/red patterns
- Each direction operates independently in synchronized cycles

### Emergency Mode (Ambulance Approaching)

#### When ambulance enters 700m radius:

1. **Direction Detection**: System calculates ambulance's direction of travel (N/S/E/W)
2. **Lane Clearance**:
   - Ambulance's lane → **GREEN** (clear path)
   - All other lanes → **RED** (stop traffic)
3. **Visual Feedback**: Dashboard shows which direction is active

#### Example Scenario:

```
Ambulance traveling NORTH through Silk Board Junction:
- North signal: 🟢 GREEN (ambulance lane)
- South signal: 🔴 RED (opposite traffic stopped)
- East signal: 🔴 RED (cross traffic stopped)
- West signal: 🔴 RED (cross traffic stopped)
```

### Recovery to Normal

When ambulance moves >800m away OR 6+ seconds elapse:

- All signals return to normal cycling
- Intersection resumes standard traffic patterns

## Technical Features

### Real-Time Updates

- **Socket.io Events**:
  - `intersection:update` - Directional control activated
  - `intersection:normal` - Back to normal cycle
  - `ambulance:update` - Position and route updates

### Direction Calculation

The ambulance simulator tracks:

- Previous position (prevLat, prevLng)
- Current position (currentLat, currentLng)
- Calculates direction: N (North), S (South), E (East), W (West)

### Server Logic

```javascript
// Determines ambulance direction at intersection
function getAmbulanceDirectionAtIntersection(ambulance, intersection) {
  const latDiff = ambulance.lat - intersection.lat;
  const lngDiff = ambulance.lng - intersection.lng;

  if (Math.abs(latDiff) > Math.abs(lngDiff)) {
    return latDiff > 0 ? "N" : "S";
  } else {
    return lngDiff > 0 ? "E" : "W";
  }
}
```

## Visual Indicators

### On Dashboard Map:

- **Traffic Signals**: Realistic 3-light icons (red/yellow/green)
- **Direction Labels**: N, S, E, W shown above each signal
- **Color Changes**: Real-time updates as ambulance approaches
- **Route Markers**: Golden circles highlight intersections on route

### Status Panel:

- Each signal listed with intersection name and direction
- Real-time status: "Normal (Green)" or "EMERGENCY - STOP (Red)" or "EMERGENCY - CLEAR (Green)"

## Running the System

### Start Server:

```bash
cd "c:/Users/MOHITH/Desktop/New folder (2)/mohith/web-dashboard"
npm start
```

### Open Dashboard:

```
http://localhost:3000/
```

### Run Ambulance Simulator:

```bash
npm run sim:ambulance
```

### Optional - Traffic Light Simulator:

```bash
npm run sim:traffic
```

## Key Improvements

✅ **4 signals per intersection** (N, S, E, W) instead of single points
✅ **Directional control** - only ambulance lane turns green
✅ **Major Bangalore intersections** with real coordinates
✅ **Real-time direction tracking** in ambulance movement
✅ **Automatic recovery** to normal traffic cycles
✅ **Visual labels** showing signal directions on map
✅ **Intersection-wide coordination** for safer clearance

## API Endpoints

- `GET /api/traffic-lights` - Returns all intersections with signals
- `GET /api/traffic-signals` - Returns flattened list of all signals
- `POST /api/ambulance` - Ambulance position update triggers directional control

## Benefits

1. **More Realistic**: Mimics actual multi-directional intersections
2. **Safer**: Only clears necessary lane, stops cross traffic
3. **Efficient**: Faster response, less disruption to overall traffic
4. **Scalable**: Easy to add more intersections and signals
5. **Visual**: Clear indication of which lanes are active/stopped
