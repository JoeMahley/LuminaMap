/**
 * LuminaMap - Real-Time Dual-Window Sync via BroadcastChannel
 * Synchronizes geometry, transforms, opacity, blend modes, scenes, blackout,
 * test patterns, master clock, and IndexedDB media notifications.
 */

export const SYNC_CHANNEL_NAME = 'projection_sync_channel';

export class ProjectionSync {
  constructor(role = 'control') {
    this.role = role; // 'control' | 'output'
    this.channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    this.handlers = new Map();
    this.peerConnected = false;
    this.lastPeerSeen = 0;
    this._heartbeatTimer = null;

    this.channel.onmessage = (event) => {
      const msg = event.data;
      if (!msg || typeof msg !== 'object' || msg.sender === this.role) return;

      if (msg.type === 'PING' || msg.type === 'PONG' || msg.type === 'OUTPUT_READY') {
        this.peerConnected = true;
        this.lastPeerSeen = performance.now();
        if (msg.type === 'PING') {
          this.send('PONG', { time: Date.now() });
        }
      }

      const list = this.handlers.get(msg.type);
      if (list) {
        for (const fn of list) fn(msg.payload, msg);
      }
      const anyList = this.handlers.get('*');
      if (anyList) {
        for (const fn of anyList) fn(msg);
      }
    };
  }

  on(type, handler) {
    if (!this.handlers.has(type)) this.handlers.set(type, []);
    this.handlers.get(type).push(handler);
    return () => {
      const arr = this.handlers.get(type);
      if (arr) {
        const idx = arr.indexOf(handler);
        if (idx >= 0) arr.splice(idx, 1);
      }
    };
  }

  send(type, payload = {}) {
    try {
      this.channel.postMessage({
        type,
        sender: this.role,
        sentAt: Date.now(),
        payload,
      });
    } catch (err) {
      console.warn('ProjectionSync postMessage failed:', type, err);
    }
  }

  startHeartbeat(onStatusChange) {
    if (this._heartbeatTimer) clearInterval(this._heartbeatTimer);
    this._heartbeatTimer = setInterval(() => {
      this.send('PING', { time: Date.now() });
      const alive = this.lastPeerSeen > 0 && performance.now() - this.lastPeerSeen < 3500;
      if (alive !== this.peerConnected) {
        this.peerConnected = alive;
        if (onStatusChange) onStatusChange(alive);
      } else if (onStatusChange) {
        onStatusChange(alive);
      }
    }, 1200);
  }

  destroy() {
    if (this._heartbeatTimer) clearInterval(this._heartbeatTimer);
    this.channel.close();
  }
}
