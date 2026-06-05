<template>
  <div class="app">
    <!-- Join Screen -->
    <transition name="fade">
      <div v-if="!joined" class="join-screen">
        <div class="join-card">
          <div class="join-logo">
            <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
              <rect width="40" height="40" rx="12" fill="var(--accent)"/>
              <path d="M10 14h20M10 20h14M10 26h16" stroke="white" stroke-width="2.5" stroke-linecap="round"/>
            </svg>
          </div>
          <h1>Реальный чат</h1>
          <p class="join-subtitle">Введите имя, чтобы войти</p>
          <form @submit.prevent="join">
            <div class="input-wrap">
              <input
                v-model="usernameInput"
                type="text"
                placeholder="Ваше имя..."
                maxlength="20"
                autocomplete="off"
                autofocus
              />
            </div>
            <button type="submit" :disabled="!usernameInput.trim() || connecting" class="btn-primary">
              <span v-if="connecting">Подключение...</span>
              <span v-else>Войти в чат →</span>
            </button>
          </form>
          <p v-if="error" class="error-msg">{{ error }}</p>
        </div>
      </div>
    </transition>

    <!-- Chat Screen -->
    <transition name="fade">
      <div v-if="joined" class="chat-layout">
        <!-- Sidebar -->
        <aside class="sidebar">
          <div class="sidebar-header">
            <div class="logo-mini">
              <svg width="24" height="24" viewBox="0 0 40 40" fill="none">
                <rect width="40" height="40" rx="12" fill="var(--accent)"/>
                <path d="M10 14h20M10 20h14M10 26h16" stroke="white" stroke-width="2.5" stroke-linecap="round"/>
              </svg>
            </div>
            <span class="sidebar-title">Чат</span>
          </div>

          <div class="online-section">
            <p class="section-label">
              <span class="dot"></span>
              Онлайн · {{ onlineUsers.length }}
            </p>
            <ul class="user-list">
              <li v-for="user in onlineUsers" :key="user" class="user-item">
                <div class="avatar" :style="{ background: getColor(user) }">
                  {{ user[0].toUpperCase() }}
                </div>
                <span class="user-name" :class="{ 'is-me': user === username }">
                  {{ user }}{{ user === username ? ' (вы)' : '' }}
                </span>
              </li>
            </ul>
          </div>

          <button class="leave-btn" @click="leave">Выйти</button>
        </aside>

        <!-- Main chat area -->
        <main class="chat-main">
          <div class="chat-header">
            <div class="chat-header-info">
              <h2># general</h2>
              <span class="header-status">{{ onlineUsers.length }} участников</span>
            </div>
            <div class="connection-badge" :class="connected ? 'connected' : 'disconnected'">
              <span class="badge-dot"></span>
              {{ connected ? 'Подключено' : 'Отключено' }}
            </div>
          </div>

          <div class="messages-area" ref="messagesArea">
            <div v-if="messages.length === 0" class="empty-state">
              <p>Нет сообщений. Напишите первым!</p>
            </div>

            <div
              v-for="(msg, index) in messages"
              :key="msg.id"
              class="message-group"
              :class="{
                'is-mine': msg.username === username,
                'is-system': msg.username === 'System',
              }"
            >
              <template v-if="msg.username === 'System'">
                <div class="system-msg">{{ msg.text }}</div>
              </template>
              <template v-else>
                <div
                  v-if="shouldShowAvatar(index)"
                  class="msg-avatar"
                  :style="{ background: getColor(msg.username) }"
                >
                  {{ msg.username[0].toUpperCase() }}
                </div>
                <div class="msg-content">
                  <div v-if="shouldShowAvatar(index)" class="msg-meta">
                    <span class="msg-author">{{ msg.username }}</span>
                    <span class="msg-time">{{ formatTime(msg.timestamp) }}</span>
                  </div>
                  <div class="bubble">{{ msg.text }}</div>
                </div>
              </template>
            </div>
          </div>

          <div class="input-bar">
            <form @submit.prevent="sendMessage" class="input-form">
              <input
                v-model="messageInput"
                type="text"
                :placeholder="'Написать сообщение...'"
                maxlength="500"
                :disabled="!connected"
                autocomplete="off"
                ref="messageInputRef"
              />
              <button type="submit" :disabled="!messageInput.trim() || !connected" class="send-btn">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                  <path d="M22 2L11 13M22 2L15 22L11 13M22 2L2 9L11 13" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </button>
            </form>
          </div>
        </main>
      </div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { ref, nextTick, onUnmounted } from "vue";
