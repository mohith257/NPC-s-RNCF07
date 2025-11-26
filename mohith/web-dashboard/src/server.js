require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const bodyParser = require('body-parser');
const cors = require('cors');

const mapController = require('./map-controller');
const notificationService = require('./notification-service');
const { AStarPathfinder } = require('./astar-pathfinder');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(cors());
app.use(bodyParser.json());

const CONFIG_PATH = path.join(__dirname, '..', '..', 'config', 'traffic-lights.json');
const HOSPITALS_PATH = path.join(__dirname, '..', '..', 'config', 'hospitals.json');
const intersections = require(CONFIG_PATH);
const hospitals = require(HOSPITALS_PATH);

// Flatten traffic lights from intersections
const trafficLights = [];
intersections.forEach(intersection => {
  intersection.signals.forEach(signal => {
    trafficLights.push({
      ...signal,
      intersection: intersection.name,
      intersectionId: intersection.id,
      intersectionLat: intersection.lat,
      intersectionLng: intersection.lng
    });
  });
});

// Initialize A* pathfinder with intersection centers
const pathfinder = new AStarPathfinder(
  intersections.map(i => ({ id: i.id, name: i.name, lat: i.lat, lng: i.lng })), 
  hospitals
);

// State
const ambulances = new Map(); // id => {id, lat, lng, emergency, timestamp}
const trafficStatus = {}; // signalId => {mode: 'normal'|'emergency', lastUpdate, color}
const intersectionStatus = {}; // intersectionId => {activeDirection: null|'N'|'S'|'E'|'W', lastUpdate}
const trafficLightSockets = new Map(); // tlId => socketId
const driverLocations = new Map(); // socketId => {lat,lng}

// initialize trafficStatus for all signals
trafficLights.forEach(t => {
  trafficStatus[t.id] = { mode: 'normal', lastUpdate: Date.now(), color: 'green', info: t };
});

// initialize intersection status
intersections.forEach(i => {
  intersectionStatus[i.id] = { activeDirection: null, lastUpdate: Date.now() };
});

app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/api/config', (req, res) => {
  res.json({ googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || '' });
});

app.get('/api/traffic-lights', (req, res) => {
  res.json(intersections);
});

app.get('/api/traffic-signals', (req, res) => {
  res.json(trafficLights);
});

app.get('/api/hospitals', (req, res) => {
  res.json(hospitals);
});

app.get('/api/traffic-light/:id', (req, res) => {
  const id = req.params.id;
  const status = trafficStatus[id] || null;
  if (!status) return res.status(404).json({ error: 'not found' });
  res.json(status);
});

app.post('/api/ambulance', (req, res) => {
  const data = req.body;
  if (!data || !data.id || typeof data.lat !== 'number' || typeof data.lng !== 'number') {
    return res.status(400).json({ error: 'invalid payload' });
  }

  ambulances.set(data.id, data);

  // Find nearest hospital using A* algorithm
  const { hospital, distance } = pathfinder.findNearestHospital(data.lat, data.lng);
  
  // Calculate optimal path to hospital through traffic lights
  const optimalPath = pathfinder.findOptimalPath(
    data.lat, data.lng,
    hospital.lat, hospital.lng
  );

  // Broadcast ambulance update with route to dashboard clients
  io.emit('ambulance:update', {
    ...data,
    nearestHospital: hospital,
    hospitalDistance: distance,
    routePath: optimalPath
  });

  // PUBLIC BROADCAST - Send to ALL connected clients (simulates real traffic alert)
  io.emit('ambulance:public-alert', {
    id: data.id,
    lat: data.lat,
    lng: data.lng,
    speed: Math.floor(Math.random() * 60) + 40, // Simulated speed
    direction: data.direction,
    emergency: data.emergency,
    timestamp: data.timestamp
  });

  // Determine ambulance direction of travel
  const ambulanceDirection = calculateDirection(data);

  // Check each intersection for proximity
  const nearbyLights = [];
  intersections.forEach(intersection => {
    const distToIntersection = mapController.haversineDistance(
      data.lat, data.lng, 
      intersection.lat, intersection.lng
    );
    
    if (distToIntersection <= 700 && data.emergency) {
      // Ambulance is near this intersection
      const direction = getAmbulanceDirectionAtIntersection(data, intersection);
      
      // Update intersection status
      intersectionStatus[intersection.id] = {
        activeDirection: direction,
        lastUpdate: Date.now(),
        ambulanceId: data.id
      };

      // Set signals: green for ambulance direction, red for others
      intersection.signals.forEach(signal => {
        if (signal.direction.charAt(0) === direction) {
          // Green for ambulance lane
          trafficStatus[signal.id] = {
            mode: 'emergency',
            color: 'green',
            lastUpdate: Date.now(),
            info: signal
          };
        } else {
          // Red for other lanes
          trafficStatus[signal.id] = {
            mode: 'emergency',
            color: 'red',
            lastUpdate: Date.now(),
            info: signal
          };
        }

        // Notify traffic signal socket
        const sockId = trafficLightSockets.get(signal.id);
        if (sockId) {
          const sock = io.sockets.sockets.get(sockId);
          if (sock) {
            sock.emit('traffic:emergency', { 
              ambulance: data, 
              distance: Math.round(distToIntersection),
              color: trafficStatus[signal.id].color
            });
          }
        }
      });

      nearbyLights.push({ 
        intersectionId: intersection.id, 
        name: intersection.name,
        dist: distToIntersection,
        activeDirection: direction 
      });

      // Broadcast intersection status to all clients
      io.emit('intersection:update', {
        intersectionId: intersection.id,
        activeDirection: direction,
        ambulanceId: data.id
      });
    }
  });

  // Reset intersections to normal cycle if ambulance has moved away (>800m for 6+ seconds)
  intersections.forEach(intersection => {
    const status = intersectionStatus[intersection.id];
    if (status.activeDirection !== null) {
      const distToIntersection = mapController.haversineDistance(
        data.lat, data.lng,
        intersection.lat, intersection.lng
      );
      const age = Date.now() - status.lastUpdate;
      
      if (distToIntersection > 800 || age > 6000) {
        // Reset to normal cycle
        intersectionStatus[intersection.id] = {
          activeDirection: null,
          lastUpdate: Date.now()
        };

        intersection.signals.forEach(signal => {
          trafficStatus[signal.id] = {
            mode: 'normal',
            color: 'green', // Back to normal cycling
            lastUpdate: Date.now(),
            info: signal
          };

          // Notify socket
          const sockId = trafficLightSockets.get(signal.id);
          if (sockId) {
            const sock = io.sockets.sockets.get(sockId);
            if (sock) {
              sock.emit('traffic:normal', { color: 'green' });
            }
          }
        });

        // Broadcast intersection back to normal
        io.emit('intersection:normal', {
          intersectionId: intersection.id
        });
      }
    }
  });

  // notify drivers nearby (drivers tracked via sockets)
  const notifiedDrivers = [];
  driverLocations.forEach((loc, socketId) => {
    const d = mapController.haversineDistance(data.lat, data.lng, loc.lat, loc.lng);
    if (d <= 2000) {
      notifiedDrivers.push({ socketId, dist: d });
    }
  });

  if (notifiedDrivers.length > 0) {
    notificationService.sendDriverAlerts(io, notifiedDrivers.map(d=>d.socketId), {
      title: 'Emergency vehicle approaching',
      body: `${data.id} is ${Math.round(notifiedDrivers[0]?.dist || 0)} m away. Please give way.`,
      ambulance: data
    });
  }

  res.json({ ok: true, nearbyLights, hospital, optimalPath });
});

