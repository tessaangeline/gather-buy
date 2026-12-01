
import api from "../../../services/api";

export interface WalletResponse {
  message: string;
  wallet_balance: number | string;
}

export interface WalletBalanceResponse {
  wallet_balance: number | string;
}

export const getWalletBalance = async (): Promise<WalletBalanceResponse> => {
  const response = await api.get("/wallet/balance");
  return response.data;
};

export const topUpWallet = async (
  amount: number
): Promise<WalletResponse> => {
  const response = await api.post("/wallet/top-up", {
    amount,
  });

  return response.data;
};
