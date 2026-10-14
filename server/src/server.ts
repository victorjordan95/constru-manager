import 'dotenv/config';
import app from './app';
import { env } from './config/env';
import { startWhatsappSync } from './features/whatsapp/whatsapp.sync';
import { parseConnections } from './features/whatsapp/whatsapp.rules';

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

parseConnections(env.WHATSAPP_DASH_CONNECTIONS);
const stopWhatsappSync = startWhatsappSync();
const server = app.listen(PORT, () => {
  console.log(`Server running on port ${PORT} in ${env.NODE_ENV} mode`);
});
process.once('SIGTERM', () => { stopWhatsappSync(); server.close(); });
process.once('SIGINT', () => { stopWhatsappSync(); server.close(); });