// Helper function to calculate ambulance direction based on movement
function calculateDirection(ambulance) {
  // This would use previous position to determine direction
  // For now, return a default or use velocity vector if available
  return ambulance.direction || 'N';
}

// Helper function to determine which direction ambulance is traveling at intersection
function getAmbulanceDirectionAtIntersection(ambulance, intersection) {
  const latDiff = ambulance.lat - intersection.lat;
  const lngDiff = ambulance.lng - intersection.lng;
  
  // Determine primary direction based on largest difference
  if (Math.abs(latDiff) > Math.abs(lngDiff)) {
    return latDiff > 0 ? 'N' : 'S';
  } else {
    return lngDiff > 0 ? 'E' : 'W';
  }
}

io.on('connection', (socket) => {
  console.log('socket connected:', socket.id);

  socket.on('traffic:register', (payload) => {
    // payload: { id: 'TL001' }
    if (payload && payload.id) {
      trafficLightSockets.set(payload.id, socket.id);
      console.log('Traffic light registered', payload.id, '->', socket.id);
      socket.emit('traffic:status', trafficStatus[payload.id] || { mode: 'normal' });
    }
  });

  socket.on('driver:register', (payload) => {
    // payload: { lat, lng }
    if (payload && typeof payload.lat === 'number' && typeof payload.lng === 'number') {
      driverLocations.set(socket.id, { lat: payload.lat, lng: payload.lng });
      socket.emit('registered', { ok: true });
    }
  });

  socket.on('driver:location', (payload) => {
    if (payload && typeof payload.lat === 'number' && typeof payload.lng === 'number') {
      driverLocations.set(socket.id, { lat: payload.lat, lng: payload.lng });
    }
  });

  socket.on('device:register', (payload) => {
    // Register nearby mobile devices for proximity alerts
    console.log('Device registered:', payload.id, '-', payload.name);
    socket.emit('device:registered', { success: true, deviceId: payload.id });
    
    // Broadcast to other clients that a device connected
    socket.broadcast.emit('device:connected', payload);
  });

  socket.on('ambulance:proximity-broadcast', (ambulanceData) => {
    // Broadcast ambulance position to all nearby receivers
    console.log('Broadcasting ambulance position:', ambulanceData.id);
    socket.broadcast.emit('ambulance:proximity-broadcast', ambulanceData);
  });

  socket.on('disconnect', () => {
    // cleanup
    [...trafficLightSockets.entries()].forEach(([k, v]) => { if (v === socket.id) trafficLightSockets.delete(k); });
    driverLocations.delete(socket.id);
    socket.broadcast.emit('device:disconnected', socket.id);
    console.log('socket disconnected', socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
