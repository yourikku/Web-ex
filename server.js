import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";

const app = express();
const httpServer = createServer(app);

const io = new Server(httpServer, {
  path: "/ws/socket.io",   // путь, который ожидает клиент
  cors: { origin: "*" },
});

// Хранение данных в памяти
const messages = [];      // история сообщений
const users = new Map();  // socketId -> имя пользователя

io.on("connection", (socket) => {
  console.log(`[+] Подключился: ${socket.id}`);

  // Пользователь входит в чат
  socket.on("join", (username) => {
    users.set(socket.id, username);

    // Отправляем историю только этому пользователю
    socket.emit("history", messages);

    // Обновляем список онлайн для всех
    io.emit("users", Array.from(users.values()));

    // Системное сообщение о входе
    const msg = {
      id: `${Date.now()}-${Math.random()}`,
      username: "System",
      text: `${username} вошёл в чат`,
      timestamp: Date.now(),
    };
    messages.push(msg);
    io.emit("message", msg);
  });

  // Новое сообщение от пользователя
  socket.on("message", (text) => {
    const username = users.get(socket.id);
    if (!username || !text?.trim()) return;

    const msg = {
      id: `${Date.now()}-${Math.random()}`,
      username,
      text: text.trim(),
      timestamp: Date.now(),
    };
    messages.push(msg);

    // Ограничиваем историю последними 100 сообщениями
    if (messages.length > 100) messages.shift();

    io.emit("message", msg);
  });

  // Отключение
  socket.on("disconnect", () => {
    const username = users.get(socket.id);
    users.delete(socket.id);
    console.log(`[-] Отключился: ${socket.id} (${username ?? "неизвестен"})`);

    if (username) {
      io.emit("users", Array.from(users.values()));

      const msg = {
        id: `${Date.now()}-${Math.random()}`,
        username: "System",
        text: `${username} покинул чат`,
        timestamp: Date.now(),
      };
      messages.push(msg);
      io.emit("message", msg);
    }
  });
});

const PORT = 3000;
httpServer.listen(PORT, () => {
  console.log(`✅ Socket.IO сервер запущен: http://localhost:${PORT}`);
});