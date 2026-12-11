// Zebra ağ yazıcısına ham ZPL gönderimi (TCP, genelde 9100). Bulut sunucu fabrika ağındaki
// yazıcıya erişemediğinden gönderim cihazdan yapılır; cihaz yazıcıyla aynı ağda olmalıdır.
import TcpSocket from "react-native-tcp-socket";

export const PRINT_TIMEOUT_MS = 8000;

/** ZPL'i yazıcıya yazar; bağlantı kurulamaz ya da süre dolarsa hata fırlatır. */
export function sendZpl(
  host: string,
  port: number,
  zpl: string,
  timeoutMs = PRINT_TIMEOUT_MS,
): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve();
    };
    const socket = TcpSocket.createConnection({ host, port }, () => {
      socket.write(zpl, "utf8", (err) => {
        if (err) {
          socket.destroy();
          finish(err instanceof Error ? err : new Error(String(err)));
          return;
        }
        socket.end();
        finish();
      });
    });
    const timer = setTimeout(() => {
      socket.destroy();
      finish(new Error("timeout"));
    }, timeoutMs);
    socket.on("error", (err) => {
      socket.destroy();
      finish(err instanceof Error ? err : new Error(String(err)));
    });
  });
}
