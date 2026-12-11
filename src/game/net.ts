import type {
  ArenaState,
  ClientToServerMessage,
  CombatEvent,
  PlayerInput,
  RoomPlayerInfo,
  RoomSummary,
  ServerToClientMessage,
  WeaponDef,
} from './types.ts';

export interface NetCallbacks {
  onConnected?: (clientId: string, rooms: RoomSummary[]) => void;
  onDisconnected?: () => void;
  onRoomsList?: (rooms: RoomSummary[]) => void;
  onRoomJoined?: (data: {
    code: string;
    mode: 'online_coop' | 'online_versus';
    players: RoomPlayerInfo[];
    inMatch: boolean;
  }) => void;
  onRoomUpdated?: (data: {
    code: string;
    mode: 'online_coop' | 'online_versus';
    players: RoomPlayerInfo[];
    inMatch: boolean;
  }) => void;
  onRoomLeft?: () => void;
  onMatchStarted?: (state: ArenaState) => void;
  onStateSync?: (state: ArenaState, events: CombatEvent[]) => void;
  onError?: (message: string) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private callbacks: NetCallbacks = {};
  public clientId: string | null = null;

  public setCallbacks(cb: NetCallbacks): void {
    this.callbacks = cb;
  }

  public connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data as string) as ServerToClientMessage;
        switch (msg.type) {
          case 'welcome':
            this.clientId = msg.clientId;
            this.callbacks.onConnected?.(msg.clientId, msg.rooms);
            break;
          case 'rooms_list':
            this.callbacks.onRoomsList?.(msg.rooms);
            break;
          case 'room_joined':
            this.callbacks.onRoomJoined?.(msg);
            break;
          case 'room_updated':
            this.callbacks.onRoomUpdated?.(msg);
            break;
          case 'room_left':
            this.callbacks.onRoomLeft?.();
            break;
          case 'match_started':
            this.callbacks.onMatchStarted?.(msg.state);
            break;
          case 'state_sync':
            this.callbacks.onStateSync?.(msg.state, msg.events);
            break;
          case 'error':
            this.callbacks.onError?.(msg.message);
            break;
        }
      } catch {
        // Ignore malformed packet
      }
    };

    ws.onclose = () => {
      this.ws = null;
      this.callbacks.onDisconnected?.();
    };
  }

  public disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  public send(msg: ClientToServerMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public listRooms(): void {
    this.send({ type: 'list_rooms' });
  }

  public createRoom(
    name: string,
    mode: 'online_coop' | 'online_versus',
    weapon: WeaponDef
  ): void {
    this.send({ type: 'create_room', name, mode, weapon });
  }

  public joinRoom(code: string, name: string, weapon: WeaponDef): void {
    this.send({ type: 'join_room', code, name, weapon });
  }

  public leaveRoom(): void {
    this.send({ type: 'leave_room' });
  }

  public setReady(ready: boolean): void {
    this.send({ type: 'set_ready', ready });
  }

  public updateWeapon(weapon: WeaponDef): void {
    this.send({ type: 'update_weapon', weapon });
  }

  public startMatch(includeBot = false): void {
    this.send({ type: 'start_match', includeBot });
  }

  public rematch(): void {
    this.send({ type: 'rematch' });
  }

  public sendInput(input: PlayerInput): void {
    this.send({ type: 'input', input });
  }
}

export const multiplayerClient = new MultiplayerClient();
