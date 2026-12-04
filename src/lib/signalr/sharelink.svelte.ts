import { m } from '#lib/paraglide/messages.js';
import type { Control } from '#lib/signalr/models/Control.js';
import { getBackendURL } from '#lib/utils/url.js';
import { type HubConnection, HubConnectionState } from '@microsoft/signalr';
import { toast } from 'svelte-sonner';
import { BuildSignalrConnection } from './utils/connection-builder';

function GetShareLinkURL(
  shareLinkId: string,
  customName: string | null,
  unlockToken: string | null
) {
  const url = getBackendURL(`1/hubs/share/link/${encodeURIComponent(shareLinkId)}`);
  if (customName !== null) {
    url.searchParams.set('name', customName || '');
  }
  if (unlockToken) {
    url.searchParams.set('unlockToken', unlockToken);
  }
  return url.href;
}

export class ShareLinkSignalr {
  readonly shareLinkId: string;
  readonly customName: string | null;
  readonly unlockToken: string | null;
  readonly onConnectionLost: (() => void) | undefined;

  #connection: HubConnection | null = null;

  private signalr_state = $state<HubConnectionState>(HubConnectionState.Disconnected);

  /**
   * @param onConnectionLost Called when the server drops the connection, e.g. because the share's password
   * was changed, so the page can check whether it still has access.
   */
  constructor(
    shareLinkId: string,
    customName: string | null,
    unlockToken: string | null = null,
    onConnectionLost?: () => void
  ) {
    this.shareLinkId = shareLinkId;
    this.customName = customName;
    this.unlockToken = unlockToken;
    this.onConnectionLost = onConnectionLost;
  }

  public async initializeSignalR() {
    if (this.#connection) {
      return;
    }

    console.debug('Initializing Public Share SignalR connection...');

    const connection = BuildSignalrConnection(
      GetShareLinkURL(this.shareLinkId, this.customName, this.unlockToken)
    );

    connection.onclose(() => {
      this.signalr_state = HubConnectionState.Disconnected;
      if (this.#connection === connection) this.onConnectionLost?.();
    });

    connection.onreconnecting(() => {
      this.signalr_state = HubConnectionState.Reconnecting;
      if (this.#connection === connection) this.onConnectionLost?.();
    });

    connection.onreconnected(() => {
      this.signalr_state = HubConnectionState.Connected;
    });

    // Look up in OpenShock API repository: Common/Hubs/IPublicShareHub.cs
    connection.on('Welcome', (/* authType */) => {
      this.signalr_state = HubConnectionState.Connected;
    });

    connection.on('Updated', () => {
      // Refetch share link data
    });

    this.#connection = connection;

    try {
      await connection.start();
      this.signalr_state = HubConnectionState.Connected;
    } catch (error) {
      console.error(error);
      toast.error(m.signalr_connect_failed());
      this.signalr_state = HubConnectionState.Disconnected;
    }
  }

  public async control(controls: Control[]) {
    if (!this.#connection) return;

    await this.#connection.send('Control', controls);
  }

  public async destroySignalR() {
    if (!this.#connection) return;

    console.debug('Stopping Public Share SignalR connection...');

    // Cleared first so the close this causes is not reported as a lost connection
    const connection = this.#connection;
    this.#connection = null;

    try {
      await connection.stop();
    } catch (error) {
      console.error(error);
      toast.error(m.signalr_disconnect_failed());
    } finally {
      this.signalr_state = HubConnectionState.Disconnected;
    }
  }

  public getState() {
    return this.signalr_state;
  }
}
