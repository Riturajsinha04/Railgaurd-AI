import { io } from "socket.io-client";

// Global WebSocket Singleton (Single shared socket across all components)
const socket = io("http://localhost:3001", {
  transports: ["websocket"]
});

export default socket;
