import { requireNativeModule } from 'expo';

export const privy = requireNativeModule<{
  openMetaMask(link: string): Promise<boolean>;
  sendCode(clientId: string, email: string): Promise<boolean>;
  verifyCode(email: string, code: string): Promise<string>;
  signLogin(address: string, message: string): Promise<string>;
  logout(): Promise<void>;
}>('KairoWallet');