import { io, Socket } from "socket.io-client";

interface ChatMessage {
  id: string;
  username: string;
  text: string;
  timestamp: number;
}

const usernameInput = ref("");
const username = ref("");
const messageInput = ref("");
const joined = ref(false);
const connected = ref(false);
const connecting = ref(false);
const error = ref("");
const messages = ref<ChatMessage[]>([]);
const onlineUsers = ref<string[]>([]);
const messagesArea = ref<HTMLElement | null>(null);
const messageInputRef = ref<HTMLInputElement | null>(null);

let socket: Socket | null = null;

const COLORS = [
  "#6c63ff", "#ff6584", "#43b89c", "#f7a052",
  "#4a9eff", "#e879f9", "#34d399", "#fb923c",
];

function getColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return COLORS[Math.abs(hash) % COLORS.length];
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function shouldShowAvatar(index: number): boolean {
  const msg = messages.value[index];
  const prev = messages.value[index - 1];
  if (!prev) return true;
  if (prev.username !== msg.username) return true;
  if (msg.timestamp - prev.timestamp > 60_000) return true;
  return false;
}

async function scrollToBottom() {
  await nextTick();
  if (messagesArea.value) {
    messagesArea.value.scrollTop = messagesArea.value.scrollHeight;
  }
}

function join() {
  const name = usernameInput.value.trim();
  if (!name) return;

  connecting.value = true;
  error.value = "";

  const wsPath = "/ws/socket.io";

  socket = io({
    path: wsPath,
    transports: ["websocket", "polling"],
  });

  socket.on("connect", () => {
    connected.value = true;
    connecting.value = false;
    username.value = name;
    joined.value = true;
    socket!.emit("join", name);
    nextTick(() => messageInputRef.value?.focus());
  });

  socket.on("connect_error", () => {
    error.value = "Не удалось подключиться к серверу";
    connecting.value = false;
    socket?.disconnect();
    socket = null;
  });

  socket.on("disconnect", () => {
    connected.value = false;
  });

  socket.on("history", (history: ChatMessage[]) => {
    messages.value = history;
    scrollToBottom();
  });

  socket.on("message", (msg: ChatMessage) => {
    messages.value.push(msg);
    scrollToBottom();
  });

  socket.on("users", (users: string[]) => {
    onlineUsers.value = users;
  });
}

function sendMessage() {
  const text = messageInput.value.trim();
  if (!text || !socket) return;
  socket.emit("message", text);
  messageInput.value = "";
}

function leave() {
  socket?.disconnect();
  socket = null;
  joined.value = false;
  connected.value = false;
  messages.value = [];
  onlineUsers.value = [];
  username.value = "";
  usernameInput.value = "";
}

onUnmounted(() => {
  socket?.disconnect();
});
</script>

<style scoped>
.app {
  height: 100dvh;
  position: relative;
}

/* Join Screen */
.join-screen {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg);
  z-index: 10;
}

.join-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 20px;
  padding: 48px 40px;
  width: 100%;
  max-width: 400px;
  box-shadow: var(--shadow), 0 0 80px var(--accent-glow);
  text-align: center;
}

.join-logo {
  display: flex;
  justify-content: center;
  margin-bottom: 20px;
}

.join-card h1 {
  font-size: 1.75rem;
  font-weight: 700;
  margin-bottom: 8px;
  background: linear-gradient(135deg, #fff 0%, #a5a3ff 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.join-subtitle {
  color: var(--text-muted);
  font-size: 0.9rem;
  margin-bottom: 32px;
}

.input-wrap {
  margin-bottom: 16px;
}

.input-wrap input, form input {
  width: 100%;
  background: var(--surface2);
  border: 1.5px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 14px 18px;
  color: var(--text);
  font-size: 1rem;
  transition: border-color 0.2s;
}

.input-wrap input:focus, form input:focus {
  border-color: var(--accent);
}

.input-wrap input::placeholder {
  color: var(--text-muted);
}

.btn-primary {
  width: 100%;
  background: var(--accent);
  color: white;
  font-size: 1rem;
  font-weight: 600;
  padding: 14px;
  border-radius: var(--radius-sm);
  transition: opacity 0.2s, transform 0.1s;
}

.btn-primary:hover:not(:disabled) {
  opacity: 0.9;
  transform: translateY(-1px);
}

.btn-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.error-msg {
  color: var(--danger);
  font-size: 0.85rem;
  margin-top: 12px;
}

/* Chat Layout */
.chat-layout {
  position: absolute;
  inset: 0;
  display: flex;
}

/* Sidebar */
.sidebar {
  width: 240px;
  flex-shrink: 0;
  background: var(--surface);
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  padding: 20px 16px;
}

.sidebar-header {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 28px;
}

.sidebar-title {
  font-weight: 700;
  font-size: 1.1rem;
}

.section-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--text-muted);
  margin-bottom: 12px;
}

.dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--online);
  animation: pulse 2s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

.online-section {
  flex: 1;
  overflow-y: auto;
}

.user-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.user-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  transition: background 0.15s;
}

.user-item:hover {
  background: var(--surface2);
}

.avatar {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.75rem;
  font-weight: 700;
  color: white;
  flex-shrink: 0;
}

.user-name {
  font-size: 0.875rem;
  color: var(--text);
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.is-me {
  color: var(--accent);
}

.leave-btn {
  background: transparent;
  color: var(--text-muted);
  font-size: 0.875rem;
  padding: 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  transition: all 0.2s;
  margin-top: 12px;
}

.leave-btn:hover {
  background: var(--danger);
  color: white;
  border-color: var(--danger);
}

/* Main Chat */
.chat-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.chat-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 24px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  flex-shrink: 0;
}

.chat-header-info h2 {
  font-size: 1rem;
  font-weight: 700;
}

.header-status {
  font-size: 0.75rem;
  color: var(--text-muted);
}

.connection-badge {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border-radius: 20px;
  font-size: 0.75rem;
  font-weight: 600;
}

.connection-badge.connected {
  background: rgba(34, 197, 94, 0.12);
  color: var(--online);
}

.connection-badge.disconnected {
  background: rgba(239, 68, 68, 0.12);
  color: var(--danger);
}

.badge-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}

/* Messages */
.messages-area {
  flex: 1;
  overflow-y: auto;
  padding: 20px 24px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.empty-state {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  color: var(--text-muted);
  font-size: 0.9rem;
}

.message-group {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 2px 0;
}

.message-group.is-mine {
  flex-direction: row-reverse;
}

.message-group.is-mine .msg-meta {
  flex-direction: row-reverse;
}

.message-group.is-mine .bubble {
  background: var(--accent);
  color: white;
  border-radius: 18px 4px 18px 18px;
}

.system-msg {
  width: 100%;
  text-align: center;
  font-size: 0.78rem;
  color: var(--system);
  padding: 8px 0;
  opacity: 0.75;
}

.msg-avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.8rem;
  font-weight: 700;
  color: white;
  flex-shrink: 0;
  margin-top: 2px;
}

.msg-content {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-width: 60%;
}

.msg-meta {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.msg-author {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--text);
}

.msg-time {
  font-size: 0.72rem;
  color: var(--text-muted);
}

.bubble {
  background: var(--surface2);
  border: 1px solid var(--border);
  border-radius: 4px 18px 18px 18px;
  padding: 10px 14px;
  font-size: 0.9rem;
  line-height: 1.5;
  word-break: break-word;
}

/* Input */
.input-bar {
  padding: 16px 24px;
  border-top: 1px solid var(--border);
  background: var(--surface);
  flex-shrink: 0;
}

.input-form {
  display: flex;
  gap: 12px;
  align-items: center;
}

.input-form input {
  flex: 1;
  background: var(--surface2);
  border: 1.5px solid var(--border);
  border-radius: 12px;
  padding: 12px 18px;
  color: var(--text);
  font-size: 0.95rem;
  transition: border-color 0.2s;
}

.input-form input:focus {
  border-color: var(--accent);
}

.input-form input::placeholder {
  color: var(--text-muted);
}

.input-form input:disabled {
  opacity: 0.5;
}

.send-btn {
  width: 44px;
  height: 44px;
  background: var(--accent);
  color: white;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: opacity 0.2s, transform 0.1s;
}

.send-btn:hover:not(:disabled) {
  opacity: 0.9;
  transform: scale(1.05);
}

.send-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* Transition */
.fade-enter-active, .fade-leave-active {
  transition: opacity 0.3s ease;
}

.fade-enter-from, .fade-leave-to {
  opacity: 0;
}

@media (max-width: 640px) {
  .sidebar {
    display: none;
  }
}
</style>
