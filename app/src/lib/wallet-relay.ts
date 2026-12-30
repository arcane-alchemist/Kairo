import { DappClient as ProtocolClient } from '@metamask/mobile-wallet-protocol-dapp-client';

// Connect EVM uses one mobile client per process. Its link callbacks can run
// before the relay has subscribed or acknowledged the outgoing request.
let current: DappClient | undefined;
let subscribed: Promise<void> = Promise.resolve();
let published: Promise<void> = Promise.resolve();

export function walletReady(phase: 'connect' | 'sign') {
  return phase === 'connect' ? subscribed : published;
}

// Subscribe before personal_sign. The SDK's normal link callback runs on a
// JS timer, which Android may suspend while MetaMask is in the foreground.
export function onNextPublication(open: (link: string) => void) {
  return current?.onNextPublication(open);
}

export class DappClient extends ProtocolClient {
  private nextPublication?: (link: string) => void;

  onNextPublication(open: (link: string) => void) {
    this.nextPublication = open;
    return () => {
      if (this.nextPublication === open) this.nextPublication = undefined;
    };
  }

  constructor(options: ConstructorParameters<typeof ProtocolClient>[0]) {
    super(options);
    current = this;
    const transport = options.transport;
    const subscribe = transport.subscribe.bind(transport);
    subscribed = new Promise<void>((resolve, reject) => {
      // Observe only the first subscription. Keep all SDK messages opaque.
      transport.subscribe = (channel) => {
        transport.subscribe = subscribe;
        const ready = subscribe(channel);
        ready.then(resolve, reject);
        return ready;
      };
    });
    void subscribed.catch(() => {});
    published = Promise.resolve();
  }

  override sendRequest(payload: unknown) {
    const open = this.nextPublication;
    const id = this.session?.id;
    const sent = super.sendRequest(payload);
    published = sent;
    if (open && id) {
      console.info('[KairoWallet]', 'relay-send');
      void sent.then(() => {
        if (current !== this || this.nextPublication !== open || this.session?.id !== id) return;
        this.nextPublication = undefined;
        console.info('[KairoWallet]', 'relay-ack');
        open('metamask://connect/mwp?id=' + encodeURIComponent(id));
      }, () => {}); // The SDK owns error propagation.
    }
    return sent;
  }
}

export async function reconnectWallet() {
  if (!current || current.state !== 'CONNECTED') throw new Error('Reconnect MetaMask to sign in.');
  await current.reconnect();
}
